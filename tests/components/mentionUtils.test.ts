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
    // 制表符同样是终止符
    expect(findMentionQuery('@ab\tcd', 6)).toBeNull()
  })

  test('没有 @ → null;光标在 @ 前 → null', () => {
    expect(findMentionQuery('没有符号', 2)).toBeNull()
    expect(findMentionQuery('前置 @abc', 1)).toBeNull()
  })

  test('取最后一个 @(支持多次输入)', () => {
    expect(findMentionQuery('@ab @cd', 7)).toEqual({ keyword: 'cd', atIndex: 4 })
  })

  test('@ 前紧邻单词字符 → 非提及(邮箱场景)', () => {
    expect(findMentionQuery('a@b.com', 7)).toBeNull()
    expect(findMentionQuery('user@example.com', 16)).toBeNull()
    // @ 前是空格 → 正常提及
    expect(findMentionQuery('hi @a', 5)).toEqual({ keyword: 'a', atIndex: 3 })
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

    const icon = btn.querySelector('.agent-icon-button') as HTMLElement
    icon.click()
    expect(onTools).toHaveBeenCalledWith(agent, icon, expect.anything())
  })

  test('insertMention 只替换文本节点内的 @关键字,已有提及按钮不受影响(多 @ 场景)', () => {
    const input = document.createElement('div')
    document.body.appendChild(input)
    // 已有第一个提及
    input.appendChild(createMentionButton(agent, vi.fn()))
    // 光标所在文本节点:' 请 @编 看看',@ 在 index 3
    const tail = document.createTextNode(' 请 @编 看看')
    input.appendChild(tail)

    const second = { id: 'agent-002', name: '数据分析师' }
    insertMention(tail, second, 3, '编', vi.fn())

    // 第一个按钮存活,第二个按钮插入成功
    const buttons = input.querySelectorAll('.agent-mention-button')
    expect(buttons).toHaveLength(2)
    expect((buttons[0] as HTMLElement).dataset.agentId).toBe('agent-001')
    expect((buttons[1] as HTMLElement).dataset.agentId).toBe('agent-002')
    // 文本节点的前后被保留(空格叠加与原实现一致)
    expect(input.textContent).toContain('请')
    expect(input.textContent).toContain('看看')

    // 光标落在按钮后的空格文本节点 offset=1(jsdom 支持 anchorNode/anchorOffset)
    const selection = window.getSelection()
    expect(selection!.anchorNode).toBe(buttons[1].nextSibling)
    expect(selection!.anchorOffset).toBe(1)
  })

  test('insertMention 处理结尾无后文的情况', () => {
    const input = document.createElement('div')
    document.body.appendChild(input)
    const tail = document.createTextNode('@编')
    input.appendChild(tail)

    insertMention(tail, agent, 0, '编', vi.fn())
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

  test('块级容器与换行:平铺 div、嵌套 div、br', () => {
    const build = (html: string) => {
      const input = document.createElement('div')
      // 用 DOMParser 避免 innerHTML 直接赋值(防 XSS 告警,测试内静态字符串)
      const doc = new DOMParser().parseFromString(html, 'text/html')
      input.append(...doc.body.childNodes)
      return input
    }

    // 平铺两个 div(Chrome 每行一个 div 的常见形态)
    expect(extractMentionedContent(build('<div>a</div><div>b</div>'), []).text).toBe('a\nb')
    // 嵌套 div + 尾部文本(审计抓到的盲区:此前丢换行得 'atail')
    expect(extractMentionedContent(build('<div><div>a</div>tail</div>'), []).text).toBe('a\ntail')
    // br 换行
    expect(extractMentionedContent(build('<div>a<br>b</div>'), []).text).toBe('a\nb')
  })
})
