<template>
  <el-dialog
      :model-value="modelValue"
      :title="editingServer ? '编辑服务器' : '新增服务器'"
      width="500px"
      @update:model-value="emit('update:modelValue', $event)"
  >
    <el-form :model="serverForm" label-width="80px">
      <el-form-item label="名称" required>
        <el-input v-model="serverForm.name" placeholder="请输入服务器名称" />
      </el-form-item>
      <el-form-item label="地址" required>
        <el-input v-model="serverForm.url" placeholder="请输入服务器地址" />
      </el-form-item>
      <el-form-item label="描述">
        <el-input
            v-model="serverForm.description"
            type="textarea"
            :rows="3"
            placeholder="请输入服务器描述"
        />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="emit('update:modelValue', false)">取消</el-button>
      <el-button type="primary" @click="saveServer">保存</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { reactive, watch } from 'vue'
import { ElMessage } from 'element-plus'

const props = defineProps({
  modelValue: Boolean,
  editingServer: { type: Object, default: null }
})

const emit = defineEmits(['update:modelValue', 'save'])

const serverForm = reactive({
  name: '',
  url: '',
  description: ''
})

// 对话框每次打开时按编辑目标重建表单(新增=空白,编辑=现状快照),避免残留上一次输入
watch(() => props.modelValue, (visible) => {
  if (!visible) return
  Object.assign(serverForm, props.editingServer
    ? {
      name: props.editingServer.name,
      url: props.editingServer.url,
      description: props.editingServer.description
    }
    : { name: '', url: '', description: '' })
})

const saveServer = () => {
  if (!serverForm.name.trim() || !serverForm.url.trim()) {
    ElMessage.warning('请填写服务器名称和地址')
    return
  }
  // 新增/编辑分支由父组件按 editingServer 判定,这里只回传校验通过的表单
  emit('save', { ...serverForm })
}
</script>
