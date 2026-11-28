# 认证（Better Auth 自托管）

> 本项目认证采用 **Better Auth（自托管）**：登录 / 注册 / 会话 / 密码重置全部跑在自有服务器 + RDS，用户数据不出境，国内访问无需连国外域名。
>
> 依赖：`better-auth` + `nodemailer`（认证邮件：邮箱验证 + 密码重置）。认证表由 `npx auth generate` 产出、经 drizzle 迁移落库。

---

## 1. 架构总览

| 层 | 文件 | 职责 |
| --- | --- | --- |
| 服务端配置 | [`src/lib/auth.ts`](../src/lib/auth.ts) | `betterAuth()` 实例：drizzleAdapter + emailAndPassword + session + rateLimit + trustedOrigins + backgroundTasks |
| 路由 | [`src/app/api/auth/[...all]/route.ts`](../src/app/api/auth/%5B...all%5D/route.ts) | `toNextJsHandler(auth)` 挂载全部认证端点（Node runtime） |
| DB schema | [`src/lib/db/auth-schema.ts`](../src/lib/db/auth-schema.ts) | `npx auth generate` 产出的 user / session / account / verification / rate_limit 五表 |
| 客户端 | [`src/lib/auth-client.ts`](../src/lib/auth-client.ts) | `createAuthClient()`（`better-auth/react`）：signIn / signUp / signOut / useSession / updateUser / changePassword / requestPasswordReset / resetPassword / sendVerificationEmail |
| **DAL** | [`src/lib/auth-session.ts`](../src/lib/auth-session.ts) | **服务端会话读取单一入口**：`verifySession()` / `getUserId()`（React `cache()` 去重） |
| 邮件 | [`src/lib/mailer.ts`](../src/lib/mailer.ts) + [`lib/email/templates.ts`](../src/lib/email/templates.ts) | nodemailer + SMTP，用于认证邮件（邮箱验证 + 密码重置）；文案与 HTML 集中在 `templates.ts`（未配置 SMTP 时告警跳过，不阻塞注册/登录） |
| 代理 | [`src/proxy.ts`](../src/proxy.ts) | Edge 乐观分流：无会话 cookie → 重定向登录页（**非安全边界**） |

**职责分离**：认证**写操作**（登录 / 注册 / 登出 / 改资料 / 改密码 / 重置）由客户端 `auth-client` 经 `/api/auth/[...all]` HTTP 路由完成；服务端只**读取**会话（DAL 的 `getSession`）。因此 `auth.ts` **不启用 `nextCookies()` 插件**——DAL 在 RSC 中只读，写 cookie 会抛错。

---

## 2. Data Access Layer（DAL）—— 会话读取单点

所有服务端代码（Route Handler / server 页 / listing）统一经 DAL 取当前用户：

```ts
import { verifySession, getUserId } from '@/lib/auth-session';

// Route Handler：保留原有 401 信封语义
const userId = await getUserId(); // string | null（未登录返回 null，不抛错）
if (!userId) return apiError(401, 'unauthorized', 'Unauthorized');

// server 页 / layout：需要完整用户对象时
const verified = await verifySession(); // { userId, user, session } | null
if (!verified) redirect('/auth/sign-in');
```

- `verifySession()`：`auth.api.getSession({ headers: await headers() })` + React `cache()`，同一请求内多次调用只查一次（cookieCache 命中时甚至不查 DB）。
- `getUserId()`：只取 userId，**刻意返回 `null` 而非抛错**，让调用方原有的 `if (!userId)` 分支（401 / notFound / 空渲染）逐字不变。
- `verifySessionAuthoritative()` / `getUserIdAuthoritative()`：带 `disableCookieCache: true` 强制回源 DB，绕过 cookieCache ≤60s 窗口——用于「吊销即时性」敏感的判权（`/api/admin/*` 端点）。普通只读列表仍用 `verifySession()` 享受缓存。
- 收益：未来更换认证实现或加缓存只改这一处。

---

## 3. 路由保护

