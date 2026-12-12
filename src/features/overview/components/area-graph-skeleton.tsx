import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

/** hero 骨架：与 AreaGraph 的头部（标题 / 大数字 / 切换）与图表区同构 */
export function AreaGraphSkeleton() {
  return (
    <Card className='h-full'>
      <CardContent className='flex h-full flex-col gap-4'>
        <div className='flex items-start justify-between gap-3'>
          <div className='flex flex-col gap-2'>
            <Skeleton className='h-5 w-24' />
            <Skeleton className='h-8 w-32' />
            <Skeleton className='h-3 w-44' />
          </div>
          <Skeleton className='h-7 w-24 rounded-lg' />
        </div>
        <Skeleton className='min-h-48 w-full flex-1 rounded-lg' />
      </CardContent>
    </Card>
  );
}
