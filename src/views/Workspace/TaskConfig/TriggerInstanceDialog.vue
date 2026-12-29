<template>
  <el-dialog
      :model-value="modelValue"
      :title="instance ? '编辑触发器实例' : '创建触发器实例'"
      width="800px"
      :close-on-click-modal="false"
      @update:model-value="emit('update:modelValue', $event)"
  >
    <el-form
        ref="instanceForm"
        :model="currentInstance"
        :rules="formRules"
        label-width="120px"
    >
      <el-row :gutter="20">
        <el-col :span="12">
          <el-form-item label="实例名称" prop="name">
            <el-input
                v-model="currentInstance.name"
                placeholder="请输入触发器实例名称"
                maxlength="50"
                show-word-limit
            />
          </el-form-item>
        </el-col>
      </el-row>

      <el-row :gutter="20">
        <el-col :span="12">
          <el-form-item label="分类" prop="category">
            <el-select v-model="currentInstance.category" placeholder="选择分类">
              <el-option label="系统预设" value="condition" />
              <el-option label="自定义" value="custom" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="启用状态">
            <el-switch v-model="currentInstance.enabled" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-form-item label="描述" prop="description">
        <el-input
            v-model="currentInstance.description"
            type="textarea"
            :rows="3"
            placeholder="请输入触发器实例描述"
            maxlength="200"
            show-word-limit
        />
      </el-form-item>

      <!-- 配置参数 -->
      <el-form-item label="配置参数">
        <div class="parameters-editor">
          <div
              v-for="(param, index) in currentInstance.parametersList"
              :key="index"
              class="parameter-item"
          >
            <el-row :gutter="12">
              <el-col :span="8">
                <el-input
                    v-model="param.key"
                    placeholder="参数名"
                />
              </el-col>
              <el-col :span="8">
                <el-input
                    v-model="param.value"
                    placeholder="参数值"
                />
              </el-col>
              <el-col :span="6">
                <el-select v-model="param.type" placeholder="类型">
                  <el-option label="文本" value="text" />
                  <el-option label="数字" value="number" />
                  <el-option label="日期" value="date" />
                  <el-option label="布尔" value="boolean" />
                </el-select>
              </el-col>
              <el-col :span="2">
                <el-button
                    type="danger"
                    :icon="Delete"
                    @click="removeParameter(index)"
                    title="删除参数"
                />
              </el-col>
            </el-row>
          </div>
          <el-button
              type="primary"
              :icon="Plus"
              @click="addParameter"
              plain
              size="small"
          >
            添加参数
          </el-button>
        </div>
      </el-form-item>

      <!-- 触发条件 -->
      <el-form-item label="触发条件">
        <div class="conditions-editor">
          <div
              v-for="(condition, index) in currentInstance.conditions"
              :key="index"
              class="condition-item"
          >
            <el-row :gutter="12">
              <el-col :span="6">
                <el-input
                    v-model="condition.attribute"
                    placeholder="属性名"
                />
              </el-col>
              <el-col :span="6">
                <el-select v-model="condition.operator" placeholder="操作符">
                  <el-option label="等于" value="等于" />
                  <el-option label="不等于" value="不等于" />
                  <el-option label="大于" value="大于" />
                  <el-option label="小于" value="小于" />
                  <el-option label="包含" value="包含" />
                </el-select>
              </el-col>
              <el-col :span="8">
                <el-input
                    v-model="condition.value"
                    placeholder="条件值"
                />
              </el-col>
              <el-col :span="4">
                <el-button
                    type="danger"
                    :icon="Delete"
                    @click="removeCondition(index)"
                    title="删除条件"
                />
              </el-col>
            </el-row>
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
    </el-form>

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">取消</el-button>
      <el-button type="primary" @click="saveInstance" :loading="saving">
        {{ instance ? '保存' : '创建' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Plus, Delete } from '@element-plus/icons-vue'
import { triggerApi } from '@/api'

// instance 为 null 表示创建;否则进入编辑(对话框只改自身副本,落库后经 saved 事件通知父级刷新)
const props = defineProps({
  modelValue: Boolean,
  instance: { type: Object, default: null }
})

const emit = defineEmits(['update:modelValue', 'saved'])

const emptyForm = () => ({
  name: '',
  description: '',
  category: '',
  enabled: true,
  system: false,
  parameters: {},
  parametersList: [],
  conditions: []
})

const instanceForm = ref(null)
const currentInstance = ref(emptyForm())
const saving = ref(false)

// 每次打开重建表单:编辑要深拷贝,避免 v-model 直接改列表里的实例数据
watch(() => props.modelValue, (visible) => {
  if (visible) {
    currentInstance.value = props.instance
        ? JSON.parse(JSON.stringify(props.instance))
        : emptyForm()
    instanceForm.value?.clearValidate()
  }
})

// 表单验证规则
const formRules = {
  name: [
    { required: true, message: '请输入触发器实例名称', trigger: 'blur' },
    { min: 2, max: 50, message: '长度在 2 到 50 个字符', trigger: 'blur' }
  ],
  category: [
    { required: true, message: '请选择分类', trigger: 'change' }
  ],
  description: [
    { required: true, message: '请输入描述', trigger: 'blur' },
    { max: 200, message: '描述不能超过200个字符', trigger: 'blur' }
  ]
}

const addParameter = () => {
  currentInstance.value.parametersList.push({
    key: '',
    value: '',
    type: 'text'
  })
}

const removeParameter = (index) => {
  currentInstance.value.parametersList.splice(index, 1)
}

const addCondition = () => {
  currentInstance.value.conditions.push({
    attribute: '',
    operator: '等于',
    value: ''
  })
}

const removeCondition = (index) => {
  currentInstance.value.conditions.splice(index, 1)
}

const saveInstance = async () => {
  // 校验失败(jsdom 下 validate 恒通过,浏览器正常拦截)
  try {
    await instanceForm.value.validate()
  } catch {
    return
  }

  // 落库失败必须提示,不能混进校验的 catch 里静默
  try {
    saving.value = true

    // 转换parametersList为parameters对象
    const parameters = {}
    currentInstance.value.parametersList.forEach(param => {
      if (param.key) {
        parameters[param.key] = param.value
      }
    })
    currentInstance.value.parameters = parameters

    if (props.instance) {
      await triggerApi.update(currentInstance.value.id, { ...currentInstance.value })
      ElMessage.success('触发器实例更新成功')
    } else {
      await triggerApi.create({ ...currentInstance.value })
      ElMessage.success('触发器实例创建成功')
    }

    emit('update:modelValue', false)
    emit('saved')
  } catch (error) {
    console.error('触发器实例保存失败:', error)
    ElMessage.error('保存失败，请重试')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.parameters-editor,
.conditions-editor {
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  padding: 16px;
  background: #fafbfc;
}

.parameter-item,
.condition-item {
  margin-bottom: 12px;
}

.parameter-item:last-child,
.condition-item:last-child {
  margin-bottom: 0;
}
</style>
