<template>
  <el-dialog
      :model-value="modelValue"
      :title="instance ? '编辑触发器配置' : '配置触发器'"
      width="700px"
      @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="instance-editor">
      <el-form :model="instanceForm" label-width="120px">
        <el-form-item label="配置名称" required>
          <el-input v-model="instanceForm.name" placeholder="请输入触发器配置名称" />
        </el-form-item>

        <el-form-item label="候选触发器" required>
          <div class="trigger-selector">
            <el-checkbox-group v-model="instanceForm.selectedTriggers">
              <div class="trigger-options">
                <div
                    v-for="trigger in availableTriggers"
                    :key="trigger.id"
                    class="trigger-option"
                >
                  <el-checkbox :label="trigger.id">
                    <div class="trigger-card">
                      <div class="trigger-header">
                        <span class="trigger-icon">{{ trigger.icon }}</span>
                        <span class="trigger-name">{{ trigger.name }}</span>
                        <el-tag
                            :type="getTriggerCategoryColor(trigger.category)"
                            size="small"
                            effect="plain"
                        >
                          {{ getCategoryName(trigger.category) }}
                        </el-tag>
                      </div>
                      <div class="trigger-description">
                        {{ trigger.description }}
                      </div>
                    </div>
                  </el-checkbox>
                </div>
              </div>
            </el-checkbox-group>
          </div>
        </el-form-item>

        <el-form-item label="是否启用">
          <el-switch v-model="instanceForm.enabled" />
        </el-form-item>

        <el-form-item label="条件逻辑">
          <el-radio-group v-model="instanceForm.logicOperator">
            <el-radio label="AND">所有条件都满足 (AND)</el-radio>
            <el-radio label="OR">任一条件满足 (OR)</el-radio>
          </el-radio-group>
        </el-form-item>

        <el-form-item label="触发条件">
          <div class="conditions-builder">
            <el-alert
                title="提示"
                description="条件基于前一个状态的属性值进行判断，可以添加多个条件进行组合"
                type="info"
                :closable="false"
                style="margin-bottom: 16px;"
            />

            <div
                v-for="(condition, index) in instanceForm.conditions"
                :key="condition.id ?? index"
                class="condition-builder-item"
            >
              <el-select
                  v-model="condition.attribute"
                  placeholder="选择属性"
                  style="width: 140px;"
              >
                <el-option
                    v-for="attr in fromStateAttributes"
                    :key="attr.key"
                    :label="attr.label"
                    :value="attr.key"
                />
              </el-select>

              <el-select
                  v-model="condition.operator"
                  placeholder="操作符"
                  style="width: 100px;"
              >
                <el-option label="等于" value="eq" />
                <el-option label="不等于" value="ne" />
                <el-option label="大于" value="gt" />
                <el-option label="小于" value="lt" />
                <el-option label="大于等于" value="gte" />
                <el-option label="小于等于" value="lte" />
                <el-option label="包含" value="contains" />
                <el-option label="不包含" value="not_contains" />
                <el-option label="为空" value="empty" />
                <el-option label="不为空" value="not_empty" />
              </el-select>

              <el-input
                  v-model="condition.value"
                  placeholder="值"
                  style="width: 120px;"
              />

              <el-button
                  type="danger"
                  :icon="Delete"
                  @click="removeCondition(index)"
                  title="删除条件"
              />
            </div>

            <el-button
                type="primary"
                :icon="Plus"
                @click="addCondition"
                plain
                size="small"
            >
              添加条件
            </el-button>
          </div>
        </el-form-item>

        <el-form-item label="执行时机">
          <el-select v-model="instanceForm.executionTiming">
            <el-option label="立即执行" value="immediate" />
            <el-option label="延迟执行" value="delayed" />
            <el-option label="定时执行" value="scheduled" />
          </el-select>
        </el-form-item>

        <el-form-item
            v-if="instanceForm.executionTiming === 'delayed'"
            label="延迟时间"
        >
          <el-input-number
              v-model="instanceForm.delayMinutes"
              :min="1"
              :max="1440"
          />
          <span style="margin-left: 8px;">分钟</span>
        </el-form-item>

        <el-form-item label="配置描述">
          <el-input
              v-model="instanceForm.description"
              type="textarea"
              :rows="3"
              placeholder="请描述触发器配置的作用和条件"
          />
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">取消</el-button>
      <el-button type="primary" @click="save">保存</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Plus, Delete } from '@element-plus/icons-vue'