- **`proxy.ts`（Edge，乐观分流）**：`getSessionCookie(request)` 仅检查会话 cookie 是否存在（纯字符串解析，不查 DB / 不验签），无则重定向 `/auth/sign-in?redirect_url=<原路径>`。matcher 仅 `/dashboard/:path*`。⚠️ cookie 存在 ≠ 会话有效，**不可当安全边界**。
- **`dashboard/layout.tsx`（真实校验）**：`verifySession()` 无有效会话则 `redirect('/auth/sign-in')`；据此服务端计算 `isAdmin` 并把 user 注入侧边栏。
- **各 API 路由**：`getUserId()` 为空返回 401；归属即权限（越权返回 404）。`/api/admin/*` 用 `getUserIdAuthoritative()`（强制回源 DB，规避 ≤60s 吊销残留）。
- **登录 / 注册页**：已登录访问 → `verifySession()` 命中则回跳目标（避免登录态停留登录页）。

---

## 4. 数据模型与 userId 语义

Better Auth 五表（`auth-schema.ts`）：`user` / `session` / `account` / `verification` / `rate_limit`（`rateLimit storage=database` 用），列结构以文件为准。

- **业务表 userId 语义**：conversations / assets / knowledge / credits / skills 的 `userId`(text) 为 **Better Auth user id**（列类型不变）。
- **`ADMIN_USER_IDS`**：值为 Better Auth user id（注册后从 `user` 表或用户管理页取）；机制为 env 白名单 + [`isAdmin`](../src/lib/admin.ts)。

---

## 5. 认证 UI（自建）

品牌外壳 [`auth-shell.tsx`](../src/features/auth/components/auth-shell.tsx)（InteractiveGridPattern 侧栏）+ shadcn Field + TanStack Form + zod：

| 页面 | 路由 | 表单 | 客户端方法 |
| --- | --- | --- | --- |
| 登录 | `/auth/sign-in` | [`sign-in-form.tsx`](../src/features/auth/components/sign-in-form.tsx) | `signIn.email`（callbackURL 绝对 URL） |
| 注册 | `/auth/sign-up` | [`sign-up-form.tsx`](../src/features/auth/components/sign-up-form.tsx) | 提交前 `POST /api/register/check` 查重（GitHub 式）+ `signUp.email`（email + name + password，min 12） |
| 忘记密码 | `/auth/forgot-password` | [`forgot-password-form.tsx`](../src/features/auth/components/forgot-password-form.tsx) | `requestPasswordReset`（redirectTo 绝对 URL） |
| 重置密码 | `/auth/reset-password` | [`reset-password-form.tsx`](../src/features/auth/components/reset-password-form.tsx) | `resetPassword`（token 由页面从 `?token=` 注入） |
| 邮箱验证结果 | `/auth/verify-email` | [`verify-email-view.tsx`](../src/features/auth/components/verify-email-view.tsx) | `sendVerificationEmail`（三态：已发送 / 成功 / 失效重发，60s 冷却） |

- 登录成功：`router.refresh()` + `router.replace(redirectUrl)`（回跳原路径）。
- 侧边栏 / 个人资料：user 由服务端会话注入（无客户端二次拉取，无头像闪烁）；登出走 `signOut()`。
- 个人资料页 [`profile-settings.tsx`](../src/features/profile/components/profile-settings.tsx)：头像（上传 / 更换 / 删除，见 §5.1）+ 改名字（`updateUser`）+ 改密码（`changePassword`，`revokeOtherSessions`）+ 登出；邮箱只读（当前不支持改邮箱），未验证时展示「未验证」徽标与重发入口（见 §5.2）。

**密码重置流程**：`requestPasswordReset({ email, redirectTo })` → 服务端发信，链接为 `<baseURL>/api/auth/reset-password/<token>?callbackURL=<redirectTo>` → 用户点击 → 服务端校验 token 后重定向到 `redirectTo?token=<token>`（即 `/auth/reset-password`）→ 页面读 token → `resetPassword({ newPassword, token })` → 旧会话全部失效 → 跳登录页。

---

## 5.1 用户头像（上传 / 代理 / 即时生效）

Better Auth 注册不带头像，`user.image` 恒空 → 全站首字母占位。头像功能补上**写入链路**（展示链路本就就绪），零新增依赖、无 DB 迁移（`user.image` 列已存在）、零 Credits（纯存储）。

