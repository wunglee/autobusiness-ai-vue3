<template>
  <div
      class="agent-team-chat"
      :style="panelStyle"
      :class="{ 'maximized': isMaximized }"
  >
    <!-- 标题栏 -->
    <div
        class="chat-header"
        @mousedown="startDrag($event, '.window-controls')"
    >
      <div class="header-left">
        <div class="window-controls">
          <button class="control-btn minimize" @click="handleMinimize" title="最小化">
            <span></span>
          </button>
          <button class="control-btn maximize" @click="toggleMaximize" title="最大化">
            <span></span>
          </button>
        </div>
        <h3 class="chat-title">智能体团队</h3>
      </div>
      <div class="header-right">
        <el-button size="small" :icon="Setting" circle  @click="openAgentManager" />
      </div>
    </div>

    <!-- 对话区域 -->
    <div class="chat-body" ref="chatBody">
      <div class="message-list">
        <div
            v-for="message in messages"
            :key="message.id"
            class="message-item"
            :class="{ 'user-message': message.role === 'user', 'agent-message': message.role === 'agent' }"
        >
          <div class="message-avatar" v-if="message.role === 'agent'">
            <el-icon><Monitor /></el-icon>
          </div>
          <div class="message-content">
            <div class="message-header" v-if="message.role === 'agent'">
              <span class="agent-name">{{ message.agentName }}</span>
              <span class="message-time">{{ formatTime(message.timestamp) }}</span>
            </div>
            <div class="message-text">{{ message.content }}</div>
          </div>
          <div class="message-avatar" v-if="message.role === 'user'">
            <el-icon><User /></el-icon>
          </div>
        </div>
      </div>
    </div>

    <!-- 输入区域 -->
    <div class="chat-footer">
      <div class="input-area">
        <div
            ref="messageInput"
            class="message-input"
            contenteditable="true"
            @input="handleInput"
            @keydown="handleKeyDown"
            @blur="handleBlur"
            @paste="handlePaste"
            :placeholder="inputPlaceholder"
        ></div>
        <el-button
            type="primary"
            @click="sendMessage"
            :disabled="!hasContent"
        >
          发送
        </el-button>
      </div>
    </div>

    <!-- @提及菜单 -->
    <div
        v-if="showMentionMenu"
        class="mention-menu"
        :style="mentionMenuStyle"
    >
      <div class="mention-list">
        <div
            v-for="agent in filteredAgents"
            :key="agent.id"
            class="mention-item"
            @click="selectMention(agent)"
        >
          <el-icon class="agent-icon"><Avatar /></el-icon>
          <span>{{ agent.name }}</span>
        </div>
        <el-divider />
        <div class="mention-item" @click="openAgentManager">
          <el-icon><Setting /></el-icon>
          <span>管理群成员</span>
        </div>
      </div>
    </div>

    <!-- MCP工具列表弹出层 -->
    <el-popover
        v-model:visible="showToolsPopover"
        placement="top"
        width="300"
        trigger="click"
        :virtual-ref="toolsButtonRef"
        virtual-triggering
    >
      <div class="mcp-tools-list">
        <h4>{{ currentAgent?.name }} - MCP工具</h4>
        <el-divider />
        <div v-for="tool in currentAgentTools" :key="tool.id" class="tool-item">
          <el-icon><Tools /></el-icon>
          <span>{{ tool.name }}</span>
        </div>
      </div>
    </el-popover>

    <!-- 调整大小手柄 -->
    <div
        v-if="!isMaximized"
        class="resize-handle resize-n"
        @mousedown="startResize('n')"
    ></div>
    <div
        v-if="!isMaximized"
        class="resize-handle resize-e"
        @mousedown="startResize('e')"
    ></div>
    <div
        v-if="!isMaximized"
        class="resize-handle resize-s"
        @mousedown="startResize('s')"
    ></div>
    <div
        v-if="!isMaximized"
        class="resize-handle resize-w"
        @mousedown="startResize('w')"
    ></div>
    <div
        v-if="!isMaximized"
        class="resize-handle resize-ne"
        @mousedown="startResize('ne')"
    ></div>
    <div
        v-if="!isMaximized"
        class="resize-handle resize-se"
        @mousedown="startResize('se')"
    ></div>
    <div
        v-if="!isMaximized"
        class="resize-handle resize-sw"
        @mousedown="startResize('sw')"
    ></div>
    <div
        v-if="!isMaximized"
        class="resize-handle resize-nw"
        @mousedown="startResize('nw')"
    ></div>

    <!-- 智能体管理对话框 -->
    <el-dialog
        v-model="showAgentManager"
        title="管理群成员"
        width="900px"
        :append-to-body="true"
    >
      <AgentTab
          :selected-agent-list="selectedAgentList"
          :global-agents="allAgents"
          :show-transfer-buttons="true"
          @update:selected-agent-list="updateSelectedAgents"
      />

      <template #footer>
        <el-button @click="showAgentManager = false">取消</el-button>
        <el-button type="primary" @click="saveAgentSelection">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, nextTick, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import {
  Monitor,
  User,
  Avatar,
  Setting,
  Tools
} from '@element-plus/icons-vue'
import AgentTab from '../Workspace/ConfigTabs/AgentTab.vue'
import { agentApi, chatApi } from '@/api'
import { useFloatingWindow } from '@/components/useFloatingWindow'
import { findMentionQuery, insertMention, extractMentionedContent } from '@/components/mentionUtils'

