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
const { createMentionButton } = await import('@/components/mentionUtils')

beforeEach(async () => {
  await storage.__seed()
  vi.clearAllMocks()
  document.body.replaceChildren() // 清理上例残留的 teleport 浮层(popover/dialog 挂到 body)
})

async function mountChat() {
  const wrapper = mountView(AgentTeamChat, { props: { workspaceId: 1 } })
  await flushAsync()
  return wrapper
}

/** 模拟 contenteditable 输入:textContent 赋值后触发 input(jsdom 原生支持,无需 hack) */
async function typeText(wrapper, text) {
  const input = wrapper.find('[contenteditable]')
  input.element.textContent = text
  await input.trigger('input')
  return input
}

/** 用真实工厂在输入框里塞一个 @ 提及按钮 */
function appendMention(wrapper, agent) {
  const btn = createMentionButton(agent, vi.fn())
  wrapper.find('[contenteditable]').element.appendChild(btn)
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
    appendMention(wrapper, { id: 'agent-001', name: '编程助手' })
    appendMention(wrapper, { id: 'agent-003', name: '文档编写员' })
    const input = wrapper.find('[contenteditable]')
    input.element.appendChild(document.createTextNode('请处理'))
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

  test('保存群成员配置:关闭对话框并提示', async () => {
    const wrapper = await mountChat()
    await wrapper.find('.header-right button').trigger('click')
    await flushAsync()
    // 该对话框 append-to-body,内容真实 teleport 到 body
    const footerBtns = document.body.querySelectorAll('.el-dialog__footer button')
    footerBtns[footerBtns.length - 1].click()
    await flushAsync()

    expect(ElMessage.success).toHaveBeenCalledWith('智能体配置已保存')
    expect(wrapper.findComponent({ name: 'ElDialog' }).props('modelValue')).toBe(false)
  })

  test('AgentTab 更新选中列表透传到组件状态', async () => {
    const wrapper = await mountChat()
    await wrapper.find('.header-right button').trigger('click')
    await flushAsync()

    const agentTab = wrapper.findComponent({ name: 'AgentTab' })
    agentTab.vm.$emit('update:selected-agent-list', [{ id: 'agent-003', name: '文档编写员' }])
    await flushAsync()
    // 生效证据:@ 提及候选列表变为只剩文档编写员(经输入触发)
    const input = wrapper.find('[contenteditable]')
    input.element.textContent = '@'
    stubSelectionAtEnd(input.element)
    await input.trigger('input')
    await flushAsync()
    const names = wrapper.findAll('.mention-item').map(i => i.text())
    expect(names).toEqual(['文档编写员', '管理群成员'])
  })
})

describe('AgentTeamChat 窗口拖拽与缩放', () => {
  const dragHeader = async (wrapper, fromX, fromY) => {
    await wrapper.find('.chat-header').trigger('mousedown', { clientX: fromX, clientY: fromY })
  }

  test('拖动标题栏移动窗口并钳制在视口内', async () => {
    const wrapper = await mountChat()
    const chat = wrapper.find('.agent-team-chat')
    // 初始 x = innerWidth(1024) - 600 = 424, y = 100
    expect(chat.attributes('style')).toContain('left: 424px')

    await dragHeader(wrapper, 500, 150)
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 560, clientY: 180 }))
    await flushAsync()
    expect(chat.attributes('style')).toContain('left: 484px')
    expect(chat.attributes('style')).toContain('top: 130px')

    // 拖出右边界 → 钳制到 1024-500=524;拖出上边界 → 钳制到 64
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 5000, clientY: -500 }))
    await flushAsync()
    expect(chat.attributes('style')).toContain('left: 524px')
    expect(chat.attributes('style')).toContain('top: 64px')

    document.dispatchEvent(new MouseEvent('mouseup'))
    // 停止后不再响应
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 100, clientY: 100 }))
    await flushAsync()
    expect(chat.attributes('style')).toContain('left: 524px')
  })

  test('最大化状态下拖拽被忽略', async () => {
    const wrapper = await mountChat()
    await wrapper.find('.control-btn.maximize').trigger('click')
    await dragHeader(wrapper, 500, 150)
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 560, clientY: 180 }))
    await flushAsync()

    expect(wrapper.find('.agent-team-chat').attributes('style')).toContain('top: 64px')
    expect(wrapper.find('.agent-team-chat').attributes('style')).not.toContain('left: 484px')
  })

  test('从窗口控制按钮按下不触发拖拽', async () => {
    const wrapper = await mountChat()
    await wrapper.find('.control-btn.minimize').trigger('mousedown', { clientX: 10, clientY: 10 })
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 500, clientY: 500 }))
    await flushAsync()
    expect(wrapper.find('.agent-team-chat').attributes('style')).toContain('left: 424px')
  })

  test('向东拖宽,向西拖到最小宽度后钳制', async () => {
    const wrapper = await mountChat()
    const chat = wrapper.find('.agent-team-chat')

    await wrapper.find('.resize-handle.resize-e').trigger('mousedown', { clientX: 924 })
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 1024 }))
    await flushAsync()
    expect(chat.attributes('style')).toContain('width: 600px')
    document.dispatchEvent(new MouseEvent('mouseup'))

    await wrapper.find('.resize-handle.resize-e').trigger('mousedown', { clientX: 924 })
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 100 }))
    await flushAsync()
    expect(chat.attributes('style')).toContain('width: 400px') // 最小宽度钳制
    document.dispatchEvent(new MouseEvent('mouseup'))
  })

  test('向西拖动手柄同时改宽度与 x 坐标', async () => {
    const wrapper = await mountChat()
    await wrapper.find('.resize-handle.resize-w').trigger('mousedown', { clientX: 424 })
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 374 }))
    await flushAsync()

    const style = wrapper.find('.agent-team-chat').attributes('style')
    expect(style).toContain('width: 550px')
    expect(style).toContain('left: 374px')
    document.dispatchEvent(new MouseEvent('mouseup'))
  })

  test('东南角同时改宽高;西北角同时改 x/y/宽/高', async () => {
    const wrapper = await mountChat()
    await wrapper.find('.resize-handle.resize-se').trigger('mousedown', { clientX: 924, clientY: 700 })
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 974, clientY: 750 }))
    await flushAsync()
    let style = wrapper.find('.agent-team-chat').attributes('style')
    expect(style).toContain('width: 550px')
    expect(style).toContain('height: 650px')
    document.dispatchEvent(new MouseEvent('mouseup'))

    await wrapper.find('.resize-handle.resize-nw').trigger('mousedown', { clientX: 424, clientY: 100 })
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 394, clientY: 70 }))
    await flushAsync()
    style = wrapper.find('.agent-team-chat').attributes('style')
    expect(style).toContain('width: 580px')
    expect(style).toContain('left: 394px')
    expect(style).toContain('height: 680px')
    expect(style).toContain('top: 70px')
    document.dispatchEvent(new MouseEvent('mouseup'))
  })
})