| 环节 | 位置 | 说明 |
| --- | --- | --- |
| 存储 key | [`oss.ts` `avatarObjectKey`](../src/lib/oss.ts) | OSS 私有桶 `avatars/{userId}.png`，**单 key 覆盖写**（换头像即覆盖，无版本累积） |
| 服务端处理 | [`features/profile/lib/avatar.ts`](../src/features/profile/lib/avatar.ts) | `normalizeAvatar`（sharp 256×256 cover → png）+ `commitUserImage`（updateUser 写回 + 转发 cookie） |
| 上传 / 删除 | [`POST` / `DELETE /api/user/avatar`](../src/app/api/user/avatar/route.ts) | userId **只取自会话**（`getUserIdAuthoritative`，防越权）；限流 scope `avatar` 10/分 |
| 代理展示 | [`GET /api/avatar/[userId]`](../src/app/api/avatar/%5BuserId%5D/route.ts) | 登录即可（头像半公开）；签名拉 OSS → 同源回传字节 + `Cache-Control: private, max-age=300`；无对象 → 404 |
| 前端入口 | [`avatar-card.tsx`](../src/features/profile/components/avatar-card.tsx) | 自动乐观更新 src（`?v=` 破缓存）+ `router.refresh()` |

**上传流程**：`formData` 取 file → 校验（`File` 实例 / ≤5MB / mime 粗筛 / `detectImageType` 魔数防改扩展名）→ sharp 规格化 → `putObject` 覆盖写 → `commitUserImage('/api/avatar/{userId}')` → 返回 `{ image }`。设置与删除对称走 `updateUser`（原生支持 `image: null`），删除即时生效、各处一致回退首字母，无需绕 Drizzle。

**`user.image` 存同源代理路径**（`/api/avatar/{userId}`）而非 OSS 签名 URL：签名 URL 会过期、且需对象公开读（安全风险）；代理路径永不过期、桶保持私有，复用资产 `/raw` 成熟模式。

**即时生效的关键（规避 ≤60s cookieCache）**：`updateUser` 内部 `setSessionCookie` 会重签携带新 user 数据的 session cookie，但从 Route Handler 直接调用只拿到返回体、**拿不到 cookie**——故 `commitUserImage` 以 `asResponse: true` 取出响应并**转发其 `Set-Cookie`** 给浏览器，浏览器才立即用新值覆盖 cookieCache。若绕开 Better Auth 直接 Drizzle 改库，则服务端 `verifySession()`（读 cookieCache）最长 ≤60s 仍旧值。

**展示链路由 `user.image` 自动生效**（侧边栏 / 管理页 / layout 均 `AvatarImage` + 首字母回退）；代理 404 时自然回退 `AvatarFallback`。

---

## 5.2 邮箱验证（恒定强制）

邮箱是唯一账号凭据（无手机号 / OAuth），因此**恒定强制验证**，无开关：

- **注册**：不建立会话（`signUp` 返回 `token: null`），前端跳 `/auth/verify-email?sent=1` 提示查收验证邮件；
- **登录**：未验证返回 403（`EMAIL_NOT_VERIFIED`），并自动补发验证邮件（`sendOnSignIn: true`）；
- **验证链接**：1 小时有效（JWT 无状态，重复点击幂等）；验证成功即自动登录（`autoSignInAfterVerification`）——注册邮件回落到 `/auth/verify-email`，登录补发的邮件直接落到登录目标页。

### 重复注册（GitHub 式）

Better Auth 在强制模式下对已注册邮箱返回 200 合成响应（OWASP 防枚举）——用户会看到「验证邮件已发送」却永远收不到信。为此注册表单在提交前调用只读查重接口 [`POST /api/register/check`](../src/app/api/register/check/route.ts)：

- 已注册 → 邮箱字段下方直接提示「该邮箱已关联一个账号。请登录或重置密码」（带链接），不提交注册；
- 未注册 → 正常注册并跳「已发送」页；
- 查重失败（网络 / 限流）→ 不阻塞注册，服务端合成响应兜底到「已发送」页（页面上有登录 / 重置密码出口）。

这是**有意接受邮箱枚举**（与 GitHub 一致），查重接口按 IP 限流 10/分约束批量探测。查重与真正写入之间的并发竞态概率极低（查重后到写入前被抢先注册），不在服务端额外发提醒邮件（主流平台也不做），由「已发送」页的登录 / 重置提示兜底。