// Props
const props = defineProps({
  workspaceId: {
    type: [String, Number],
    required: true
  }
})

// 响应式数据
const messages = ref([])
const messageInput = ref(null)
const chatBody = ref(null)
const inputPlaceholder = '输入消息，使用 @ 提及智能体...'
const hasContent = ref(false)

// @提及相关
const showMentionMenu = ref(false)
const mentionMenuStyle = ref({})
const mentionKeyword = ref('')
const currentMentionPosition = ref(0)
const currentMentionNode = ref(null) // @ 所在的文本节点(多提及场景必须按节点定位)

// 智能体列表(来自全局智能体配置)
const allAgents = ref([])

const selectedAgentList = ref([])

const showAgentManager = ref(false)

// MCP工具相关
const showToolsPopover = ref(false)
const currentAgent = ref(null)
const currentAgentTools = ref([])
const toolsButtonRef = ref(null)

// 浮动窗口:拖拽/缩放/最大化全部由组合式函数承担
const {
  position,
  isMaximized,
  panelStyle,
  toggleMaximize,
  startDrag,
  startResize
} = useFloatingWindow({
  initial: { x: window.innerWidth - 600, y: 100, width: 500, height: 600 }
})

// Emits
const emit = defineEmits(['minimize'])

// 过滤的智能体列表（用于@提及）
const filteredAgents = computed(() => {
  if (!mentionKeyword.value) return selectedAgentList.value
  const keyword = mentionKeyword.value.toLowerCase()
  return selectedAgentList.value.filter(agent =>
      agent.name.toLowerCase().includes(keyword)
  )
})

