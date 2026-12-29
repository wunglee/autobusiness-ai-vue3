<template>
  <div class="transfer-panel">
    <div class="transfer-layout">
      <!-- 左侧全局数据源 -->
      <div class="transfer-list-panel">
        <div class="panel-header">
          <h4>全局数据源</h4>
          <div class="panel-search">
            <el-input
                v-model="searchKeyword"
                placeholder="搜索数据源"
                size="small"
                :prefix-icon="Search"
                style="width: 200px"
            />
          </div>
        </div>
        <el-table
            :data="filteredGlobalDatasources"
            border
            style="width: 100%"
            height="350"
            @selection-change="handleDatasourceLeftSelection"
        >
          <el-table-column type="selection" width="50" />
          <el-table-column prop="name" label="名称" show-overflow-tooltip />
          <el-table-column prop="type" label="类型" width="100" />
          <el-table-column prop="status" label="状态" width="80">
            <template #default="{ row }">
              <!-- 数据层枚举是 tested/untested/failed,与 DataSourcePage 文案对齐 -->
              <el-tag :type="row.status === 'tested' ? 'success' : 'danger'" size="small">
                {{ row.status === 'tested' ? '已测试' : '未测试' }}
              </el-tag>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <!-- 中间操作按钮 -->
      <div class="transfer-actions">
        <el-button
            type="primary"
            :icon="ArrowRight"
            :disabled="datasourceLeftSelection.length === 0"
            @click="addDatasourceToWorkspace"
        >
          添加到工作区
        </el-button>
        <el-button
            type="warning"
            :icon="ArrowLeft"
            :disabled="datasourceRightSelection.length === 0"
            @click="removeDatasourceFromWorkspace"
        >
          从工作区移除
        </el-button>
      </div>

      <!-- 右侧工作区数据源 -->
      <div class="transfer-list-panel">
        <div class="panel-header">
          <h4>工作区数据源</h4>
          <span class="selected-count">{{ form.selectedDatasources.length }} 个</span>
        </div>
        <el-table
            :data="form.selectedDatasources"
            border
            style="width: 100%"
            height="350"
            @selection-change="handleDatasourceRightSelection"
        >
          <el-table-column type="selection" width="50" />
          <el-table-column prop="name" label="名称" show-overflow-tooltip />
          <el-table-column prop="type" label="类型" width="100" />
          <el-table-column prop="status" label="状态" width="80">
            <template #default="{ row }">
              <el-tag :type="row.status === 'tested' ? 'success' : 'danger'" size="small">
                {{ row.status === 'tested' ? '已测试' : '未测试' }}
              </el-tag>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, toRef, computed } from 'vue'
import { ArrowRight, ArrowLeft, Search } from '@element-plus/icons-vue'
import { useListFilter } from '@/components/useListFilter'

const props = defineProps({
  form: {
    type: Object,
    required: true
  },
  globalDatasources: {
    type: Array,
    default: () => []
  }
})

const emit = defineEmits(['update:form'])

// 使用列表过滤 hook
const { searchKeyword, createFilteredList } = useListFilter()

// 创建过滤后的全局数据源列表
// toRef 保持对 props 的响应;第二参也必须是响应式引用——
// 父组件 updateForm 整体替换 selectedDatasources 数组,
// 传裸数组(setup 时的快照)会让"已选排除"永远失效(左表加了还显示)
const filteredGlobalDatasources = createFilteredList(
    toRef(props, 'globalDatasources'),
    computed(() => props.form.selectedDatasources),
    ['name', 'type']
)

// 选择状态
const datasourceLeftSelection = ref([])
const datasourceRightSelection = ref([])

// 选择处理方法
const handleDatasourceLeftSelection = (selection) => {
  datasourceLeftSelection.value = selection
}

const handleDatasourceRightSelection = (selection) => {
  datasourceRightSelection.value = selection
}

// 添加到工作区方法
const addDatasourceToWorkspace = () => {
  const toAdd = datasourceLeftSelection.value.filter(
      item => !props.form.selectedDatasources.find(selected => selected.id === item.id)
  )
  datasourceLeftSelection.value = []
  emit('update:form', { ...props.form, selectedDatasources: [...props.form.selectedDatasources, ...toAdd] })
}

// 从工作区移除方法
const removeDatasourceFromWorkspace = () => {
  const selectedIds = datasourceRightSelection.value.map(item => item.id)
  datasourceRightSelection.value = []
  emit('update:form', {
    ...props.form,
    selectedDatasources: props.form.selectedDatasources.filter(item => !selectedIds.includes(item.id))
  })
}
</script>

<style scoped>
.transfer-panel {
  background: #fff;
  border-radius: 10px;
  padding: 18px 16px 0 16px;
  box-shadow: none;
}

.transfer-layout {
  display: flex;
  gap: 20px;
  align-items: stretch;
}
</style>

<style scoped src="@/styles/transfer-panel.css"></style>