### 生产上线前置

**SMTP 可用**：`SMTP_*` 配置完成，域名完成 SPF/DKIM（DirectMail），实测验证邮件能进 QQ / 163 / 企业邮箱收件箱。

若库中存在早期未验证账号，上线前需手动标记为已验证（`UPDATE "user" SET email_verified = true, updated_at = now() WHERE email_verified = false`；本项目当前无此类账号）。

本地开发：未配置 SMTP 时 `mailer` 把邮件正文（含验证链接）打印到终端（仅非生产），注册流程照常可走通。

### 组件与入口

| 环节 | 位置 | 说明 |
| --- | --- | --- |
| 发信触发 | [`auth.ts` `emailVerification`](../src/lib/auth.ts) | `sendOnSignUp` + `sendOnSignIn` + `autoSignInAfterVerification`；链接 1 小时有效 |
| 邮件模板 | [`lib/email/templates.ts`](../src/lib/email/templates.ts) | 邮箱验证 + 密码重置共用品牌布局；链接做 HTML 实体转义（防 `&` 截断 token） |
| 落地页 | [`app/auth/verify-email/page.tsx`](../src/app/auth/verify-email/page.tsx) | 公开页，三态：`?sent=1` 已发送 / 无参数 = 成功 / `?error=INVALID_TOKEN`、`TOKEN_EXPIRED` = 失效并可重发；`?next=` 传递注册前回跳目标 |
| 注册查重 | [`POST /api/register/check`](../src/app/api/register/check/route.ts) + [`sign-up-form.tsx`](../src/features/auth/components/sign-up-form.tsx) | 提交前查重，GitHub 式提示；IP 限流 10/分；失败不阻塞注册 |
| 重发入口 | [`verify-email-resend-form.tsx`](../src/features/auth/components/verify-email-resend-form.tsx) | 未登录输邮箱（端点防枚举：不存在 / 已验证邮箱返回一致结果）；已登录锁定会话邮箱（否则 `EMAIL_MISMATCH`）；前端 60s 冷却 + 端点内置 60s/3 限流 |
| 登录流程 | [`sign-in-form.tsx`](../src/features/auth/components/sign-in-form.tsx) | 403（`EMAIL_NOT_VERIFIED`）→ 提示并跳验证页重发 |
| 管理员兜底 | 用户列表行操作「标记邮箱已验证」→ `POST /api/admin/users/[id]/verify` | 邮件被收件方彻底拦截时解锁用户（幂等，isAdmin 403 守卫，限流 30/分） |

**局限**：强制验证只证明「该邮箱此刻能收信」，不保证长期有效（临时邮箱同样能通过验证）。管理员发放 Credits 时仍建议扫一眼邮箱域名（一次性邮箱服务）。

**会话缓存注意**：`cookieCache`（compact，60s）会缓存 `emailVerified`；用户完成验证后，已登录会话最长 60s 内仍可能显示「未验证」；管理员手动标记同理。

---

## 6. 用户管理后台

列表、级联删除、`isAdmin` 鉴权与验收清单见 [docs/user-management.md](./user-management.md)。认证相关的唯一注意点：DB 会话删除/吊销即时生效，但被删用户凭 cookieCache 最长 ≤60s 仍可能通过旧请求（见 §7）。

---

## 7. 安全配置（`auth.ts`）

