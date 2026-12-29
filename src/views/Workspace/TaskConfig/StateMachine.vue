<template>
  <div class="state-machine">
    <div class="machine-header">
      <h5 class="section-title">状态机设计</h5>
      <p class="section-desc">设计任务的状态流转规则，定义状态节点和转换条件</p>
      <div class="machine-tools">
        <el-button size="small" :icon="Plus" @click="addStatus">添加状态</el-button>
        <el-button size="small" :icon="Refresh" @click="autoLayout">自动布局</el-button>
        <el-button size="small" :icon="Setting" @click="showTriggerManagement = true">触发器管理</el-button>
      </div>
    </div>

    <div class="machine-canvas-container">
      <div
          ref="canvasRef"
          class="machine-canvas"
          @click="handleCanvasClick"
          @mousemove="handleMouseMove"
          @mouseup="handleMouseUp"
      >
        <!-- 状态节点 -->
        <StateNode
            v-for="status in localStatuses"
            :key="status.key"
            :status="status"
            :selected="selectedStatus?.key === status.key"
            :all-statuses="localStatuses"
            @select="handleSelectStatus"
            @move="handleMoveStatus"
            @edit="editStatus"
            @delete="deleteStatus"
            @start-connect="handleStartConnect"
        />

        <!-- 连接线 -->
        <svg class="connections-svg" :style="{ width: '100%', height: '100%' }">
          <defs>
            <marker
                id="arrowhead"
                markerWidth="10"
                markerHeight="7"
                refX="10"
                refY="3.5"
                orient="auto"
            >
              <polygon points="0 0, 10 3.5, 0 7" fill="#909399" />
            </marker>
            <marker
                id="arrowhead-active"
                markerWidth="10"
                markerHeight="7"
                refX="10"
                refY="3.5"
                orient="auto"
            >
              <polygon points="0 0, 10 3.5, 0 7" fill="#409eff" />
            </marker>
            <marker
                id="arrowhead-temp"
                markerWidth="10"
                markerHeight="7"
                refX="10"
                refY="3.5"
                orient="auto"
            >
              <polygon points="0 0, 10 3.5, 0 7" fill="#67c23a" />
            </marker>
          </defs>

          <!-- 现有连接线 -->
          <g
              v-for="transition in transitionPaths"
              :key="transition.id"
              class="transition-group"
              @click="handleTransitionSelect(transition, $event)"
          >
            <path
                :d="transition.path"
                :class="[
                  'transition-path',
                  { 'selected': selectedTransition?.id === transition.id }
                ]"
                :marker-end="selectedTransition?.id === transition.id ?
                  'url(#arrowhead-active)' : 'url(#arrowhead)'"
                @click="selectTransition(transition)"
            />

            <!-- 可拖拽的箭头 -->
            <circle
                :cx="transition.toPoint.x"
                :cy="transition.toPoint.y"
                r="10"
                fill="transparent"
                class="arrow-drag-area"
                @mousedown.stop="handleArrowDragStart(transition, $event)"
            />
            <!-- 箭尾可拖拽区域 -->
            <circle
                :cx="transition.fromPoint.x"
                :cy="transition.fromPoint.y"
                r="10"
                fill="transparent"
                class="arrow-tail-area"
                @mousedown.stop="handleTailDragStart(transition, $event)"
            />
            <!-- 连接线悬浮操作按钮 -->
            <g
                v-if="selectedTransition?.id === transition.id"
                class="transition-actions"
                :transform="`translate(${transition.midPoint.x}, ${transition.midPoint.y})`"
            >
              <circle
                  cx="0"
                  cy="0"
                  r="20"
                  fill="white"
                  stroke="#e4e7ed"
                  stroke-width="1"
                  class="action-background"
              />
              <g transform="translate(-12, -6)">
                <rect
                    x="0"
                    y="0"
                    width="12"
                    height="12"
                    fill="transparent"
                    class="action-button edit-btn"
                    @click.stop="editTransition(transition.transition)"
                />
                <path
                    d="M2 7 L6 3 L8 5 L4 9 L2 9 Z"
                    fill="#409eff"
                    pointer-events="none"
                />
              </g>
              <g transform="translate(2, -6)">
                <rect
                    x="0"
                    y="0"
                    width="12"
                    height="12"
                    fill="transparent"
                    class="action-button delete-btn"
                    @click.stop="deleteTransitionConfirm(transition.transition)"
                />
                <path
                    d="M3 3 L9 9 M9 3 L3 9"
                    stroke="#f56c6c"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    pointer-events="none"
                />
              </g>
            </g>
          </g>

          <!-- 临时连接线（拖拽时的连线） -->
          <path
              v-if="tempConnection"
              :d="tempConnection"
              class="temp-connection"
              stroke="#67c23a"
              stroke-width="3"
              fill="none"
              marker-end="url(#arrowhead-temp)"
          />
        </svg>

        <!-- 目标状态高亮框 -->
        <div
            v-if="highlightTarget"
            class="target-highlight"
            :style="{
              left: `${highlightTarget.x - 5}px`,
              top: `${highlightTarget.y - 5}px`,
              width: '110px',
              height: '70px'
            }"
        ></div>
      </div>
    </div>

    <!-- 转换规则编辑面板 -->
    <div v-if="editingTransition" class="transition-panel">
      <div class="panel-header">
        <h6>转换规则</h6>
        <el-button type="text" :icon="Close" @click="editingTransition = false" />
      </div>
      <div class="panel-content">
        <TransitionEditor
            :transition="selectedTransition"
            :statuses="localStatuses"
            @update="updateTransition"
            @delete="deleteTransition"
        />
      </div>
    </div>

    <!-- 状态创建/编辑对话框(表单与校验在子组件) -->
    <StatusFormDialog
        v-model="showStatusDialog"
        :editing-status="editingStatus"
        :statuses="localStatuses"
        @save="handleSaveStatus"
    />

    <el-dialog
        v-model="showTriggerManagement"
        title="触发器管理"
        width="800px"
        destroy-on-close
    >
      <TriggerManagement ref="triggerManagementRef" />
      <template #footer>
        <el-button @click="showTriggerManagement = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { isCancelError } from '@/components/isCancelError.js'
