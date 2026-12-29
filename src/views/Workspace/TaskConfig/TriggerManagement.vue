<template>
  <div class="trigger-management">
    <div class="page-header">
      <div>
        <h2>触发器实例管理</h2>
        <p class="page-description">管理和配置可在状态转换中使用的触发器实例</p>
      </div>
      <el-button type="primary" @click="createTriggerInstance">
        创建触发器实例
      </el-button>
    </div>

    <div class="content-area">
      <!-- 搜索和筛选 -->
      <div class="search-bar">
        <el-row :gutter="20">
          <el-col :span="8">
            <el-input
                v-model="searchKeyword"
                placeholder="搜索触发器实例..."
                :prefix-icon="Search"
            />
          </el-col>
          <el-col :span="6">
            <el-select v-model="statusFilter" placeholder="状态筛选" clearable>
              <el-option label="已启用" value="enabled" />
              <el-option label="已禁用" value="disabled" />
            </el-select>
          </el-col>
          <el-col :span="6">
            <el-select v-model="categoryFilter" placeholder="类型筛选" clearable>
              <el-option label="系统预设" value="condition" />
              <el-option label="自定义" value="custom" />
            </el-select>
          </el-col>
          <el-col :span="4">
            <el-button @click="clearFilters">清除筛选</el-button>
          </el-col>
        </el-row>
      </div>

      <!-- 触发器实例网格 -->
      <div class="instances-grid">
        <div
            v-for="instance in filteredInstances"
            :key="instance.id"
            :class="['instance-card', { disabled: !instance.enabled }]"
        >
          <div class="card-header">
            <div class="instance-info">
              <h3>{{ instance.name }}</h3>
              <div class="instance-meta">
                <el-tag
                    :type="getCategoryColor(instance.category)"
                    size="small"
                    class="category-tag"
                >
                  {{ getCategoryName(instance.category) }}
                </el-tag>
              </div>
            </div>
            <div class="card-actions">
              <el-switch
                  v-model="instance.enabled"
                  @change="toggleInstanceStatus(instance)"
                  :disabled="instance.system"
              />
              <el-dropdown @command="handleAction">
                <el-button type="text" :icon="More" />
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item :command="{ action: 'edit', instance }">编辑</el-dropdown-item>
                    <el-dropdown-item :command="{ action: 'duplicate', instance }">复制</el-dropdown-item>
                    <el-dropdown-item :command="{ action: 'test', instance }">测试</el-dropdown-item>
                    <el-dropdown-item
                        v-if="!instance.system"
                        :command="{ action: 'delete', instance }"
                        divided
                    >
                      删除
                    </el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
            </div>
          </div>

          <div class="card-content">
            <p class="instance-description">{{ instance.description }}</p>

            <div class="instance-details">
              <!-- 配置参数 -->
              <div class="detail-section">
                <h4>配置参数</h4>
                <div class="config-preview">
                  <div v-for="(param, key) in instance.parameters" :key="key" class="param-item">
                    <span class="param-label">{{ getParameterLabel(key) }}:</span>
                    <span class="param-value">{{ param }}</span>
                  </div>
                </div>
              </div>

              <!-- 触发条件 -->
              <div class="detail-section" v-if="instance.conditions && instance.conditions.length > 0">
                <h4>触发条件</h4>
                <div class="conditions-preview">
                  <el-tag
                      v-for="(condition, index) in instance.conditions.slice(0, 3)"
                      :key="index"
                      size="small"
                      effect="plain"
                  >
                    {{ condition.attribute }} {{ condition.operator }} {{ condition.value }}
                  </el-tag>
                  <span v-if="instance.conditions.length > 3" class="more-conditions">
                    +{{ instance.conditions.length - 3 }}个条件
                  </span>
                </div>
              </div>

              <!-- 使用统计 -->
              <div class="detail-section">
                <h4>使用统计</h4>
                <div class="usage-stats">
                  <span class="stat-item">
                    <el-icon><Link /></el-icon>
                    {{ instance.usageCount || 0 }} 个转换使用
                  </span>
                  <span class="stat-item">
                    <el-icon><Clock /></el-icon>
                    最后触发: {{ formatDate(instance.lastTriggered) }}
                  </span>
                  <span class="stat-item">
                    <el-icon><Check /></el-icon>
                    成功率: {{ instance.successRate || 0 }}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div class="card-footer">
            <div class="system-badge" v-if="instance.system">
              <el-icon><Lock /></el-icon>
              系统预设
            </div>
            <div class="create-info">
              创建于 {{ formatDate(instance.createdAt) }}
            </div>
          </div>
        </div>
      </div>

      <!-- 空状态 -->
      <div v-if="filteredInstances.length === 0" class="empty-state">
        <el-icon class="empty-icon"><DocumentAdd /></el-icon>
        <p>暂无触发器实例</p>
        <p class="empty-description">创建触发器实例，用于在状态转换中定义具体的触发条件和参数</p>
        <el-button type="primary" @click="createTriggerInstance">
          创建第一个触发器实例
        </el-button>
      </div>
    </div>

    <!-- 创建/编辑对话框(表单与保存逻辑在子组件,保存成功经 saved 刷新列表) -->
    <TriggerInstanceDialog
        v-model="showCreateDialog"
        :instance="editingInstance"
        @saved="loadInstances"
    />
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Search,
  More,
  DocumentAdd,
  Link,
  Clock,
  Check,
  Lock
} from '@element-plus/icons-vue'
import { triggerApi } from '@/api'
import { isCancelError } from '@/components/isCancelError.js'
import { useListFilter } from '@/components/useListFilter'
import TriggerInstanceDialog from './TriggerInstanceDialog.vue'
// getCategoryColor 与 triggerFormatters 的映射完全一致,收敛到共享模块(同名别名)
import { getTriggerCategoryColor as getCategoryColor } from './triggerFormatters.js'

