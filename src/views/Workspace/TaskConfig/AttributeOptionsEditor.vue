<template>
  <div class="options-config">
    <div class="options-header">
      <el-form-item label="选项列表" style="margin-bottom: 12px;">
        <el-button type="primary" size="small" :icon="Plus" @click="addOption">
          添加选项
        </el-button>
        <el-button
            v-if="attribute.config.options?.length > 0"
            type="info"
            size="small"
            @click="showAdvanced = !showAdvanced"
        >
          {{ showAdvanced ? '隐藏' : '显示' }}高级选项
        </el-button>
      </el-form-item>
    </div>

    <div v-if="attribute.config.options?.length > 0" class="options-list">
      <draggable
          v-model="attribute.config.options"
          :item-key="(item) => item.value || item.id"
          handle=".option-drag"
          tag="div"
          class="drag-container"
      >
        <template #item="{ element, index }">
          <div class="option-item" :key="element.value || element.id || `option-${index}`">
            <div class="option-drag">
              <el-icon><DCaret /></el-icon>
            </div>
            <div class="option-content">
              <el-input
                  v-model="element.label"
                  placeholder="显示文本"
                  size="small"
                  style="flex: 1;"
              />
              <el-input
                  v-model="element.value"
                  placeholder="选项值"
                  size="small"
                  style="flex: 1;"
                  @input="(val) => handleOptionValueInput(element, val)"
              />
              <el-color-picker
                  v-if="showAdvanced"
                  v-model="element.color"
                  size="small"
                  show-alpha
              />
            </div>
            <el-button
                type="text"
                :icon="Delete"
                @click="removeOption(index)"
                :disabled="attribute.config.options.length <= 1"
            />
          </div>
        </template>
      </draggable>
    </div>

    <div v-else class="no-options">
      <p>暂无选项，点击"添加选项"创建</p>
    </div>
  </div>

  <el-row v-if="['multiselect', 'checkbox'].includes(attribute.type)" :gutter="16">
    <el-col :span="10">
      <el-form-item label="最多选择">
        <el-input-number
            v-model="attribute.config.maxSelect"
            :min="1"
            :max="attribute.config.options?.length || 1"
            style="width: 100%"
            placeholder="不限制"
        />
      </el-form-item>
    </el-col>
  </el-row>
</template>

<script setup>
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Plus, Delete, DCaret } from '@element-plus/icons-vue'
import draggable from 'vuedraggable'

// 直接改父级传入的响应式 attribute 嵌套字段:
// 选项与默认值下拉共享同一份数据,走副本再同步会产生两份真源
const props = defineProps({
  attribute: {
    type: Object,
    required: true
  }
})

const showAdvanced = ref(false)

// 添加选项
const addOption = () => {
  if (!props.attribute.config.options) {
    props.attribute.config.options = []
  }

  const optionCount = props.attribute.config.options.length
  const newOption = {
    id: `option-${Date.now()}-${Math.random()}`,
    label: `选项 ${optionCount + 1}`,
    value: `option_${optionCount + 1}`,
    color: '#409eff'
  }

  props.attribute.config.options.push(newOption)
}

// 移除选项
const removeOption = (index) => {
  if (props.attribute.config.options.length > 1) {
    props.attribute.config.options.splice(index, 1)
  } else {
    ElMessage.warning('至少需要保留一个选项')
  }
}

// 处理选项值输入
const handleOptionValueInput = (option, value) => {
  // 清理选项值，只保留字母、数字和下划线
  option.value = value.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase()
}
</script>

<style scoped>
.options-config {
  border: 1px solid #e4e7ed;
  border-radius: 6px;
  overflow: hidden;
}

.options-header {
  padding: 12px 16px;
  background: #f8f9fa;
  border-bottom: 1px solid #e4e7ed;
}

.options-list {
  max-height: 200px;
  overflow-y: auto;
}

.drag-container {
  min-height: 40px;
}

.option-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  border-bottom: 1px solid #f0f0f0;
}

.option-item:last-child {
  border-bottom: none;
}

.option-drag {
  cursor: move;
  color: #c0c4cc;
  display: flex;
  align-items: center;
}

.option-drag:hover {
  color: #909399;
}

.option-content {
  flex: 1;
  display: flex;
  gap: 8px;
  align-items: center;
}

.no-options {
  padding: 40px 20px;
  text-align: center;
  color: #909399;
}

.no-options p {
  margin: 0;
  font-size: 14px;
}

/* 滚动条样式 */
.options-list::-webkit-scrollbar {
  width: 6px;
}

.options-list::-webkit-scrollbar-track {
  background: #f1f1f1;
  border-radius: 3px;
}

.options-list::-webkit-scrollbar-thumb {
  background: #c1c1c1;
  border-radius: 3px;
}

.options-list::-webkit-scrollbar-thumb:hover {
  background: #a8a8a8;
}

/* 拖拽样式 */
.sortable-ghost {
  opacity: 0.5;
  background: #e6f4ff;
}

.sortable-chosen {
  transform: scale(1.02);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
}
</style>
