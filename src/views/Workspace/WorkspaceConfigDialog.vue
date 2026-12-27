<template>
  <el-dialog
      v-model="visible"
      :title="dialogTitle"
      width="1000px"
      :close-on-click-modal="false"
      class="workspace-config-dialog"
      @close="onCancel"
  >
    <el-tabs v-model="activeTab" type="card" class="workspace-config-tabs">
      <!-- 摘要 -->
      <el-tab-pane label="摘要" name="summary">
        <SummaryTab :form="form" />
      </el-tab-pane>

      <!-- 文件集 -->
      <el-tab-pane label="文件集" name="fileSet">
        <FileSetTab
            :form="form"
            :global-file-sets="globalFileSets"
            @update:form="updateForm"
        />
      </el-tab-pane>

      <!-- 数据源 -->
      <el-tab-pane label="数据源" name="datasource">
        <DatasourceTab
            :form="form"
            :global-datasources="globalDatasources"
            @update:form="updateForm"
        />
      </el-tab-pane>

      <!-- 智能体 -->
      <el-tab-pane label="智能体" name="agent">
        <AgentTab
            :selected-agent-list="form.selectedAgents"
            :global-agents="globalAgents"
            @update:selected-agent-list="updateSelectedAgents"
        />
      </el-tab-pane>
    </el-tabs>

    <div class="footer-actions">
      <el-button @click="onCancel">取消</el-button>
      <el-button type="primary" @click="onConfirm">确认</el-button>
    </div>
  </el-dialog>
</template>

<script setup>
import { ref, reactive, watch, computed } from 'vue'
import { ElMessage } from 'element-plus'
import SummaryTab from './ConfigTabs/SummaryTab.vue'
import FileSetTab from './ConfigTabs/FileSetTab.vue'
import DatasourceTab from './ConfigTabs/DatasourceTab.vue'
import AgentTab from './ConfigTabs/AgentTab.vue'
import { agentApi, datasourceApi, filesetApi } from '@/api'

const props = defineProps({
  modelValue: Boolean,
  editing: Boolean,
  value: Object
})

const emit = defineEmits(['update:modelValue', 'confirm', 'cancel'])

const visible = ref(props.modelValue)
watch(() => props.modelValue, v => visible.value = v)
watch(visible, v => emit('update:modelValue', v))

const dialogTitle = computed(() => props.editing ? '编辑工作区' : '创建工作区')
const activeTab = ref('summary')

// 表单数据
const form = reactive({
  name: '',
  description: '',
  selectedFileSets: [],
  selectedDatasources: [],
  selectedAgents: [],
})

// 全局资源数据(来自各资源管理页的同一份数据)
const globalFileSets = ref([])
const globalDatasources = ref([])
const globalAgents = ref([])

// 弹窗打开时加载全局资源
watch(() => props.modelValue, async (v) => {
  if (!v) return
  const [fileList, urlList, datasources, agents] = await Promise.all([
    filesetApi.listFiles(),
    filesetApi.listUrls(),
    datasourceApi.list(),
    agentApi.list()
  ])
  // 文件集 = 文件 + 网址,带上类型/大小等展示字段
  globalFileSets.value = [
    ...fileList.map(f => ({ id: `file-${f.id}`, name: f.name, type: f.type, size: f.size, path: f.path })),
    ...urlList.map(u => ({ id: `url-${u.id}`, name: u.name, type: '网址', size: '-', url: u.url }))
  ]
  globalDatasources.value = datasources
  globalAgents.value = agents
})

// 更新方法
const updateForm = (newForm) => {
  Object.assign(form, newForm)
}

const updateSelectedAgents = (newAgents) => {
  form.selectedAgents = newAgents
}

// 对话框操作
const onCancel = () => {
  visible.value = false
  emit('cancel')
}

const onConfirm = () => {
  if (!form.name.trim()) {
    ElMessage.warning('请输入工作区名称')
    return
  }

  // 弹窗不自行关闭:由父组件在持久化成功后关闭,失败时表单不丢
  emit('confirm', JSON.parse(JSON.stringify(form)))
}

// 初始化表单数据
watch(() => props.value, (newValue) => {
  // value 为 null(创建模式)时也要重置,否则残留上一次编辑的内容
  Object.assign(form, {
    name: newValue?.name || '',
    description: newValue?.description || '',
    selectedFileSets: newValue?.selectedFileSets || [],
    selectedDatasources: newValue?.selectedDatasources || [],
    selectedAgents: newValue?.selectedAgents || []
  })
}, { immediate: true })
</script>

<style scoped>
.workspace-config-dialog {
  --el-dialog-bg-color: #fff;
  border-radius: 10px !important;
  box-shadow: 0 4px 24px rgba(0, 28, 64, 0.08) !important;
  padding: 0 !important;
}

.workspace-config-tabs {
  min-height: 520px;
  padding: 0 0 10px 0;
}

.footer-actions {
  display: flex;
  justify-content: center;
  gap: 18px;
  margin-top: 22px;
  padding-top: 16px;
  border-top: 1px solid #f0f0f0;
}

.footer-actions .el-button {
  border-radius: 8px;
  min-width: 100px;
  font-weight: 500;
}

/* 弹窗内输入、选择框圆角背景 */
:deep(.el-input__wrapper),
:deep(.el-textarea__inner) {
  border-radius: 6px !important;
  background: #f5f7fa !important;
  border: 1px solid #e3e5e8 !important;
  box-shadow: none !important;
  font-size: 15px;
}

:deep(.el-input__inner),
:deep(.el-textarea__inner) {
  font-size: 15px;
  color: #222c3c;
}

@media (max-width: 1200px) {
  .workspace-config-dialog {
    width: 98% !important;
    max-width: 900px;
  }
}

@media (max-width: 768px) {
  .workspace-config-dialog {
    width: 100% !important;
    margin: 5vh auto;
    border-radius: 0 !important;
  }
}
</style>