'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import * as z from 'zod';
import { FieldGroup } from '@/components/ui/field';
import { LoadingButton } from '@/components/ui/loading-button';
import { apiClient } from '@/lib/api-client';
import { signUp } from '@/lib/auth-client';
import { useAppForm } from '@/lib/form';

const signUpSchema = z.object({
  name: z.string().trim().min(1, '请输入你的名字').max(50, '名字过长'),
  email: z.string().trim().min(1, '请输入邮箱').pipe(z.email('邮箱格式不正确')),
  password: z.string().min(12, '密码至少 12 位').max(256, '密码过长')
});

interface SignUpFormProps {
  /** 注册成功后的回跳目标（已由服务端 sanitize 为站内相对路径） */
  redirectUrl: string;
}

/**
 * 邮箱 + 名字 + 密码注册（Better Auth signUp.email，恒定强制邮箱验证）。
 *
 * 1. 提交前调 `/api/register/check` 查重（GitHub 式）：已注册 → 邮箱字段下直接提示
 *    「登录 / 重置密码」，不提交；未注册 → 继续。
 * 2. signUp.email 注册（不建立会话），跳 `/auth/verify-email?sent=1` 提示查收验证邮件。
 *
 * 查重失败（网络 / 限流）不阻塞注册：服务端对已注册邮箱返回 200 合成响应（防枚举），
 * 最坏情况落到「已发送」页，仍有重发 / 登录 / 重置密码入口。
 */
export function SignUpForm({ redirectUrl }: SignUpFormProps) {
  const router = useRouter();
  // 存「已注册」的邮箱（小写）：用户修改邮箱后提示自动消失
  const [emailTaken, setEmailTaken] = useState<string | null>(null);

  const form = useAppForm({
    defaultValues: { name: '', email: '', password: '' },
    validators: { onSubmit: signUpSchema },
    onSubmit: async ({ value }) => {
      const normalizedEmail = value.email.trim().toLowerCase();
      setEmailTaken(null);
      try {
        const { exists } = await apiClient<{ exists: boolean }>('/register/check', {
          method: 'POST',
          body: JSON.stringify({ email: normalizedEmail })
        });
        if (exists) {
          setEmailTaken(normalizedEmail);
          return;
        }
      } catch {
        // 查重失败（网络 / 限流）：不阻塞注册，服务端合成响应会落到「已发送」页
      }

      // 验证邮件的回落页：携带注册页的 redirect_url，验证完成 → 登录 → 回跳原目标
      const callbackURL = new URL('/auth/verify-email', window.location.origin);
      callbackURL.searchParams.set('next', redirectUrl);
      const { error } = await signUp.email({
        name: value.name.trim(),
        email: value.email,
        password: value.password,
        callbackURL: callbackURL.href
      });
      if (error) {
        // 竞态下已存在邮箱返回 200 合成响应（无 error）；其余错误原样展示服务端消息
        toast.error(error.message || '注册失败，请稍后重试');
        return;
      }
      router.push(`/auth/verify-email?sent=1&next=${encodeURIComponent(redirectUrl)}`);
    }
  });

  return (
    <div className='w-full space-y-6'>
      <div className='space-y-2 text-center'>
        <h1 className='text-2xl font-semibold tracking-tight'>创建账号</h1>
        <p className='text-muted-foreground text-sm'>注册后即可使用 LV999 的全部创作能力</p>
      </div>

      <form
        className='space-y-4'
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          void form.handleSubmit();
        }}
      >
        <FieldGroup>
          <form.AppField
            name='name'
            children={(field) => (
              <field.TextField label='名字' required placeholder='你的名字' autoComplete='name' />
            )}
          />
          <form.AppField
            name='email'
            children={(field) => (
              <field.TextField
                label='邮箱'
                type='email'
                required
                placeholder='you@example.com'
                autoComplete='email'
              />
            )}
          />
          <form.Subscribe selector={(state) => state.values.email}>
            {(email) =>
              emailTaken && email.trim().toLowerCase() === emailTaken ? (
                <p className='text-destructive text-sm'>
                  该邮箱已关联一个账号。请{' '}
                  <Link href='/auth/sign-in' className='font-medium underline underline-offset-4'>
                    登录
                  </Link>{' '}
                  或{' '}
                  <Link
                    href='/auth/forgot-password'
                    className='font-medium underline underline-offset-4'
                  >
                    重置密码
                  </Link>
                  。
                </p>
              ) : null
            }
          </form.Subscribe>
          <form.AppField
            name='password'
            children={(field) => (
              <field.TextField
                label='密码'
                type='password'
                required
                description='至少 12 位'
                placeholder='••••••••••••'
                autoComplete='new-password'
              />
            )}
          />
        </FieldGroup>

        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <LoadingButton type='submit' className='w-full' loading={isSubmitting}>
              注册
            </LoadingButton>
          )}
        </form.Subscribe>
      </form>

      <p className='text-muted-foreground text-center text-sm'>
        已有账号？{' '}
        <Link
          href='/auth/sign-in'
          className='text-foreground font-medium underline-offset-4 hover:underline'
        >
          登录
        </Link>
      </p>
    </div>
  );
}
