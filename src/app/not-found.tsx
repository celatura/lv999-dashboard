import { NotFoundState } from '@/components/status-states';

// 应用外壳之外的未匹配地址；/dashboard/* 的未知地址在外壳内渲染（见 dashboard/[...rest]）
export default function NotFound() {
  return (
    <main className='flex min-h-dvh items-center justify-center p-6'>
      <NotFoundState />
    </main>
  );
}
