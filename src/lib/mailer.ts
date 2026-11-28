import 'server-only';
import { createTransport } from 'nodemailer';

/**
 * 邮件发送（server-only）—— 用于 Better Auth 的认证邮件（邮箱验证 + 密码重置）。
 *
 * 通过 nodemailer + SMTP（阿里云 DirectMail / 任意 SMTP 服务）发送。配置读 env：
 * `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM`。
 * 邮件文案与 HTML 见 `lib/email/templates.ts`。
 *
 * 安全默认：未配置 SMTP 时**不抛错**，仅 `console.warn` 并跳过发送——
 * 保证登录/注册等主链路在无 SMTP 环境（本地开发）下照常工作，认证邮件降级为不可用。
 */

export interface SendMailInput {
  to: string;
  subject: string;
  html?: string;
  text?: string;
}

interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

/** 解析 SMTP env；缺少 host/user/pass 任一视为未配置（返回 null） */
function getSmtpConfig(): SmtpConfig | null {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS ?? '';
  const from = process.env.SMTP_FROM?.trim();
  if (!host || !user || !pass || !from) return null;
  const port = Number.parseInt(process.env.SMTP_PORT ?? '465', 10);
  const secure = (process.env.SMTP_SECURE ?? 'true').trim().toLowerCase() !== 'false';
  return { host, port: Number.isFinite(port) ? port : 465, secure, user, pass, from };
}

let transporter: ReturnType<typeof createTransport> | null | undefined;

/** 懒加载 transporter：未配置 SMTP 时返回 null（单例缓存，避免每封邮件重建连接） */
function getTransporter(): ReturnType<typeof createTransport> | null {
  if (transporter !== undefined) return transporter;
  const config = getSmtpConfig();
  if (!config) {
    transporter = null;
    return null;
  }
  transporter = createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: { user: config.user, pass: config.pass }
  });
  return transporter;
}

/**
 * 发送邮件。返回 `true` 表示已投递给 SMTP，`false` 表示未配置 SMTP 而跳过。
 * 发送异常向上抛出（由 Better Auth 的 backgroundTasks 兜底，不阻塞认证响应）。
 */
export async function sendMail(input: SendMailInput): Promise<boolean> {
  const config = getSmtpConfig();
  const transport = getTransporter();
  if (!config || !transport) {
    // 非生产兜底：未配置 SMTP 时把邮件正文（含验证 / 重置链接）打印到终端，
    // 保证本地与 CI 也能走通强制验证流程；生产环境绝不输出邮件内容（含 token）。
    if (process.env.NODE_ENV !== 'production') {
      console.warn(
        `[mailer] SMTP not configured; auth mail logged to console instead\nTo: ${input.to}\nSubject: ${input.subject}\n${input.text ?? input.html ?? ''}`
      );
      return false;
    }
    console.warn('[mailer] SMTP not configured; skipped sending auth mail');
    return false;
  }
  await transport.sendMail({
    from: config.from,
    to: input.to,
    subject: input.subject,
    ...(input.html ? { html: input.html } : {}),
    ...(input.text ? { text: input.text } : {})
  });
  return true;
}
