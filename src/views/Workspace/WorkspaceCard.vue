<template>
  <div class="workspace-card" @click="emit('enter', workspace)">
    <!-- 卡片顶部色条 -->
    <div class="card-accent" :style="{ background: workspace.color || DEFAULT_ACCENT }"></div>

    <div class="card-body">
      <!-- 标题行 -->
      <div class="card-title-row">
        <span class="card-icon">{{ workspace.icon || '📁' }}</span>
        <h3 class="card-title">{{ workspace.name }}</h3>
        <el-dropdown
            trigger="click"
            @command="(cmd) => emit('command', cmd, workspace)"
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
      <p class="card-desc">{{ workspace.description || '暂无描述' }}</p>

      <!-- 统计信息 -->
      <div class="card-stats">
        <div class="stat-item">
          <el-icon :size="14"><Document /></el-icon>
          <span>{{ workspace.taskCount ?? 0 }} 任务</span>
        </div>
        <div class="stat-item">
          <el-icon :size="14"><User /></el-icon>
          <span>{{ workspace.agentCount ?? 0 }} 智能体</span>
        </div>
        <div class="stat-item">
          <el-icon :size="14"><Folder /></el-icon>
          <span>{{ workspace.fileCount ?? 0 }} 文件</span>
        </div>
      </div>

      <!-- 进度条 -->
      <div class="card-progress">
        <div class="progress-header">
          <span class="progress-label">整体进度</span>
          <span class="progress-value">{{ workspace.progress ?? 0 }}%</span>
        </div>
        <el-progress
            :percentage="workspace.progress ?? 0"
            :stroke-width="6"
            :show-text="false"
            :color="getProgressColor(workspace.progress ?? 0)"
        />
      </div>

      <!-- 底部信息 -->
      <div class="card-footer">
        <el-tag
            :type="workspace.status === 'active' ? 'success' : workspace.status === 'archived' ? 'info' : ''"
            size="small"
            effect="light"
        >
          {{ workspace.status === 'active' ? '进行中' : workspace.status === 'archived' ? '已归档' : '待启动' }}
        </el-tag>
        <!-- 相对时间在视图层计算(存储只存 ISO);旧数据缺 updatedAt 时回退遗留字段 -->
        <span class="card-time">{{ workspace.updatedAt ? getRelativeTime(workspace.updatedAt) : (workspace.updateTime || '-') }}</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { Edit, Delete, MoreFilled, Document, User, Folder, CopyDocument } from '@element-plus/icons-vue'
import { getRelativeTime } from '@/utils/format.js'

const DEFAULT_ACCENT = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'

// 纯展示卡片:路由跳转与 edit/duplicate/delete 业务归宿主
defineProps({
  workspace: { type: Object, required: true }
})

const emit = defineEmits(['enter', 'command'])

const getProgressColor = (progress) => {
  if (progress >= 100) return '#67c23a'
  if (progress >= 60) return '#409eff'
  if (progress >= 30) return '#e6a23c'
  return '#909399'
}
</script>

<style scoped>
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

:deep(.el-dropdown-menu__item) {
  display: flex;
  align-items: center;
  gap: 8px;
}

:deep(.el-dropdown-menu__item .el-icon) {
  font-size: 14px;
}
</style>
