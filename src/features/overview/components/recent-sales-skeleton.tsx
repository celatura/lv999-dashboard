import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader } from '@/components/ui/card';

/** 最近创作骨架：单行密度，与 RecentCreations 的 8 条列表同构 */
export function RecentSalesSkeleton() {
  return (
    <Card className='h-full'>
      <CardHeader>
        <Skeleton className='h-6 w-[140px]' />
        <Skeleton className='h-4 w-[180px]' />
      </CardHeader>
      <CardContent>
        <div className='space-y-2'>
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className='flex items-center gap-3 py-1.5'>
              <Skeleton className='size-8 shrink-0 rounded-full' />
              <Skeleton className='h-4 flex-1' />
              <Skeleton className='h-4 w-14 shrink-0' />
              <Skeleton className='h-3 w-12 shrink-0' />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
