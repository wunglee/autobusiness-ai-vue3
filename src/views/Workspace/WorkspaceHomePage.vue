<template>
  <div class="workspace-home">
    <!-- 左侧分类列表 -->
    <aside class="category-sidebar">
      <div class="sidebar-header">
        <h3>空间分类</h3>
      </div>
      <div class="category-list">
        <div
            v-for="cat in categories"
            :key="cat.id"
            class="category-item"
            :class="{ active: activeCategoryId === cat.id }"
            @click="activeCategoryId = cat.id"
        >
          <div class="category-info">
            <el-icon :size="16"><Folder /></el-icon>
            <span class="category-name">{{ cat.name }}</span>
            <span class="category-count">{{ getWorkspaceCount(cat.id) }}</span>
          </div>
          <el-dropdown
              trigger="click"
              @command="(cmd) => handleCategoryCommand(cmd, cat)"
              size="small"
          >
            <el-icon class="more-icon" :size="16" @click.stop>
              <MoreFilled />
            </el-icon>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="rename">
                  <el-icon><Edit /></el-icon>
                  <span>重命名</span>
                </el-dropdown-item>
                <el-dropdown-item command="delete" divided>
                  <el-icon><Delete /></el-icon>
                  <span style="color: #F56C6C">删除分类</span>
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </div>
      <div class="sidebar-footer">
        <el-button :icon="Plus" @click="handleAddCategory" size="small" style="width: 100%">
          新增分类
        </el-button>
      </div>
    </aside>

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
          <div
              v-for="ws in filteredWorkspaces"
              :key="ws.id"
              class="workspace-card"
              @click="enterWorkspace(ws)"
          >
            <!-- 卡片顶部色条 -->
            <div class="card-accent" :style="{ background: ws.color || 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' }"></div>

            <div class="card-body">
              <!-- 标题行 -->
              <div class="card-title-row">
                <span class="card-icon">{{ ws.icon || '📁' }}</span>
                <h3 class="card-title">{{ ws.name }}</h3>
                <el-dropdown
                    trigger="click"
                    @command="(cmd) => handleWorkspaceCommand(cmd, ws)"
                    size="small"
                >
                  <el-icon class="card-more" :size="16" @click.stop>
                    <MoreFilled />
                  </el-icon>
                  <template #dropdown>
                    <el-dropdown-menu>
                      <el-dropdown-item command="edit">
                        <el-icon><Edit /></el-icon>
                        <span>编辑</span>
                      </el-dropdown-item>
                      <el-dropdown-item command="duplicate">
                        <el-icon><CopyDocument /></el-icon>
                        <span>复制</span>
                      </el-dropdown-item>
                      <el-dropdown-item command="delete" divided>
                        <el-icon><Delete /></el-icon>
                        <span style="color: #F56C6C">删除</span>
                      </el-dropdown-item>
                    </el-dropdown-menu>
                  </template>
                </el-dropdown>
              </div>

              <!-- 描述 -->
              <p class="card-desc">{{ ws.description || '暂无描述' }}</p>

              <!-- 统计信息 -->
              <div class="card-stats">
                <div class="stat-item">
                  <el-icon :size="14"><Document /></el-icon>
                  <span>{{ ws.taskCount ?? 0 }} 任务</span>
                </div>
                <div class="stat-item">
                  <el-icon :size="14"><User /></el-icon>
                  <span>{{ ws.agentCount ?? 0 }} 智能体</span>
                </div>
                <div class="stat-item">
                  <el-icon :size="14"><Folder /></el-icon>
                  <span>{{ ws.fileCount ?? 0 }} 文件</span>
                </div>
              </div>

              <!-- 进度条 -->
              <div class="card-progress">
                <div class="progress-header">
                  <span class="progress-label">整体进度</span>
                  <span class="progress-value">{{ ws.progress ?? 0 }}%</span>
                </div>
                <el-progress
                    :percentage="ws.progress ?? 0"
                    :stroke-width="6"
                    :show-text="false"
                    :color="getProgressColor(ws.progress ?? 0)"
                />
              </div>

              <!-- 底部信息 -->
              <div class="card-footer">
                <el-tag
                    :type="ws.status === 'active' ? 'success' : ws.status === 'archived' ? 'info' : ''"
                    size="small"
                    effect="light"
                >
                  {{ ws.status === 'active' ? '进行中' : ws.status === 'archived' ? '已归档' : '待启动' }}
                </el-tag>
                <span class="card-time">{{ ws.updateTime || '刚刚' }}</span>
              </div>
            </div>
          </div>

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
import {
  Folder,
  FolderOpened,
  Plus,
  Edit,
  Delete,
  MoreFilled,
  Search,
  Document,
  User,
  CopyDocument
} from '@element-plus/icons-vue'
import { useNamedEntityActions } from '@/components/useNamedEntityActions'
import WorkspaceConfigDialog from '@/views/Workspace/WorkspaceConfigDialog.vue'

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
    categories.value.find(c => c.id === activeCategoryId.value)
)

