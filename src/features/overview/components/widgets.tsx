'use client';

import { useId } from 'react';
import { Area, AreaChart, Bar, BarChart } from 'recharts';

import { Icons, type Icon } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { ChartContainer, ChartConfig } from '@/components/ui/chart';
import { cn } from '@/lib/utils';

/**
 * 看板通用展示件：涨跌徽标、图标胶囊、迷你趋势、横向占比条。
 * 全部使用主题令牌（--chart-* / primary / muted），随主题切换。
 */

/** 环比涨跌徽标（value 为百分比整数；0% 显示持平态） */
export function Delta({ value, className }: { value: number; className?: string }) {
  const up = value > 0;
  const flat = value === 0;
  return (
    <Badge
      variant='outline'
      className={cn('gap-1 tabular-nums', !up && !flat && 'text-destructive', className)}
    >
      {flat ? <Icons.minus /> : up ? <Icons.trendingUp /> : <Icons.trendingDown />}
      {flat ? '0%' : `${up ? '+' : ''}${value}%`}
    </Badge>
  );
}

/** 图标胶囊：KPI / tile 标题前的装饰图标（由旁边的文本承担语义） */
export function IconChip({ icon: IconComponent, className }: { icon: Icon; className?: string }) {
  return (
    <span
      aria-hidden='true'
      className={cn(
        'bg-primary/10 text-primary flex size-7 shrink-0 items-center justify-center rounded-lg',
        className
      )}
    >
      <IconComponent className='size-4' />
    </span>
  );
}

const sparkConfig = { v: { label: '数量', color: 'var(--chart-1)' } } satisfies ChartConfig;

/** 迷你趋势：area = 累计曲线，bar = 逐日柱（最后一根高亮，历史淡出） */
export function Sparkline({
  data,
  type = 'area',
  className
}: {
  data: number[];
  type?: 'area' | 'bar';
  className?: string;
}) {
  // useId 保证 SSR 与客户端一致，且多个 sparkline 的渐变 id 不冲突
  const gradientId = `spark-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  // 全零序列不渲染，避免在零轴上描出一条无信息的线（空数组也会被 every 判为 true）
  if (data.every((value) => value === 0)) return null;

  const points = data.map((v, i) => ({ i, v }));

  return (
    <ChartContainer
      config={sparkConfig}
      aria-hidden='true'
      className={cn('aspect-auto h-10 w-full', className)}
    >
      {type === 'bar' ? (
        <BarChart
          data={points.map(({ i, v }) => ({
            i,
            past: i < points.length - 1 ? v : 0,
            now: i === points.length - 1 ? v : 0
          }))}
          margin={{ top: 2, right: 0, bottom: 0, left: 0 }}
        >
          <Bar dataKey='past' stackId='v' fill='var(--color-v)' fillOpacity={0.35} radius={2} />
          <Bar dataKey='now' stackId='v' fill='var(--color-v)' radius={2} />
        </BarChart>
      ) : (
        <AreaChart data={points} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1='0' y1='0' x2='0' y2='1'>
              <stop offset='0%' stopColor='var(--color-v)' stopOpacity={0.35} />
              <stop offset='100%' stopColor='var(--color-v)' stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            dataKey='v'
            type='monotone'
            stroke='var(--color-v)'
            strokeWidth={2}
            fill={`url(#${gradientId})`}
            isAnimationActive={false}
          />
        </AreaChart>
      )}
    </ChartContainer>
  );
}

export interface BarListItem {
  key: string;
  label: string;
  value: number;
  /** 占比（0-100），决定条长 */
  share: number;
  /** CSS 颜色值，如 var(--chart-1) */
  color: string;
}

/** 横向占比条列表：类型分布 / 来源构成等紧凑对比 */
export function BarList({ items }: { items: BarListItem[] }) {
  return (
    <div className='flex flex-col gap-3'>
      {items.map((item) => (
        <div key={item.key}>
          <div className='flex items-center justify-between gap-2 text-sm'>
            <span className='flex min-w-0 items-center gap-2'>
              <span
                aria-hidden='true'
                className='size-2 shrink-0 rounded-full'
                style={{ backgroundColor: item.color }}
              />
              <span className='truncate'>{item.label}</span>
            </span>
            <span className='text-muted-foreground shrink-0 text-xs tabular-nums'>
              {item.value.toLocaleString('zh-CN')} · {item.share}%
            </span>
          </div>
          <div className='bg-muted mt-1.5 h-1.5 overflow-hidden rounded-full'>
            <div
              className='h-full rounded-full transition-[width]'
              style={{ width: `${item.share}%`, backgroundColor: item.color }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