// 窗口控制方法
const handleMinimize = () => {
  emit('minimize')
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

const handleKeyDown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    // @菜单打开时 Enter 是"选中首个候选",不是发送(否则半截 @关键字 被原文发出)
    if (showMentionMenu.value && filteredAgents.value.length > 0) {
      selectMention(filteredAgents.value[0])
      return
    }
    sendMessage()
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

// 粘贴只进纯文本:contenteditable 默认会把富文本 HTML 直接插入活动 DOM,
// 含 <img onerror> 之类的粘贴内容会立即执行(self-XSS),进而可被利用窃取 localStorage
const handlePaste = (e) => {
  e.preventDefault()
  const text = e.clipboardData?.getData('text/plain') || ''
  document.execCommand('insertText', false, text)
}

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

// 选择提及的智能体
const selectMention = (agent) => {
  if (currentMentionNode.value) {
    insertMention(
      currentMentionNode.value,
      agent,
      currentMentionPosition.value,
      mentionKeyword.value,
      (a, iconEl) => showAgentTools(a, iconEl)
    )
  }
  showMentionMenu.value = false
  hasContent.value = true
}

// 显示智能体工具
const showAgentTools = (agent, buttonElement) => {
  currentAgent.value = agent
  currentAgentTools.value = agent.tools.map((tool, index) => ({
    id: index + 1,
    name: tool
  }))
  toolsButtonRef.value = buttonElement
  showToolsPopover.value = true
}

// 打开智能体管理
const openAgentManager = () => {
  showMentionMenu.value = false
  showAgentManager.value = true
}

// 更新选中的智能体列表
const updateSelectedAgents = (newAgents) => {
  selectedAgentList.value = newAgents
}

// 保存智能体配置
const saveAgentSelection = () => {
  showAgentManager.value = false
  ElMessage.success('智能体配置已保存')
}

// 发送消息(持久化与模拟回复在 chatApi;回复不 await,后台逐条到达)
const sending = ref(false)
const sendMessage = async () => {
  if (sending.value) return // in-flight 守卫:连点/连按 Enter 不重复落库
  const content = extractMessageContent()
  if (!content.text.trim() && content.mentions.length === 0) return

  sending.value = true
  let userMessage
  try {
    userMessage = await chatApi.sendMessage(props.workspaceId, {
      text: content.text,
      mentions: content.mentions
    })
  } catch (e) {
    // 落库失败不能静默:输入保留,提示用户
    ElMessage.error('发送失败，请重试')
    sending.value = false
    return
  }
  sending.value = false
  messages.value.push(userMessage)

  chatApi.generateReplies(props.workspaceId, content.mentions, (reply) => {
    messages.value.push(reply)
    scrollToBottom()
  }).catch(() => ElMessage.error('回复生成失败')) // 后台回复落库失败不能静默

  // 清空输入框(textContent 等效清空所有子节点,避免 innerHTML)
  messageInput.value.textContent = ''
  hasContent.value = false

  scrollToBottom()
}

// 提取消息内容(文本节点 + 提及按钮,只认已选中的智能体)
const extractMessageContent = () => {
  return extractMentionedContent(messageInput.value, selectedAgentList.value)
}

const scrollToBottom = () => {
  nextTick(() => {
    if (chatBody.value) {
      chatBody.value.scrollTop = chatBody.value.scrollHeight
    }
  })
}

const formatTime = (timestamp) => {
  return new Date(timestamp).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit'
  })
}

// 生命周期
onMounted(async () => {
  try {
    // 加载智能体与历史消息
    allAgents.value = await agentApi.list()
    messages.value = await chatApi.listMessages(props.workspaceId)

    // 初始化选中的智能体（默认选中前两个）
    selectedAgentList.value = allAgents.value.slice(0, 2)
  } catch (e) {
    ElMessage.error('聊天记录加载失败')
  }
})
</script>

<style scoped>
.agent-team-chat {
  position: fixed;
  background: white;
  border-radius: 8px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
  display: flex;
  flex-direction: column;
  z-index: 1000;
  transition: none;
}

.agent-team-chat.maximized {
  border-radius: 0;
}

.chat-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  background: #f0f2f5;
  border-bottom: 1px solid #e4e7ed;
  border-radius: 8px 8px 0 0;
  cursor: move;
  user-select: none;
}

