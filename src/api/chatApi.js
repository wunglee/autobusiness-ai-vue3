import { createCrud } from './crud.js'
import { COLLECTIONS } from '@/storage/driver.js'

// 写并发安全由 crud 的写队列统一承担(见 crud.js)
const messages = createCrud(COLLECTIONS.CHAT_MESSAGES)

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
    return messages.create({
      workspaceId,
      role: 'user',
      content: text,
      mentions: mentions.map(a => ({ id: a.id, name: a.name })),
      timestamp: new Date().toISOString()
    })
  },

  /**
   * 生成模拟回复:每个被 @ 的智能体一条,按序落库并经 onReply 推送。
   * 未 @ 任何人时给一条系统提示,避免用户消息石沉大海。
   * localDriver 有固定写延迟时回复呈阶梯式到达;切 httpDriver 后到达节奏
   * 由真实网络决定(不保证阶梯感)。
   * 页面可不 await 本方法(后台回复),测试可 await(确定性)。
   */
  async generateReplies(workspaceId, mentions, onReply) {
    if (!mentions.length) {
      const tip = await messages.create({
        workspaceId,
        role: 'agent',
        agentName: '系统',
        content: '请使用 @ 提及至少一个智能体，否则无人处理您的消息',
        timestamp: new Date().toISOString()
      })
      onReply?.(tip)
      return
    }

    for (const agent of mentions) {
      const reply = await messages.create({
        workspaceId,
        role: 'agent',
        agentName: agent.name,
        content: `收到您的消息，我是${agent.name}，正在为您处理...`,
        timestamp: new Date().toISOString()
      })
      onReply?.(reply)
    }
  }
}
