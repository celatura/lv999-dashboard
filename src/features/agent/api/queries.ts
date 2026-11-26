import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import type {
  AssetDetail,
  AssetFilters,
  AssetsResponse,
  ConversationsResponse,
  SkillDetailsResponse
} from './types';

export const agentKeys = {
  all: ['agent'] as const,
  conversations: () => [...agentKeys.all, 'conversations'] as const,
  /** 资产列表域根 key：按域失效时使用（避免 agentKeys.all 连带失效无关查询） */
  assetsRoot: () => [...agentKeys.all, 'assets'] as const,
  assets: (filters: AssetFilters) => [...agentKeys.assetsRoot(), filters] as const,
  /** 资产详情域根 key */
  assetRoot: () => [...agentKeys.all, 'asset'] as const,
  asset: (id: string) => [...agentKeys.assetRoot(), id] as const,
  /** 技能域根 key：写操作后按此失效，管理页详情刷新 */
  skillsRoot: () => [...agentKeys.all, 'skills'] as const,
  /** 完整内容（技能管理页） */
  skillDetails: () => [...agentKeys.skillsRoot(), 'details'] as const
};

export function buildAssetQuery(filters: AssetFilters): string {
  const params = new URLSearchParams();
  if (filters.page) params.set('page', String(filters.page));
  if (filters.limit) params.set('limit', String(filters.limit));
  if (filters.search) params.set('search', filters.search);
  if (filters.kind) params.set('kind', filters.kind);
  if (filters.favorite !== undefined) params.set('favorite', String(filters.favorite));
  if (filters.sort) params.set('sort', filters.sort);
  return params.toString();
}

export function fetchConversationPage(cursor: string | null): Promise<ConversationsResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set('cursor', cursor);
  const query = params.toString();
  return apiClient<ConversationsResponse>(`/agent/conversations${query ? `?${query}` : ''}`);
}

export const conversationsQueryOptions = () =>
  infiniteQueryOptions({
    queryKey: agentKeys.conversations(),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => fetchConversationPage(pageParam),
    getNextPageParam: (lastPage) => lastPage.nextCursor
  });

export const assetsQueryOptions = (filters: AssetFilters) =>
  queryOptions({
    queryKey: agentKeys.assets(filters),
    queryFn: () => apiClient<AssetsResponse>(`/agent/assets?${buildAssetQuery(filters)}`)
  });

export const assetQueryOptions = (id: string) =>
  queryOptions({
    queryKey: agentKeys.asset(id),
    queryFn: () => apiClient<AssetDetail>(`/agent/assets/${id}`)
  });

/** 技能完整内容（管理页编辑用）；不含正文的轻量目录已随输入区技能选择器一并移除 */
export const skillDetailsQueryOptions = () =>
  queryOptions({
    queryKey: agentKeys.skillDetails(),
    queryFn: () => apiClient<SkillDetailsResponse>('/agent/skills'),
    staleTime: 60_000
  });
