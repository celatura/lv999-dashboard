import { tool, type InferUITools, type UIMessage } from 'ai';
import { z } from 'zod';
import { ASPECT_KEYS } from '../constants/image-models';
import { VIDEO_ASPECT_KEYS } from '../constants/video-models';

/**
 * Agent 工具契约（客户端安全）——工具的 description / inputSchema / outputSchema 单一来源。
 *
 * 为什么独立成文件：
 * - 服务端工厂（agent.ts）与历史消息校验（agentValidationTools）共用同一份 schema，避免各写一遍漂移；
 * - 客户端消息类型经 `InferUITools<typeof agentToolContracts>` 推导工具 part 的 input/output，
 *   工具字段改名会直接成为编译错误，渲染层不再手写 ToolPart 接口或双重断言；
 * - `outputSchema` 让 validateUIMessages 能校验历史 tool output（含旧消息），
 *   输出结构漂移会在请求入口 400，而不是在 UI 里读到 undefined。
 *
 * 本文件不得 import 服务端依赖（DB / OSS / Redis / service），保持客户端类型图安全。
 */

// ---------------------------------------------------------------------------
// createAsset（文本资产）
// ---------------------------------------------------------------------------

export const CREATE_ASSET_DESCRIPTION =
  '把一份完整作品保存为结构化资产。Markdown 文章/文案用 kind=markdown；完整 HTML 网页用 kind=html（必须是可以直接打开运行的完整文档，样式与脚本内联）。';

export const createAssetInputSchema = z.object({
  title: z.string().min(1).max(100).describe('资产标题'),
  kind: z.enum(['markdown', 'html']).describe('资产类型'),
  content: z.string().min(1).describe('资产完整内容')
});

/** createAsset 的输出（渲染层资产卡片） */
export const textAssetOutputSchema = z.object({
  assetId: z.uuid(),
  title: z.string(),
  kind: z.enum(['markdown', 'html']),
  sizeBytes: z.number()
});

// ---------------------------------------------------------------------------
// 图片工具
// ---------------------------------------------------------------------------

const aspectFieldSchema = z
  .enum(ASPECT_KEYS)
  .optional()
  .describe(
    '可选：输出比例。竖版小红书封面用 "3:4"，方形 "1:1"，横版 "16:9" 等；不传由模型自动推荐分辨率'
  );

export const CREATE_IMAGE_ASSET_DESCRIPTION =
  '用文生图模型生成一张图片并保存为图片资产。适合封面、海报、配图、插画等场景。prompt 必须完整自包含地描述画面（主体、风格、构图、色调、氛围），不依赖对话上下文；画面中需要出现文字（如标题）时，在 prompt 中写明文字内容与位置；需要竖版（如小红书封面）时用 aspect 指定 "3:4"。';

export const createImageAssetInputSchema = z.object({
  title: z.string().min(1).max(100).describe('资产标题'),
  prompt: z.string().min(1).max(2000).describe('文生图提示词：完整自包含的画面描述（中文优先）'),
  aspect: aspectFieldSchema
});

export const EDIT_IMAGE_ASSET_DESCRIPTION =
  '在已有图片资产的基础上按用户要求进行图像编辑（图生图），产出新的图片资产。sourceAssetId 必须是真实存在的图片资产 id，且只能来自本会话上文 createImageAsset / editImageAsset 的返回值；用户要改的是历史会话之外的作品时，引导其到「我的资产」页使用「继续修改」。instruction 描述修改要求（如"背景换成夜晚""改成水墨淡彩风格"）；title 反映修改后的结果。';

export const editImageAssetInputSchema = z.object({
  sourceAssetId: z
    .uuid()
    .describe(
      '被修改的源图片资产 id（只能来自本会话上文 createImageAsset / editImageAsset 的返回值）'
    ),
  title: z.string().min(1).max(100).describe('修改后新资产的标题'),
  instruction: z
    .string()
    .min(1)
    .max(2000)
    .describe('修改指令：描述如何修改这张图（如"背景换成夜晚""改成水墨淡彩风格"）'),
  aspect: z
    .enum(ASPECT_KEYS)
    .optional()
    .describe('可选：改变输出比例（不传则延续源图构图；需要竖版封面用 "3:4"）')
});

