<template>
  <div class="transition-editor">
    <div class="editor-header">
      <h6>{{ transition.name }}</h6>
      <el-tag size="small" type="info">
        {{ fromStatus?.label }} → {{ toStatus?.label }}
      </el-tag>
    </div>

    <div class="editor-content">
      <!-- 基本信息 -->
      <div class="form-section">
        <h6 class="section-title">基本信息</h6>
        <el-form :model="localTransition" label-width="80px" size="small">
          <el-form-item label="转换名称">
            <el-input
                v-model="localTransition.name"
                placeholder="请输入转换名称"
                @input="handleChange"
            />
          </el-form-item>
          <el-form-item label="描述">
            <el-input
                v-model="localTransition.description"
                type="textarea"
                :rows="2"
                placeholder="请描述此转换的用途"
                @input="handleChange"
            />
          </el-form-item>
        </el-form>
      </div>

      <!-- 配置触发器 -->
      <div class="form-section">
        <div class="section-header">
          <h6 class="section-title">配置触发器</h6>
          <p class="section-desc">选择预设的触发器类型并配置具体参数</p>
          <el-button
              size="small"
              type="primary"
              :icon="Plus"
              @click="addTriggerInstance"
          >
            添加配置
          </el-button>
        </div>

        <div v-if="localTransition.triggerInstances && localTransition.triggerInstances.length > 0" class="trigger-instances">
          <div
              v-for="(instance, index) in localTransition.triggerInstances"
              :key="instance.id ?? index"
              class="trigger-instance"
          >
            <div class="instance-header">
              <div class="instance-info">
                <el-tag :type="getTriggerTypeColor(instance.triggerType)" size="small">
                  {{ getTriggerTypeName(instance.triggerType) }}
                </el-tag>
                <span class="instance-name">{{ instance.name }}</span>
                <el-tag v-if="!instance.enabled" size="small" type="info">已禁用</el-tag>
              </div>
              <div class="instance-actions">
                <el-button
                    size="small"
                    :icon="Edit"
                    @click="editTriggerInstance(index)"
                    title="编辑配置"
                />
                <el-button
                    size="small"
                    type="danger"
                    :icon="Delete"
                    @click="deleteTriggerInstance(index)"
                    title="删除配置"
                />
              </div>
            </div>

            <div class="instance-details">
              <div class="trigger-conditions">
                <h6>触发条件</h6>
                <div v-if="instance.conditions && instance.conditions.length > 0" class="conditions-list">
                  <div
                      v-for="(condition, condIndex) in instance.conditions"
                      :key="condIndex"
                      class="condition-item"
                  >
                    <el-tag size="small" effect="plain">
                      {{ getAttributeLabel(condition.attribute) }}
                    </el-tag>
                    <span class="operator">{{ getOperatorSymbol(condition.operator) }}</span>
                    <el-tag size="small" type="success">{{ condition.value }}</el-tag>
                  </div>
                </div>
                <div v-else class="no-conditions">
                  <el-text type="info" size="small">无触发条件 - 自动触发</el-text>
                </div>
              </div>

              <div class="execution-config">
                <el-form label-width="80px" size="small">
                  <el-form-item label="执行时机">
                    <el-select v-model="instance.executionTiming" @change="handleChange">
                      <el-option label="立即执行" value="immediate" />
                      <el-option label="延迟执行" value="delayed" />
                      <el-option label="定时执行" value="scheduled" />
                    </el-select>
                  </el-form-item>
                  <el-form-item
                      v-if="instance.executionTiming === 'delayed'"
                      label="延迟时间"
                  >
                    <el-input-number
                        v-model="instance.delayMinutes"
                        :min="1"
                        :max="1440"
                        @change="handleChange"
                    />
                    <span style="margin-left: 8px;">分钟</span>
                  </el-form-item>
                </el-form>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="editor-footer">
      <el-button @click="$emit('delete', transition.id)" type="danger" plain>
        删除转换
      </el-button>
      <el-button type="primary" @click="saveTransition">
        保存更改
      </el-button>
    </div>

    <!-- 触发器配置对话框 -->
    <TriggerInstanceFormDialog
        v-model="showInstanceDialog"
        :instance="editingInstance"
        :from-state-attributes="fromStateAttributes"
        @save="handleSaveInstance"
    />
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { isCancelError } from '@/components/isCancelError.js'
import { Plus, Edit, Delete } from '@element-plus/icons-vue'
import TriggerInstanceFormDialog from './TriggerInstanceFormDialog.vue'
import {
  getTriggerTypeName,
  getTriggerTypeColor,
  getOperatorSymbol
} from './triggerFormatters.js'

// Props
const props = defineProps({
  transition: {
    type: Object,
    required: true
  },
  statuses: {
    type: Array,
    default: () => []
  }
})

// Emits
const emit = defineEmits(['update', 'delete'])

// 响应式数据
const localTransition = ref({
  ...props.transition,
  triggerInstances: props.transition.triggerInstances || []
})

const showInstanceDialog = ref(false)
const editingInstanceIndex = ref(null)

// 传给对话框的编辑目标;null 表示新增(对话框标题与表单初始化都依赖它)
const editingInstance = computed(() =>
  editingInstanceIndex.value === null
    ? null
    : localTransition.value.triggerInstances[editingInstanceIndex.value]
)

// 计算属性
const fromStatus = computed(() =>
    props.statuses.find(s => s.key === props.transition.fromStatus)
)

