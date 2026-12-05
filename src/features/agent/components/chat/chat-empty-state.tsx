'use client';

import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle
} from '@/components/ui/empty';
import { Icons } from '@/components/icons';
import { cn } from '@/lib/utils';

const EXAMPLES = [
  {
    label: '聊聊',
    description: '解释概念、梳理思路、答疑解惑',
    prompt: '简单解释一下 RAG 是什么，它和微调有什么区别',
    icon: Icons.chat
  },
  {
    label: '写代码',
    description: '做一个可直接运行的小工具',
    prompt: '做一个番茄钟的 HTML 单页小工具，风格简洁，做好后保存为资产',
    icon: Icons.code
  },
  {
    label: '写内容',
    description: '为咖啡品牌写几句宣传语',
    prompt: '为一个精品咖啡品牌写 3 版 slogan，每版保存为一个 Markdown 资产',
    icon: Icons.post
  },
  {
    label: '做图片',
    description: '生成一张秋日主题插画',
    prompt: '生成一张秋日树林的插画，暖色调，适合作为社交媒体配图',
    icon: Icons.media
  },
  {
    label: '生成视频',
    description: '让秋日树林的画面动起来',
    prompt: '生成一段秋日树林的短视频，镜头缓缓向前推进',
    icon: Icons.video
  },
  {
    label: '设计封面',
    description: '创作标题可编辑的封面',
    prompt:
      '做一张 3:4 小红书封面，主题秋日漫步，标题《杭州秋日漫步》、副标题「周末去哪儿」，标题文字可编辑',
    icon: Icons.palette
  }
] as const;

export function ChatEmptyState({ onPick }: { onPick: (text: string) => void }) {
  return (
    <Empty className='border-none p-0'>
      <EmptyHeader className='max-w-md'>
        <EmptyMedia variant='icon' className='size-10 rounded-xl'>
          <Icons.sparkles className='size-5' />
        </EmptyMedia>
        <EmptyTitle className='text-xl font-semibold tracking-tight'>LV999 助手</EmptyTitle>
        <EmptyDescription>
          可以聊天问答、编写代码，也能创作内容、图片、视频或可编辑的设计。
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className='max-w-3xl items-stretch gap-3'>
        <div className='grid w-full grid-cols-2 overflow-hidden rounded-xl border'>
          {EXAMPLES.map(({ label, description, prompt, icon: Icon }, index) => (
            <button
              key={label}
              type='button'
              onClick={() => onPick(prompt)}
              className={cn(
                'bg-card hover:bg-muted/70 focus-visible:ring-ring relative flex min-w-0 items-start gap-3 p-3 text-left transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:outline-none',
                index % 2 === 0 && 'border-r',
                index < EXAMPLES.length - 2 && 'border-b'
              )}
            >
              <span className='bg-muted text-foreground flex size-8 shrink-0 items-center justify-center rounded-lg'>
                <Icon className='size-4' aria-hidden='true' />
              </span>
              <span className='flex min-w-0 flex-col gap-0.5'>
                <span className='text-foreground font-medium'>{label}</span>
                <span className='text-muted-foreground text-xs leading-relaxed'>{description}</span>
              </span>
            </button>
          ))}
        </div>
      </EmptyContent>
    </Empty>
  );
}
