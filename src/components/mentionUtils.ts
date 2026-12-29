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

  // @ 前面紧邻单词字符 → 不是提及(如邮箱 a@b.com)
  if (atIndex > 0 && /[\w.]/.test(text[atIndex - 1])) return null

  const afterAt = text.substring(atIndex + 1, cursorPos)
  // @ 后出现空白类字符(空格/换行/制表符)视为提及输入已结束
  if (/\s/.test(afterAt)) return null
  return { keyword: afterAt, atIndex }
}

/**
 * 创建提及按钮元素;onToolsClick 绑定在工具图标上。
 * 注意:生产代码仅经 insertMention 间接调用,此导出是给测试开的 API 口——勿当死代码删除。
 */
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

/**
 * 把提及按钮插入输入框:只替换 textNode 内的「@关键字」片段,其余节点
 * (包括已有的提及按钮)原样保留——不能用 textContent 拍平重建,那会摧毁已有提及。
 * 插入后光标移动到按钮之后。
 */
export function insertMention(
  textNode: Text,
  agent: MentionAgent,
  atIndex: number,
  keyword: string,
  onToolsClick: (agent: MentionAgent, iconEl: HTMLElement, e: MouseEvent) => void
): void {
  const text = textNode.textContent ?? ''
  const before = text.substring(0, atIndex)
  const after = text.substring(atIndex + keyword.length + 1)

  const frag = document.createDocumentFragment()
  if (before) frag.appendChild(document.createTextNode(before))
  const button = createMentionButton(agent, onToolsClick)
  frag.appendChild(button)
  // 按钮后补一个空格(after 自带前导空格时不重复补)
  frag.appendChild(document.createTextNode(after.startsWith(' ') ? after : ' ' + after))
  textNode.replaceWith(frag)

  // 光标移到按钮后的空格处(不是尾文本末尾——after 非空时那会越过剩余文本)
  const tail = button.nextSibling
  const selection = window.getSelection()
  if (tail && selection) {
    const range = document.createRange()
    range.setStart(tail, 1)
    range.collapse(true)
    selection.removeAllRanges()
    selection.addRange(range)
  }
}

export interface ExtractedContent {
  text: string
  mentions: Array<{ id: string | number; name: string }>
}

/**
 * 提取输入框内容:文本节点按原文计,提及按钮按其智能体名称计(不含工具图标字符);
 * 只认 selectedAgents 里存在的智能体(与发送语义一致)。
 * contenteditable 里 Shift+Enter 会产生 <br>/<div> 嵌套,递归处理并把块级边界折算成换行。
 */
export function extractMentionedContent(input: HTMLElement, selectedAgents: MentionAgent[]): ExtractedContent {
  let text = ''
  const mentions: Array<{ id: string | number; name: string }> = []

  const walk = (node: ChildNode) => {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.textContent
      return
    }
    if (!(node instanceof HTMLElement)) return
    if (node.classList.contains('agent-mention-button')) {
      const agent = selectedAgents.find(a => String(a.id) === String(node.dataset.agentId))
      if (agent) {
        mentions.push({ id: agent.id, name: agent.name })
        text += agent.name
      }
      return
    }
    if (node.tagName === 'BR') {
      text += '\n'
      return
    }
    // 块级容器(div/p):进入与离开都补换行(嵌套 div 是 Chrome 换行的真实形态),
    // 结尾多出的换行由最后的 trim 收掉
    const isBlock = ['DIV', 'P'].includes(node.tagName)
    if (isBlock && text && !text.endsWith('\n')) text += '\n'
    node.childNodes.forEach(walk)
    if (isBlock && text && !text.endsWith('\n')) text += '\n'
  }
  input.childNodes.forEach(walk)

  return { text: text.trim(), mentions }
}
