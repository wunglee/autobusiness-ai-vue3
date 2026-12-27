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
          <TaskBoard :workspace-id="route.params.id" />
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

    <!-- 智能体团队群聊面板(:key 保证切换工作区时聊天窗整体重建,消息不串台) -->
    <AgentTeamChat
        v-if="showAgentTeamChat"
        :key="route.params.id"
        :workspace-id="route.params.id"
        @minimize="handleMinimizeAgentTeam"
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
import { workspaceApi } from '@/api'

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

async function loadWorkspace(id) {
  const ws = await workspaceApi.get(id)
  if (!ws) {
    // 不伪造工作区:404 语义要明确失败并跳回列表,否则后续编辑会静默丢失
    ElMessage.error('工作空间不存在或已被删除')
    router.replace({ name: 'Workspace' })
    return
  }
  currentWorkspace.value = ws
  currentFiles.value = ws.files || []
}

// ======= 导航 =======
function goBack() {
  router.push({ name: 'Workspace' })
}

// ======= 空间设置 =======
function handleEditWorkspace() {
  showConfigDialog.value = true
}

async function saveWorkspace(formData) {
  if (currentWorkspace.value) {
    try {
      // 弹窗里所有可编辑字段都要持久化,不能存一半丢一半
      const updated = await workspaceApi.update(currentWorkspace.value.id, {
        name: formData.name,
        description: formData.description,
        selectedFileSets: formData.selectedFileSets,
        selectedDatasources: formData.selectedDatasources,
        selectedAgents: formData.selectedAgents
      })
      if (!updated) {
        ElMessage.error('保存失败：工作空间不存在')
      } else {
        currentWorkspace.value = updated // 回写,顶栏名称立即生效
        ElMessage.success('空间设置已更新')
        showConfigDialog.value = false // 只有成功才关弹窗
      }
    } catch (e) {
      ElMessage.error('保存失败，请重试')
    }
    return
  }
  showConfigDialog.value = false
}

// ======= 文件操作(树操作逻辑在 workspaceApi,这里只更新展示) =======
/** 文件操作的统一异常兜底:driver 抛错(如 STORAGE_FULL)时提示而不静默 */
async function withFileErrorToast(fn) {
  try {
    await fn()
  } catch (e) {
    ElMessage.error('操作失败，请重试')
  }
}

async function handleCreateFile(fileName) {
  await withFileErrorToast(async () => {
    const files = await workspaceApi.addFile(currentWorkspace.value.id, fileName)
    if (!files) {
      ElMessage.error('创建失败：工作空间不存在')
      return
    }
    currentFiles.value = files
    ElMessage.success('文件创建成功')
  })
}

async function handleCreateFolder(folderName) {
  await withFileErrorToast(async () => {
    const files = await workspaceApi.addFolder(currentWorkspace.value.id, folderName)
    if (!files) {
      ElMessage.error('创建失败：工作空间不存在')
      return
    }
    currentFiles.value = files
    ElMessage.success('文件夹创建成功')
  })
}

async function handleRenameFile({ newName, ...file }) {
  await withFileErrorToast(async () => {
    const files = await workspaceApi.renameFile(currentWorkspace.value.id, file.id, newName)
    if (!files) {
      ElMessage.error('重命名失败：文件不存在')
      return
    }
    currentFiles.value = files
    ElMessage.success('重命名成功')
  })
}

async function handleDeleteFile(file) {
  await withFileErrorToast(async () => {
    const files = await workspaceApi.deleteFile(currentWorkspace.value.id, file.id)
    if (!files) {
      ElMessage.error('删除失败：工作空间不存在')
      return
    }
    currentFiles.value = files
    ElMessage.success('删除成功')
  })
}

async function handleSaveContent({ fileId, content }) {
  await withFileErrorToast(async () => {
    const files = await workspaceApi.saveFileContent(currentWorkspace.value.id, fileId, content)
    // 文件已被删除时 mapTree 未命中返回 null:明确提示而不是假成功
    if (!files) {
      ElMessage.error('保存失败：文件已被删除')
      return
    }
    currentFiles.value = files
    // 自动保存是高频路径,成功不弹 toast 刷屏
  })
}

// ======= 智能体团队 =======
function handleOpenAgentTeam() { showAgentTeamChat.value = true }
function handleMinimizeAgentTeam() { showAgentTeamChat.value = false }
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