import { createCrud } from './crud.js'
import { COLLECTIONS } from '@/storage/driver.js'

const messages = createCrud(COLLECTIONS.CHAT_MESSAGES)

/**
 * 写操作串行化:当前驱动是「整集读出→push→整集覆盖写」模型,
 * 页面不 await 的后台回复与用户连续发送会交错读写,后写覆盖先写导致丢消息。
 * 用 promise 队列把写操作串起来(换 httpDriver 后可移除)。
 */
let writeQueue = Promise.resolve()
const enqueueWrite = (fn) => {
  const p = writeQueue.then(fn)
  writeQueue = p.catch(() => {}) // 队列本身不失败,错误随 p 返回给调用方
  return p
}

export const chatApi = {
  /** 某工作区的聊天记录 */
  async listMessages(workspaceId) {
    const all = await messages.list()
    return all.filter(m => String(m.workspaceId) === String(workspaceId))
  },

  /**
   * 发送消息:持久化用户消息,mentions 只保留 id/name。
   * @returns {Promise<Object>} 用户消息对象
   */
  async sendMessage(workspaceId, { text, mentions = [] }) {
    return enqueueWrite(() => messages.create({
      workspaceId,
      role: 'user',
      content: text,
      mentions: mentions.map(a => ({ id: a.id, name: a.name })),
      timestamp: new Date().toISOString()
    }))
  },

  /**
   * 生成模拟回复:每个被 @ 的智能体一条,按序落库并经 onReply 推送。
   * 未 @ 任何人时给一条系统提示,避免用户消息石沉大海。
   * 每条回复的写库延迟由 storage driver 承担,天然形成阶梯式到达。
   * 页面可不 await 本方法(后台回复),测试可 await(确定性)。
   */
  async generateReplies(workspaceId, mentions, onReply) {
    if (!mentions.length) {
      const tip = await enqueueWrite(() => messages.create({
        workspaceId,
        role: 'agent',
        agentName: '系统',
        content: '请使用 @ 提及至少一个智能体，否则无人处理您的消息',
        timestamp: new Date().toISOString()
      }))
      onReply?.(tip)
      return
    }

    for (const agent of mentions) {
      const reply = await enqueueWrite(() => messages.create({
        workspaceId,
        role: 'agent',
        agentName: agent.name,
        content: `收到您的消息，我是${agent.name}，正在为您处理...`,
        timestamp: new Date().toISOString()
      }))
      onReply?.(reply)
    }
  }
}
