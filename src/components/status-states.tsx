'use client';

import Link from 'next/link';
import { GoBackButton } from '@/components/go-back-button';
import { Icons } from '@/components/icons';
import { StatusPage } from '@/components/status-page';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// 各类全页状态的文案与操作，路由文件（not-found / error）与权限兜底共用

const dashboardLink = (
  <Link href='/dashboard/overview' className={cn(buttonVariants())}>
    返回仪表盘
  </Link>
);

export function NotFoundState({
  title = '页面不存在',
  description = '你访问的页面不存在或已被移动。请检查地址，或返回仪表盘继续操作。',
  className
}: {
  title?: string;
  description?: string;
  className?: string;
}) {
  return (
    <StatusPage
      className={className}
      code='404'
      title={title}
      description={description}
      actions={
        <>
          <GoBackButton />
          {dashboardLink}
        </>
      }
    />
  );
}

export function ErrorState({
  digest,
  onRetry,
  retrying = false,
  className
}: {
  /** Next 服务端错误摘要：与服务端日志对应，可安全展示 */
  digest?: string;
  onRetry?: () => void;
  retrying?: boolean;
  className?: string;
}) {
  return (
    <StatusPage
      className={className}
      code='500'
      title='出了点问题'
      description='页面加载时发生意外错误，请重试；若问题持续出现，请联系管理员。'
      actions={
        <>
          {onRetry && (
            <Button onClick={onRetry} disabled={retrying}>
              {retrying && <Icons.spinner className='animate-spin' />}
              {retrying ? '重试中…' : '重试'}
            </Button>
          )}
          <Link href='/dashboard/overview' className={cn(buttonVariants({ variant: 'outline' }))}>
            返回仪表盘
          </Link>
        </>
      }
      footer={
        digest && (
          <p className='text-muted-foreground text-xs'>
            错误 ID：<span className='font-mono'>{digest}</span>
          </p>
        )
      }
    />
  );
}

export function ForbiddenState({ className }: { className?: string }) {
  return (
    <StatusPage
      className={className}
      code='403'
      title='没有访问权限'
      description='你无权查看此页面，如需访问请联系管理员开通。'
      actions={
        <>
          <GoBackButton />
          {dashboardLink}
        </>
      }
    />
  );
}
