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
   * 发送消息:持久化用户消息,并对每个被 @ 的智能体生成模拟回复。
   * 回复通过 onReply 回调逐条推送(带阶梯延迟,保持群聊体感)。
   * @returns {Promise<Object>} 用户消息对象
   */
  async sendMessage(workspaceId, { text, mentions = [] }, onReply) {
    const userMessage = await messages.create({
      workspaceId,
      role: 'user',
      content: text,
      mentions: mentions.map(a => ({ id: a.id, name: a.name })),
      timestamp: new Date().toISOString()
    })

    mentions.forEach((agent, index) => {
      setTimeout(async () => {
        const reply = await messages.create({
          workspaceId,
          role: 'agent',
          agentName: agent.name,
          content: `收到您的消息，我是${agent.name}，正在为您处理...`,
          timestamp: new Date().toISOString()
        })
        onReply?.(reply)
      }, 300 + index * 500)
    })

    return userMessage
  }
}
