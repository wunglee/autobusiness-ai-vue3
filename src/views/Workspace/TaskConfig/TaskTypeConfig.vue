<template>
  <el-dialog
      v-model="visible"
      title="任务类型配置"
      width="1200px"
      :close-on-click-modal="false"
      class="task-type-config-dialog"
      @close="onClose"
  >
    <div class="config-layout">
      <!-- 左侧任务类型列表 -->
      <div class="type-list-panel">
        <TypeList
            :types="taskTypes"
            :current-type-id="currentTypeId"
            @select="handleSelectType"
            @create="handleCreateType"
            @delete="handleDeleteType"
            @duplicate="handleDuplicateType"
        />
      </div>

      <!-- 右侧配置面板 -->
      <div class="config-panel">
        <TypeEditor
            v-if="currentType"
            :type="currentType"
            :all-types="taskTypes"
            @update="handleUpdateType"
            @save="handleSaveType"
        />
        <div v-else class="empty-state">
          <el-icon size="64"><Setting /></el-icon>
          <p>请选择或创建一个任务类型</p>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <el-button @click="onClose">取消</el-button>
        <el-button @click="handleReset">重置</el-button>
        <el-button type="primary" @click="handleSaveAll" :loading="saving">
          保存所有配置
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>


<script setup>
import { ref, computed, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { isCancelError } from '@/components/isCancelError.js'
import { Setting } from '@element-plus/icons-vue'
import TypeList from './TypeList.vue'
import TypeEditor from './TypeEditor.vue'
import { taskTypeApi, taskApi } from '@/api'

// Props
const props = defineProps({
  modelValue: Boolean
})

// Emits
const emit = defineEmits(['update:modelValue', 'save'])

// 响应式数据
const visible = ref(props.modelValue)
const saving = ref(false)
const currentTypeId = ref(null)

// 监听弹窗显示状态
watch(() => props.modelValue, (val) => {
  visible.value = val
  if (val) {
    loadTaskTypes()
  }
})

watch(visible, (val) => {
  emit('update:modelValue', val)
})

// 任务类型数据(打开弹窗时从 api 加载为本地草稿,「保存全部」时整体提交)
const taskTypes = ref([])

// 计算当前选中的任务类型
const currentType = computed(() => {
  return taskTypes.value.find(type => type.id === currentTypeId.value) || null
})

// 方法
const loadTaskTypes = async () => {
  // 深拷贝为本地草稿,弹窗内的增删改在「保存全部」时才持久化
  taskTypes.value = JSON.parse(JSON.stringify(await taskTypeApi.list()))
  if (taskTypes.value.length > 0 && !currentTypeId.value) {
    currentTypeId.value = taskTypes.value[0].id
  }
}

const handleSelectType = (typeId) => {
  currentTypeId.value = typeId
}

// 创建新任务类型(草稿由 api 层生成,id 不落页面)
const handleCreateType = () => {
  const newType = taskTypeApi.createDraft()

  taskTypes.value.push(newType)
  currentTypeId.value = newType.id
  ElMessage.success('新任务类型已创建')
}

// 复制任务类型(同上,草稿语义)
const handleDuplicateType = (typeId) => {
  const originalType = taskTypes.value.find(type => type.id === typeId)
  if (originalType) {
    const duplicatedType = taskTypeApi.copyDraft(originalType)

    taskTypes.value.push(duplicatedType)
    currentTypeId.value = duplicatedType.id
    ElMessage.success('任务类型已复制')
  }
}
const handleDeleteType = async (typeId) => {
  // 占用检查:有任务引用该类型时禁止删除,否则这些任务会从看板静默蒸发
  const inUse = await taskApi.countByType(typeId)
  if (inUse > 0) {
    ElMessage.warning(`该类型下还有 ${inUse} 个任务，请先迁移或删除这些任务`)
    return
  }

  try {
    await ElMessageBox.confirm(
        '确定要删除这个任务类型吗？删除后不可恢复。',
        '确认删除',
        { type: 'warning' }
    )

    const index = taskTypes.value.findIndex(type => type.id === typeId)
    if (index > -1) {
      taskTypes.value.splice(index, 1)

      // 如果删除的是当前选中的类型，选择下一个
      if (currentTypeId.value === typeId) {
        currentTypeId.value = taskTypes.value[0]?.id || null
      }

      ElMessage.success('任务类型已删除')
    }
  } catch (e) {
    if (isCancelError(e)) return // 用户取消删除
    ElMessage.error('删除失败，请重试')
  }
}

const handleUpdateType = (updatedType) => {
  const index = taskTypes.value.findIndex(type => type.id === updatedType.id)
  if (index > -1) {
    taskTypes.value[index] = { ...updatedType, updatedAt: new Date().toISOString() }
  }
}

// TypeEditor 的「保存」:弹窗是草稿语义(持久化只在「保存所有配置」),
// 这里把校验通过的编辑落入本地草稿,提示语必须说清尚未持久化
const handleSaveType = (updatedType) => {
  handleUpdateType(updatedType)
  ElMessage.success('已应用到当前配置，点击「保存所有配置」后生效')
}

const handleReset = async () => {
  try {
    await ElMessageBox.confirm(
        '确定要重置所有配置吗？未保存的更改将丢失。',
        '确认重置',
        { type: 'warning' }
    )

    // 重新加载初始数据(必须 await,失败时不弹假成功)
    await loadTaskTypes()
    ElMessage.success('配置已重置')
  } catch (e) {
    if (isCancelError(e)) return // 用户取消重置
    ElMessage.error('重置失败，请重试')
  }
}
const handleSaveAll = async () => {
  saving.value = true

  try {
    // 整体持久化草稿,并通知父组件刷新
    await taskTypeApi.saveAll(taskTypes.value)
    emit('save', taskTypes.value)
    ElMessage.success('所有配置已保存')
    onClose()
  } catch (error) {
    ElMessage.error('保存失败，请重试')
  } finally {
    saving.value = false
  }
}

const onClose = () => {
  visible.value = false
}
</script>

<style scoped>
.task-type-config-dialog {
  --el-dialog-bg-color: #fff;
  border-radius: 8px;
}

.config-layout {
  display: flex;
  height: 600px;
  border: 1px solid #e4e7ed;
  border-radius: 6px;
  overflow: hidden;
}

.type-list-panel {
  width: 280px;
  border-right: 1px solid #e4e7ed;
  background: #fafbfc;
}

.config-panel {
  flex: 1;
  background: white;
  overflow: hidden;
}

.empty-state {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: #909399;
}

.empty-state p {
  margin-top: 16px;
  font-size: 16px;
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}

:deep(.el-dialog__body) {
  padding: 0;
}

:deep(.el-dialog__header) {
  padding: 20px 24px 16px;
  border-bottom: 1px solid #e4e7ed;
}

:deep(.el-dialog__footer) {
  padding: 16px 24px;
  border-top: 1px solid #e4e7ed;
}
</style>