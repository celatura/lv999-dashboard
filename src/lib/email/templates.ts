/**
 * 认证邮件模板（纯字符串，零额外依赖）。
 *
 * `lib/mailer.ts` 只负责 SMTP 投递；验证邮件与密码重置邮件的文案 / HTML 结构集中在这里，
 * 共用同一品牌布局，避免散落在 `auth.ts` 的回调里。
 *
 * 安全：链接由 Better Auth 生成（含 `?token=...&callbackURL=...`），写入 HTML 属性前
 * 必须做实体转义（`&` → `&amp;`），否则部分邮件客户端会截断查询串导致 token 丢失。
 */

export interface AuthEmailContent {
  /** 邮件主题 */
  subject: string;
  /** 纯文本兜底（禁用 HTML 的客户端 / 反垃圾评分更友好） */
  text: string;
  /** HTML 正文 */
  html: string;
}

const BRAND_NAME = 'LV999';

/** HTML 转义：只处理会破坏标记或属性的 5 个字符 */
function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

interface LayoutInput {
  /** 标题 */
  heading: string;
  /** 正文段落（纯文本，渲染时转义） */
  paragraphs: string[];
  /** 按钮文案 */
  buttonLabel: string;
  /** 按钮链接（原始 URL，渲染时转义） */
  url: string;
  /** 页脚小字（纯文本） */
  footnote: string;
}

/** 统一品牌布局：与站内黑白主视觉一致的最小邮件模板 */
function renderLayout({ heading, paragraphs, buttonLabel, url, footnote }: LayoutInput): string {
  const body = paragraphs
    .map(
      (text) =>
        `<p style="font-size:14px;line-height:1.6;color:#444;margin:0 0 16px">${escapeHtml(text)}</p>`
    )
    .join('');
  return `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#111">
<h2 style="font-size:18px;margin:0 0 12px">${escapeHtml(heading)}</h2>
${body}
<a href="${escapeHtml(url)}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:10px 20px;border-radius:8px;font-size:14px">${escapeHtml(buttonLabel)}</a>
<p style="font-size:12px;line-height:1.6;color:#888;margin:20px 0 0">${escapeHtml(footnote)}</p>
</div>`;
}

/**
 * 邮箱验证邮件（强制验证：注册即发送，未验证无法登录）。
 * 链接 1 小时有效；token 为无状态 JWT，重复点击幂等（不会失效）。
 */
export function verificationEmail(input: { name?: string | null; url: string }): AuthEmailContent {
  const name = input.name?.trim() || '你';
  const greeting = name === '你' ? '你好' : `${name}，你好`;
  return {
    subject: `验证你的 ${BRAND_NAME} 邮箱`,
    text: `${greeting}\n\n欢迎使用 ${BRAND_NAME}。点击下方链接完成邮箱验证（1 小时内有效）：\n${input.url}\n\n如果你没有注册 ${BRAND_NAME}，请忽略这封邮件。`,
    html: renderLayout({
      heading: `验证你的 ${BRAND_NAME} 邮箱`,
      paragraphs: [
        `${greeting}，欢迎使用 ${BRAND_NAME}。`,
        '点击下方按钮完成邮箱验证，链接 1 小时内有效。'
      ],
      buttonLabel: '验证邮箱',
      url: input.url,
      footnote: `如果你没有注册 ${BRAND_NAME}，请忽略这封邮件。`
    })
  };
}

/**
 * 密码重置邮件。
 * 令牌 1 小时有效、单次使用；重置成功后该用户全部会话被吊销（`revokeSessionsOnPasswordReset`）。
 */
export function resetPasswordEmail(input: { url: string }): AuthEmailContent {
  return {
    subject: `重置你的 ${BRAND_NAME} 密码`,
    text: `我们收到了你的 ${BRAND_NAME} 密码重置请求。点击下方链接设置新密码（1 小时内有效，仅可使用一次）：\n${input.url}\n\n如果你没有发起此请求，可以安全地忽略这封邮件。`,
    html: renderLayout({
      heading: `重置你的 ${BRAND_NAME} 密码`,
      paragraphs: [
        '我们收到了你的密码重置请求。',
        '点击下方按钮设置新密码，链接 1 小时内有效且仅可使用一次。'
      ],
      buttonLabel: '重置密码',
      url: input.url,
      footnote: '如果你没有发起此请求，可以安全地忽略这封邮件。'
    })
  };
}
