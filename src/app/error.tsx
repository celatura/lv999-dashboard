'use client';

import { ErrorState } from '@/components/status-states';
import { useEffect } from 'react';

// dashboard 之外的错误（落地页、认证页）；root layout 自身的错误由 global-error.tsx 兜底
export default function RootError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className='flex min-h-dvh items-center justify-center p-6'>
      <ErrorState digest={error.digest} onRetry={reset} />
    </main>
  );
}
