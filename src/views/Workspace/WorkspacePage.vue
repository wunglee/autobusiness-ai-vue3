<template>
  <div class="workspace-page">
    <!-- 顶部面包屑导航 -->
    <div class="workspace-topbar">
      <div class="topbar-left">
        <el-button :icon="ArrowLeft" text @click="goBack">返回</el-button>
        <el-divider direction="vertical" />
        <span class="workspace-name-display">
          <span class="ws-icon">{{ currentWorkspace?.icon || '📁' }}</span>
          {{ currentWorkspace?.name || '工作空间' }}
        </span>
      </div>
      <div class="topbar-right">
        <el-button size="small" :icon="Setting" @click="handleEditWorkspace">空间设置</el-button>
      </div>
    </div>

    <!-- 主工作区（原来的竖向Tab + 内容） -->
    <div class="workspace-body" :class="{ 'with-agent-sidebar': !showAgentTeamChat }">
      <el-tabs
          v-model="activeMainTab"
          tab-position="left"
          class="workspace-main-tabs"
          type="border-card"
      >
        <el-tab-pane label="任务看板" name="taskBoard">
          <TaskBoard />
        </el-tab-pane>
        <el-tab-pane label="文件管理" name="fileManager">
          <FileManager
              :files="currentFiles"
              @create-file="handleCreateFile"
              @create-folder="handleCreateFolder"
              @rename-file="handleRenameFile"
              @delete-file="handleDeleteFile"
              @save-content="handleSaveContent"
          />
        </el-tab-pane>
      </el-tabs>
    </div>

    <!-- 智能体团队侧边栏 -->
    <div
        class="agent-team-sidebar"
        v-if="!showAgentTeamChat"
        @click="handleOpenAgentTeam"
    >
      <div class="sidebar-content">
        <div class="sidebar-title">
          <el-icon><ChatDotRound /></el-icon>
          <span>智能体团队</span>
        </div>
        <el-tooltip content="展开智能体团队" placement="left">
          <el-button type="primary" :icon="ArrowLeft" circle size="small" />
        </el-tooltip>
      </div>
    </div>

    <!-- 智能体团队群聊面板 -->
    <AgentTeamChat
        v-if="showAgentTeamChat"
        @minimize="handleMinimizeAgentTeam"
        @close="handleCloseAgentTeam"
    />

    <!-- 编辑工作区对话框 -->
    <WorkspaceConfigDialog
        v-model="showConfigDialog"
        :editing="true"
        :value="currentWorkspace"
        @confirm="saveWorkspace"
        @cancel="showConfigDialog = false"
    />
  </div>
</template>

<script setup>
import { ref, onMounted, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ChatDotRound, ArrowLeft, Setting } from '@element-plus/icons-vue'
import FileManager from '@/views/Workspace/FileManager.vue'
import TaskBoard from '@/views/Workspace/TaskBoard.vue'
import AgentTeamChat from '@/views/Workspace/AgentTeamChat.vue'
import WorkspaceConfigDialog from './WorkspaceConfigDialog.vue'

const router = useRouter()
const route = useRoute()

// ======= 数据 =======
const currentWorkspace = ref(null)
const currentFiles = ref([])
const showAgentTeamChat = ref(false)
const showConfigDialog = ref(false)
const activeMainTab = ref('taskBoard')

// ======= 初始化 =======
onMounted(() => {
  loadWorkspace(route.params.id)
})

watch(() => route.params.id, (newId) => {
  if (newId) loadWorkspace(newId)
})

function loadWorkspace(id) {
  // 模拟数据：实际项目中应根据 id 从 store / API 获取
  const wsId = Number(id) || id
  const allWorkspaces = [
    { id: 1, name: '私域项目', icon: '🔒', description: '私有文件和个人开发项目', type: 'private' },
    { id: 2, name: '醒客智能体', icon: '🤖', description: '醒客自主智能体前端开发', type: 'private' },
    { id: 3, name: '数据分析平台', icon: '📊', description: '团队数据分析平台', type: 'public' },
    { id: 4, name: 'API 文档管理', icon: '📖', description: 'API 文档管理', type: 'public' },
    { id: 5, name: '旧版后台系统', icon: '📦', description: '旧版管理后台', type: 'public' }
  ]
  currentWorkspace.value = allWorkspaces.find(w => w.id === wsId) || {
    id: wsId, name: '工作空间', icon: '📁', description: ''
  }
  loadFiles(wsId)
}

function loadFiles(workspaceId) {
  // 模拟文件数据（与原 WorkspacePage 一致）
  currentFiles.value = [
    {
      id: 'doc1', name: 'Documents', type: 'folder',
      children: [
        { id: 'doc1-1', name: 'README.md', type: 'file', content: '# 项目说明\n\n这是一个项目的说明文档。' },
        { id: 'doc1-2', name: 'notes.txt', type: 'file', content: '一些笔记内容...' }
      ]
    },
    {
      id: 'src1', name: 'Source', type: 'folder',
      children: [
        { id: 'src1-1', name: 'main.js', type: 'file', content: '// 主入口文件\nconsole.log("hello")' },
        { id: 'src1-2', name: 'utils.js', type: 'file', content: '// 工具函数\nexport function add(a, b) { return a + b }' }
      ]
    }
  ]
}

// ======= 导航 =======
function goBack() {
  router.push({ name: 'Workspace' })
}

// ======= 空间设置 =======
function handleEditWorkspace() {
  showConfigDialog.value = true
}