// 响应式数据
const statusFilter = ref('')
const categoryFilter = ref('')
const showCreateDialog = ref(false)
// 编辑目标,null=创建;对话框打开时由子组件深拷贝接管
const editingInstance = ref(null)

// 触发器实例数据(从 api 加载)
const triggerInstances = ref([])

async function loadInstances() {
  triggerInstances.value = await triggerApi.list()
}

// 搜索走通用 hook;状态/分类与关键字无关,放 customFilter 里常驻生效
const { searchKeyword, createSearchFilteredList, resetSearch } = useListFilter()
const filteredInstances = createSearchFilteredList(
    triggerInstances,
    ['name', 'description'],
    (item) => {
      if (statusFilter.value) {
        const wantEnabled = statusFilter.value === 'enabled'
        if (item.enabled !== wantEnabled) return false
      }
      if (categoryFilter.value && item.category !== categoryFilter.value) return false
      return true
    }
)

// 方法
const getCategoryName = (category) => {
  // 注意:与 triggerFormatters.CATEGORY_NAMES 语义不同(实例分类:系统预设/自定义),不合并
  const names = {
    'condition': '系统预设',
    'custom': '自定义'
  }
  return names[category] || category
}

const formatDate = (date) => {
  if (!date) return '从未'
  return new Date(date).toLocaleDateString('zh-CN')
}

const getParameterLabel = (key) => {
  const labels = {
    interval: '间隔',
    unit: '单位',
    startTime: '开始时间',
    workdaysOnly: '仅工作日',
    eventType: '事件类型',
    eventName: '事件名称',
    timeout: '超时时间',
    checkInterval: '检查间隔',
    priority: '优先级',
    warningDays: '预警天数',
    checkTime: '检查时间'
  }
  return labels[key] || key
}

const clearFilters = () => {
  resetSearch()
  statusFilter.value = ''
  categoryFilter.value = ''
}

const toggleInstanceStatus = async (instance) => {
  await triggerApi.update(instance.id, { enabled: instance.enabled })
  ElMessage.success(`触发器实例已${instance.enabled ? '启用' : '禁用'}`)
}

const handleAction = ({ action, instance }) => {
  switch (action) {
    case 'edit':
      editInstance(instance)
      break
    case 'duplicate':
      duplicateInstance(instance)
      break
    case 'test':
      testInstance(instance)
      break
    case 'delete':
      deleteInstance(instance)
      break
  }
}

const createTriggerInstance = () => {
  editingInstance.value = null
  showCreateDialog.value = true
}

const editInstance = (instance) => {
  editingInstance.value = instance
  showCreateDialog.value = true
}

