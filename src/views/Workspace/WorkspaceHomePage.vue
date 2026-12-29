<template>
  <div class="workspace-home">
    <!-- 左侧分类列表(展示在子组件,选中态双向绑定) -->
    <CategoryNav
        v-model:active-category-id="activeCategoryId"
        :categories="categories"
        :workspaces="workspaces"
        @command="handleCategoryCommand"
        @add="handleAddCategory"
    />

    <!-- 右侧工作空间卡片网格 -->
    <main class="workspace-grid-area">
      <div class="grid-header">
        <div class="grid-title">
          <h2>{{ currentCategory?.name || '全部空间' }}</h2>
          <span class="workspace-total">共 {{ filteredWorkspaces.length }} 个工作空间</span>
        </div>
        <div class="grid-actions">
          <el-input
              v-model="searchKeyword"
              placeholder="搜索空间..."
              :prefix-icon="Search"
              clearable
              size="default"
              style="width: 220px"
          />
        </div>
      </div>

      <el-scrollbar class="grid-scrollbar">
        <div class="workspace-cards" v-if="filteredWorkspaces.length > 0">
          <WorkspaceCard
              v-for="ws in filteredWorkspaces"
              :key="ws.id"
              :workspace="ws"
              @enter="enterWorkspace"
              @command="handleWorkspaceCommand"
          />

          <!-- 新建卡片 -->
          <div class="workspace-card create-card" @click="handleCreateWorkspace">
            <div class="create-card-content">
              <el-icon :size="40"><Plus /></el-icon>
              <span>创建新空间</span>
            </div>
          </div>
        </div>

        <!-- 空状态 -->
        <div v-else class="empty-state">
          <el-icon :size="64"><FolderOpened /></el-icon>
          <h3>暂无工作空间</h3>
          <p>在当前分类下创建您的第一个工作空间</p>
          <el-button type="primary" :icon="Plus" @click="handleCreateWorkspace">创建空间</el-button>
        </div>
      </el-scrollbar>
    </main>

    <!-- 创建/编辑工作区对话框 -->
    <WorkspaceConfigDialog
        v-model="showConfigDialog"
        :editing="!!editingWorkspace"
        :value="editingWorkspace"
        @confirm="saveWorkspace"
        @cancel="showConfigDialog = false"
    />
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { FolderOpened, Plus, Search } from '@element-plus/icons-vue'
import { useNamedEntityActions } from '@/components/useNamedEntityActions'
import WorkspaceConfigDialog from '@/views/Workspace/WorkspaceConfigDialog.vue'
import CategoryNav from './CategoryNav.vue'
import WorkspaceCard from './WorkspaceCard.vue'
import { workspaceApi } from '@/api'
import { isCancelError } from '@/components/isCancelError.js'

const router = useRouter()
const { handleCreate, handleRename, handleDelete } = useNamedEntityActions()

// ========== 分类数据 ==========
const categories = ref([])
const activeCategoryId = ref(null)
const searchKeyword = ref('')

// ========== 工作空间数据 ==========
const workspaces = ref([])
const showConfigDialog = ref(false)
const editingWorkspace = ref(null)

// ========== 计算属性 ==========
const currentCategory = computed(() =>
    categories.value.find(c => String(c.id) === String(activeCategoryId.value))
)

const filteredWorkspaces = computed(() => {
  let list = workspaces.value
  if (activeCategoryId.value) {
    list = list.filter(ws => String(ws.categoryId) === String(activeCategoryId.value))
  }
  if (searchKeyword.value.trim()) {
    const kw = searchKeyword.value.toLowerCase()
    list = list.filter(ws =>
        ws.name.toLowerCase().includes(kw) ||
        (ws.description && ws.description.toLowerCase().includes(kw))
    )
  }
  return list
})

// ========== 初始化 ==========
async function loadData() {
  categories.value = await workspaceApi.listCategories()
  workspaces.value = await workspaceApi.list()
  if (!activeCategoryId.value && categories.value.length > 0) {
    activeCategoryId.value = categories.value[0].id
  }
}

onMounted(loadData)

// ========== 分类操作 ==========
async function handleAddCategory() {
  const name = await handleCreate({
    title: '新建分类',
    label: '请输入分类名称',
    inputPlaceholder: '分类名称'
  })
  if (name) {
    await workspaceApi.createCategory(name)
    await loadData()
    ElMessage.success('分类已创建')
  }
}

