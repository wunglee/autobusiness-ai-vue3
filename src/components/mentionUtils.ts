/**
 * @提及的解析与 DOM 手术 —— 从 AgentTeamChat 抽离的纯逻辑。
 * 与 Selection/Range API 解耦:光标位置由调用方传入,全部可在 jsdom 中直接单测。
 */

export interface MentionAgent {
  id: string | number
  name: string
  tools?: string[]
}

export interface MentionQuery {
  keyword: string
  atIndex: number
}

/** 检测光标前是否处于 @提及输入态;不是则返回 null */
export function findMentionQuery(text: string, cursorPos: number): MentionQuery | null {
  const textBeforeCursor = text.substring(0, cursorPos)
  const atIndex = textBeforeCursor.lastIndexOf('@')
  if (atIndex === -1 || cursorPos <= atIndex) return null
  const afterAt = text.substring(atIndex + 1, cursorPos)
  // @ 后出现空格或换行视为提及输入已结束
  if (afterAt.includes(' ') || afterAt.includes('\n')) return null
  return { keyword: afterAt, atIndex }
}

/** 创建提及按钮元素;onToolsClick 绑定在工具图标上 */
export function createMentionButton(
  agent: MentionAgent,
  onToolsClick: (agent: MentionAgent, iconEl: HTMLElement, e: MouseEvent) => void
): HTMLSpanElement {
  const button = document.createElement('span')
  button.className = 'agent-mention-button'
  button.contentEditable = 'false'
  button.dataset.agentId = String(agent.id)
  button.dataset.agentName = agent.name

  const nameSpan = document.createElement('span')
  nameSpan.textContent = agent.name

  const iconSpan = document.createElement('span')
  iconSpan.className = 'agent-icon-button'
  iconSpan.textContent = '📎'
  iconSpan.addEventListener('click', (e) => {
    e.stopPropagation()
    onToolsClick(agent, iconSpan, e as MouseEvent)
  })

  button.appendChild(nameSpan)
  button.appendChild(iconSpan)
  return button
}

/** 把提及按钮插入输入框,替换「@关键字」文本段 */
export function insertMention(
  input: HTMLElement,
  agent: MentionAgent,
  atIndex: number,
  keyword: string,
  onToolsClick: (agent: MentionAgent, iconEl: HTMLElement, e: MouseEvent) => void
): void {
  const text = input.textContent ?? ''
  const before = text.substring(0, atIndex)
  const after = text.substring(atIndex + keyword.length + 1)

  input.replaceChildren(
    document.createTextNode(before),
    createMentionButton(agent, onToolsClick),
    document.createTextNode(' ')
  )
  if (after) {
    input.appendChild(document.createTextNode(after))
  }
}

export interface ExtractedContent {
  text: string
  mentions: Array<{ id: string | number; name: string }>
}

/**
 * 提取输入框内容:文本节点按原文计,提及按钮按其智能体名称计(不含工具图标字符);
 * 只认 selectedAgents 里存在的智能体(与发送语义一致)。
 */
export function extractMentionedContent(input: HTMLElement, selectedAgents: MentionAgent[]): ExtractedContent {
  let text = ''
  const mentions: Array<{ id: string | number; name: string }> = []

  for (const node of Array.from(input.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.textContent
      continue
    }
    if (node instanceof HTMLElement && node.classList.contains('agent-mention-button')) {
      const agent = selectedAgents.find(a => String(a.id) === String(node.dataset.agentId))
      if (agent) {
        mentions.push({ id: agent.id, name: agent.name })
        text += agent.name
      }
    }
  }
  return { text: text.trim(), mentions }
}