const filteredWorkspaces = computed(() => {
  let list = workspaces.value
  if (activeCategoryId.value) {
    list = list.filter(ws => ws.categoryId === activeCategoryId.value)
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
onMounted(() => {
  categories.value = [
    { id: 1, name: '个人项目' },
    { id: 2, name: '团队协作' },
    { id: 3, name: '归档' }
  ]
  activeCategoryId.value = 1

  workspaces.value = [
    {
      id: 1, name: '私域项目', categoryId: 1,
      description: '私有文件和个人开发项目管理',
      icon: '🔒', status: 'active', progress: 65,
      taskCount: 12, agentCount: 3, fileCount: 28,
      updateTime: '2 小时前',
      color: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'
    },
    {
      id: 2, name: '醒客智能体', categoryId: 1,
      description: '醒客自主智能体前端开发项目',
      icon: '🤖', status: 'active', progress: 42,
      taskCount: 8, agentCount: 5, fileCount: 15,
      updateTime: '30 分钟前',
      color: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)'
    },
    {
      id: 3, name: '数据分析平台', categoryId: 2,
      description: '团队共享的数据分析和可视化平台',
      icon: '📊', status: 'active', progress: 30,
      taskCount: 5, agentCount: 2, fileCount: 10,
      updateTime: '1 天前',
      color: 'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)'
    },
    {
      id: 4, name: 'API 文档管理', categoryId: 2,
      description: '团队 API 文档的统一管理和维护',
      icon: '📖', status: 'pending', progress: 10,
      taskCount: 3, agentCount: 1, fileCount: 6,
      updateTime: '3 天前',
      color: 'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)'
    },
    {
      id: 5, name: '旧版后台系统', categoryId: 3,
      description: '已完成的旧版管理后台，仅供参考',
      icon: '📦', status: 'archived', progress: 100,
      taskCount: 20, agentCount: 4, fileCount: 56,
      updateTime: '2 周前',
      color: 'linear-gradient(135deg, #a8a8a8 0%, #c0c0c0 100%)'
    }
  ]
})

// ========== 分类操作 ==========
function getWorkspaceCount(categoryId) {
  return workspaces.value.filter(ws => ws.categoryId === categoryId).length
}

async function handleAddCategory() {
  const name = await handleCreate({
    title: '新建分类',
    label: '请输入分类名称',
    inputPlaceholder: '分类名称'
  })
  if (name) {
    categories.value.push({ id: Date.now(), name })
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
      cat.name = newName
      ElMessage.success('分类已重命名')
    }
  } else if (cmd === 'delete') {
    const count = getWorkspaceCount(cat.id)
    const confirmed = await handleDelete(cat.name, {
      title: '删除分类',
      message: count > 0
          ? `分类 "${cat.name}" 下还有 ${count} 个工作空间，删除分类后这些空间将变为未分类。确定要删除吗？`
          : `确定要删除分类 "${cat.name}" 吗？`
    })
    if (confirmed) {
      // 将该分类下的空间移到未分类（这里简单处理，将 categoryId 置空）
      workspaces.value.forEach(ws => {
        if (ws.categoryId === cat.id) ws.categoryId = null
      })
      const idx = categories.value.findIndex(c => c.id === cat.id)
      if (idx > -1) categories.value.splice(idx, 1)
      if (activeCategoryId.value === cat.id) {
        activeCategoryId.value = categories.value[0]?.id || null
      }
      ElMessage.success('分类已删除')
    }
  }
}

// ========== 工作空间操作 ==========
function getProgressColor(progress) {
  if (progress >= 100) return '#67c23a'
  if (progress >= 60) return '#409eff'
  if (progress >= 30) return '#e6a23c'
  return '#909399'
}

function enterWorkspace(ws) {
  router.push({ name: 'WorkspaceDetail', params: { id: ws.id } })
}

function handleCreateWorkspace() {
  editingWorkspace.value = null
  showConfigDialog.value = true
}

function handleWorkspaceCommand(cmd, ws) {
  if (cmd === 'edit') {
    editingWorkspace.value = ws
    showConfigDialog.value = true
  } else if (cmd === 'duplicate') {
    const newWs = {
      ...ws,
      id: Date.now(),
      name: `${ws.name} (副本)`,
      status: 'pending',
      progress: 0,
      updateTime: '刚刚'
    }
    workspaces.value.push(newWs)
    ElMessage.success('工作空间已复制')
  } else if (cmd === 'delete') {
    ElMessageBox.confirm(
        `确定要删除工作空间 "${ws.name}" 吗？此操作不可恢复。`,
        '确认删除',
        { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' }
    ).then(() => {
      const idx = workspaces.value.findIndex(w => w.id === ws.id)
      if (idx > -1) workspaces.value.splice(idx, 1)
      ElMessage.success('工作空间已删除')
    }).catch(() => {})
  }
}

function saveWorkspace(formData) {
  if (editingWorkspace.value) {
    Object.assign(editingWorkspace.value, {
      name: formData.name,
      description: formData.description
    })
    ElMessage.success('工作空间已更新')
  } else {
    const newWs = {
      id: Date.now(),
      name: formData.name,
      description: formData.description,
      categoryId: activeCategoryId.value,
      icon: '📁',
      status: 'pending',
      progress: 0,
      taskCount: 0,
      agentCount: 0,
      fileCount: 0,
      updateTime: '刚刚',
      color: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'
    }
    workspaces.value.push(newWs)
    ElMessage.success('工作空间已创建')
  }
  showConfigDialog.value = false
  editingWorkspace.value = null
}
</script>

<style scoped>
.workspace-home {
  display: flex;
  height: 100%;
  background: #f5f7fa;
  overflow: hidden;
}

/* ===== 左侧分类列表 ===== */
.category-sidebar {
  width: 220px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  background: #fff;
  border-right: 1px solid #e4e7ed;
}

.sidebar-header {
  padding: 20px 16px 16px;
  border-bottom: 1px solid #e4e7ed;
}

.sidebar-header h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}

.category-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
}

