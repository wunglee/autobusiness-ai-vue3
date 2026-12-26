import { createCrud } from './crud.js'
import { COLLECTIONS } from '@/storage/driver.js'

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
   * 每条回复的写库延迟由 storage driver 承担,天然形成阶梯式到达。
   * 页面可不 await 本方法(后台回复),测试可 await(确定性)。
   */
  async generateReplies(workspaceId, mentions, onReply) {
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
