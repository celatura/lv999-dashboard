import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { apiError } from '@/lib/api-error';
import { getDb } from '@/lib/db';
import { user } from '@/lib/db/auth-schema';
import { checkRateLimit } from '@/features/agent/api/rate-limit';

export const runtime = 'nodejs';

/** 按 IP 限流：10 次/分（约束批量邮箱探测的成本） */
const RATE_LIMIT = 10;
const RATE_LIMIT_WINDOW_SECONDS = 60;

const checkSchema = z.object({ email: z.email() });

/** IP 字面量校验（拒绝任意字符串充作限流桶） */
function isIp(value: string): boolean {
  return z.ipv4().safeParse(value).success || z.ipv6().safeParse(value).success;
}

/**
 * 取客户端 IP：与 Better Auth 对齐的保守策略——只采信单值头，多值 / 非法回退共享桶。
 *
 * - `X-Real-IP` 由反代覆盖（Nginx `proxy_set_header X-Real-IP $remote_addr`），
 *   客户端自带值会被覆盖，单值可信；
 * - `X-Forwarded-For` 仅在单值且合法时采信（多值说明存在客户端注入或代理链，首值不可信）。
 */
function getClientIp(request: Request): string {
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp && isIp(realIp)) return realIp;
  const forwarded = request.headers.get('x-forwarded-for')?.trim();
  if (forwarded && !forwarded.includes(',') && isIp(forwarded)) return forwarded;
  return 'unknown';
}

/**
 * 注册前邮箱查重（GitHub 式提示的数据来源）。
 *
 * 为什么存在：强制邮箱验证下，Better Auth 对已注册邮箱返回 200 合成响应（OWASP 防枚举），
 * 用户会看到「验证邮件已发送」却永远收不到信。本接口让注册表单在提交前明确提示
 * 「该邮箱已关联一个账号」并给出登录 / 重置密码入口——这是有意接受邮箱枚举
 * （与 GitHub 一致），用 IP 限流约束批量探测。
 *
 * 只读接口：无副作用，不需要 origin 校验（同源策略下攻击者读不到响应）。
 */
export async function POST(request: Request) {
  const allowed = await checkRateLimit(
    'register-check',
    getClientIp(request),
    RATE_LIMIT,
    RATE_LIMIT_WINDOW_SECONDS
  );
  if (!allowed) {
    return apiError(429, 'too_many_requests', 'Too many requests', {
      'Retry-After': String(RATE_LIMIT_WINDOW_SECONDS)
    });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return apiError(400, 'invalid_json', 'Invalid JSON body');
  }

  const parsed = checkSchema.safeParse(rawBody);
  if (!parsed.success) {
    return apiError(400, 'invalid_request', 'Invalid email');
  }

  const email = parsed.data.email.trim().toLowerCase();
  const db = getDb();
  const rows = await db
    .select({ id: user.id })
    .from(user)
    .where(sql`lower(${user.email}) = ${email}`)
    .limit(1);

  return Response.json({ exists: rows.length > 0 });
}