const toStatus = computed(() =>
    props.statuses.find(s => s.key === props.transition.toStatus)
)

// 前一个状态的属性（这里模拟常见的任务属性）
const fromStateAttributes = computed(() => {
  return [
    { key: 'priority', label: '优先级' },
    { key: 'assignee', label: '负责人' },
    { key: 'progress', label: '进度百分比' },
    { key: 'created_at', label: '创建时间' },
    { key: 'updated_at', label: '更新时间' },
    { key: 'due_date', label: '截止日期' },
    { key: 'tags', label: '标签' },
    { key: 'category', label: '分类' },
    { key: 'estimated_hours', label: '预估工时' },
    { key: 'actual_hours', label: '实际工时' },
    { key: 'completion_rate', label: '完成率' },
    { key: 'quality_score', label: '质量评分' }
  ]
})

// 监听props变化
watch(() => props.transition, (newTransition) => {
  localTransition.value = {
    ...newTransition,
    triggerInstances: newTransition.triggerInstances || []
  }
}, { deep: true })

// 方法
const handleChange = () => {
  emit('update', localTransition.value)
}

const getAttributeLabel = (attributeKey) => {
  const attribute = fromStateAttributes.value.find(attr => attr.key === attributeKey)
  return attribute ? attribute.label : attributeKey
}

const addTriggerInstance = () => {
  editingInstanceIndex.value = null
  showInstanceDialog.value = true
}

const editTriggerInstance = (index) => {
  editingInstanceIndex.value = index
  showInstanceDialog.value = true
}

const deleteTriggerInstance = async (index) => {
  try {
    await ElMessageBox.confirm(
        '确定要删除这个触发器配置吗？',
        '删除确认',
        {
          confirmButtonText: '确定',
          cancelButtonText: '取消',
          type: 'warning',
        }
    )

    localTransition.value.triggerInstances.splice(index, 1)
    handleChange()
    ElMessage.success('触发器配置已删除')
  } catch (e) {
    if (isCancelError(e)) return // 用户取消删除
    ElMessage.error('删除失败，请重试')
  }
}

// 对话框校验通过后落库:编辑=原位替换,新增=补稳定 id 后追加
const handleSaveInstance = (form) => {
  if (editingInstanceIndex.value !== null) {
    // 编辑现有配置
    localTransition.value.triggerInstances[editingInstanceIndex.value] = { ...form }
  } else {
    // 添加新配置:id 供 :key 稳定追踪(删中间行时 DOM 不复用错位)
    localTransition.value.triggerInstances.push({ id: crypto.randomUUID(), ...form })
  }

  handleChange()
  showInstanceDialog.value = false
  ElMessage.success(editingInstanceIndex.value !== null ? '触发器配置已更新' : '触发器配置已添加')
}

const saveTransition = () => {
  emit('update', localTransition.value)
  ElMessage.success('转换规则已保存')
}
</script>

<style scoped>
.transition-editor {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.editor-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
  padding-bottom: 12px;
  border-bottom: 1px solid #e4e7ed;
}

.editor-header h6 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}

.editor-content {
  flex: 1;
  overflow-y: auto;
}

.form-section {
  margin-bottom: 24px;
}

.section-header {
  margin-bottom: 12px;
}

.section-title {
  margin: 0 0 4px 0;
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}

.section-desc {
  margin: 0 0 12px 0;
  font-size: 12px;
  color: #909399;
  line-height: 1.4;
}

.trigger-instances {
  border: 1px solid #e4e7ed;
  border-radius: 6px;
  overflow: hidden;
}

.trigger-instance {
  padding: 16px;
  border-bottom: 1px solid #f0f0f0;
  background: white;
}

.trigger-instance:last-child {
  border-bottom: none;
}

.instance-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.instance-info {
  display: flex;
  align-items: center;
  gap: 8px;
}

.instance-name {
  font-size: 14px;
  font-weight: 500;
  color: #303133;
}

.instance-actions {
  display: flex;
  gap: 4px;
}

.instance-details {
  background: #fafbfc;
  border-radius: 4px;
  padding: 12px;
  margin-top: 8px;
}

.trigger-conditions h6 {
  margin: 0 0 8px 0;
  font-size: 13px;
  font-weight: 500;
  color: #606266;
}

.conditions-list {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 12px;
}

.condition-item {
  display: flex;
  align-items: center;
  gap: 4px;
}

.operator {
  font-size: 12px;
  color: #909399;
}

.no-conditions {
  color: #909399;
  font-size: 12px;
  font-style: italic;
  margin-bottom: 12px;
}

.execution-config {
  border-top: 1px solid #e4e7ed;
  padding-top: 12px;
}

.empty-instances {
  padding: 40px;
  text-align: center;
}

.editor-footer {
  display: flex;
  justify-content: space-between;
  padding-top: 16px;
  border-top: 1px solid #e4e7ed;
  margin-top: 20px;
}

/* 滚动条样式 */
.editor-content::-webkit-scrollbar {
  width: 6px;
}

.editor-content::-webkit-scrollbar-track {
  background: #f1f1f1;
  border-radius: 3px;
}

.editor-content::-webkit-scrollbar-thumb {
  background: #c1c1c1;
  border-radius: 3px;
}

.editor-content::-webkit-scrollbar-thumb:hover {
  background: #a8a8a8;
}
</style>
