'use client';

import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';

/** 返回浏览器上一页：用于从失效链接进入的状态页 */
export function GoBackButton({ variant = 'outline' }: { variant?: 'outline' | 'ghost' }) {
  return (
    <Button variant={variant} onClick={() => window.history.back()}>
      <Icons.chevronLeft />
      返回上一页
    </Button>
  );
}