const duplicateInstance = async (instance) => {
  try {
    const copied = await triggerApi.copy(instance.id)
    if (!copied) {
      // api 返回 null:源实例已不存在,不能报假成功
      ElMessage.error('复制失败：实例不存在')
      return
    }
    await loadInstances()
    ElMessage.success('触发器实例复制成功')
  } catch {
    ElMessage.error('复制失败，请重试')
  }
}

const testInstance = async (instance) => {
  try {
    ElMessage.info(`正在测试触发器实例 "${instance.name}"...`)
    await triggerApi.test(instance.id)
    ElMessage.success('触发器实例测试成功')
  } catch {
    ElMessage.error('测试失败，请重试')
  }
}

const deleteInstance = async (instance) => {
  try {
    await ElMessageBox.confirm(
        `确定要删除触发器实例"${instance.name}"吗？此操作不可恢复。`,
        '确认删除',
        { type: 'warning' }
    )

    // 「使用中禁止删除」的规则在 api 层
    await triggerApi.remove(instance.id)
    await loadInstances()
    ElMessage.success('触发器实例删除成功')
  } catch (error) {
    if (error?.message === 'TRIGGER_IN_USE') {
      ElMessage.warning('该触发器实例正在被使用，无法删除')
    } else if (!isCancelError(error)) {
      // 非取消的真实错误(存储失败等)必须提示
      ElMessage.error('删除失败，请重试')
    }
  }
}

// 生命周期
onMounted(loadInstances)
</script>

<style scoped>
.trigger-management {
  padding: 24px;
  background-color: #f5f7fa;
  min-height: 100vh;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 24px;
}

.page-header h2 {
  margin: 0;
  color: #303133;
  font-size: 24px;
  font-weight: 600;
}

.page-description {
  margin: 8px 0 0 0;
  color: #606266;
  font-size: 14px;
}

.content-area {
  background: white;
  border-radius: 8px;
  padding: 24px;
}

.search-bar {
  margin-bottom: 24px;
  padding-bottom: 20px;
  border-bottom: 1px solid #ebeef5;
}

.instances-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(400px, 1fr));
  gap: 20px;
}

.instance-card {
  border: 1px solid #ebeef5;
  border-radius: 8px;
  overflow: hidden;
  transition: all 0.3s ease;
  background: white;
}

.instance-card:hover {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  border-color: #409eff;
}

.instance-card.disabled {
  opacity: 0.6;
}

.card-header {
  padding: 16px 20px;
  background: #fafbfc;
  border-bottom: 1px solid #ebeef5;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}

.instance-info h3 {
  margin: 0 0 8px 0;
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}

.instance-meta {
  display: flex;
  align-items: center;
  gap: 8px;
}

.category-tag {
  margin-right: 8px;
}

.instance-type {
  font-size: 12px;
  color: #909399;
}

.card-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.card-content {
  padding: 20px;
}

.instance-description {
  margin: 0 0 16px 0;
  color: #606266;
  line-height: 1.5;
}

.instance-details {
  margin-bottom: 16px;
}

.detail-section {
  margin-bottom: 16px;
}

.detail-section:last-child {
  margin-bottom: 0;
}

.detail-section h4 {
  margin: 0 0 8px 0;
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}

.config-preview {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.param-item {
  display: flex;
  gap: 8px;
  font-size: 12px;
}

.param-label {
  color: #909399;
  min-width: 60px;
}

.param-value {
  color: #303133;
  font-weight: 500;
}

.conditions-preview {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.more-conditions {
  font-size: 12px;
  color: #909399;
}

.usage-stats {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.stat-item {
  font-size: 12px;
  color: #606266;
  display: flex;
  align-items: center;
  gap: 4px;
}

.card-footer {
  padding: 12px 20px;
  background: #fafbfc;
  border-top: 1px solid #ebeef5;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  color: #909399;
}

.system-badge {
  display: flex;
  align-items: center;
  gap: 4px;
  color: #e6a23c;
}

.empty-state {
  text-align: center;
  padding: 60px 20px;
  color: #909399;
}

.empty-icon {
  font-size: 48px;
  margin-bottom: 16px;
  display: block;
}

.empty-description {
  margin: 8px 0 24px 0;
  font-size: 14px;
  line-height: 1.5;
}
</style>
