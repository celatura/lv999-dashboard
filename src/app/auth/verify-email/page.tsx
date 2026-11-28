import type { Metadata } from 'next';
import { VerifyEmailView } from '@/features/auth/components/verify-email-view';
import { sanitizeRedirectTarget } from '@/features/auth/lib/redirect-target';
import { verifySession } from '@/lib/auth-session';

export const metadata: Metadata = {
  title: '身份认证 | 邮箱验证',
  description: '验证你的 LV999 邮箱地址。'
};

interface PageProps {
  searchParams: Promise<{
    error?: string | string[];
    sent?: string | string[];
    next?: string | string[];
  }>;
}

/**
 * 邮箱验证落地页（公开，无需登录）。
 *
 * 三种状态共用本页：
 * - `?sent=1`：注册成功（强制验证模式不建会话）或主动重发后展示「请查收」；
 * - 无参数：Better Auth 验证成功（token 已消费）；
 * - `?error=INVALID_TOKEN|TOKEN_EXPIRED`：链接失效 / 过期，展示重发入口。
 *
 * `next` 为注册页带回的回跳目标（已 sanitize 为站内相对路径），验证成功后
 * 经登录页 `?redirect_url=` 继续传递。已登录用户会把当前邮箱注入重发表单。
 */
export default async function Page({ searchParams }: PageProps) {
  const params = await searchParams;
  const rawError = params.error;
  const error = typeof rawError === 'string' ? rawError : (rawError?.[0] ?? null);
  const rawSent = params.sent;
  const sent = (typeof rawSent === 'string' ? rawSent : rawSent?.[0]) === '1';
  const rawNext = params.next;
  const next = sanitizeRedirectTarget(
    typeof rawNext === 'string' ? rawNext : (rawNext?.[0] ?? null)
  );
  const session = await verifySession();
  return (
    <VerifyEmailView error={error} email={session?.user.email ?? null} sent={sent} next={next} />
  );
}