- `BETTER_AUTH_SECRET`（≥32 字符高熵，走 env，不入 config / Git）；生产拒绝占位 secret。
- `baseURL` 走 `BETTER_AUTH_URL`（生产 HTTPS）；`trustedOrigins` = 应用域 + `BETTER_AUTH_URL`（生产）；`localhost:3000` 仅非生产放行（去重）。
- `rateLimit`：`enabled` + `storage: 'database'`（serverless 安全，非 memory）+ `customRules`（`/sign-in/email` 5/分、`/sign-up/email` 3/分）；`/request-password-reset` 与 `/send-verification-email` 由 Better Auth 内置规则（60s/3）覆盖，无需自定义。
- CSRF 保持开启（未设 `disableCSRFCheck`）；origin 校验保持。
- Cookie：`useSecureCookies` 按 `BETTER_AUTH_URL` scheme 判定（https→true，未设回退 NODE_ENV），比只看 NODE_ENV 更稳；`sameSite: lax`、`httpOnly`。
- 反代 IP：`advanced.ipAddress.ipAddressHeaders = ['x-forwarded-for', 'x-real-ip']`（+ `ipv6Subnet: 64`）——Nginx 须以 `X-Real-IP $remote_addr` 下发单值真实 IP；多跳 XFF 需再配 `trustedProxies`，否则生产限流会退化到全站共享单桶（Better Auth 自带告警）。
- Session：DB 存储 + `cookieCache`（compact，**60s**——兼顾性能与「吊销即时性」：删用户 / 重置后旧 cookie 最多 60s 内仍可能被判有效）；`expiresIn` 7 天、`updateAge` 24h；`revokeSessionsOnPasswordReset: true`。
- 密码：默认 **scrypt**（Node 原生，无额外原生依赖）；`minPasswordLength: 12`。
- `backgroundTasks.handler`：Next.js `after`（Vercel / ECS 皆可），认证邮件后台发不阻塞响应；发信函数保持 await 以保证 `after` 等到邮件真正投递（详见 `auth.ts` 注释）。
- 防枚举：登录 / 请求重置 / 重发验证依赖内置一致响应；注册接口在强制验证下返回 200 合成响应（OWASP 防枚举），但注册表单有意先走查重接口给出 GitHub 式提示（接受邮箱枚举，见 §5.2）。

---

## 8. 环境变量

- `BETTER_AUTH_SECRET`（`openssl rand -base64 32` 生成）、`BETTER_AUTH_URL`（生产 HTTPS；本地 http://localhost:3000）、`SMTP_*`（认证邮件：邮箱验证 + 密码重置；未配置则非生产环境打印到终端，生产跳过）、`ADMIN_USER_IDS`（Better Auth user id，逗号分隔；留空 = 无管理员）。完整注释清单见 [`env.example.txt`](../env.example.txt)。

---

## 9. Schema 迁移工作流

认证表随业务表复用同一套 drizzle 迁移流程（`drizzle.config.ts` 的 `schema` 已并入 `auth-schema.ts`）：

```bash
# 加插件或改认证字段后，重新生成 auth-schema（会覆盖，需先临时移除 auth.ts / mailer.ts 的 `import 'server-only'`）
npx auth@latest generate --output src/lib/db/auth-schema.ts

# 生成迁移 SQL（不连库）→ 应用（沿用项目迁移链，见 docs/agent.md §12）
bun run db:generate
bun run db:migrate
```

> ⚠️ 加插件（2FA / organization 等）须重跑 `auth generate` 并重新迁移；本 MVP 无插件。
>
> ⚠️ **手动时区调整**：`auth-schema.ts` 所有 `timestamp` 列已改为 `{ withTimezone: true }`（timestamptz，与业务表一致，消除跨时区过期漂移，如重置令牌恒失效）。重跑 `auth generate` 会把它覆盖回无时区版——覆盖后须重新补 `withTimezone: true` 并再跑 `bun run db:generate` + `bun run db:migrate` 迁移列类型。

---

## 10. 验证

- `GET /api/auth/ok` → `{"ok":true}`。
- `GET /api/auth/get-session`（无 cookie）→ `null`；注册 / 登录后带 cookie → 完整 session。
- 注册后收到验证邮件 → 点击 → 自动登录并显示「邮箱已验证」；重复点击有效链接 → 直接进入已验证状态（幂等）；伪造 / 过期 token → 显示失效并可重发。
- 重复注册：用已注册邮箱注册 → 邮箱字段下方提示「该邮箱已关联一个账号」+ 登录 / 重置密码链接（不提交注册）。
- 未验证登录 → 403 提示并自动补发验证邮件；点验证链接 → 自动登录并落到目标页。
- 管理后台行操作「标记邮箱已验证」可解锁未验证用户（「邮箱状态」列刷新）。
- 个人资料页展示邮箱验证状态徽标（强制验证下恒为「已验证」）；管理后台用户列表展示「邮箱状态」。
- 未登录访问 `/dashboard` → 重定向 `/auth/sign-in?redirect_url=...`；登录后回跳原路径。
- DevTools network：登录 / 会话全程无国外域名请求。