async function handleCategoryCommand(cmd, cat) {
  if (cmd === 'rename') {
    const newName = await handleRename(cat.name, {
      title: '重命名分类',
      label: '请输入新的分类名称'
    })
    if (newName && newName !== cat.name) {
      await workspaceApi.renameCategory(cat.id, newName)
      await loadData()
      ElMessage.success('分类已重命名')
    }
  } else if (cmd === 'delete') {
    const count = workspaces.value.filter(ws => String(ws.categoryId) === String(cat.id)).length
    const confirmed = await handleDelete(cat.name, {
      title: '删除分类',
      message: count > 0
          ? `分类 "${cat.name}" 下还有 ${count} 个工作空间，删除分类后这些空间将变为未分类。确定要删除吗？`
          : `确定要删除分类 "${cat.name}" 吗？`
    })
    if (confirmed) {
      // 删除分类后,其下工作区由 api 层置为未分类
      await workspaceApi.removeCategory(cat.id)
      if (String(activeCategoryId.value) === String(cat.id)) {
        activeCategoryId.value = null
      }
      await loadData()
      ElMessage.success('分类已删除')
    }
  }
}

// ========== 工作空间操作 ==========
function enterWorkspace(ws) {
  router.push({ name: 'WorkspaceDetail', params: { id: ws.id } })
}

function handleCreateWorkspace() {
  editingWorkspace.value = null
  showConfigDialog.value = true
}

async function handleWorkspaceCommand(cmd, ws) {
  if (cmd === 'edit') {
    editingWorkspace.value = ws
    showConfigDialog.value = true
  } else if (cmd === 'duplicate') {
    try {
      const copied = await workspaceApi.duplicate(ws.id)
      if (!copied) {
        ElMessage.error('复制失败：工作空间不存在')
        return
      }
      await loadData()
      ElMessage.success('工作空间已复制')
    } catch (e) {
      ElMessage.error('复制失败，请重试')
    }
  } else if (cmd === 'delete') {
    ElMessageBox.confirm(
        `确定要删除工作空间 "${ws.name}" 吗？此操作不可恢复。`,
        '确认删除',
        { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' }
    ).then(async () => {
      await workspaceApi.remove(ws.id)
      await loadData()
      ElMessage.success('工作空间已删除')
    }).catch((e) => {
      if (isCancelError(e)) return // 用户取消
      ElMessage.error('删除失败，请重试')
    })
  }
}

async function saveWorkspace(formData) {
  try {
    if (editingWorkspace.value) {
      await workspaceApi.update(editingWorkspace.value.id, {
        name: formData.name,
        description: formData.description,
        // 弹窗里的选择也要持久化(与 WorkspacePage 对齐,不能存一半丢一半)
        selectedFileSets: formData.selectedFileSets,
        selectedDatasources: formData.selectedDatasources,
        selectedAgents: formData.selectedAgents
      })
      ElMessage.success('工作空间已更新')
    } else {
      await workspaceApi.create({
        name: formData.name,
        description: formData.description,
        categoryId: activeCategoryId.value
      })
      ElMessage.success('工作空间已创建')
    }
    await loadData()
    showConfigDialog.value = false
    editingWorkspace.value = null
  } catch (e) {
    // 落库失败:弹窗保持打开,表单不丢
    ElMessage.error('保存失败，请重试')
  }
}
</script>

<style scoped>
.workspace-home {
  display: flex;
  height: 100%;
  background: #f5f7fa;
  overflow: hidden;
}

/* ===== 右侧网格区域 ===== */
.workspace-grid-area {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
}

.grid-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20px 28px 16px;
  flex-shrink: 0;
}

.grid-title h2 {
  margin: 0;
  font-size: 22px;
  font-weight: 600;
  color: #303133;
}

.workspace-total {
  font-size: 13px;
  color: #909399;
  margin-left: 12px;
}

.grid-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.grid-scrollbar {
  flex: 1;
  overflow: hidden;
}

/* ===== 卡片网格容器(卡片本身样式在 WorkspaceCard) ===== */
.workspace-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 20px;
  padding: 0 28px 28px;
}

/* 新建卡片保留在网格里(与真实卡片同网格流) */
.create-card {
  border-radius: 10px;
  border: 2px dashed #d9d9d9;
  background: #fafbfc;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 230px;
  overflow: hidden;
  cursor: pointer;
  transition: all 0.25s ease;
  position: relative;
}

.create-card:hover {
  transform: translateY(-3px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.1);
  border-color: #409eff;
  background: #f0f7ff;
}

.create-card-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  color: #909399;
  font-size: 14px;
  font-weight: 500;
}

.create-card:hover .create-card-content {
  color: #409eff;
}

/* ===== 空状态 ===== */
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 80px 20px;
  color: #909399;
}

.empty-state h3 {
  margin: 16px 0 8px;
  font-size: 18px;
  font-weight: 500;
  color: #606266;
}

.empty-state p {
  margin: 0 0 20px;
  font-size: 14px;
}

/* ===== 响应式 ===== */
@media (max-width: 1024px) {
  .workspace-cards {
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 16px;
    padding: 0 20px 20px;
  }
}

@media (max-width: 768px) {
  .workspace-home {
    flex-direction: column;
  }

  .grid-header {
    flex-direction: column;
    gap: 12px;
    align-items: stretch;
    padding: 16px;
  }

  .grid-actions {
    justify-content: space-between;
  }

  .workspace-cards {
    grid-template-columns: 1fr;
    padding: 0 16px 16px;
  }
}
</style>