import { Plus, Refresh, Close } from '@element-plus/icons-vue'
import StateNode from './StateNode.vue'
import TransitionEditor from './TransitionEditor.vue'
import TriggerManagement from './TriggerManagement.vue'
import StatusFormDialog from './StatusFormDialog.vue'
import { calculateConnectionPath } from './connectionGeometry.ts'
import { useConnectionDrag } from './useConnectionDrag.ts'

// Props
const props = defineProps({
  statuses: {
    type: Array,
    default: () => []
  },
  transitions: {
    type: Array,
    default: () => []
  }
})

// Emits
const emit = defineEmits(['update-statuses', 'update-transitions'])

// 响应式数据
const localStatuses = ref([...props.statuses])
const localTransitions = ref([...props.transitions])
const canvasRef = ref(null)
const selectedStatus = ref(null)
const selectedTransition = ref(null)
const editingTransition = ref(false)
const showTriggerManagement = ref(false)
const triggerManagementRef = ref(null)

// 对话框相关(表单状态在 StatusFormDialog 子组件内)
const showStatusDialog = ref(false)
const editingStatus = ref(null)

// 计算连接线路径
const transitionPaths = computed(() => {
  return localTransitions.value.map(transition => {
    const fromStatus = localStatuses.value.find(s => s.key === transition.fromStatus)
    const toStatus = localStatuses.value.find(s => s.key === transition.toStatus)

    if (!fromStatus || !toStatus) return null

    const { fromPoint, toPoint, path } = calculateConnectionPath(fromStatus, toStatus)

    // 计算中点（用于显示操作按钮）
    const midPoint = {
      x: (fromPoint.x + toPoint.x) / 2,
      y: (fromPoint.y + toPoint.y) / 2
    }

    return {
      id: transition.id,
      path,
      transition,
      midPoint,
      fromPoint,
      toPoint
    }
  }).filter(Boolean)
})

// 监听props变化
watch(() => props.statuses, (newStatuses) => {
  localStatuses.value = [...newStatuses]
}, { deep: true })

watch(() => props.transitions, (newTransitions) => {
  localTransitions.value = [...newTransitions]
}, { deep: true })

const updateTransition = (updatedTransition) => {
  const index = localTransitions.value.findIndex(t => t.id === updatedTransition.id)
  editingTransition.value = false
  if (index > -1) {
    localTransitions.value[index] = updatedTransition
    emit('update-transitions', localTransitions.value)
  }
}

