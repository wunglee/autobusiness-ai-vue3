<!-- src/views/Workspace/TaskBoard.vue -->
<template>
  <div class="task-board">
    <!-- 顶部工具栏 -->
    <div class="task-board-header">
      <div class="header-left">
        <h2>任务看板</h2>
        <el-breadcrumb separator="/">
          <el-breadcrumb-item v-for="path in currentPath" :key="path.id">
            {{ path.title }}
          </el-breadcrumb-item>
        </el-breadcrumb>
      </div>
      <div class="header-right">
        <el-button :icon="Refresh" @click="handleRefresh">刷新</el-button>
        <el-button :icon="Setting" @click="openTaskTypeConfig">配置</el-button>
      </div>
    </div>

    <!-- 主内容区域 -->
    <div class="task-board-content">
      <div class="workspace-layout">
        <!-- 左侧任务列表 - 添加可调整宽度功能 -->
        <div
            class="workspace-sidebar-resizable"
            :style="{ width: sidebarWidth + 'px' }"
        >
          <div class="workspace-sidebar">
            <TaskList
                :tasks="tasks"
                :task-types="taskTypes"
                :selected-task-id="selectedTaskId"
                :loading="loading"
                @select="handleSelectTask"
                @create="handleCreateTask"
                @edit="handleEditTask"
                @delete="handleDeleteTask"
            />
          </div>

          <!-- 拖拽条 -->
          <div
              class="resize-bar"
              @mousedown="startSidebarResize"
              @mouseenter="showSidebarResizeCursor"
              @mouseleave="hideSidebarResizeCursor"
          ></div>
        </div>

        <!-- 右侧任务详情 -->
        <div class="workspace-main">
          <TaskDetail
              v-if="selectedTask"
              :task="selectedTask"
              :task-type="selectedTaskType"
              :child-tasks="childTasks"
              :task-types="taskTypes"
              @update="handleUpdateTask"
              @status-change="handleStatusChange"
              @create-child="handleCreateChildTask"
              @select-child="handleSelectTask"
              @edit="handleEditTask"
              @delete="handleDeleteTask"
          />
          <div v-else class="empty-detail">
            <el-icon size="64"><Calendar /></el-icon>
            <h3>选择任务查看详情</h3>
            <p>从左侧任务列表中选择一个任务来查看其详细信息和子任务状态</p>
          </div>
        </div>
      </div>
    </div>

    <!-- 任务类型配置对话框 -->
    <TaskTypeConfig
        v-model="showTaskTypeConfig"
        @save="handleTaskTypesSaved"
    />

    <!-- 创建任务对话框 -->
    <TaskCreateDialog
        v-model="showCreateDialog"
        :parent-task="createParentTask"
        :task-types="taskTypes"
        @confirm="handleTaskCreated"
    />

    <!-- 编辑任务对话框 -->
    <TaskEditDialog
        v-model="showEditDialog"
        :task="editingTask"
        :task-type="editingTaskType"
        @confirm="handleTaskUpdated"
    />
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Calendar,
  Setting,
  Refresh
} from '@element-plus/icons-vue'

// 导入 useResizePanel hook
import { useResizePanel } from '@/components/useResizePanel'
import { isCancelError } from '@/components/isCancelError.js'
import { taskApi, taskTypeApi } from '@/api'

// 组件导入
import TaskTypeConfig from './TaskConfig/TaskTypeConfig.vue'
import TaskList from './TaskBoard/TaskList.vue'
import TaskDetail from './TaskBoard/TaskDetail.vue'
import TaskCreateDialog from './TaskBoard/TaskCreateDialog.vue'
import TaskEditDialog from './TaskBoard/TaskEditDialog.vue'

// Props:任务归属工作区
const props = defineProps({
  workspaceId: {
    type: [String, Number],
    required: true
  }
})

// 响应式数据
const loading = ref(false)
const showTaskTypeConfig = ref(false)
const showCreateDialog = ref(false)
const showEditDialog = ref(false)
const selectedTaskId = ref(null)
const createParentTask = ref(null)
const editingTask = ref(null)

// 任务类型数据
const taskTypes = ref([])

// 任务数据
const tasks = ref([])

