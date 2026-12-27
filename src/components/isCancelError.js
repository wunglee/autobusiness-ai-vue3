/**
 * 错误反馈的公共判定。
 *
 * ElMessageBox.confirm/prompt 在用户取消或关闭时 reject 字符串 'cancel'/'close'
 * (测试替身 messageStubs 用 Error('cancel') 模拟同一语义)。
 * 只有这类值才允许静默忽略;其余错误必须提示用户。
 */
export const isCancelError = (e) =>
  e === 'cancel' || e === 'close' || e?.message === 'cancel' || e?.message === 'close'