/** 拖拽落点建转换:重复/初始/终态校验都在这里(api 语义错误码之外的业务规则) */
const handleConnectStatus = (sourceStatus, targetStatus) => {
  if (!sourceStatus || sourceStatus.key === targetStatus.key) return
  if (targetStatus.type === 'initial') {
    ElMessage.warning('不允许指向初始状态')
    return
  }
  if (sourceStatus.type === 'final') {
    ElMessage.warning('终止状态不能作为转换起点')
    return
  }
  const existingTransition = localTransitions.value.find(t =>
    t.fromStatus === sourceStatus.key && t.toStatus === targetStatus.key
  )
  if (existingTransition) {
    ElMessage.warning('该转换已存在')
    return
  }

  const newTransition = {
    id: `t_${crypto.randomUUID()}`,
    name: `${sourceStatus.label} → ${targetStatus.label}`,
    fromStatus: sourceStatus.key,
    toStatus: targetStatus.key,
    triggers: [],
    actions: []
  }

  localTransitions.value.push(newTransition)
  emit('update-transitions', localTransitions.value)

  ElMessage.success('转换规则已创建')
}

// 连线拖拽交互(composable 持有临时状态;数据回调回本组件)
const {
  tempConnection,
  highlightTarget,
  handleMouseMove,
  handleMouseUp,
  handleStartConnect,
  handleArrowDragStart,
  handleTailDragStart,
  resetDrag
} = useConnectionDrag({
  localStatuses,
  canvasRef,
  onConnect: handleConnectStatus,
  onUpdateTransition: updateTransition
})

// 方法
const handleCanvasClick = (event) => {
  if (event.target === canvasRef.value) {
    clearSelection()
    resetDrag() // 画布点击同时取消连线模式
  }
}

const handleSelectStatus = (status) => {
  selectedStatus.value = status
  selectedTransition.value = null
}

const handleMoveStatus = (status, position) => {
  const index = localStatuses.value.findIndex(s => s.key === status.key)
  if (index > -1) {
    localStatuses.value[index].position = position
    emit('update-statuses', localStatuses.value)
  }
}

const handleTransitionSelect = (transitionPath) => {
  selectedTransition.value = transitionPath
}

const editTransition = (transition) => {
  selectedTransition.value = transition
  selectedStatus.value = null
  editingTransition.value = true
}

const deleteTransitionConfirm = async (transition) => {
  try {
    await ElMessageBox.confirm(
        `确定要删除转换规则"${transition.name}"吗？`,
        '删除确认',
        {
          confirmButtonText: '确定',
          cancelButtonText: '取消',
          type: 'warning',
        }
    )
    editingTransition.value = false
    deleteTransition(transition.id)
  } catch (e) {
    // 取消静默,真实错误必须提示
    if (isCancelError(e)) return
    ElMessage.error('操作失败，请重试')
  }
}

const addStatus = () => {
  editingStatus.value = null
  showStatusDialog.value = true
}

const editStatus = (status) => {
  editingStatus.value = status
  showStatusDialog.value = true
}

const deleteStatus = async (status) => {
  try {
    await ElMessageBox.confirm(
        `确定要删除状态"${status.label}"吗？这将同时删除相关的所有转换规则。`,
        '删除确认',
        {
          confirmButtonText: '确定',
          cancelButtonText: '取消',
          type: 'warning',
        }
    )

    // 删除状态
    const statusIndex = localStatuses.value.findIndex(s => s.key === status.key)
    if (statusIndex > -1) {
      localStatuses.value.splice(statusIndex, 1)
    }

    // 删除相关的转换规则
    localTransitions.value = localTransitions.value.filter(t =>
      t.fromStatus !== status.key && t.toStatus !== status.key
    )

    emit('update-statuses', localStatuses.value)
    emit('update-transitions', localTransitions.value)

    if (selectedStatus.value?.key === status.key) {
      selectedStatus.value = null
    }

    ElMessage.success('状态已删除')
  } catch (e) {
    // 取消静默,真实错误必须提示
    if (isCancelError(e)) return
    ElMessage.error('操作失败，请重试')
  }
}

/** StatusFormDialog 校验通过后落数据(创建/编辑分支) */
const handleSaveStatus = (form) => {
  if (editingStatus.value) {
    const index = localStatuses.value.findIndex(s => s.key === editingStatus.value.key)
    if (index > -1) {
      localStatuses.value[index] = form
    }
  } else {
    localStatuses.value.push(form)
  }

  emit('update-statuses', localStatuses.value)
  showStatusDialog.value = false

  ElMessage.success(editingStatus.value ? '状态已更新' : '状态已创建')
}