.category-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  margin-bottom: 4px;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
  color: #606266;
}

.category-item:hover {
  background: #f5f7fa;
  color: #303133;
}

.category-item.active {
  background: #e6f4ff;
  color: #409eff;
  font-weight: 500;
}

.category-info {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
}

.category-name {
  flex: 1;
  font-size: 14px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.category-count {
  font-size: 12px;
  color: #909399;
  background: #f0f2f5;
  padding: 1px 6px;
  border-radius: 10px;
  flex-shrink: 0;
}

.category-item.active .category-count {
  background: #d4e8ff;
  color: #409eff;
}

.category-item .more-icon {
  opacity: 0;
  transition: opacity 0.2s;
  cursor: pointer;
  color: #909399;
  flex-shrink: 0;
}

.category-item:hover .more-icon {
  opacity: 1;
}

.more-icon:hover {
  color: #409eff;
}

.sidebar-footer {
  padding: 12px 16px;
  border-top: 1px solid #e4e7ed;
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

/* ===== 卡片网格 ===== */
.workspace-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 20px;
  padding: 0 28px 28px;
}

.workspace-card {
  background: #fff;
  border-radius: 10px;
  border: 1px solid #e4e7ed;
  overflow: hidden;
  cursor: pointer;
  transition: all 0.25s ease;
  position: relative;
}

.workspace-card:hover {
  transform: translateY(-3px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.1);
  border-color: #c0c4cc;
}

.card-accent {
  height: 4px;
  width: 100%;
}

.card-body {
  padding: 16px 18px 14px;
}

.card-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.card-icon {
  font-size: 20px;
  flex-shrink: 0;
}

.card-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: #303133;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card-more {
  color: #c0c4cc;
  cursor: pointer;
  padding: 2px;
  border-radius: 4px;
  transition: all 0.2s;
  flex-shrink: 0;
  opacity: 0;
}

.workspace-card:hover .card-more {
  opacity: 1;
}

.card-more:hover {
  color: #409eff;
  background: #f0f7ff;
}

.card-desc {
  margin: 0 0 12px;
  font-size: 13px;
  color: #909399;
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  min-height: 39px;
}

.card-stats {
  display: flex;
  gap: 16px;
  margin-bottom: 12px;
}

.stat-item {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #606266;
}

.stat-item .el-icon {
  color: #909399;
}

/* 进度条 */
.card-progress {
  margin-bottom: 12px;
}

.progress-header {
  display: flex;
  justify-content: space-between;
  margin-bottom: 4px;
}

.progress-label {
  font-size: 12px;
  color: #909399;
}

.progress-value {
  font-size: 12px;
  font-weight: 600;
  color: #303133;
}

/* 底部 */
.card-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-top: 10px;
  border-top: 1px solid #f0f2f5;
}

.card-time {
  font-size: 12px;
  color: #c0c4cc;
}

/* ===== 新建卡片 ===== */
.create-card {
  border: 2px dashed #d9d9d9;
  background: #fafbfc;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 230px;
}

.create-card:hover {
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

/* ===== 下拉菜单对齐 ===== */
:deep(.el-dropdown-menu__item) {
  display: flex;
  align-items: center;
  gap: 8px;
}

:deep(.el-dropdown-menu__item .el-icon) {
  font-size: 14px;
}

/* ===== 响应式 ===== */
@media (max-width: 1024px) {
  .category-sidebar {
    width: 180px;
  }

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

  .category-sidebar {
    width: 100%;
    height: 140px;
    border-right: none;
    border-bottom: 1px solid #e4e7ed;
  }

  .category-list {
    display: flex;
    gap: 8px;
    padding: 8px 12px;
    overflow-x: auto;
    overflow-y: hidden;
  }

  .category-item {
    flex-shrink: 0;
    margin-bottom: 0;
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