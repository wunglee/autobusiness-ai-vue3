import { ref, computed } from 'vue'
import { findMentionQuery, insertMention, extractMentionedContent } from '@/components/mentionUtils'

/**
 * @提及输入交互(AgentTeamChat.vue 拆分件):
 * DOM Selection 探测、候选菜单定位/开关、提及按钮插入、内容提取全部内聚在这里;
 * 宿主只提供输入框 ref、候选数据源(selectedAgentList)与两个回调
 * (onSend 发送、onShowAgentTools 展示工具气泡),不感知任何 Selection 细节。
 */
export function useMentionInput({ messageInput, hasContent, selectedAgentList, onSend, onShowAgentTools }) {
  const showMentionMenu = ref(false)
  const mentionMenuStyle = ref({})
  const mentionKeyword = ref('')
  const currentMentionPosition = ref(0)
  const currentMentionNode = ref(null) // @ 所在的文本节点(多提及场景必须按节点定位)

  // 过滤的智能体列表（用于@提及）
  const filteredAgents = computed(() => {
    if (!mentionKeyword.value) return selectedAgentList.value
    const keyword = mentionKeyword.value.toLowerCase()
    return selectedAgentList.value.filter(agent =>
        agent.name.toLowerCase().includes(keyword)
    )
  })

  // 显示@提及菜单
  const showMentionMenuAtCursor = () => {
    const selection = window.getSelection()
    const range = selection.getRangeAt(0)
    const rect = range.getBoundingClientRect()
    const chatRect = messageInput.value.getBoundingClientRect()

    mentionMenuStyle.value = {
      left: `${rect.left - chatRect.left}px`,
      bottom: `${chatRect.bottom - rect.bottom + 30}px`
    }
    showMentionMenu.value = true
  }

  // 输入处理
  const handleInput = () => {
    const text = messageInput.value.textContent ?? ''
    hasContent.value = text.trim().length > 0

    // 检测@符号:以光标所在的文本节点为作用域(已有提及按钮会污染整体 textContent 的偏移)
    const selection = window.getSelection()
    const node = selection?.focusNode
    const inInput = node && node.nodeType === Node.TEXT_NODE && messageInput.value.contains(node)
    const query = inInput ? findMentionQuery(node.textContent ?? '', selection.focusOffset) : null

    if (query) {
      mentionKeyword.value = query.keyword
      currentMentionPosition.value = query.atIndex
      currentMentionNode.value = node
      showMentionMenuAtCursor()
    } else {
      showMentionMenu.value = false
    }
  }

  // 选择提及的智能体
  const selectMention = (agent) => {
    if (currentMentionNode.value) {
      insertMention(
        currentMentionNode.value,
        agent,
        currentMentionPosition.value,
        mentionKeyword.value,
        (a, iconEl) => onShowAgentTools(a, iconEl)
      )
    }
    showMentionMenu.value = false
    hasContent.value = true
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      // @菜单打开时 Enter 是"选中首个候选",不是发送(否则半截 @关键字 被原文发出)
      if (showMentionMenu.value && filteredAgents.value.length > 0) {
        selectMention(filteredAgents.value[0])
        return
      }
      onSend()
    } else if (e.key === 'Escape' && showMentionMenu.value) {
      showMentionMenu.value = false
    }
  }

  const handleBlur = () => {
    // 延迟关闭，以便点击菜单项
    setTimeout(() => {
      showMentionMenu.value = false
    }, 200)
  }

  // 提取消息内容(文本节点 + 提及按钮,只认已选中的智能体)
  const extractMessageContent = () => {
    return extractMentionedContent(messageInput.value, selectedAgentList.value)
  }

  return {
    showMentionMenu,
    mentionMenuStyle,
    filteredAgents,
    handleInput,
    handleKeyDown,
    handleBlur,
    selectMention,
    extractMessageContent
  }
}
