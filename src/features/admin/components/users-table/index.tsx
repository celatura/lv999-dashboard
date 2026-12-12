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
import { DataTable } from '@/components/ui/table/data-table';
import { DataTableToolbar } from '@/components/ui/table/data-table-toolbar';
import { Skeleton } from '@/components/ui/skeleton';
import { useDataTable } from '@/hooks/use-data-table';
import { columnFilterParsers, getSortingStateParser } from '@/lib/parsers';
import { cn } from '@/lib/utils';
import { adminUsersQueryOptions } from '../../api/queries';
import type { AdminUserFilters } from '../../api/types';
import { columns } from './columns';

const columnIds = columns.map((column) => column.id).filter(Boolean) as string[];

export function UsersTable() {
  const [params] = useQueryStates({
    page: parseAsInteger.withDefault(1),
    perPage: parseAsInteger.withDefault(10),
    query: columnFilterParsers.text,
    sort: getSortingStateParser(columnIds).withDefault([])
  });

  // nuqs 默认 shallow:true：搜索/翻页走 URL 但不触发 RSC 往返，由 React Query 客户端取数
  const filters: AdminUserFilters = {
    page: params.page,
    limit: params.perPage,
    ...(params.query && { query: params.query }),
    ...(params.sort.length > 0 && { sort: JSON.stringify(params.sort) })
  };

  // 搜索/排序/翻页时先保留当前行（变暗），等下一份数据就绪再切换，
  // 避免表格连同输入焦点被骨架屏替换
  const key = JSON.stringify(filters);
  const shownKey = useDeferredValue(key);
  const isStale = key !== shownKey;
  const { data } = useSuspenseQuery(
    adminUsersQueryOptions(JSON.parse(shownKey) as AdminUserFilters)
  );
  const pageCount = Math.ceil(data.total / params.perPage);

  const { table } = useDataTable({
    data: data.users,
    columns,
    pageCount,
    shallow: true,
    debounceMs: 500,
    initialState: {
      columnPinning: { start: [], end: ['actions'] },
      // 与服务端默认排序（createdAt 倒序）一致，表头显示降序指示
      sorting: [{ id: 'createdAt', desc: true }]
    }
  });

  // 只有「未搜索」才展示空状态说明；搜索无结果时保留默认的「暂无匹配数据」
  const hasFilters = Boolean(params.query);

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
                <Icons.teams />
              </EmptyMedia>
              <EmptyTitle>还没有用户</EmptyTitle>
              <EmptyDescription>用户注册后会出现在这里。</EmptyDescription>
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
export function UsersTableSkeleton() {
  return (
    <div className='flex flex-col gap-4'>
      <Skeleton className='h-9 w-full' />
      <Skeleton className='h-80 w-full' />
    </div>
  );
}
