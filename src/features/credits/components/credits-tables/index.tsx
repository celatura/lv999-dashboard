'use client';

import { useDeferredValue } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { parseAsInteger, useQueryStates } from 'nuqs';
import { Icons } from '@/components/icons';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle
} from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import { DataTable } from '@/components/ui/table/data-table';
import { DataTableToolbar } from '@/components/ui/table/data-table-toolbar';
import { useDataTable } from '@/hooks/use-data-table';
import { columnFilterParsers, getSortingStateParser } from '@/lib/parsers';
import { cn } from '@/lib/utils';
import { ledgerQueryOptions } from '../../api/queries';
import type { LedgerFilters } from '../../api/types';
import { columns } from './columns';

const columnIds = columns.map((column) => column.id).filter(Boolean) as string[];

export function CreditsTable() {
  const [params] = useQueryStates({
    page: parseAsInteger.withDefault(1),
    perPage: parseAsInteger.withDefault(10),
    kind: columnFilterParsers.multiSelect,
    sort: getSortingStateParser(columnIds).withDefault([])
  });

  // nuqs 默认 shallow:true：筛选/翻页走 URL 但不触发 RSC 往返，由 React Query 客户端取数
  const filters: LedgerFilters = {
    page: params.page,
    limit: params.perPage,
    ...(params.kind.length > 0 && { kind: params.kind.join(',') }),
    ...(params.sort.length > 0 && { sort: JSON.stringify(params.sort) })
  };

  // 筛选/排序/翻页时先保留当前行（变暗），等下一份数据就绪再切换，
  // 避免表格连同打开的筛选弹层被骨架屏替换
  const key = JSON.stringify(filters);
  const shownKey = useDeferredValue(key);
  const isStale = key !== shownKey;
  const { data } = useSuspenseQuery(ledgerQueryOptions(JSON.parse(shownKey) as LedgerFilters));
  const pageCount = Math.ceil(data.total / params.perPage);

  const { table } = useDataTable({
    data: data.entries,
    columns,
    pageCount,
    shallow: true,
    debounceMs: 500,
    initialState: {
      sorting: [{ id: 'createdAt', desc: true }]
    }
  });

  // 只有「未筛选」才展示空状态说明；筛选无结果时保留默认的「暂无匹配数据」
  const hasFilters = params.kind.length > 0;

  return (
    <DataTable
      table={table}
      aria-busy={isStale}
      className={cn('transition-opacity', isStale && 'opacity-60 delay-150')}
      emptyState={
        hasFilters ? undefined : (
          <Empty className='py-10'>
            <EmptyHeader>
              <EmptyMedia variant='icon'>
                <Icons.billing />
              </EmptyMedia>
              <EmptyTitle>暂无收支记录</EmptyTitle>
              <EmptyDescription>对话、图片与设计等生成消耗会记录在这里。</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )
      }
    >
      <DataTableToolbar table={table} />
    </DataTable>
  );
}

/** Suspense 回退：客户端导航且缓存为空时展示（服务端已预取时不会出现） */
export function CreditsTableSkeleton() {
  return (
    <div className='flex flex-col gap-4'>
      <Skeleton className='h-9 w-full' />
      <Skeleton className='h-80 w-full' />
    </div>
  );
}
