import { describe, test, expect, beforeEach, vi } from 'vitest'
import { mountView, flushAsync } from '../helpers/mountApp.js'

vi.mock('@/storage/index.js', async () => {
  const { createMemoryDriverModule } = await import('../helpers/memoryDriver.js')
  return createMemoryDriverModule()
})

vi.mock('element-plus', async (importOriginal) => {
  const actual = await importOriginal()
  const { createMessageStubs } = await import('../helpers/messageStubs.js')
  return { ...actual, ...createMessageStubs() }
})

const storage = await import('@/storage/index.js')
const { ElMessage } = await import('element-plus')
const { default: AgentTeamChat } = await import('@/views/Workspace/AgentTeamChat.vue')

beforeEach(async () => {
  await storage.__seed()
  vi.clearAllMocks()
})

async function mountChat() {
  const wrapper = mountView(AgentTeamChat, { props: { workspaceId: 1 } })
  await flushAsync()
  return wrapper
}

/** 模拟 contenteditable 输入:写 innerText 后触发 input */
async function typeText(wrapper, text) {
  const input = wrapper.find('[contenteditable]')
  input.element.innerText = text
  await input.trigger('input')
  return input
}

/** 在输入框里塞一个 @ 提及按钮(模拟 selectMention 的产出) */
function appendMention(wrapper, agentId, agentName) {
  const span = document.createElement('span')
  span.className = 'agent-mention-button'
  span.dataset.agentId = agentId
  span.dataset.agentName = agentName
  span.textContent = agentName
  wrapper.find('[contenteditable]').element.appendChild(span)
}

const sendButton = (w) => w.find('.input-area button')

describe('AgentTeamChat 加载与展示', () => {
  test('挂载后加载欢迎消息并渲染标题', async () => {
    const wrapper = await mountChat()

    expect(wrapper.find('.chat-title').text()).toBe('智能体团队')
    const messages = wrapper.findAll('.message-item')
    expect(messages).toHaveLength(1)
    expect(messages[0].classes()).toContain('agent-message')
    expect(messages[0].text()).toContain('欢迎使用智能体团队群聊')
    expect(messages[0].find('.agent-name').text()).toBe('系统')
  })

  test('输入为空时发送按钮禁用,输入内容后启用', async () => {
    const wrapper = await mountChat()
    expect(sendButton(wrapper).attributes('disabled')).toBeDefined()

    await typeText(wrapper, '你好')
    expect(sendButton(wrapper).attributes('disabled')).toBeUndefined()
  })
})

describe('AgentTeamChat 发送消息', () => {
  test('点击发送后用户消息上屏并落库,输入框清空', async () => {
    const wrapper = await mountChat()
    const input = await typeText(wrapper, '帮我看下这个需求')
    await sendButton(wrapper).trigger('click')
    await flushAsync()

    const userMsg = wrapper.find('.user-message')
    expect(userMsg.exists()).toBe(true)
    expect(userMsg.text()).toContain('帮我看下这个需求')
    expect(input.element.textContent).toBe('')
    // 发送后按钮回到禁用态
    expect(sendButton(wrapper).attributes('disabled')).toBeDefined()

    const saved = storage.__peek('chatMessages')
    expect(saved).toHaveLength(3) // 2 条欢迎消息 + 1 条用户消息
    expect(saved[2]).toMatchObject({ workspaceId: 1, role: 'user', content: '帮我看下这个需求', mentions: [] })
  })

  test('回车键触发发送', async () => {
    const wrapper = await mountChat()
    const input = await typeText(wrapper, '回车发送的内容')
    await input.trigger('keydown', { key: 'Enter' })
    await flushAsync()

    expect(wrapper.find('.user-message').text()).toContain('回车发送的内容')
    expect(storage.__peek('chatMessages')).toHaveLength(3)
  })

  test('空内容回车不发送(提取逻辑守卫分支)', async () => {
    const wrapper = await mountChat()
    const input = wrapper.find('[contenteditable]')
    await input.trigger('keydown', { key: 'Enter' })
    await flushAsync()

    expect(wrapper.find('.user-message').exists()).toBe(false)
    expect(storage.__peek('chatMessages')).toHaveLength(2)
  })

  test('携带 @ 提及发送后被提及智能体回复', async () => {
    const wrapper = await mountChat()
    // 默认选中前两个智能体(agent-001/002),agent-003 不在其中
    appendMention(wrapper, 'agent-001', '编程助手')
    appendMention(wrapper, 'agent-003', '文档编写员')
    const input = wrapper.find('[contenteditable]')
    input.element.appendChild(document.createTextNode('请处理'))
    // jsdom 未实现 innerText,组件读它取文本;赋为自有属性模拟浏览器行为
    input.element.innerText = '编程助手 文档编写员 请处理'
    await input.trigger('input')
    await sendButton(wrapper).trigger('click')
    await flushAsync()

    // mentions 只保留 selectedAgentList 里的 agent-001 → 只有编程助手回复
    const agentMsgs = wrapper.findAll('.agent-message')
    expect(agentMsgs).toHaveLength(2) // 欢迎消息 + 1 条回复
    expect(agentMsgs[1].text()).toContain('收到您的消息，我是编程助手')

    const saved = storage.__peek('chatMessages')
    const userMsg = saved.find(m => m.role === 'user')
    expect(userMsg.mentions).toEqual([{ id: 'agent-001', name: '编程助手' }])
    const reply = saved.find(m => m.role === 'agent' && m.agentName === '编程助手')
    expect(reply).toBeDefined()
    expect(reply.workspaceId).toBe(1)
  })
})

describe('AgentTeamChat 窗口控制', () => {
  test('点击最小化按钮抛出 minimize 事件', async () => {
    const wrapper = await mountChat()
    await wrapper.find('.control-btn.minimize').trigger('click')
    expect(wrapper.emitted('minimize')).toHaveLength(1)
  })

  test('最大化切换后隐藏调整手柄,再次点击还原', async () => {
    const wrapper = await mountChat()
    expect(wrapper.findAll('.resize-handle')).toHaveLength(8)

    await wrapper.find('.control-btn.maximize').trigger('click')
    expect(wrapper.classes()).toContain('maximized')
    expect(wrapper.find('.resize-handle').exists()).toBe(false)

    await wrapper.find('.control-btn.maximize').trigger('click')
    expect(wrapper.classes()).not.toContain('maximized')
    expect(wrapper.findAll('.resize-handle')).toHaveLength(8)
  })

  test('点击设置按钮打开群成员管理对话框', async () => {
    const wrapper = await mountChat()
    await wrapper.find('.header-right button').trigger('click')
    await flushAsync()

    expect(wrapper.findComponent({ name: 'ElDialog' }).props('modelValue')).toBe(true)
    wrapper.unmount()
  })
})
