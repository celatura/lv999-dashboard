'use client';

import { useState } from 'react';
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts';

import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent
} from '@/components/ui/chart';
import { cn } from '@/lib/utils';
import type { DailyAssetCount } from '../api/types';
import { Delta, IconChip } from './widgets';

/**
 * 看板 hero（@area_stats 槽）：近 30 天创作趋势。
 * 7 天 / 30 天切换在客户端对同一份 30 天数据切片，不额外请求；
 * 30 天窗口额外展示与上一个 30 天的环比（prev30dCount 由服务端统计）。
 */

const chartConfig = {
  generated: {
    label: 'AI 生成',
    color: 'var(--chart-1)'
  },
  imported: {
    label: '用户上传',
    color: 'var(--chart-2)'
  }
} satisfies ChartConfig;

const RANGE_OPTIONS = [
  { value: '7d', label: '7 天', days: 7 },
  { value: '30d', label: '30 天', days: 30 }
] as const;

type RangeValue = (typeof RANGE_OPTIONS)[number]['value'];

/** YYYY-MM-DD → M/D（X 轴刻度紧凑展示） */
function formatDayLabel(date: string): string {
  const [, month, day] = date.split('-');
  return `${Number(month)}/${Number(day)}`;
}

export function AreaGraph({
  dailyTrend,
  prev30dCount
}: {
  dailyTrend: DailyAssetCount[];
  prev30dCount: number;
}) {
  const [range, setRange] = useState<RangeValue>('30d');
  const days = range === '7d' ? 7 : 30;
  const windowData = dailyTrend.slice(-days);

  const generated = windowData.reduce((sum, item) => sum + item.generated, 0);
  const imported = windowData.reduce((sum, item) => sum + item.imported, 0);
  const total = generated + imported;
  // 全零序列不渲染：否则堆叠面积会在零轴上描出一条无信息的横线
  const hasGenerated = windowData.some((item) => item.generated > 0);
  const hasImported = windowData.some((item) => item.imported > 0);
  const delta =
    range === '30d' && prev30dCount > 0
      ? Math.round(((total - prev30dCount) / prev30dCount) * 100)
      : null;
  // 30 天窗口有新增但上一个 30 天为 0：显示「新开始」，与 KPI 卡同语义
  const isNewStart = range === '30d' && prev30dCount === 0 && total > 0;
  const isEmpty = total === 0;

  const chartData = windowData.map((item) => ({
    day: item.date,
    label: formatDayLabel(item.date),
    generated: item.generated,
    imported: item.imported
  }));

  return (
    <Card className='from-chart-1/15 via-chart-1/5 to-card h-full bg-linear-to-br'>
      <CardContent className='flex h-full flex-col gap-4'>
        <div className='flex flex-wrap items-start justify-between gap-x-3 gap-y-2'>
          <div className='flex min-w-0 flex-col gap-1.5'>
            <div className='text-muted-foreground flex items-center gap-2 text-sm'>
              <IconChip icon={Icons.sparkles} />
              创作趋势
            </div>
            <div className='flex flex-wrap items-baseline gap-x-2 gap-y-1'>
              <span className='text-3xl font-semibold tracking-tight tabular-nums'>
                {total.toLocaleString('zh-CN')}
              </span>
              <span className='text-muted-foreground text-xs'>近 {days} 天新增资产</span>
              {delta !== null && <Delta value={delta} />}
              {isNewStart && (
                <Badge variant='outline'>
                  <Icons.sparkles />
                  新开始
                </Badge>
              )}
            </div>
            <p className='text-muted-foreground text-xs tabular-nums'>
              AI 生成 {generated.toLocaleString('zh-CN')} · 用户上传{' '}
              {imported.toLocaleString('zh-CN')}
            </p>
          </div>
          {/* 分段切换：同一份 30 天数据前端切片，避免额外请求 */}
          <div
            role='group'
            aria-label='时间范围'
            className='bg-muted flex shrink-0 items-center gap-0.5 rounded-lg p-0.5'
          >
            {RANGE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type='button'
                aria-pressed={range === option.value}
                onClick={() => setRange(option.value)}
                className={cn(
                  'rounded-md px-2 py-1 text-xs font-medium transition-colors',
                  range === option.value
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className='min-h-0 flex-1'>
          {isEmpty ? (
            <div className='text-muted-foreground flex h-full min-h-48 items-center justify-center px-6 text-center text-sm'>
              近 {days} 天还没有新增资产，去 Agent 或设计画布产出第一个作品吧。
            </div>
          ) : (
            <ChartContainer config={chartConfig} className='aspect-auto h-full min-h-48 w-full'>
              <AreaChart accessibilityLayer data={chartData}>
                <CartesianGrid vertical={false} strokeDasharray='3 3' />
                <XAxis
                  dataKey='label'
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  interval='preserveStartEnd'
                  minTickGap={24}
                />
                {/* 计数轴：整数刻度 + 无轴线，给出零基线与量级参照 */}
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={28}
                  tickMargin={8}
                  allowDecimals={false}
                />
                <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
                {/* monotone：计数数据不允许样条过冲穿零 */}
                {hasImported && (
                  <Area
                    dataKey='imported'
                    type='monotone'
                    fill='var(--color-imported)'
                    fillOpacity={0.1}
                    stroke='var(--color-imported)'
                    stackId='a'
                    strokeWidth={1.5}
                  />
                )}
                {hasGenerated && (
                  <Area
                    dataKey='generated'
                    type='monotone'
                    fill='var(--color-generated)'
                    fillOpacity={0.1}
                    stroke='var(--color-generated)'
                    stackId='a'
                    strokeWidth={1.5}
                  />
                )}
              </AreaChart>
            </ChartContainer>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