/** 打桩 window.getSelection:jsdom 的 Selection 不维护 focusOffset,Range 无 getBoundingClientRect */
function stubSelectionAtEnd(el) {
  window.getSelection = () => ({
    get focusOffset() { return (el.textContent || '').length },
    getRangeAt: () => ({ getBoundingClientRect: () => ({ left: 0, bottom: 0 }) }),
    removeAllRanges: () => {},
    addRange: () => {}
  })
}

describe('AgentTeamChat @提及流程', () => {
  async function typeMention(wrapper, text) {
    const input = wrapper.find('[contenteditable]')
    input.element.textContent = text
    stubSelectionAtEnd(input.element)
    await input.trigger('input')
    await flushAsync()
    return input
  }

  test('输入 @ 弹出候选菜单并按关键字过滤', async () => {
    const wrapper = await mountChat()
    await typeMention(wrapper, '@')
    // 默认选中种子前两个智能体 → 两个候选 + 管理入口
    let names = wrapper.findAll('.mention-item').map(i => i.text())
    expect(names).toEqual(['编程助手', '数据分析师', '管理群成员'])

    await typeMention(wrapper, '@编')
    names = wrapper.findAll('.mention-item').map(i => i.text())
    expect(names).toEqual(['编程助手', '管理群成员'])
  })

  test('选择候选后插入提及按钮,智能体进入 mentionedAgents', async () => {
    const wrapper = await mountChat()
    await typeMention(wrapper, '请 @编')
    await wrapper.find('.mention-item').trigger('click')
    await flushAsync()

    const btn = wrapper.find('.agent-mention-button')
    expect(btn.exists()).toBe(true)
    expect(btn.attributes('data-agent-id')).toBe('agent-001')
    expect(wrapper.find('.mention-menu').exists()).toBe(false)
    // 发送按钮可用(mentions 参与 hasContent 判定见发送流程)
    expect(sendButton(wrapper).attributes('disabled')).toBeUndefined()
  })

  test('@ 后带空格时菜单不弹出', async () => {
    const wrapper = await mountChat()
    await typeMention(wrapper, '@ 你好')
    expect(wrapper.find('.mention-menu').exists()).toBe(false)
  })

  test('Escape 关闭菜单;失焦 200ms 后关闭', async () => {
    const wrapper = await mountChat()
    const input = await typeMention(wrapper, '@')
    expect(wrapper.find('.mention-menu').exists()).toBe(true)

    await input.trigger('keydown', { key: 'Escape' })
    await flushAsync()
    expect(wrapper.find('.mention-menu').exists()).toBe(false)

    await typeMention(wrapper, '@')
    expect(wrapper.find('.mention-menu').exists()).toBe(true)
    await input.trigger('blur')
    await new Promise(r => setTimeout(r, 250))
    await flushAsync()
    expect(wrapper.find('.mention-menu').exists()).toBe(false)
  })

  test('从提及菜单进入管理群成员', async () => {
    const wrapper = await mountChat()
    await typeMention(wrapper, '@')
    await wrapper.findAll('.mention-item').at(-1).trigger('click')
    await flushAsync()

    expect(wrapper.findComponent({ name: 'ElDialog' }).props('modelValue')).toBe(true)
    expect(wrapper.find('.mention-menu').exists()).toBe(false)
  })

  test('点击提及按钮的工具图标弹出 MCP 工具列表', async () => {
    const wrapper = await mountChat()
    await typeMention(wrapper, '请 @编')
    await wrapper.find('.mention-item').trigger('click')
    await flushAsync()

    wrapper.find('.agent-icon-button').element.click() // onclick 是原生赋值,直接原生派发
    await flushAsync(6)
    // el-popover 内容 teleport 到 body
    const toolsList = document.body.querySelector('.mcp-tools-list')
    expect(toolsList).toBeTruthy()
    expect(toolsList.querySelector('h4').textContent).toContain('编程助手')
    expect(toolsList.textContent).toContain('代码生成')
  })
})