/** createImageAsset / editImageAsset 的输出（edit 额外带 sourceAssetId 血缘） */
export const imageAssetOutputSchema = z.object({
  assetId: z.uuid(),
  title: z.string(),
  kind: z.literal('image'),
  sizeBytes: z.number(),
  sourceAssetId: z.uuid().optional()
});

// ---------------------------------------------------------------------------
// 视频工具
// ---------------------------------------------------------------------------

const videoAspectFieldSchema = z
  .enum(VIDEO_ASPECT_KEYS)
  .optional()
  .describe('可选：视频宽高比。横版用 "16:9"，竖版短视频用 "9:16"，方形 "1:1"；不传默认 "16:9"');

const videoDurationFieldSchema = z
  .int()
  .min(2)
  .max(10)
  .optional()
  .describe('可选：视频时长（秒，2-10）；不传默认 5 秒');

export const CREATE_VIDEO_ASSET_DESCRIPTION =
  '用文生视频模型生成一段短视频并保存为视频资产。适合产品演示、动态封面、短广告、动画场景。视频生成通常需要 1-5 分钟，耗时远高于图片，调用前先告知用户等待；prompt 必须自包含描述画面（主体、动作、场景、氛围、镜头运动）；一次对话不要生成多个视频（成本高）。';

export const createVideoAssetInputSchema = z.object({
  title: z.string().min(1).max(100).describe('资产标题'),
  prompt: z
    .string()
    .min(1)
    .max(2000)
    .describe('文生视频提示词：完整自包含的画面与动作描述（中文优先，含镜头运动）'),
  aspect: videoAspectFieldSchema,
  duration: videoDurationFieldSchema
});

export const CREATE_VIDEO_FROM_IMAGE_ASSET_DESCRIPTION =
  '在已有图片资产的基础上生成动态视频（图生视频），产出新的视频资产。sourceAssetId 必须是真实存在的图片资产 id，且只能来自本会话上文 createImageAsset / editImageAsset 的返回值（历史会话的图片无法直接引用，请用户重新上传或重新生成）；prompt 描述希望的画面动作与镜头运动（如“镜头缓慢推进，花瓣随风飘落”）；title 反映结果。视频生成通常需要 1-5 分钟，调用前先告知用户等待。';

export const createVideoFromImageAssetInputSchema = z.object({
  sourceAssetId: z
    .uuid()
    .describe(
      '作为首帧的源图片资产 id（只能来自本会话上文 createImageAsset / editImageAsset 的返回值）'
    ),
  title: z.string().min(1).max(100).describe('新视频资产的标题'),
  prompt: z
    .string()
    .min(1)
    .max(2000)
    .describe('画面动作与镜头运动描述（如“镜头缓慢推进，花瓣随风飘落”）'),
  aspect: videoAspectFieldSchema,
  duration: videoDurationFieldSchema
});

/** createVideoAsset / createVideoFromImageAsset 的输出（I2V 额外带 sourceAssetId 血缘） */
export const videoAssetOutputSchema = z.object({
  assetId: z.uuid(),
  title: z.string(),
  kind: z.literal('video'),
  sizeBytes: z.number(),
  sourceAssetId: z.uuid().optional()
});

// ---------------------------------------------------------------------------
// knowledgeSearch（RAG）
// ---------------------------------------------------------------------------

export const KNOWLEDGE_SEARCH_DESCRIPTION =
  '在用户的知识库（RAG）中按内容语义检索资料片段，返回 results: [{ documentId, documentTitle, chunkIndex, content, score }]（score 为相似度，越大越相关）。当用户说"我知识库里…""根据我的资料/笔记""基于我沉淀的文档写一版"，或问题需要引用用户自有资料才能作答时使用。只依据返回片段作答并用 documentTitle 标注来源；results 为空表示知识库中没有相关资料，应如实告知。';

export const knowledgeSearchInputSchema = z.object({
  query: z
    .string()
    .min(1)
    .max(500)
    .describe('检索问句：用自然语言描述要找的内容（包含关键概念词效果更好）'),
  topK: z.int().min(1).max(8).optional().describe('返回片段数上限，默认 5')
});

export const knowledgeSearchOutputSchema = z.object({
  results: z.array(
    z.object({
      documentId: z.string(),
      documentTitle: z.string(),
      chunkIndex: z.number(),
      content: z.string(),
      score: z.number()
    })
  ),
  hint: z.string()
});

// ---------------------------------------------------------------------------
// askUser（客户端工具，无 execute）
// ---------------------------------------------------------------------------

