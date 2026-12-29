<template>
  <!-- MCP工具列表弹出层 -->
  <el-popover
      v-model:visible="showPopover"
      placement="top"
      width="300"
      trigger="click"
      :virtual-ref="anchorEl"
      virtual-triggering
  >
    <div class="mcp-tools-list">
      <h4>{{ currentAgent?.name }} - MCP工具</h4>
      <el-divider />
      <div v-for="tool in currentAgentTools" :key="tool.id" class="tool-item">
        <el-icon><Tools /></el-icon>
        <span>{{ tool.name }}</span>
      </div>
    </div>
  </el-popover>
</template>

<script setup>
import { ref } from 'vue'
import { Tools } from '@element-plus/icons-vue'

// 状态全部内聚:父组件只经 open() 触发,不持有工具气泡的任何状态
const showPopover = ref(false)
const currentAgent = ref(null)
const currentAgentTools = ref([])
const anchorEl = ref(null)

const open = (agent, buttonElement) => {
  currentAgent.value = agent
  currentAgentTools.value = agent.tools.map((tool, index) => ({
    id: index + 1,
    name: tool
  }))
  anchorEl.value = buttonElement
  showPopover.value = true
}

defineExpose({ open })
</script>

<style scoped>
.mcp-tools-list h4 {
  margin: 0 0 8px 0;
  color: #303133;
}

.tool-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px;
  border-radius: 4px;
  transition: background 0.2s;
}

.tool-item:hover {
  background: #f5f7fa;
}
</style>
