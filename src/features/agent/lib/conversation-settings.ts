interface ExpectedConversationSettings {
  expectedModel?: unknown;
}

/**
 * 会话级设置握手：模型仍随会话持久化，发送前校验客户端显示的模型与服务端一致，
 * 避免「切换模型保存失败但界面已切换」导致用错模型计费。
 * 技能不属于会话设置，也不由输入区选择（由模型按需自动发现），故不参与握手。
 */
export function matchesConversationSettings(
  expected: ExpectedConversationSettings,
  actual: { model: string }
): boolean {
  return expected.expectedModel === undefined || expected.expectedModel === actual.model;
}
