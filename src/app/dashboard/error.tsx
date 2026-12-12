'use client';

import PageContainer from '@/components/layout/page-container';
import { ErrorState } from '@/components/status-states';
import { useRouter } from 'next/navigation';
import { useEffect, useTransition } from 'react';

// 捕获 dashboard 内页面的渲染错误，保留侧边栏与头部
export default function DashboardError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    console.error(error);
  }, [error]);

  // 先重新拉取服务端组件，再重置错误边界
  const retry = () => {
    startTransition(() => {
      router.refresh();
      reset();
    });
  };

  return (
    <PageContainer>
      <ErrorState className='py-16' digest={error.digest} onRetry={retry} retrying={isPending} />
    </PageContainer>
  );
}
