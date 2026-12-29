<template>
  <!-- 配置信息区域 -->
  <div class="config-section">
    <div class="section-header">
      <h4>配置信息</h4>
    </div>

    <div class="config-form">
      <el-form :model="serviceConfig" label-width="100px">
        <el-form-item label="服务名称">
          <el-input v-model="serviceConfig.name" readonly />
        </el-form-item>
        <el-form-item label="启动命令">
          <el-input v-model="serviceConfig.command" placeholder="请输入启动命令" />
        </el-form-item>
        <el-form-item label="参数">
          <el-input
              v-model="serviceConfig.args"
              type="textarea"
              :rows="3"
              placeholder="请输入命令参数"
          />
        </el-form-item>
        <el-form-item label="环境变量">
          <el-input
              v-model="serviceConfig.env"
              type="textarea"
              :rows="3"
              placeholder="KEY1=value1&#10;KEY2=value2"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="saveServiceConfig">保存配置</el-button>
          <el-button @click="resetServiceConfig">重置</el-button>
        </el-form-item>
      </el-form>
    </div>
  </div>
</template>

<script setup>
import { reactive, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { mcpApi } from '@/api'

// service 为当前选中服务,null 表示新建模式
const props = defineProps({
  service: { type: Object, default: null }
})

// saved:保存成功后由父组件重载列表并回选;log:日志归父组件统一收集
const emit = defineEmits(['saved', 'log'])

const serviceConfig = reactive({
  name: '',
  command: '',
  args: '',
  env: ''
})

const fillForm = (service) => {
  Object.assign(serviceConfig, service
    ? { name: service.name, command: service.command, args: service.args, env: service.env }
    : { name: '', command: '', args: '', env: '' })
}

// 选中服务变化(含保存后父组件回选新对象)时回填表单,保证表单始终跟选中项一致
watch(() => props.service, fillForm, { immediate: true })

const saveServiceConfig = async () => {
  if (!serviceConfig.name.trim()) {
    ElMessage.warning('请填写服务名称')
    return
  }
  if (props.service) {
    await mcpApi.updateService(props.service.id, {
      command: serviceConfig.command,
      args: serviceConfig.args,
      env: serviceConfig.env
    })
    ElMessage.success('服务配置已保存')
    emit('log', 'info', `${props.service.name} 配置已更新`)
  } else {
    const newService = await mcpApi.createService({ ...serviceConfig })
    ElMessage.success('服务已添加')
    emit('log', 'info', `${serviceConfig.name} 服务已添加`)
    // 新建 id 只有 api 层知道,带出去让父组件回选
    emit('saved', newService.id)
    return
  }
  emit('saved', props.service.id)
}

const resetServiceConfig = () => fillForm(props.service)
</script>

<style scoped>
/* .config-section 外观规则在父组件(它同时是 flex 子项,样式随根元素生效),这里只收内部表单样式 */
.config-form {
  padding: 16px;
}
</style>