function saveWorkspace(formData) {
  if (currentWorkspace.value) {
    Object.assign(currentWorkspace.value, {
      name: formData.name,
      description: formData.description
    })
    ElMessage.success('空间设置已更新')
  }
  showConfigDialog.value = false
}

// ======= 文件操作 =======
function handleCreateFile(fileName) {
  currentFiles.value.push({ id: Date.now().toString(), name: fileName, type: 'file', content: '' })
  ElMessage.success('文件创建成功')
}

function handleCreateFolder(folderName) {
  currentFiles.value.push({ id: Date.now().toString(), name: folderName, type: 'folder', children: [] })
  ElMessage.success('文件夹创建成功')
}

function handleRenameFile({ newName, ...file }) {
  const rename = (items) => {
    for (let item of items) {
      if (item.id === file.id) { item.name = newName; return true }
      if (item.children && rename(item.children)) return true
    }
    return false
  }
  if (rename(currentFiles.value)) ElMessage.success('重命名成功')
}

function handleDeleteFile(file) {
  const del = (items) => {
    for (let i = 0; i < items.length; i++) {
      if (items[i].id === file.id) { items.splice(i, 1); return true }
      if (items[i].children && del(items[i].children)) return true
    }
    return false
  }
  if (del(currentFiles.value)) ElMessage.success('删除成功')
}

function handleSaveContent({ fileId, content }) {
  const save = (items) => {
    for (let item of items) {
      if (item.id === fileId) { item.content = content; return true }
      if (item.children && save(item.children)) return true
    }
    return false
  }
  if (save(currentFiles.value)) ElMessage.success('文件已保存')
}

// ======= 智能体团队 =======
function handleOpenAgentTeam() { showAgentTeamChat.value = true }
function handleMinimizeAgentTeam() { showAgentTeamChat.value = false }
function handleCloseAgentTeam() { showAgentTeamChat.value = false }
</script>

<style scoped>
.workspace-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  background-color: #f5f7fa;
  overflow: hidden;
  position: relative;
}

/* ===== 顶部导航栏 ===== */
.workspace-topbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 20px;
  height: 48px;
  background: #fff;
  border-bottom: 1px solid #e4e7ed;
  flex-shrink: 0;
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 4px;
}

.workspace-name-display {
  font-size: 15px;
  font-weight: 600;
  color: #303133;
  display: flex;
  align-items: center;
  gap: 6px;
}

.ws-icon {
  font-size: 18px;
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* ===== 主体区域 ===== */
.workspace-body {
  flex: 1;
  overflow: hidden;
  transition: margin-right 0.3s ease;
}

.workspace-body.with-agent-sidebar {
  margin-right: 56px;
}

/* ===== 竖向 Tab 样式（与原版一致）===== */
.workspace-main-tabs {
  height: 100%;
  --el-tabs-header-height: 100%;
}

.workspace-main-tabs :deep(.el-tabs__header) {
  margin: 0;
  border-right: 1px solid #e4e7ed;
  border-bottom: none;
  width: 60px;
  background: #fafbfc;
}

.workspace-main-tabs :deep(.el-tabs__nav-wrap) {
  height: 100%;
}

.workspace-main-tabs :deep(.el-tabs__nav) {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.workspace-main-tabs :deep(.el-tabs__item) {
  text-align: center;
  border: none;
  border-bottom: 1px solid #e4e7ed;
  border-radius: 0;
  padding: 20px 8px;
  margin: 0;
  font-size: 14px;
  font-weight: 500;
  color: #606266;
  background: transparent;
  transition: all 0.2s;
  writing-mode: vertical-rl;
  text-orientation: mixed;
  min-height: auto;
  height: auto;
}

.workspace-main-tabs :deep(.el-tabs__item:hover) {
  background: #f5f7fa;
  color: #409eff;
}

.workspace-main-tabs :deep(.el-tabs__item.is-active) {
  background: #ffffff;
  color: #409eff;
  border-right: 3px solid #409eff;
  font-weight: 600;
}

.workspace-main-tabs :deep(.el-tabs__content) {
  flex: 1;
  padding: 0;
  height: 100%;
  overflow: hidden;
}

.workspace-main-tabs :deep(.el-tab-pane) {
  height: 100%;
  overflow: hidden;
}

/* ===== 智能体侧边栏（与原版一致）===== */
.agent-team-sidebar {
  width: 48px;
  height: 100%;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 16px 0;
  cursor: pointer;
  transition: all 0.3s ease;
  box-shadow: -2px 0 8px rgba(0, 0, 0, 0.1);
  position: fixed;
  right: 0;
  top: 64px;
  bottom: 0;
  z-index: 999;
}

.agent-team-sidebar:hover {
  width: 56px;
  box-shadow: -4px 0 12px rgba(0, 0, 0, 0.15);
}

.sidebar-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 24px;
  color: white;
}

.sidebar-title {
  writing-mode: vertical-rl;
  text-orientation: mixed;
  font-size: 14px;
  font-weight: 500;
  letter-spacing: 1px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.sidebar-title .el-icon {
  transform: rotate(90deg);
}

/* ===== 响应式 ===== */
@media (max-width: 768px) {
  .workspace-body.with-agent-sidebar {
    margin-right: 0;
  }

  .agent-team-sidebar {
    width: 100%;
    height: 48px;
    writing-mode: horizontal-tb;
    flex-direction: row;
    justify-content: center;
    padding: 0 16px;
    top: auto;
    bottom: 0;
  }

  .sidebar-title {
    writing-mode: horizontal-tb;
    flex-direction: row;
  }

  .sidebar-title .el-icon {
    transform: none;
  }
}
</style>