<template>
  <div class="agent-config-page">
    <!-- 左侧：两列可调宽度 -->
    <div
        class="agent-category-list-wrap"
        :style="{ width: categoryWidth + 'px' }"
    >
      <!-- class 透传保留旧根类名(测试选择器锁定 .agent-category-list/.agent-list) -->
      <NamedEntityList
          class="agent-category-list"
          :items="categories"
          :selected-id="selectedCategory"
          entity-label="分类"
          header-title="分类"
          @select="handleSelectCategory"
          @add="handleAddCategory"
          @rename="handleRenameCategory"
          @delete="handleDeleteCategory"
      />
    </div>
    <ResizableDivider @drag="onDragCategoryDivider" />
    <div
        class="agent-list-wrap"
        :style="{ width: listWidth + 'px' }"
    >
      <NamedEntityList
          class="agent-list"
          :items="filteredAgents"
          :selected-id="selectedAgent?.id"
          entity-label="智能体"
          header-title="名称"
          @select="handleSelectAgent"
          @add="handleAddAgent"
          @rename="handleRenameAgent"
          @delete="handleDeleteAgent"
      />
    </div>
    <!-- 名称/详情之间可拖动分隔线 -->
    <ResizableDivider @drag="onDragSiderDivider" />
    <!-- 右侧详情区域 -->
    <div class="agent-config-main">
      <div class="agent-config-header">
        <span class="agent-config-title">智能体配置</span>
      </div>
      <div class="agent-config-content">
        <AgentConfigTabs
            v-if="selectedAgent"
            :agent="selectedAgent"
            :tab="currentTab"
            @tabChange="currentTab = $event"
            @save="handleSave"
        />
        <div v-else class="agent-config-empty">
          <span>请先选择一个智能体进行配置</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import NamedEntityList from '@/views/AgentConfig/NamedEntityList.vue'
import AgentConfigTabs from '@/views/AgentConfig/AgentConfigTabs.vue'
import ResizableDivider from '@/components/ResizableDivider.vue'
import { agentApi } from '@/api'

const categories = ref([])
const agents = ref([])
const selectedCategory = ref(null)
const selectedAgent = ref(null)
const currentTab = ref('描述')

const categoryWidth = ref(140)
const listWidth = ref(200)
const minCategoryWidth = 80
const minListWidth = 80

// 初始化默认选择
async function loadData() {
  categories.value = await agentApi.listCategories()
  agents.value = await agentApi.list()
}

onMounted(async () => {
  await loadData()
  if (categories.value.length > 0) {
    selectedCategory.value = categories.value[0].id
    const firstAgent = filteredAgents.value[0]
    if (firstAgent) {
      selectedAgent.value = firstAgent
    }
  }
})

function onDragCategoryDivider(deltaX) {
  const newCategoryWidth = categoryWidth.value + deltaX
  if (newCategoryWidth > minCategoryWidth) {
    categoryWidth.value = newCategoryWidth
  }
}

function onDragSiderDivider(deltaX) {
  const newListWidth = listWidth.value + deltaX
  if (newListWidth > minListWidth) {
    listWidth.value = newListWidth
  }
}

function handleSelectCategory(category) {
  selectedCategory.value = category.id
  // 切换分类时自动选择该分类下的第一个智能体
  const firstAgent = agents.value.find(a => String(a.categoryId) === String(category.id))
  selectedAgent.value = firstAgent || null
}

async function handleAddCategory() {
  await agentApi.createCategory(`新分类${categories.value.length + 1}`)
  await loadData()
  ElMessage.success('分类已创建')
}

async function handleRenameCategory({ newName, ...category }) {
  await agentApi.renameCategory(category.id, newName)
  await loadData()
  ElMessage.success('分类重命名成功')
}

async function handleDeleteCategory(category) {
  // 级联删除分类下智能体的规则在 api 层
  await agentApi.removeCategory(category.id)

  // 如果删除的是当前选中的分类，切换到第一个分类
  if (String(selectedCategory.value) === String(category.id)) {
    selectedCategory.value = null
    selectedAgent.value = null
  }
  await loadData()
  if (!selectedCategory.value && categories.value.length > 0) {
    selectedCategory.value = categories.value[0].id
    selectedAgent.value = agents.value.find(a => String(a.categoryId) === String(selectedCategory.value)) || null
  }

  ElMessage.success('分类已删除')
}