export const ASK_USER_DESCRIPTION =
  '向用户提出 1-3 个澄清问题并等待回答（客户端会弹出选项卡，用户也可自行输入）。当关键创作参数缺失或有歧义、且显著影响产出结果时使用（如图片比例/风格、封面标题文案、视频方向/时长）。一次对话最多提问一轮；能从上下文推断或用户已明确指定时不要提问。';

export const askUserInputSchema = z.object({
  questions: z
    .array(
      z.object({
        question: z.string().min(1).max(200).describe('要问用户的问题（简短明确）'),
        choices: z
          .array(z.string().min(1).max(40))
          .min(2)
          .max(4)
          .describe('2-4 个简短、互斥的回答选项（用户也可自行输入其他答案）')
      })
    )
    .min(1)
    .max(3)
    .describe('要问的问题列表')
});

export const askUserOutputSchema = z
  .array(
    z.object({
      question: z.string(),
      answer: z.string()
    })
  )
  .describe('用户对每个问题的回答');

// ---------------------------------------------------------------------------
// loadSkill（按需加载技能）
// ---------------------------------------------------------------------------

export const LOAD_SKILL_DESCRIPTION =
  '加载一个专家技能（工作流/风格包）的完整指令。技能名称必须来自 system 中「可用技能」列表；当用户任务明显匹配某技能时，先加载再执行。历史中已加载过的技能正文可以沿用，但工具边界不跨请求保留：若本轮需要该技能的工具边界，必须重新调用本工具。加载后本次回复内按该技能的指令与工具边界工作；不要凭空假设技能内容。';

export const loadSkillInputSchema = z.object({
  name: z.string().min(1).max(50).describe('技能名称（必须与「可用技能」列表中的名称完全一致）')
});

export const loadSkillOutputSchema = z.object({
  id: z.string(),
  name: z.string(),
  instructions: z.string()
});

// ---------------------------------------------------------------------------
// 全量工具契约（历史校验 + UI 类型推导的单一来源）
// ---------------------------------------------------------------------------

/**
 * 服务端校验历史消息使用（无需 execute，与 Agent 内工具共享同一 description / schema）。
 * 恒为全量：历史消息可能含任意技能的工具调用，不能随技能边界过滤。
 */
export const agentToolContracts = {
  createAsset: tool({
    description: CREATE_ASSET_DESCRIPTION,
    inputSchema: createAssetInputSchema,
    outputSchema: textAssetOutputSchema
  }),
  createImageAsset: tool({
    description: CREATE_IMAGE_ASSET_DESCRIPTION,
    inputSchema: createImageAssetInputSchema,
    outputSchema: imageAssetOutputSchema
  }),
  editImageAsset: tool({
    description: EDIT_IMAGE_ASSET_DESCRIPTION,
    inputSchema: editImageAssetInputSchema,
    outputSchema: imageAssetOutputSchema
  }),
  createVideoAsset: tool({
    description: CREATE_VIDEO_ASSET_DESCRIPTION,
    inputSchema: createVideoAssetInputSchema,
    outputSchema: videoAssetOutputSchema
  }),
  createVideoFromImageAsset: tool({
    description: CREATE_VIDEO_FROM_IMAGE_ASSET_DESCRIPTION,
    inputSchema: createVideoFromImageAssetInputSchema,
    outputSchema: videoAssetOutputSchema
  }),
  knowledgeSearch: tool({
    description: KNOWLEDGE_SEARCH_DESCRIPTION,
    inputSchema: knowledgeSearchInputSchema,
    outputSchema: knowledgeSearchOutputSchema
  }),
  loadSkill: tool({
    description: LOAD_SKILL_DESCRIPTION,
    inputSchema: loadSkillInputSchema,
    outputSchema: loadSkillOutputSchema
  }),
  askUser: tool({
    description: ASK_USER_DESCRIPTION,
    inputSchema: askUserInputSchema,
    outputSchema: askUserOutputSchema
  })
};

/** 工具名 → UI 工具类型（InferUITools 推导 input/output） */
export type AgentChatTools = InferUITools<typeof agentToolContracts>;

/** 与全量契约对齐的 UI 消息类型（供 validateUIMessages 泛型推导 tools 校验类型） */
export type AgentValidationUIMessage = UIMessage<unknown, never, AgentChatTools>;