const selectTransition = (transitionPath) => {
  selectedTransition.value = transitionPath.transition
  selectedStatus.value = null
}

const deleteTransition = (transitionId) => {
  const index = localTransitions.value.findIndex(t => t.id === transitionId)
  if (index > -1) {
    localTransitions.value.splice(index, 1)
    emit('update-transitions', localTransitions.value)
    selectedTransition.value = null
    ElMessage.success('转换规则已删除')
  }
}

const autoLayout = () => {
  // 改进的自动布局算法
  const cols = Math.ceil(Math.sqrt(localStatuses.value.length))
  const spacing = { x: 150, y: 120 }
  const startPos = { x: 50, y: 50 }

  localStatuses.value.forEach((status, index) => {
    const row = Math.floor(index / cols)
    const col = index % cols

    status.position = {
      x: startPos.x + col * spacing.x,
      y: startPos.y + row * spacing.y
    }
  })

  emit('update-statuses', localStatuses.value)
  ElMessage.success('布局已更新')
}

const clearSelection = () => {
  selectedStatus.value = null
  selectedTransition.value = null
  editingTransition.value = false
}
</script>

<style scoped>
.state-machine {
  display: flex;
  flex-direction: column;
  height: 100%;
  max-width: 1200px;
}

.machine-header {
  margin-bottom: 16px;
}

.section-title {
  font-size: 16px;
  font-weight: 600;
  color: #303133;
  margin: 0 0 8px 0;
}

.section-desc {
  font-size: 14px;
  color: #909399;
  margin: 0 0 12px 0;
  line-height: 1.5;
}

.machine-tools {
  display: flex;
  gap: 8px;
}

.machine-canvas-container {
  position: relative; /* 创建定位上下文 */
  width: 100%;
  height: 100%;
  flex: 1;
  border: 1px solid #e4e7ed;
  border-radius: 6px;
  overflow: hidden;
  min-height: 400px;
}

.machine-canvas {
  width: 100%;
  height: 100%;
  position: relative;
  background:
      radial-gradient(circle, #e0e0e0 1px, transparent 1px),
      linear-gradient(0deg, transparent 24px, #f0f0f0 25px, #f0f0f0 26px, transparent 27px),
      linear-gradient(90deg, transparent 24px, #f0f0f0 25px, #f0f0f0 26px, transparent 27px);
  background-size: 25px 25px;
  background-position: 0 0, 0 0, 0 0;
  cursor: default;
}

.connections-svg {
  position: absolute;
  top: 0;
  left: 0;
  pointer-events: none;
  z-index: 20;
}

.transition-group {
  pointer-events: all;
}

.transition-path {
  fill: none;
  stroke: #909399;
  stroke-width: 2;
  cursor: default;
}

.transition-path.selected {
  stroke: #409eff;
  stroke-width: 3;
}

.arrow-drag-area {
  cursor: pointer;
}

.arrow-drag-area:hover {
  fill: rgba(56, 169, 39,70%);
}
.arrow-tail-area {
  cursor: pointer;
}

.arrow-tail-area:hover {
  fill: rgba(56, 169, 39,70%);
}
.temp-connection {
  pointer-events: none;
  opacity: 0.8;
}

.target-highlight {
  position: absolute;
  border: 3px solid #67c23a;
  border-radius: 10px;
  background: rgba(103, 194, 58, 0.1);
  pointer-events: none;
  z-index: 5;
  animation: highlight-pulse 0.8s ease-in-out infinite;
}

@keyframes highlight-pulse {
  0%, 100% {
    transform: scale(1);
    opacity: 0.8;
  }
  50% {
    transform: scale(1.05);
    opacity: 1;
  }
}

.transition-actions {
  pointer-events: all;
}

.action-background {
  transition: all 0.2s;
}

.action-background:hover {
  fill: #f5f7fa;
}

.action-button {
  cursor: pointer;
  transition: all 0.2s;
}

.action-button:hover {
  transform: scale(1.1);
}

.edit-btn:hover + path {
  fill: #66b1ff;
}

.delete-btn:hover + path {
  stroke: #f78989;
}

.status-panel,
.transition-panel {
  position: absolute;
  top: 20px;
  right: 20px;
  width: 300px;
  background: white;
  border: 1px solid #e4e7ed;
  border-radius: 6px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  z-index: 20;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid #e4e7ed;
  background: #fafbfc;
}

.panel-header h6 {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}

.panel-content {
  padding: 20px;
  max-height: 400px;
  overflow-y: auto;
}
</style>
