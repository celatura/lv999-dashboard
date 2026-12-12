import { getUserId } from '@/lib/auth-session';
import PageContainer from '@/components/layout/page-container';
import { getAssetStats, getConversationStats } from '@/features/overview/api/service';
import { KpiTile, KindsTile } from '@/features/overview/components/overview-tiles';
import React from 'react';

export default async function OverViewLayout({
  sales,
  pie_stats,
  bar_stats,
  area_stats
}: {
  sales: React.ReactNode;
  pie_stats: React.ReactNode;
  bar_stats: React.ReactNode;
  area_stats: React.ReactNode;
}) {
  // 与并行路由槽同请求：getAssetStats 经 React.cache 去重，layout 与 4 个槽共用一轮统计查询
  const userId = await getUserId();
  const [assetStats, conversationStats] = await Promise.all([
    getAssetStats(userId),
    getConversationStats(userId)
  ]);

  // KPI：30 天环比、图片占比、资产累计曲线（30 天窗口外的历史作为起点）
  const deltaPercent = getDeltaPercent(assetStats.last30dCount, assetStats.prev30dCount);
  const imagePercent =
    assetStats.total > 0 ? Math.round((assetStats.imageCount / assetStats.total) * 100) : 0;
  const trendTotal = assetStats.dailyTrend.reduce((sum, day) => sum + day.count, 0);
  const baseline = Math.max(assetStats.total - trendTotal, 0);
  const cumulativeTrend = assetStats.dailyTrend.reduce<number[]>((acc, day, index) => {
    const previous = index === 0 ? baseline : acc[index - 1];
    return [...acc, previous + day.count];
  }, []);

  // Bento 网格：手机 1 列、平板 2 列、桌面 4 列；grid-flow-dense 让 tile 围绕 2x2 hero 紧凑填充。
  // hero（area_stats）与 4 个 KPI 区、类型分布、最近创作、周对比、来源构成按行铺满。
  return (
    <PageContainer>
      <div className='flex flex-1 flex-col gap-4'>
        <div>
          <h2 className='text-2xl font-bold tracking-tight'>你好，欢迎回来</h2>
          <p className='text-muted-foreground text-sm'>这是你的创作数据概览。</p>
        </div>

        <div className='grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-flow-dense lg:grid-cols-4'>
          <div className='md:col-span-2 lg:row-span-2'>{area_stats}</div>
          <KpiTile
            label='资产总数'
            value={formatNumber(assetStats.total)}
            hint='文本 · 图片 · 视频 · 设计'
            icon='galleryVerticalEnd'
            spark={cumulativeTrend}
          />
          <KpiTile
            label='近 30 天新增'
            value={formatNumber(assetStats.last30dCount)}
            hint={
              deltaPercent === null
                ? '上一个 30 天没有新增'
                : `上一个 30 天新增 ${formatNumber(assetStats.prev30dCount)} 个`
            }
            icon='trendingUp'
            // 无基期时：本期有新增 → 新开始；本期也为 0 → 不展示徽标
            delta={deltaPercent ?? (assetStats.last30dCount > 0 ? null : undefined)}
            spark={assetStats.dailyTrend.map((day) => day.count)}
            sparkType='bar'
          />
          <KpiTile
            label='图片资产'
            value={formatNumber(assetStats.imageCount)}
            hint={`占全部资产 ${imagePercent}%`}
            icon='media'
          />
          <KpiTile
            label='创作会话'
            value={formatNumber(conversationStats.total)}
            hint='与 Agent 的对话次数'
            icon='chat'
          />

          <KindsTile className='md:col-span-2' kindCounts={assetStats.kindCounts} />
          <div className='md:col-span-2'>{sales}</div>

          <div className='md:col-span-2'>{bar_stats}</div>
          <div className='md:col-span-2'>{pie_stats}</div>
        </div>
      </div>
    </PageContainer>
  );
}

/** 近 30 天环比上一个 30 天的变化百分比；基期为 0 时不可比，返回 null */
function getDeltaPercent(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

function formatNumber(value: number): string {
  return value.toLocaleString('zh-CN');
}
