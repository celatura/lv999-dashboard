import PageContainer from '@/components/layout/page-container';
import { NotFoundState } from '@/components/status-states';

// dashboard 内任意 notFound() 在此渲染，保留侧边栏与头部
export default function DashboardNotFound() {
  return (
    <PageContainer>
      <NotFoundState className='py-16' />
    </PageContainer>
  );
}
