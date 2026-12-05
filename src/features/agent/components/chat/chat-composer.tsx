'use client';

import { useRef, type KeyboardEvent } from 'react';
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle
} from '@/components/ui/attachment';
import { Button } from '@/components/ui/button';
import { InputGroup, InputGroupAddon, InputGroupTextarea } from '@/components/ui/input-group';
import { LoadingButton } from '@/components/ui/loading-button';
import { Icons } from '@/components/icons';
import { cn } from '@/lib/utils';
import { ACCEPTED_ATTACHMENT_MIMES } from '../../constants/limits';
import { imageThumbnailUrl } from '../../lib/asset-url';
import { MAX_ATTACHMENTS_PER_MESSAGE, type ChatAttachment } from '../../api/types';
import { ModelSelector } from './model-selector';

interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onStop: () => void;
  isGenerating: boolean;
  isStopping: boolean;
  canStop: boolean;
  controlsDisabled: boolean;
  model: string;
  onModelChange: (value: string) => void;
  /** 图片附件（已上传资产，提交时作为 file parts 发送） */
  attachments: ChatAttachment[];
  /** 进行中的附件上传数（渲染占位 + 禁止发送） */
  uploadingCount: number;
  /** 当前模型是否支持图片输入（注册表 capabilities.multimodal） */
  visionSupported: boolean;
  onAddFiles: (files: File[]) => void;
  onRemoveAttachment: (assetId: string) => void;
}

/** 输入区：图片附件 + 模型选择 + 文本输入 + 发送/停止 */
export function ChatComposer({
  value,
  onChange,
  onSubmit,
  onStop,
  isGenerating,
  isStopping,
  canStop,
  controlsDisabled,
  model,
  onModelChange,
  attachments,
  uploadingCount,
  visionSupported,
  onAddFiles,
  onRemoveAttachment
}: ChatComposerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (!isGenerating && !controlsDisabled && (value.trim() || attachments.length > 0)) {
        onSubmit();
      }
    }
  };

  const placeholder = '输入你的问题或需求…';

  // 上传图片按钮的可用性与禁用原因（禁用时由 title / Tooltip 说明）
  const atAttachmentLimit = attachments.length + uploadingCount >= MAX_ATTACHMENTS_PER_MESSAGE;
  const canAddImages = visionSupported && !isGenerating && !controlsDisabled && !atAttachmentLimit;
  const imageBlockedReason = !visionSupported
    ? '当前模型不支持图片输入，请切换多模态模型'
    : atAttachmentLimit
      ? `图片附件已达上限（${MAX_ATTACHMENTS_PER_MESSAGE} 张）`
      : null;

  return (
    <div className='bg-background shrink-0 pt-2 pb-4'>
      <div className='mx-auto w-full max-w-3xl px-4'>
        {/* has-disabled:* 覆盖：InputGroup 基础样式按「内部有禁用控件」给整组置灰，
            但这里被禁用常驻的是发送/模型等按钮而非输入框，空输入时整组会被误置灰并降透明度 */}
        <InputGroup className='bg-card dark:bg-card has-disabled:bg-card has-disabled:opacity-100 dark:has-disabled:bg-card rounded-2xl shadow-sm'>
          {(attachments.length > 0 || uploadingCount > 0) && (
            <InputGroupAddon align='block-start' className='px-3 pt-2'>
              <AttachmentGroup aria-label='图片附件'>
                {attachments.map((attachment) => (
                  <Attachment key={attachment.assetId} size='sm' state='done'>
                    <AttachmentMedia variant='image'>
                      {/* oxlint-disable-next-line nextjs/no-img-element -- 同源 /raw 代理缩略图（OSS 等比缩放），不经图片优化器 */}
                      <img src={imageThumbnailUrl(attachment.assetId)} alt={attachment.filename} />
                    </AttachmentMedia>
                    <AttachmentContent>
                      <AttachmentTitle>{attachment.filename}</AttachmentTitle>
                    </AttachmentContent>
                    <AttachmentActions>
                      <AttachmentAction
                        aria-label={`移除附件：${attachment.filename}`}
                        onClick={() => onRemoveAttachment(attachment.assetId)}
                      >
                        <Icons.close />
                      </AttachmentAction>
                    </AttachmentActions>
                  </Attachment>
                ))}
                {Array.from({ length: uploadingCount }).map((_, index) => (
                  <Attachment key={`uploading-${index}`} size='sm' state='uploading'>
                    <AttachmentMedia>
                      <Icons.spinner className='animate-spin' />
                    </AttachmentMedia>
                    <AttachmentContent>
                      <AttachmentTitle>上传中…</AttachmentTitle>
                    </AttachmentContent>
                  </Attachment>
                ))}
              </AttachmentGroup>
            </InputGroupAddon>
          )}
          <InputGroupTextarea
            aria-label='消息输入'
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={(event) => {
              // 粘贴图片直接上传为附件（chatbot 同款：从 items 取图）；纯文本粘贴不受影响
              const images = Array.from(event.clipboardData.items)
                .filter((item) => item.type.startsWith('image/'))
                .map((item) => item.getAsFile())
                .filter((file): file is File => file !== null);
              if (images.length > 0) {
                event.preventDefault();
                onAddFiles(images);
              }
            }}
            placeholder={placeholder}
            rows={2}
            className='max-h-[min(10rem,25dvh)] min-h-[3.25rem] resize-none px-3 py-3'
          />
          <InputGroupAddon align='block-end' className='flex-wrap gap-1 px-3 pt-0 pb-2'>
            <Button
              type='button'
              variant='ghost'
              size='icon-sm'
              className={cn(
                'rounded-lg border border-border/40 p-1 transition-colors',
                canAddImages
                  ? 'text-foreground hover:border-border hover:text-foreground'
                  : 'text-muted-foreground/30 cursor-not-allowed'
              )}
              aria-label='添加附件'
              title={imageBlockedReason ?? '添加附件'}
              disabled={!canAddImages}
              onClick={() => fileInputRef.current?.click()}
            >
              <Icons.paperclip className='size-3.5' />
            </Button>
            <ModelSelector
              value={model}
              onChange={onModelChange}
              disabled={isGenerating || controlsDisabled}
            />
            <input
              ref={fileInputRef}
              type='file'
              accept={ACCEPTED_ATTACHMENT_MIMES.join(',')}
              multiple
              className='hidden'
              aria-hidden='true'
              tabIndex={-1}
              onChange={(event) => {
                if (event.target.files?.length) {
                  onAddFiles(Array.from(event.target.files));
                }
                event.target.value = '';
              }}
            />
            {isGenerating ? (
              <LoadingButton
                variant='outline'
                size='icon'
                className='ml-auto rounded-full'
                onClick={onStop}
                disabled={!canStop}
                loading={isStopping}
                loadingLabel='正在停止生成'
                aria-label='停止生成'
                title={canStop ? '停止后已发起的生成仍可能产生费用' : '正在建立生成，请稍候'}
              >
                <Icons.stop />
              </LoadingButton>
            ) : (
              <Button
                size='icon'
                className='ml-auto rounded-full'
                onClick={onSubmit}
                disabled={(!value.trim() && attachments.length === 0) || controlsDisabled}
                aria-label='发送'
                title='Enter 发送，Shift+Enter 换行'
              >
                <Icons.send />
              </Button>
            )}
          </InputGroupAddon>
        </InputGroup>
      </div>
    </div>
  );
}
