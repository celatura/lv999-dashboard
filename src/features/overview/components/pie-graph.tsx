'use client';

import { Pie, PieChart } from 'recharts';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent
} from '@/components/ui/chart';
import type { DailyAssetCount } from '../api/types';

/**
 * 创作来源构成（@pie_stats 槽）：近 30 天新增资产里 AI 生成 vs 用户上传。
 * 中心显示 AI 生成占比，右侧图例给出两段绝对值。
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

export function PieGraph({ dailyTrend }: { dailyTrend: DailyAssetCount[] }) {
  const generated = dailyTrend.reduce((sum, item) => sum + item.generated, 0);
  const imported = dailyTrend.reduce((sum, item) => sum + item.imported, 0);
  const total = generated + imported;
  const generatedPercent = total > 0 ? Math.round((generated / total) * 100) : 0;

  const chartData = [
    { source: 'generated' as const, value: generated, fill: 'var(--color-generated)' },
    { source: 'imported' as const, value: imported, fill: 'var(--color-imported)' }
  ].filter((item) => item.value > 0);

  return (
    <Card className='flex h-full flex-col'>
      <CardHeader>
        <CardTitle>创作来源</CardTitle>
        <CardDescription>近 30 天新增资产的来源构成</CardDescription>
      </CardHeader>
      <CardContent className='flex flex-1 items-center'>
        {total === 0 ? (
          <p className='text-muted-foreground w-full py-6 text-center text-sm'>
            近 30 天还没有新增资产。
          </p>
        ) : (
          <div className='flex w-full flex-wrap items-center justify-center gap-x-8 gap-y-4'>
            <div className='relative shrink-0'>
              <ChartContainer config={chartConfig} className='aspect-square h-40 w-40'>
                <PieChart>
                  <ChartTooltip content={<ChartTooltipContent nameKey='source' hideLabel />} />
                  <Pie
                    data={chartData}
                    dataKey='value'
                    nameKey='source'
                    innerRadius='68%'
                    outerRadius='100%'
                    paddingAngle={4}
                    cornerRadius={6}
                    startAngle={90}
                    endAngle={-270}
                  />
                </PieChart>
              </ChartContainer>
              <div className='pointer-events-none absolute inset-0 flex flex-col items-center justify-center'>
                <span className='text-2xl font-semibold tracking-tight tabular-nums'>
                  {generatedPercent}%
                </span>
                <span className='text-muted-foreground text-[10px]'>AI 生成</span>
              </div>
            </div>
            <div className='flex min-w-32 flex-col gap-3 text-sm'>
              <SourceRow kind='generated' value={generated} share={generatedPercent} />
              <SourceRow kind='imported' value={imported} share={100 - generatedPercent} />
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** 图例行：色点 + 名称 + 数量与占比 */
function SourceRow({
  kind,
  value,
  share
}: {
  kind: 'generated' | 'imported';
  value: number;
  share: number;
}) {
  const meta = kind === 'generated' ? chartConfig.generated : chartConfig.imported;
  return (
    <div className='flex items-center justify-between gap-6'>
      <span className='flex items-center gap-2'>
        <span
          aria-hidden='true'
          className='size-2.5 shrink-0 rounded-full'
          style={{ backgroundColor: meta.color }}
        />
        {meta.label}
      </span>
      <span className='text-muted-foreground tabular-nums'>
        {value.toLocaleString('zh-CN')} · {share}%
      </span>
    </div>
  );
}
