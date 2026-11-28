import { getUserIdAuthoritative } from '@/lib/auth-session';
import { apiError } from '@/lib/api-error';
import { isAdmin } from '@/lib/admin';
import { checkRateLimit } from '@/features/agent/api/rate-limit';
import { markUserEmailVerified } from '@/features/admin/api/service';

export const runtime = 'nodejs';

/** 管理端写限流：30 次/分/管理员（防误操作；复用 agent 限流器，scope='admin'） */
const ADMIN_WRITE_RATE_LIMIT = 30;
const RATE_LIMIT_WINDOW_SECONDS = 60;

type RouteContext = { params: Promise<{ id: string }> };

/**
 * 手动标记某用户邮箱已验证（强制验证的运营兜底）。
 * 场景：验证邮件被收件方拦截 / 域名投诉，用户永远收不到信而无法登录。
 * 非管理员 403；用户不存在 404；已标记视为成功（幂等）。
 */
export async function POST(_request: Request, context: RouteContext) {
  const userId = await getUserIdAuthoritative();
  if (!userId) {
    return apiError(401, 'unauthorized', 'Unauthorized');
  }
  if (!isAdmin(userId)) {
    return apiError(403, 'forbidden', 'Forbidden');
  }

  const { id } = await context.params;
  if (!id) {
    return apiError(400, 'invalid_request', 'Missing user id');
  }

  const allowed = await checkRateLimit(
    'admin',
    userId,
    ADMIN_WRITE_RATE_LIMIT,
    RATE_LIMIT_WINDOW_SECONDS
  );
  if (!allowed) {
    return apiError(429, 'too_many_requests', 'Too many requests', {
      'Retry-After': String(RATE_LIMIT_WINDOW_SECONDS)
    });
  }

  const updated = await markUserEmailVerified(id);
  if (!updated) {
    return apiError(404, 'not_found', 'User not found');
  }
  return Response.json({ ok: true });
}