.maximized .chat-header {
  border-radius: 0;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.window-controls {
  display: flex;
  gap: 8px;
}

.control-btn {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: none;
  cursor: pointer;
  position: relative;
  transition: opacity 0.2s;
}

.control-btn:hover {
  opacity: 0.8;
}

.control-btn.minimize {
  background: #ffbd2e;
}

.control-btn.maximize {
  background: #27c93f;
}

.control-btn.minimize span {
  position: absolute;
  left: 2px;
  top: 8px;
  width: 10px;
  height: 2px;
  background: rgba(0, 0, 0, 0.5);
}

.control-btn.maximize span {
  position: absolute;
  left: 3px;
  top: 3px;
  width: 8px;
  height: 8px;
  border: 2px solid rgba(0, 0, 0, 0.5);
  border-radius: 1px;
}

.chat-title {
  margin: 0;
  font-size: 16px;
  font-weight: 500;
  color: #303133;
}

.chat-body {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
  background: #fafbfc;
}

.message-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.message-item {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}

.user-message {
  flex-direction: row-reverse;
}

.message-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.agent-message .message-avatar {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
}

.user-message .message-avatar {
  background: #409eff;
  color: white;
}

.message-content {
  max-width: 70%;
  background: white;
  padding: 12px 16px;
  border-radius: 12px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
}

.user-message .message-content {
  background: #409eff;
  color: white;
}

.message-header {
  display: flex;
  justify-content: space-between;
  margin-bottom: 4px;
  font-size: 12px;
  color: #909399;
}

.agent-name {
  font-weight: 500;
  color: #667eea;
}

.message-text {
  line-height: 1.5;
}

.chat-footer {
  border-top: 1px solid #e4e7ed;
  background: white;
  padding: 12px;
  border-radius: 0 0 8px 8px;
  position: relative;
}

.maximized .chat-footer {
  border-radius: 0;
}

.input-area {
  display: flex;
  gap: 8px;
  align-items: flex-end;
}

.message-input {
  flex: 1;
  min-height: 60px;
  max-height: 120px;
  overflow-y: auto;
  padding: 8px 12px;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  outline: none;
  line-height: 1.5;
  position: relative;
}

.message-input:focus {
  border-color: #409eff;
}

.message-input:empty:before {
  content: attr(placeholder);
  color: #c0c4cc;
  pointer-events: none;
}

/* 智能体按钮样式 */
.message-input :deep(.agent-mention-button) {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  margin: 0 2px;
  background: #ecf5ff;
  border: 1px solid #d9ecff;
  border-radius: 4px;
  color: #409eff;
  font-size: 14px;
  cursor: default;
  user-select: none;
  vertical-align: middle;
}

.message-input :deep(.agent-icon-button) {
  cursor: pointer;
  font-size: 12px;
  opacity: 0.8;
  transition: opacity 0.2s;
}

.message-input :deep(.agent-icon-button:hover) {
  opacity: 1;
}

/* @提及菜单 */
.mention-menu {
  position: absolute;
  background: white;
  border: 1px solid #e4e7ed;
  border-radius: 4px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.1);
  max-height: 200px;
  overflow-y: auto;
  z-index: 100;
}

.mention-list {
  padding: 4px 0;
}

.mention-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  cursor: pointer;
  transition: background 0.2s;
}

.mention-item:hover {
  background: #f5f7fa;
}

.mention-item .agent-icon {
  font-size: 20px;
  color: #667eea;
}

/* 调整大小手柄 */
.resize-handle {
  position: absolute;
  background: transparent;
}

.resize-n {
  top: -3px;
  left: 10px;
  right: 10px;
  height: 6px;
  cursor: n-resize;
}

.resize-e {
  top: 10px;
  right: -3px;
  bottom: 10px;
  width: 6px;
  cursor: e-resize;
}

.resize-s {
  bottom: -3px;
  left: 10px;
  right: 10px;
  height: 6px;
  cursor: s-resize;
}

.resize-w {
  top: 10px;
  left: -3px;
  bottom: 10px;
  width: 6px;
  cursor: w-resize;
}

.resize-ne {
  top: -3px;
  right: -3px;
  width: 10px;
  height: 10px;
  cursor: ne-resize;
}

.resize-se {
  bottom: -3px;
  right: -3px;
  width: 10px;
  height: 10px;
  cursor: se-resize;
}

.resize-sw {
  bottom: -3px;
  left: -3px;
  width: 10px;
  height: 10px;
  cursor: sw-resize;
}

.resize-nw {
  top: -3px;
  left: -3px;
  width: 10px;
  height: 10px;
  cursor: nw-resize;
}

/* MCP工具列表样式 */
.mcp-tools-list h4 {
  margin: 0 0 8px 0;
  color: #303133;
}

.tool-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px;
  border-radius: 4px;
  transition: background 0.2s;
}

.tool-item:hover {
  background: #f5f7fa;
}

/* 滚动条样式 */
.chat-body::-webkit-scrollbar,
.message-input::-webkit-scrollbar,
.mention-menu::-webkit-scrollbar {
  width: 6px;
}

.chat-body::-webkit-scrollbar-track,
.message-input::-webkit-scrollbar-track,
.mention-menu::-webkit-scrollbar-track {
  background: #f1f1f1;
  border-radius: 3px;
}

.chat-body::-webkit-scrollbar-thumb,
.message-input::-webkit-scrollbar-thumb,
.mention-menu::-webkit-scrollbar-thumb {
  background: #c1c1c1;
  border-radius: 3px;
}

.chat-body::-webkit-scrollbar-thumb:hover,
.message-input::-webkit-scrollbar-thumb:hover,
.mention-menu::-webkit-scrollbar-thumb:hover {
  background: #a8a8a8;
}
</style>