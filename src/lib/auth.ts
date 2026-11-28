import 'server-only';
import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { after } from 'next/server';
import { getDb } from '@/lib/db';
import * as authSchema from '@/lib/db/auth-schema';
import {
  existingUserSignUpEmail,
  resetPasswordEmail,
  verificationEmail
} from '@/lib/email/templates';
import { sendMail } from '@/lib/mailer';

/**
 * Better Auth 服务端配置（自托管）。
 *
 * - **database**：复用现有阿里云 RDS（Drizzle + postgres.js），provider `pg`；auth 五表
 *   （user/session/account/verification/rate_limit）由 `npx auth generate` 产出 `db/auth-schema.ts` 并迁移。
 * - **emailAndPassword**：邮箱 + 密码（min 12）；密码重置走 SMTP（`lib/mailer`），
 *   重置后吊销全部旧会话（revokeSessionsOnPasswordReset）。
 * - **emailVerification**：恒定强制——注册不建会话，未验证无法登录（403），注册接口返回
 *   合成响应（OWASP 防枚举）；重复注册由 `onExistingUserSignUp` 邮件提醒既有用户。
 *   验证链接 1h 有效，验证成功自动登录。
 * - **session**：DB 存储 + cookie 缓存（compact，60s）；7 天过期、24h 刷新。
 * - **rateLimit**：storage=database（serverless 安全，非 memory）；登录/注册端点自定义更严窗口。
 * - **advanced**：Secure cookie 按 BETTER_AUTH_URL scheme 判定；反代下配 ipAddress 解析真实 IP 供限流分桶；backgroundTasks 用 Next `after` 兜底（Vercel/ECS 皆可），
 *   保证重置邮件后台发送不阻塞响应。
 *
 * `secret` / `baseURL` 走 env（`BETTER_AUTH_SECRET` / `BETTER_AUTH_URL`），不写进 config。
 * 会话读取统一经 `lib/auth-session.ts`（DAL）；认证写操作（登录/注册/登出/重置）由
 * 客户端 `lib/auth-client.ts` 经 `/api/auth/[...all]` 路由完成，故此处不启用 `nextCookies()`
 * （DAL 只读 `getSession`，在 RSC 中写 cookie 会抛错）。
 */

const isProduction = process.env.NODE_ENV === 'production';

/**
 * 邮件内链接的站点根地址（去尾斜杠）。
 * 本地开发回退 localhost；生产必须配 BETTER_AUTH_URL，缺失时提醒邮件直接跳过（不发坏链接）。
 */
const appUrl = (() => {
  const configured = [process.env.BETTER_AUTH_URL, process.env.NEXT_PUBLIC_APP_URL]
    .map((value) => value?.trim().replace(/\/+$/, '') ?? '')
    .find((value) => value.length > 0);
  if (configured) return configured;
  return isProduction ? '' : 'http://localhost:3000';
})();

/** CSRF 白名单：baseURL 的 origin 自动受信，这里补充应用域；本地开发域仅非生产放行（去重、去空） */
const trustedOrigins = Array.from(
  new Set(
    [
      process.env.NEXT_PUBLIC_APP_URL,
      process.env.BETTER_AUTH_URL,
      ...(isProduction ? [] : ['http://localhost:3000'])
    ]
      .map((value) => value?.trim())
      .filter((value): value is string => Boolean(value))
  )
);

