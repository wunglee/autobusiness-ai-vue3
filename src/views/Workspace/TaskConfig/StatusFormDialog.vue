<template>
  <el-dialog
      :model-value="modelValue"
      :title="editingStatus ? '编辑状态' : '创建状态'"
      width="500px"
      @update:model-value="emit('update:modelValue', $event)"
  >
    <el-form :model="statusForm" label-width="80px">
      <el-form-item label="状态名称" required>
        <el-input v-model="statusForm.label" placeholder="请输入状态名称" />
      </el-form-item>
      <el-form-item label="状态键名" required>
        <el-input
            v-model="statusForm.key"
            placeholder="英文键名，如：in_progress"
            :disabled="!!editingStatus"
            @input="handleStatusKeyInput"
        />
        <!-- 编辑模式禁改 key:既有转换规则引用旧 key,改了会变孤儿 -->
        <div v-if="editingStatus" class="key-hint" style="font-size: 12px; color: #909399; margin-top: 4px;">
          编辑模式下键名不可修改（已有转换规则引用它）
        </div>
      </el-form-item>
      <el-form-item label="状态类型">
        <el-radio-group v-model="statusForm.type">
          <el-radio label="initial">初始状态</el-radio>
          <el-radio label="normal">普通状态</el-radio>
          <el-radio label="final">最终状态</el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="状态颜色">
        <el-color-picker v-model="statusForm.color" />
      </el-form-item>
      <el-form-item label="状态描述">
        <el-input
            v-model="statusForm.description"
            type="textarea"
            :rows="3"
            placeholder="请描述此状态的含义"
        />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="emit('update:modelValue', false)">取消</el-button>
      <el-button type="primary" @click="saveStatus">保存</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

// Props:statuses 用于键名查重与新节点默认落位
const props = defineProps({
  modelValue: Boolean,
  editingStatus: { type: Object, default: null },
  statuses: { type: Array, default: () => [] }
})

const emit = defineEmits(['update:modelValue', 'save'])

const emptyForm = () => ({
  key: '',
  label: '',
  type: 'normal',
  color: '#409eff',
  description: '',
  position: { x: 100 + props.statuses.length * 50, y: 100 }
})

const statusForm = ref(emptyForm())

// 对话框每次打开时按编辑目标重建表单(新建=默认位,编辑=现状快照)
watch(() => props.modelValue, (visible) => {
  if (visible) {
    statusForm.value = props.editingStatus ? { ...props.editingStatus } : emptyForm()
  }
})

const handleStatusKeyInput = (value) => {
  statusForm.value.key = value.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase()
}

const saveStatus = () => {
  if (!statusForm.value.label.trim()) {
    ElMessage.error('请输入状态名称')
    return
  }
  if (!statusForm.value.key.trim()) {
    ElMessage.error('请输入状态键名')
    return
  }
  const duplicated = props.statuses.find(s =>
    s.key === statusForm.value.key && s.key !== props.editingStatus?.key
  )
  if (duplicated) {
    ElMessage.error('状态键名已存在')
    return
  }
  emit('save', { ...statusForm.value })
}
</script>