const filteredAgents = computed(() =>
    agents.value.filter(a => String(a.categoryId) === String(selectedCategory.value))
)

function handleSelectAgent(agent) {
  selectedAgent.value = agent
}

async function handleAddAgent() {
  if (!selectedCategory.value) {
    ElMessage.warning('请先选择一个分类')
    return
  }

  await agentApi.create({
    name: `新智能体${agents.value.length + 1}`,
    categoryId: selectedCategory.value
  })
  await loadData()
  ElMessage.success('智能体已创建')
}

async function handleRenameAgent({ newName, ...agent }) {
  await agentApi.update(agent.id, { name: newName })
  await loadData()
  // 如果是当前选中的智能体，同步更新选中项
  if (String(selectedAgent.value?.id) === String(agent.id)) {
    selectedAgent.value = agents.value.find(a => String(a.id) === String(agent.id)) || null
  }
  ElMessage.success('智能体重命名成功')
}

async function handleDeleteAgent(agent) {
  await agentApi.remove(agent.id)
  await loadData()

  // 如果删除的是当前选中的智能体，选择同分类下的第一个智能体
  if (String(selectedAgent.value?.id) === String(agent.id)) {
    selectedAgent.value = agents.value.find(a => a.categoryId === selectedCategory.value) || null
  }

  ElMessage.success('智能体已删除')
}

async function handleSave(data) {
  // MCP 标签页下 descPanel 已卸载,data 为 null —— 绑定实时生效,不报假成功
  if (!data) {
    ElMessage.info('MCP 绑定已实时保存')
    return
  }
  if (selectedAgent.value) {
    await agentApi.update(selectedAgent.value.id, { name: data.name, message: data.message })
    await loadData()
    selectedAgent.value = agents.value.find(a => a.id === selectedAgent.value.id) || null
  }
  ElMessage.success('配置已保存')
}
</script>

<style scoped>
.agent-config-page {
  display: flex;
  height: 100vh;
  background: #f5f7fa;
  overflow: hidden;
}

.agent-category-list-wrap,
.agent-list-wrap {
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-width: 80px;
  flex-shrink: 0;
}

.agent-config-main {
  flex: 1;
  min-width: 300px;
  display: flex;
  flex-direction: column;
  background: #fff;
  overflow: hidden;
}

.agent-config-header {
  padding: 24px 32px 16px 32px;
  text-align: center;
  border-bottom: 1px solid #e4e7ed;
  flex-shrink: 0;
}

.agent-config-title {
  font-size: 18px;
  font-weight: 500;
  color: #303133;
  letter-spacing: 1px;
}

.agent-config-content {
  flex: 1;
  overflow-y: auto;
  padding: 0 16px;
}

.agent-config-empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #909399;
  font-size: 14px;
}

/* 响应式布局 */
@media (max-width: 1200px) {
  .agent-config-page {
    flex-direction: column;
    height: auto;
    min-height: 100vh;
  }

  .agent-category-list-wrap,
  .agent-list-wrap {
    height: 200px;
    min-height: 150px;
    width: 100% !important;
    border-bottom: 1px solid #e4e7ed;
  }

  .agent-config-main {
    flex: 1;
    min-height: 400px;
    min-width: auto;
  }

  .agent-config-header {
    padding: 16px;
  }

  .agent-config-content {
    padding: 0 8px;
  }
}

@media (max-width: 768px) {
  .agent-config-page {
    min-height: 100vh;
  }

  .agent-category-list-wrap,
  .agent-list-wrap {
    height: 180px;
    min-height: 120px;
  }

  .agent-config-main {
    min-height: 350px;
  }

  .agent-config-header {
    padding: 12px;
  }

  .agent-config-title {
    font-size: 16px;
  }

  .agent-config-content {
    padding: 0 4px;
  }
}

/* 确保分隔线在小屏幕下隐藏 */
@media (max-width: 1200px) {
  :deep(.resizable-divider) {
    display: none;
  }
}
</style>