export const auth = betterAuth({
  // 惰性建库：避免在模块加载期调用 getDb()（其无 DATABASE_URL 会抛），把连接串校验与
  // adapter 解析推迟到 betterAuth 真正解析 database 工厂时；drizzleAdapter 本身即 (options) => adapter。
  database: (options: BetterAuthOptions) =>
    drizzleAdapter(getDb(), { provider: 'pg', schema: authSchema })(options),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 12,
    maxPasswordLength: 256,
    // 恒定强制邮箱验证：未验证用户无法登录（邮箱是唯一账号凭据）。
    // 若库中存在早期未验证账号，上线前需手动 SQL 标记为已验证（本项目当前无此类账号）。
    // 防枚举（官方模型）：对已注册邮箱返回 200 合成响应；既有用户由下方
    // `onExistingUserSignUp` 邮件告知（登录 / 重置密码出口见邮件正文）。
    requireEmailVerification: true,
    // 官方推荐：重复注册时提醒既有用户（合成响应下前端无法提示，邮件是唯一告知渠道）
    onExistingUserSignUp: async ({ user }) => {
      // 生产缺站点根地址时不发（避免邮件里出现不可点的相对链接）
      if (!appUrl) {
        console.warn('[auth] BETTER_AUTH_URL missing; skipped existing-user sign-up notice');
        return;
      }
      await sendMail({
        to: user.email,
        ...existingUserSignUpEmail({
          email: user.email,
          signInUrl: `${appUrl}/auth/sign-in`,
          emailVerified: user.emailVerified
        })
      });
    },
    // 重置令牌 1h 有效、单次使用；重置成功后吊销该用户全部会话
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      // 保持 await：Better Auth 经 runInBackgroundOrAwait 把整个 promise 交给 `advanced.backgroundTasks`
      // 的 `after` 托管，响应不被阻塞、无线程时序泄露；await 反而保证 after 等到邮件真正投递
      //（serverless 冻结场景不丢信）。官方"不要 await"针对的是无 backgroundTasks 的实现。
      await sendMail({ to: user.email, ...resetPasswordEmail({ url }) });
    }
  },
  emailVerification: {
    // `sendOnSignUp` 必须显式开启：Better Auth 仅在 sendOnSignUp ?? requireEmailVerification 时发信。
    // `sendOnSignIn`：强制模式下未验证用户每次尝试登录会补发验证邮件（官方行为，仅强制模式生效）。
    // `autoSignInAfterVerification`：验证成功即建立会话，点邮件链接直接进入登录态（官方选项），
    //   注册验证与登录补发的邮件都因此闭环（后者会直接落到登录目标页）。
    // 注册时的 `callbackURL`（客户端传入）决定验证链接的回落页，当前指向 `/auth/verify-email`。
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60,
    sendVerificationEmail: async ({ user, url }) => {
      await sendMail({ to: user.email, ...verificationEmail({ name: user.name, url }) });
    }
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 天
    updateAge: 60 * 60 * 24, // 每 24h 刷新
    cookieCache: {
      enabled: true,
      maxAge: 60, // 会话缓存 60s：兼顾性能，并把「删用户 / 吊销后旧 cookie 仍被判有效」的窗口压到 ≤60s
      strategy: 'compact'
    }
  },
  rateLimit: {
    enabled: true,
    // database 存储：跨实例持久、重启不丢失（serverless 禁用 memory）
    storage: 'database',
    window: 60,
    max: 100,
    customRules: {
      // 登录/注册端点更严（key 为剥离 basePath 后的路径）。
      // `/request-password-reset` 与 `/send-verification-email` 无需自加：Better Auth 内置
      // 60s/3 的端点规则（见 rate-limiter getDefaultSpecialRules），与注册窗口同量级。
      '/sign-in/email': { window: 60, max: 5 },
      '/sign-up/email': { window: 60, max: 3 }
    }
  },
  trustedOrigins,
  advanced: {
    // Secure cookie 以 BETTER_AUTH_URL 的 scheme 为准（https→true），比只看 NODE_ENV 更稳：
    // 生产若暂以 http/IP 直连访问，也不会发出浏览器收不回的 Secure cookie 把人锁在登录页；
    // BETTER_AUTH_URL 未设时回退 isProduction。
    useSecureCookies: process.env.BETTER_AUTH_URL?.startsWith('https://') ?? isProduction,
    defaultCookieAttributes: {
      sameSite: 'lax',
      httpOnly: true
    },
    // 反代（ECS + Nginx / Vercel）下解析真实客户端 IP：供限流分桶与会话审计。
    // x-real-ip 为单值（Nginx `X-Real-IP $remote_addr`）最稳；多跳 XFF 需再配 trustedProxies。
    ipAddress: {
      ipAddressHeaders: ['x-forwarded-for', 'x-real-ip'],
      ipv6Subnet: 64
      // 部署按实际代理网段放开：trustedProxies: ['<如 127.0.0.1、10.0.0.0/8>']
    },
    backgroundTasks: {
      // Next.js `after`：请求响应后再跑后台任务（发邮件等），Vercel/ECS 均支持。
      // 不在请求作用域内（如构建期）调用会抛错，兜底为 fire-and-forget。
      handler: (promise) => {
        try {
          after(async () => {
            await promise;
          });
        } catch {
          // 非请求作用域（如构建期）after 抛错：兜底后台执行并挂 rejection handler，避免未捕获拒绝拖垮进程
          promise.catch((error) => console.warn('[auth] background task failed:', error));
        }
      }
    }
  }
});

/** 服务端会话类型（DAL / 路由复用） */
export type Session = typeof auth.$Infer.Session;
