'use client';

import { AssetCard } from '../assets/asset-card';
import type { AgentToolPart } from '../../api/types';
import { ToolStep } from './tool-step';

/** createAsset 的资产卡片渲染 */
type AssetToolPart = AgentToolPart<'createAsset'>;

/**
 * createAsset 工具的调用状态渲染：
 * 生成中 → 状态条；完成 → 资产卡片；失败 → 错误条。
 *
 * 关于 active：与 ToolImagePart 同理——AI SDK 中止语义下进行中的 tool part 不落终态，
 * 非流式（active=false）时渲染中性「已停止」收尾，避免残留永久转圈的状态条。
 */
export function ToolAssetPart({ part, active }: { part: AssetToolPart; active: boolean }) {
  const state = part.state;

  if (state === 'input-streaming' || state === 'input-available') {
    const title = part.input?.title;
    if (!active) {
      return (
        <ToolStep
          state='stopped'
          title={title ? `已停止：${title} 未保存` : '已停止：资产未保存'}
        />
      );
    }
    return <ToolStep state='running' title={`正在生成资产${title ? `：${title}` : '…'}`} />;
  }

  if (state === 'output-available' && part.output) {
    const { assetId, title, kind, sizeBytes } = part.output;
    return <AssetCard assetId={assetId} title={title} kind={kind} sizeBytes={sizeBytes} />;
  }

  if (state === 'output-error') {
    return <ToolStep state='error' title='资产保存失败' errorText={part.errorText ?? '未知错误'} />;
  }

  return null;
}
