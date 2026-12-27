import { describe, test, expect, beforeEach, vi } from 'vitest'
import {
  findMentionQuery,
  createMentionButton,
  insertMention,
  extractMentionedContent
} from '@/components/mentionUtils'

beforeEach(() => {
  document.body.replaceChildren()
})

describe('findMentionQuery @提及检测', () => {
  test('光标在 @ 之后的词上 → 返回关键字与位置', () => {
    expect(findMentionQuery('请 @编', 4)).toEqual({ keyword: '编', atIndex: 2 })
  })

  test('光标恰好在 @ 上(未输入关键字)不算', () => {
    expect(findMentionQuery('@', 0)).toBeNull()
  })

  test('@ 后紧跟光标(空关键字)有效', () => {
    expect(findMentionQuery('说 @', 3)).toEqual({ keyword: '', atIndex: 2 })
  })

  test('@ 后含空格或换行 → 提及已结束', () => {
    expect(findMentionQuery('@你好 世界', 6)).toBeNull()
    expect(findMentionQuery('@你好\n世界', 6)).toBeNull()
  })

  test('没有 @ → null;光标在 @ 前 → null', () => {
    expect(findMentionQuery('没有符号', 2)).toBeNull()
    expect(findMentionQuery('前置 @abc', 1)).toBeNull()
  })

  test('取最后一个 @(支持多次输入)', () => {
    expect(findMentionQuery('@ab @cd', 7)).toEqual({ keyword: 'cd', atIndex: 4 })
  })
})

describe('createMentionButton / insertMention', () => {
  const agent = { id: 'agent-001', name: '编程助手', tools: ['代码生成'] }

  test('按钮结构:不可编辑、带数据属性、工具图标回调', () => {
    const onTools = vi.fn()
    const btn = createMentionButton(agent, onTools)

    expect(btn.className).toBe('agent-mention-button')
    expect(btn.contentEditable).toBe('false')
    expect(btn.dataset.agentId).toBe('agent-001')

    const icon = btn.querySelector('.agent-icon-button')
    icon.click()
    expect(onTools).toHaveBeenCalledWith(agent, icon, expect.anything())
  })

  test('insertMention 替换 @关键字 为按钮,保留前后文', () => {
    const input = document.createElement('div')
    input.contentEditable = 'true'
    input.textContent = '请 @编 看看'
    document.body.appendChild(input)

    insertMention(input, agent, 2, '编', vi.fn())

    expect(input.querySelector('.agent-mention-button')).toBeTruthy()
    // 按钮后补一个空格 + 原文本「 看看」自带空格(与原实现行为一致)
    expect(input.textContent).toBe('请 编程助手📎  看看')
  })

  test('insertMention 处理结尾无后文的情况', () => {
    const input = document.createElement('div')
    input.textContent = '@编'
    document.body.appendChild(input)

    insertMention(input, agent, 0, '编', vi.fn())
    expect(input.textContent).toBe('编程助手📎 ')
  })
})

describe('extractMentionedContent 内容提取', () => {
  const agents = [
    { id: 'agent-001', name: '编程助手' },
    { id: 'agent-002', name: '数据分析师' }
  ]

  test('纯文本', () => {
    const input = document.createElement('div')
    input.textContent = '  帮我看下这个需求  '
    expect(extractMentionedContent(input, agents)).toEqual({ text: '帮我看下这个需求', mentions: [] })
  })

  test('文本 + 提及按钮:按钮计名称不计图标,只认已选中智能体', () => {
    const input = document.createElement('div')
    input.appendChild(document.createTextNode('请 '))
    input.appendChild(createMentionButton(agents[0], vi.fn()))
    input.appendChild(document.createTextNode(' '))
    // 未在选中列表里的按钮被忽略(连文本都不计)
    input.appendChild(createMentionButton({ id: 'ghost', name: '幽灵' }, vi.fn()))
    input.appendChild(document.createTextNode('处理'))

    const { text, mentions } = extractMentionedContent(input, agents)
    expect(text).toBe('请 编程助手 处理')
    expect(mentions).toEqual([{ id: 'agent-001', name: '编程助手' }])
  })

  test('空输入框', () => {
    const input = document.createElement('div')
    expect(extractMentionedContent(input, agents)).toEqual({ text: '', mentions: [] })
  })
})
