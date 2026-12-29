<template>
  <aside class="category-sidebar">
    <div class="sidebar-header">
      <h3>空间分类</h3>
    </div>
    <div class="category-list">
      <div
          v-for="cat in categories"
          :key="cat.id"
          class="category-item"
          :class="{ active: String(activeCategoryId) === String(cat.id) }"
          @click="emit('update:activeCategoryId', cat.id)"
      >
        <div class="category-info">
          <el-icon :size="16"><Folder /></el-icon>
          <span class="category-name">{{ cat.name }}</span>
          <span class="category-count">{{ workspaceCount(cat.id) }}</span>
        </div>
        <el-dropdown
            trigger="click"
            @command="(cmd) => emit('command', cmd, cat)"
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
      <el-button :icon="Plus" @click="emit('add')" size="small" style="width: 100%">
        新增分类
      </el-button>
    </div>
  </aside>
</template>

<script setup>
import { computed } from 'vue'
import { Folder, Edit, Delete, MoreFilled, Plus } from '@element-plus/icons-vue'

// 纯展示侧栏:选中态 v-model:activeCategoryId,增删改的 prompt/落库逻辑归宿主
const props = defineProps({
  categories: { type: Array, default: () => [] },
  activeCategoryId: { type: [String, Number], default: null },
  workspaces: { type: Array, default: () => [] }
})

const emit = defineEmits(['update:activeCategoryId', 'command', 'add'])

// 预聚合计数,避免每个分类各 filter 一遍全量数组
const countsById = computed(() => {
  const map = new Map()
  for (const ws of props.workspaces) {
    const key = String(ws.categoryId)
    map.set(key, (map.get(key) || 0) + 1)
  }
  return map
})

const workspaceCount = (categoryId) => countsById.value.get(String(categoryId)) || 0
</script>

<style scoped>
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

:deep(.el-dropdown-menu__item) {
  display: flex;
  align-items: center;
  gap: 8px;
}

:deep(.el-dropdown-menu__item .el-icon) {
  font-size: 14px;
}

@media (max-width: 1024px) {
  .category-sidebar {
    width: 180px;
  }
}

@media (max-width: 768px) {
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
}
</style>