// ======= 拖拽宽度调整逻辑 =======
const sidebarWidth = ref(320) // 初始宽度，与原来的CSS保持一致

// 左侧边栏拖拽调整
const {
  startResize: startSidebarResize,
  showResizeCursor: showSidebarResizeCursor,
  hideResizeCursor: hideSidebarResizeCursor
} = useResizePanel({
  widthRef: sidebarWidth,
  direction: 'horizontal',
  min: 200,        // 最小宽度
  max: 500,        // 最大宽度
  reverse: false   // 正向拖拽
})

// 计算属性
const selectedTask = computed(() => {
  return findTaskById(tasks.value, selectedTaskId.value)
})

const selectedTaskType = computed(() => {
  if (!selectedTask.value) return null
  return taskTypes.value.find(type => String(type.id) === String(selectedTask.value.typeId))
})

const editingTaskType = computed(() => {
  if (!editingTask.value) return null
  return taskTypes.value.find(type => String(type.id) === String(editingTask.value.typeId))
})

const childTasks = computed(() => {
  if (!selectedTask.value) return []
  // id 类型不纯(种子数字 id / 新建字符串 id),比较必须字符串化,否则父子查询静默查空
  return tasks.value.filter(task => String(task.parentId) === String(selectedTask.value.id))
})

const currentPath = computed(() => {
  if (!selectedTask.value) return []
  const path = []
  let current = selectedTask.value

  while (current) {
    path.unshift({ id: current.id, title: current.title })
    current = findTaskById(tasks.value, current.parentId)
  }

  return path
})

// 辅助函数
const findTaskById = (taskList, id) => {
  if (!id) return null

  for (const task of taskList) {
    if (String(task.id) === String(id)) return task
  }
  return null
}

// 方法
const loadTasks = async () => {
  loading.value = true
  try {
    taskTypes.value = await taskTypeApi.list()
    tasks.value = await taskApi.listByWorkspace(props.workspaceId)

    // 默认选中第一个任务
    if (tasks.value.length > 0 && !selectedTaskId.value) {
      selectedTaskId.value = tasks.value[0].id
    }
  } catch (error) {
    ElMessage.error('加载任务失败')
  } finally {
    loading.value = false
  }
}

const handleRefresh = () => {
  loadTasks()
}

const handleSelectTask = (taskId) => {
  selectedTaskId.value = taskId
}

const handleCreateTask = (parentTask = null) => {
  createParentTask.value = parentTask
  showCreateDialog.value = true
}

const handleCreateChildTask = async (parentTask, payload = null) => {
  // 看板列内快速添加:草稿带标题,直接落库
  if (payload && typeof payload === 'object' && payload.title) {
    try {
      await taskApi.create({
        ...payload,
        parentId: parentTask.id,
        workspaceId: Number(props.workspaceId) || props.workspaceId
      })
      await loadTasks()
      ElMessage.success('任务已创建')
    } catch (e) {
      // api 的语义错误码要翻译成用户可读的原因,不能一句「创建失败」掩盖
      if (e?.message === 'ILLEGAL_CHILD_TYPE') {
        ElMessage.warning('该任务类型不允许作为此父任务的子任务，请检查类型的 allowedChildTypes 配置')
      } else {
        ElMessage.error('创建失败，请重试')
      }
    }
    return
  }
  // 其余入口(空态按钮/列头 +/组头添加)走完整对话框
  handleCreateTask(parentTask)
}

const handleEditTask = (task) => {
  editingTask.value = task
  showEditDialog.value = true
}

const handleDeleteTask = async (task) => {
  try {
    await ElMessageBox.confirm(
        `确定要删除任务"${task.title}"吗？此操作不可恢复。`,
        '确认删除',
        { type: 'warning' }
    )

    // 递归删除子任务的规则在 taskApi.remove
    await taskApi.remove(task.id)

    // 如果删除的是当前选中的任务，清空选中状态
    if (String(selectedTaskId.value) === String(task.id)) {
      selectedTaskId.value = null
    }

    await loadTasks()
    ElMessage.success('任务已删除')
  } catch (e) {
    if (isCancelError(e)) return // 用户取消删除
    ElMessage.error('删除失败，请重试')
  }
}