import { availableTriggers } from './triggerCatalog.js'
import { getCategoryName, getTriggerCategoryColor } from './triggerFormatters.js'

// instance 为 null 表示新增;否则为待编辑实例(打开时深拷贝,取消不污染原对象)
const props = defineProps({
  modelValue: Boolean,
  instance: { type: Object, default: null },
  fromStateAttributes: { type: Array, default: () => [] }
})

const emit = defineEmits(['update:modelValue', 'save'])

const emptyForm = () => ({
  name: '',
  selectedTriggers: [],
  enabled: true,
  logicOperator: 'AND',
  conditions: [],
  executionTiming: 'immediate',
  delayMinutes: 5,
  description: ''
})

const instanceForm = ref(emptyForm())

// 对话框每次打开时重建表单(新增=空表单,编辑=深拷贝快照)
watch(() => props.modelValue, (visible) => {
  if (!visible) return
  if (props.instance) {
    // 必须深拷贝:浅拷贝的 conditions/selectedTriggers 数组与原实例共享引用,
    // 对话框里的增删会直接污染原实例——「取消」按钮将名存实亡
    instanceForm.value = JSON.parse(JSON.stringify(props.instance))
    // 确保条件数组存在
    if (!instanceForm.value.conditions) {
      instanceForm.value.conditions = []
    }
    // 确保选中的触发器数组存在
    if (!instanceForm.value.selectedTriggers) {
      instanceForm.value.selectedTriggers = []
    }
  } else {
    instanceForm.value = emptyForm()
  }
})

const addCondition = () => {
  instanceForm.value.conditions.push({
    id: crypto.randomUUID(), // 稳定 :key;删中间行时 el-select 内部状态不错位
    attribute: '',
    operator: 'eq',
    value: ''
  })
}

const removeCondition = (index) => {
  instanceForm.value.conditions.splice(index, 1)
}

const save = () => {
  if (!instanceForm.value.name.trim()) {
    ElMessage.error('请输入触发器配置名称')
    return
  }
  if (instanceForm.value.selectedTriggers.length === 0) {
    ElMessage.error('请至少选择一个候选触发器')
    return
  }
  emit('save', { ...instanceForm.value })
}
</script>

<style scoped>
.instance-editor {
  padding: 0 4px;
}

.trigger-selector {
  border: 1px solid #e4e7ed;
  border-radius: 4px;
  padding: 12px;
  background: #fafbfc;
  max-height: 300px;
  overflow-y: auto;
}

.trigger-options {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.trigger-option {
  width: 100%;
}

.trigger-card {
  padding: 12px;
  background: white;
  border: 1px solid #e4e7ed;
  border-radius: 6px;
  margin-left: 8px;
  transition: all 0.2s;
}

.trigger-card:hover {
  border-color: #409eff;
  box-shadow: 0 2px 8px rgba(64, 158, 255, 0.1);
}

.trigger-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.trigger-icon {
  font-size: 16px;
}

.trigger-name {
  font-weight: 500;
  color: #303133;
}

.trigger-description {
  font-size: 12px;
  color: #606266;
  line-height: 1.4;
}

.conditions-builder {
  border: 1px solid #e4e7ed;
  border-radius: 4px;
  padding: 12px;
  background: #fafbfc;
}

.condition-builder-item {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.condition-builder-item:last-child {
  margin-bottom: 0;
}

/* 滚动条样式 */
.trigger-selector::-webkit-scrollbar {
  width: 6px;
}

.trigger-selector::-webkit-scrollbar-track {
  background: #f1f1f1;
  border-radius: 3px;
}

.trigger-selector::-webkit-scrollbar-thumb {
  background: #c1c1c1;
  border-radius: 3px;
}

.trigger-selector::-webkit-scrollbar-thumb:hover {
  background: #a8a8a8;
}
</style>
