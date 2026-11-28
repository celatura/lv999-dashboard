'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { sendVerificationEmail } from '@/lib/auth-client';

const emailSchema = z.email();

interface VerifyEmailResendFormProps {
  /** 已登录时传入当前会话邮箱：锁定输入（端点要求与会话邮箱一致，否则 EMAIL_MISMATCH） */
  email?: string | null;
}

/**
 * 重发验证邮件（Better Auth `sendVerificationEmail`）。
 *
 * 防枚举由端点保证：未登录时对「不存在 / 已验证」的邮箱返回一致的通用结果（含恒定时间下限），
 * 故这里统一提示「若该邮箱已注册且未验证」。端点内置 60s/3 限流，前端再叠一层 60s 冷却。
 */
export function VerifyEmailResendForm({ email }: VerifyEmailResendFormProps) {
  const locked = Boolean(email);
  const [value, setValue] = useState(email ?? '');
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((left) => left - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function submit() {
    const target = value.trim();
    if (!emailSchema.safeParse(target).success) {
      toast.error('邮箱格式不正确');
      return;
    }
    setSending(true);
    const { error } = await sendVerificationEmail({
      email: target,
      // 点击邮件链接验证成功后回落本页（公开页，未登录也能看到结果）
      callbackURL: `${window.location.origin}/auth/verify-email`
    });
    setSending(false);
    if (error) {
      toast.error(error.message || '发送失败，请稍后重试');
      return;
    }
    toast.success('若该邮箱已注册且未验证，验证邮件已发送，请查收');
    setCooldown(60);
  }

  return (
    <form
      className='w-full space-y-3'
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void submit();
      }}
    >
      {!locked && (
        <Input
          type='email'
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder='you@example.com'
          autoComplete='email'
          aria-label='注册邮箱'
          required
        />
      )}
      <Button type='submit' className='w-full' disabled={sending || cooldown > 0}>
        {cooldown > 0
          ? `${cooldown}s 后可重新发送`
          : locked
            ? `发送验证邮件到 ${email}`
            : '发送验证邮件'}
      </Button>
    </form>
  );
}
