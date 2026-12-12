import { queryOptions } from '@tanstack/react-query';
import { apiClient, toSearchParams } from '@/lib/api-client';
import type { AdminUserFilters, AdminUsersResponse } from './types';

/**
 * 管理员用户列表前端只读查询。
 * 写操作（调 Credits / 删用户）见 `mutations.ts`，均走 `/api/admin/*`（服务端 isAdmin 403 守卫）。
 */

export const adminKeys = {
  all: ['admin'] as const,
  usersRoot: () => [...adminKeys.all, 'users'] as const,
  users: (filters: AdminUserFilters) => [...adminKeys.usersRoot(), filters] as const
};

export const adminUsersQueryOptions = (filters: AdminUserFilters) =>
  queryOptions({
    queryKey: adminKeys.users(filters),
    queryFn: () => apiClient<AdminUsersResponse>(`/admin/users?${toSearchParams(filters)}`)
  });
