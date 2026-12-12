import { notFound } from 'next/navigation';

/**
 * 未知的 /dashboard/* 地址统一进入应用外壳内的 404（见 dashboard/not-found.tsx），
 * 而不是脱离侧边栏的根 404。dashboard/layout.tsx 已做会话校验。
 */
export default function DashboardCatchAll() {
  notFound();
}
