import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader } from '@/components/ui/card';

/** 来源构成骨架：左侧环形 + 右侧两行图例，与 PieGraph 同构 */
export function PieGraphSkeleton() {
  return (
    <Card className='flex h-full flex-col'>
      <CardHeader>
        <Skeleton className='h-6 w-[100px]' />
        <Skeleton className='h-4 w-[180px]' />
      </CardHeader>
      <CardContent className='flex flex-1 items-center justify-center gap-8'>
        <Skeleton className='size-40 shrink-0 rounded-full' />
        <div className='flex flex-col gap-3'>
          <Skeleton className='h-4 w-28' />
          <Skeleton className='h-4 w-28' />
        </div>
      </CardContent>
    </Card>
  );
}
