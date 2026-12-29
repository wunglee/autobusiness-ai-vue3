import { describe, test, expect, beforeEach, vi } from 'vitest'

vi.mock('@/storage/index.js', async () => {
  const { createMemoryDriverModule } = await import('../helpers/memoryDriver.js')
  return createMemoryDriverModule()
})

const storage = await import('@/storage/index.js')
const { chatApi } = await import('@/api/chatApi.js')

beforeEach(() => storage.__seed())

describe('chatApi.listMessages 按工作区过滤', () => {
  test('每个工作区只看到自己的欢迎消息', async () => {
    const ws1 = await chatApi.listMessages(1)
    expect(ws1).toHaveLength(1)
    expect(ws1[0].agentName).toBe('系统')

    expect(await chatApi.listMessages(2)).toHaveLength(1)
    expect(await chatApi.listMessages(3)).toHaveLength(0)
  })
})

describe('chatApi.sendMessage', () => {
  test('用户消息持久化,mentions 只保留 id/name', async () => {
    const userMsg = await chatApi.sendMessage(1, {
      text: '你好',
      mentions: [{ id: 'agent-001', name: '编程助手', extra: '被忽略的字段' }]
    })

    expect(userMsg.role).toBe('user')
    expect(userMsg.content).toBe('你好')
    expect(userMsg.mentions).toEqual([{ id: 'agent-001', name: '编程助手' }])

    const all = await chatApi.listMessages(1)
    expect(all).toHaveLength(2) // 欢迎消息 + 用户消息
  })
})

describe('chatApi.generateReplies(顺序生成,无需 fake timers)', () => {
  test('每个被 @ 的智能体生成一条回复,经 onReply 回调且落库', async () => {
    const replies = []
    await chatApi.generateReplies(1, [
      { id: 'agent-001', name: '编程助手' },
      { id: 'agent-003', name: '文档编写员' }
    ], (reply) => replies.push(reply))

    expect(replies).toHaveLength(2)
    expect(replies[0].content).toContain('编程助手')
    expect(replies[1].content).toContain('文档编写员')

    // 回复已持久化(欢迎消息 + 2 条回复)
    expect(await chatApi.listMessages(1)).toHaveLength(3)
  })

  test('无 mentions 时产生系统提示回复(避免消息石沉大海)', async () => {
    const replies = []
    await chatApi.generateReplies(1, [], r => replies.push(r))

    expect(replies).toHaveLength(1)
    expect(replies[0].agentName).toBe('系统')
    expect(replies[0].content).toContain('请使用 @ 提及')
    expect(await chatApi.listMessages(1)).toHaveLength(2) // 欢迎消息 + 提示
  })

  test('listMessages 兼容字符串 workspaceId(路由参数形态)', async () => {
    // 双向 String() 转换的防御行:此前数字 id 用例覆盖不到
    expect(await chatApi.listMessages('1')).toHaveLength(1)
    expect(await chatApi.listMessages('2')).toHaveLength(1)
  })
})