const handleUpdateTask = async (updatedTask) => {
  try {
    await taskApi.update(updatedTask.id, updatedTask)
    await loadTasks()
    ElMessage.success('任务已更新')
  } catch (e) {
    ElMessage.error('更新失败，请重试')
  }
}

const handleStatusChange = async (task, newStatus) => {
  // 流转规则与终态进度规则都在 taskApi.changeStatus
  try {
    await taskApi.changeStatus(task.id, newStatus)
    await loadTasks()
  } catch (e) {
    if (e?.message === 'INVALID_TRANSITION') {
      ElMessage.warning('该状态流转未被允许，请检查任务类型的状态机配置')
    } else if (e?.message === 'UNKNOWN_STATUS') {
      ElMessage.warning('目标状态不存在于该任务类型')
    } else {
      ElMessage.error('状态更新失败，请重试')
    }
  }
}

const handleTaskCreated = async (newTask) => {
  try {
    // 树形字段(level/path/hasChildren)由 taskApi.create 计算
    const created = await taskApi.create({ ...newTask, workspaceId: Number(props.workspaceId) || props.workspaceId })
    await loadTasks()
    selectedTaskId.value = created.id

    ElMessage.success('任务创建成功')
    showCreateDialog.value = false // 成功才关弹窗(失败时表单不丢)
  } catch (e) {
    ElMessage.error('创建失败，请重试')
  }
}

const handleTaskUpdated = async (updatedTask) => {
  await handleUpdateTask(updatedTask)
  editingTask.value = null
}

const openTaskTypeConfig = () => {
  showTaskTypeConfig.value = true
}

const handleTaskTypesSaved = async (types) => {
  // 类型配置已在弹窗内持久化,这里只刷新展示
  await loadTasks()
  ElMessage.success(`已保存 ${types.length} 个任务类型配置`)
}

// 生命周期
onMounted(loadTasks)

// 切换工作区时重新加载该工作区的任务
watch(() => props.workspaceId, () => {
  selectedTaskId.value = null
  loadTasks()
})
</script>

<style scoped>
.task-board {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #fafbfc;
}

.task-board-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 24px;
  background: white;
  border-bottom: 1px solid #e4e7ed;
}

.header-left h2 {
  margin: 0 0 4px 0;
  font-size: 20px;
  font-weight: 600;
  color: #303133;
}

.header-right {
  display: flex;
  gap: 12px;
}

.task-board-content {
  flex: 1;
  overflow: auto;
}

.workspace-layout {
  height: 100%;
  display: flex;
}

/* 可调整宽度的侧边栏容器 */
.workspace-sidebar-resizable {
  flex-shrink: 0;
  position: relative;
  background: white;
  display: flex;
  /* 宽度由JS控制 */
}

/* 任务列表侧边栏 */
.workspace-sidebar {
  flex: 1;
  border-right: 1px solid #e4e7ed;
  background: white;
  overflow: hidden;
}

/* 拖拽条样式 */
.resize-bar {
  width: 5px;
  background: #e4e7ed;
  cursor: col-resize;
  transition: background 0.2s;
  position: absolute;
  right: 0;
  top: 0;
  bottom: 0;
  z-index: 10;
}

.resize-bar:hover,
.resize-bar:active {
  background: #b5bac8;
}

.workspace-main {
  flex: 1;
  background: #fafbfc;
  overflow: auto
}

.empty-detail {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: #909399;
  padding: 40px;
}

.empty-detail h3 {
  margin: 16px 0 8px 0;
  font-size: 18px;
  font-weight: 500;
}

.empty-detail p {
  margin: 0;
  text-align: center;
  line-height: 1.5;
}

:deep(.el-breadcrumb) {
  font-size: 13px;
}

:deep(.el-breadcrumb__item) {
  color: #606266;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .workspace-layout {
    flex-direction: column;
  }

  .workspace-sidebar-resizable {
    width: 100% !important;
    height: 300px;
    border-right: none;
    border-bottom: 1px solid #e4e7ed;
  }

  .resize-bar {
    width: 100%;
    height: 5px;
    cursor: row-resize;
    bottom: 0;
    right: 0;
    left: 0;
    top: auto;
  }

  .workspace-sidebar {
    border-right: none;
    border-bottom: 1px solid #e4e7ed;
  }
}
</style>