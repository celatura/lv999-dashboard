'use client';

import type { AssetKind } from '@/features/agent/constants/asset-kinds';
import { getAssetKindMeta } from '@/features/agent/constants/kinds';
import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { AssetKindCount } from '../api/types';
import { BarList, Delta, IconChip, Sparkline } from './widgets';

/**
 * 看板中直接渲染的 tile（非并行路由槽）：KPI 卡与资产类型分布。
 * 数据由 layout 从 getAssetStats / getConversationStats 汇总后传入。
 */

/** 类型 → 主题色令牌（与旧的类型饼图保持一致） */
const KIND_COLORS: Record<AssetKind, string> = {
  markdown: 'var(--chart-1)',
  html: 'var(--chart-2)',
  image: 'var(--chart-3)',
  design: 'var(--chart-4)',
  video: 'var(--chart-5)'
};

export function KpiTile({
  label,
  value,
  hint,
  icon: iconName,
  delta,
  spark,
  sparkType,
  className
}: {
  label: string;
  /** 已格式化的主数值（如 "1,204"） */
  value: string;
  /** 数值下方的说明（如"占全部资产 42%"） */
  hint: string;
  /**
   * Icons 注册表键名（而非组件本身）：layout 是 Server Component，
   * 组件对象无法跨 server → client 边界序列化，由本组件在客户端解析。
   */
  icon: keyof typeof Icons;
  /** 环比百分比：undefined 不展示，null 表示无可比基期 */
  delta?: number | null;
  /** 迷你趋势数据（面积/柱状） */
  spark?: number[];
  sparkType?: 'area' | 'bar';
  className?: string;
}) {
  const IconComponent = Icons[iconName];

  return (
    <Card className={cn('@container/card h-full justify-between', className)}>
      <CardHeader>
        <CardDescription className='flex items-center gap-2'>
          <IconChip icon={IconComponent} />
          {label}
        </CardDescription>
        {delta !== undefined && (
          <CardAction>
            {delta === null ? (
              <Badge variant='outline'>
                <Icons.sparkles />
                新开始
              </Badge>
            ) : (
              <Delta value={delta} />
            )}
          </CardAction>
        )}
      </CardHeader>
      <CardContent className='flex items-end justify-between gap-3'>
        <div className='flex min-w-0 flex-col gap-0.5'>
          <span className='text-2xl font-semibold tracking-tight tabular-nums @[200px]/card:text-3xl'>
            {value}
          </span>
          <span className='text-muted-foreground line-clamp-2 text-xs'>{hint}</span>
        </div>
        {spark && spark.length > 0 && (
          <Sparkline data={spark} type={sparkType} className='h-10 w-24 shrink-0' />
        )}
      </CardContent>
    </Card>
  );
}

/** 资产类型分布：横条列表（比饼图更省空间，可直接读数值与占比） */
export function KindsTile({
  kindCounts,
  className
}: {
  kindCounts: AssetKindCount[];
  className?: string;
}) {
  const total = kindCounts.reduce((sum, item) => sum + item.count, 0);
  // 计数为 0 的类型不展示（整行空进度条没有信息量），total 仍按全量求和
  const items = kindCounts
    .filter((item) => item.count > 0)
    .map((item) => ({
      key: item.kind,
      label: getAssetKindMeta(item.kind).label,
      value: item.count,
      share: total > 0 ? Math.round((item.count / total) * 100) : 0,
      color: KIND_COLORS[item.kind]
    }));

  return (
    <Card className={cn('h-full', className)}>
      <CardHeader>
        <CardTitle>资产类型</CardTitle>
        <CardDescription>
          {total > 0 ? `共 ${total.toLocaleString('zh-CN')} 个资产，按类型统计` : '还没有创作资产'}
        </CardDescription>
      </CardHeader>
      <CardContent className='flex flex-1 flex-col justify-center'>
        {total === 0 ? (
          <p className='text-muted-foreground py-6 text-center text-sm'>
            去 Agent 或设计画布产出第一个作品吧。
          </p>
        ) : (
          <BarList items={items} />
        )}
      </CardContent>
    </Card>
  );
}
