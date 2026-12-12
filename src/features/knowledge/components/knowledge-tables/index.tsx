'use client';

import { useDeferredValue } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { parseAsInteger, useQueryStates } from 'nuqs';
import { Icons } from '@/components/icons';
import {
  Empty,
  EmptyContent,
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
import { AddDocumentButton } from '../add-document-button';
import { knowledgeDocumentsQueryOptions } from '../../api/queries';
import type { KnowledgeDocumentFilters } from '../../api/types';
import { columns } from './columns';

const columnIds = columns.map((column) => column.id).filter(Boolean) as string[];

export function KnowledgeTable() {
  const [params] = useQueryStates({
    page: parseAsInteger.withDefault(1),
    perPage: parseAsInteger.withDefault(10),
    title: columnFilterParsers.text,
    status: columnFilterParsers.multiSelect,
    source: columnFilterParsers.multiSelect,
    sort: getSortingStateParser(columnIds).withDefault([])
  });

  // nuqs 默认 shallow:true：筛选/翻页走 URL 但不触发 RSC 往返，由 React Query 客户端取数
  const filters: KnowledgeDocumentFilters = {
    page: params.page,
    limit: params.perPage,
    ...(params.title && { search: params.title }),
    ...(params.status.length > 0 && { status: params.status.join(',') }),
    ...(params.source.length > 0 && { source: params.source.join(',') }),
    ...(params.sort.length > 0 && { sort: JSON.stringify(params.sort) })
  };

  // 筛选/排序/翻页时先保留当前行（变暗），等下一份数据就绪再切换，
  // 避免表格连同打开的筛选弹层、输入焦点被骨架屏替换
  const key = JSON.stringify(filters);
  const shownKey = useDeferredValue(key);
  const isStale = key !== shownKey;
  const { data } = useSuspenseQuery(
    knowledgeDocumentsQueryOptions(JSON.parse(shownKey) as KnowledgeDocumentFilters)
  );
  const pageCount = Math.ceil(data.total / params.perPage);

  const { table } = useDataTable({
    data: data.documents,
    columns,
    pageCount,
    shallow: true,
    debounceMs: 500,
    initialState: {
      columnPinning: { start: [], end: ['actions'] },
      sorting: [{ id: 'createdAt', desc: true }]
    }
  });

  // 只有「什么都没筛」才引导创建；筛选无结果时保留默认的「暂无匹配数据」
  const hasFilters = Boolean(params.title) || params.status.length > 0 || params.source.length > 0;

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
                <Icons.book />
              </EmptyMedia>
              <EmptyTitle>知识库还是空的</EmptyTitle>
              <EmptyDescription>
                新增文档后，Agent 会按语义检索并在回答中标注来源。
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <AddDocumentButton />
            </EmptyContent>
          </Empty>
        )
      }
    >
      <DataTableToolbar table={table} />
    </DataTable>
  );
}

/** Suspense 回退：客户端导航且缓存为空时展示（服务端已预取时不会出现） */
export function KnowledgeTableSkeleton() {
  return (
    <div className='flex flex-col gap-4'>
      <Skeleton className='h-9 w-full' />
      <Skeleton className='h-80 w-full' />
    </div>
  );
}
