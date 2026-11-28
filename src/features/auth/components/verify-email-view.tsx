import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { AuthShell } from './auth-shell';
import { VerifyEmailResendForm } from './verify-email-resend-form';

interface VerifyEmailViewProps {
  /** Better Auth 验证链接失效时回带的错误码（如 INVALID_TOKEN / TOKEN_EXPIRED）；成功为 null */
  error: string | null;
  /** 已登录时为当前会话邮箱（重发锁定）；未登录为 null */
  email: string | null;
  /** true = 刚发出验证邮件（注册后 / 重发），展示「请查收」态 */
  sent: boolean;
  /** 注册页带回的回跳目标（已 sanitize 为站内相对路径） */
  next: string;
}

/**
 * 邮箱验证落地页（公开）：验证链接点击后落到这里。
 * - `sent`：注册成功（强制验证模式不建会话）或主动重发后，提示查收邮件；
 * - 无 error：验证成功（Better Auth 已消费 token）；
 * - 有 error：链接失效 / 过期，展示重发入口（未登录需输入注册邮箱）。
 *
 * 未登录时「前往登录」携带 `?redirect_url=`，登录后回跳注册前目标。
 */
export function VerifyEmailView({ error, email, sent, next }: VerifyEmailViewProps) {
  const signInHref = `/auth/sign-in?redirect_url=${encodeURIComponent(next)}`;

  if (sent) {
    return (
      <AuthShell>
        <div className='w-full space-y-6'>
          <div className='space-y-2 text-center'>
            <h1 className='text-2xl font-semibold tracking-tight'>验证邮件已发送</h1>
            <p className='text-muted-foreground text-sm'>
              请点击邮件中的链接完成验证（1
              小时内有效，仅可使用一次）。未收到请检查垃圾邮件，或稍后重新发送。
            </p>
          </div>
          <VerifyEmailResendForm email={email} />
          <p className='text-muted-foreground text-center text-xs'>
            若你之前已用该邮箱注册过，请直接{' '}
            <Link href={signInHref} className='font-medium underline underline-offset-4'>
              登录
            </Link>{' '}
            或{' '}
            <Link href='/auth/forgot-password' className='font-medium underline underline-offset-4'>
              重置密码
            </Link>
            。
          </p>
          <Link
            href={signInHref}
            className='text-foreground block text-center text-sm font-medium underline-offset-4 hover:underline'
          >
            返回登录
          </Link>
        </div>
      </AuthShell>
    );
  }

  if (!error) {
    return (
      <AuthShell>
        <div className='w-full space-y-6'>
          <div className='space-y-2 text-center'>
            <h1 className='text-2xl font-semibold tracking-tight'>邮箱已验证</h1>
            <p className='text-muted-foreground text-sm'>
              感谢确认。你的邮箱现在可用于接收密码重置等账号邮件。
            </p>
          </div>
          <Button
            className='w-full'
            render={
              <Link
                href={email ? next : signInHref}
                aria-label={email ? '前往工作台' : '前往登录'}
              />
            }
          >
            {email ? '前往工作台' : '前往登录'}
          </Button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <div className='w-full space-y-6'>
        <div className='space-y-2 text-center'>
          <h1 className='text-2xl font-semibold tracking-tight'>验证链接已失效</h1>
          <p className='text-muted-foreground text-sm'>
            该链接可能已过期或已被使用。{email ? '重新发送一封到你的邮箱' : '输入注册邮箱重新发送'}
            （1 小时内有效，仅可使用一次）。
          </p>
        </div>
        <VerifyEmailResendForm email={email} />
        <Link
          href={signInHref}
          className='text-foreground block text-center text-sm font-medium underline-offset-4 hover:underline'
        >
          返回登录
        </Link>
      </div>
    </AuthShell>
  );
}
