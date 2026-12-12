import { parseAsArrayOf, parseAsString, createParser } from 'nuqs/server';
import { z } from 'zod';

import type { DataTableColumnMeta, ExtendedColumnSort, FilterVariant } from '@/types/data-table';

const FILTER_ARRAY_SEPARATOR = ',';

/** 多值筛选 variant：这些列在 URL 上以逗号分隔数组保存 */
const MULTI_VALUE_FILTER_VARIANTS = new Set<FilterVariant>([
  'select',
  'multiSelect',
  'range',
  'dateRange'
]);

/**
 * 单值 / 多值列的筛选 parser。
 * 列表页（读 URL）与 useDataTable（写 URL）必须共用同一来源：nuqs 会在同一 key
 * 的多个 hook 间共享解析结果，两处 parser 类型不一致时，列表页会拿到表格内部
 * 解析后的值（如数组被当成字符串拼进查询参数）。
 */
export const columnFilterParsers = {
  text: parseAsString,
  multiSelect: parseAsArrayOf(parseAsString, FILTER_ARRAY_SEPARATOR).withDefault([])
} as const;

export function getIsMultiValueFilter(
  meta: Pick<DataTableColumnMeta, 'variant' | 'options'> | undefined
) {
  return (
    meta?.options != null ||
    (meta?.variant != null && MULTI_VALUE_FILTER_VARIANTS.has(meta.variant))
  );
}

/** 按列 meta 选择筛选 parser，供 useDataTable 内部推导 */
export function getColumnFilterParser(
  meta: Pick<DataTableColumnMeta, 'variant' | 'options'> | undefined
) {
  return getIsMultiValueFilter(meta) ? columnFilterParsers.multiSelect : columnFilterParsers.text;
}

const sortingItemSchema = z.object({
  id: z.string(),
  desc: z.boolean()
});

export const getSortingStateParser = <TData>(columnIds?: string[] | Set<string>) => {
  const validKeys = columnIds ? (columnIds instanceof Set ? columnIds : new Set(columnIds)) : null;

  return createParser({
    parse: (value) => {
      try {
        const parsed = JSON.parse(value);
        const result = z.array(sortingItemSchema).safeParse(parsed);

        if (!result.success) return null;

        if (validKeys && result.data.some((item) => !validKeys.has(item.id))) {
          return null;
        }

        return result.data as ExtendedColumnSort<TData>[];
      } catch {
        return null;
      }
    },
    serialize: (value) => JSON.stringify(value),
    eq: (a, b) =>
      a.length === b.length &&
      a.every((item, index) => item.id === b[index]?.id && item.desc === b[index]?.desc)
  });
};
