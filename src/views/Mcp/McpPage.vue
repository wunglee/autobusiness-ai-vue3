<template>
  <div class="mcp-page">
    <div class="page-header">
      <h1>MCP配置</h1>
    </div>

    <div class="mcp-content">
      <div class="mcp-layout">
        <!-- 左侧:MCP发现服务器 -->
        <div class="mcp-servers-panel">
          <div class="panel-header">
            <h3>MCP发现服务器</h3>
            <el-button size="small" :icon="Plus" @click="addServer">新增</el-button>
          </div>

          <div class="server-list">
            <div
                v-for="server in mcpServers"
                :key="server.id"
                :class="['server-item', { active: server.id === selectedServer?.id }]"
                @click="selectServer(server)"
            >
              <div class="server-content">
                <div class="server-name">{{ server.name }}</div>
                <div class="server-url">{{ server.url }}</div>
              </div>
              <div class="server-actions">
                <el-dropdown trigger="click" @command="cmd => handleServerCommand(cmd, server)">
                  <el-icon class="more-icon" :size="16" @click.stop>
                    <MoreFilled />
                  </el-icon>
                  <template #dropdown>
                    <el-dropdown-menu>
                      <el-dropdown-item command="edit">
                        <el-icon><Edit /></el-icon>
                        <span>编辑</span>
                      </el-dropdown-item>
                      <el-dropdown-item command="delete" divided>
                        <el-icon><Delete /></el-icon>
                        <span>删除</span>
                      </el-dropdown-item>
                    </el-dropdown-menu>
                  </template>
                </el-dropdown>
              </div>
            </div>
          </div>
        </div>

        <!-- 右侧:MCP服务和配置 -->
        <div class="mcp-services-panel">

          <!-- MCP服务列表 -->
          <div class="services-section">
            <div class="section-header">
              <h4>MCP服务</h4>
              <div class="header-actions">
                <span class="service-count">{{ mcpServices.length }} 个服务</span>
                <el-button size="small" :icon="Refresh" @click="refreshServices">刷新</el-button>
              </div>
            </div>

            <div class="services-table">
              <table class="service-table">
                <thead>
                <tr>
                  <th>名称</th>
                  <th>客户端启动</th>
                  <th>配置信息</th>
                </tr>
                </thead>
                <tbody>
                <tr v-for="service in mcpServices" :key="service.id">
                  <td>{{ service.name }}</td>
                  <td>
                    <el-switch
                        v-model="service.enabled"
                        @change="toggleService(service)"
                    />
                  </td>
                  <td>
                    <el-button
                        text
                        :icon="Setting"
                        @click="configureService(service)"
                    >
                      配置
                    </el-button>
                  </td>
                </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- 配置信息区域(子组件,service 为 null 时是新建模式) -->
          <McpServiceConfigPanel
              :service="selectedService"
              @saved="onServiceSaved"
              @log="addLog"
          />

          <!-- 客户端启动日志 -->
          <div class="logs-section">
            <div class="section-header">
              <h4>客户端启动日志</h4>
              <div class="header-actions">
                <el-button size="small" :icon="Delete" @click="clearLogs">清空</el-button>
                <el-button size="small" :icon="Download" @click="exportLogs">导出</el-button>
              </div>
            </div>

            <div class="logs-container">
              <div class="log-entry" v-for="log in logs" :key="log.id" :class="log.level">
                <span class="log-time">{{ log.time }}</span>
                <span class="log-level">{{ log.level.toUpperCase() }}</span>
                <span class="log-message">{{ log.message }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 新增/编辑服务器对话框(表单状态在子组件内,保存时回传表单) -->
    <McpServerDialog
        v-model="showServerDialog"
        :editing-server="editingServer"
        @save="saveServer"
    />
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Plus,
  Edit,
  Delete,
  MoreFilled,
  Setting,
  Refresh,
  Download
} from '@element-plus/icons-vue'
import { mcpApi } from '@/api'
import { isCancelError } from '@/components/isCancelError.js'
import McpServerDialog from './McpServerDialog.vue'
import McpServiceConfigPanel from './McpServiceConfigPanel.vue'
import { useMcpLogs } from './useMcpLogs.js'

// 响应式数据
const mcpServers = ref([])
const mcpServices = ref([])
const selectedServer = ref(null)
const selectedService = ref(null)

const { logs, addLog, clearLogs, exportLogs } = useMcpLogs()

const showServerDialog = ref(false)
const editingServer = ref(null)

// 初始化数据
onMounted(() => {
  loadMcpServers()
  loadMcpServices()
})

const loadMcpServers = async () => {
  mcpServers.value = await mcpApi.listServers()

  if (mcpServers.value.length > 0) {
    selectServer(mcpServers.value[0])
  }
}

const loadMcpServices = async () => {
  mcpServices.value = await mcpApi.listServices()
}

const selectServer = (server) => {
  selectedServer.value = server
}

const addServer = () => {
  editingServer.value = null
  showServerDialog.value = true
}

const handleServerCommand = (command, server) => {
  switch (command) {
    case 'edit':
      editingServer.value = server
      showServerDialog.value = true
      break
    case 'delete':
      deleteServer(server)
      break
  }
}

// 对话框校验通过后的落库分支:有 editingServer 走更新,否则新建
const saveServer = async (form) => {
  if (editingServer.value) {
    await mcpApi.updateServer(editingServer.value.id, form)
    ElMessage.success('服务器更新成功')
  } else {
    await mcpApi.createServer(form)
    ElMessage.success('服务器添加成功')
  }

  await loadMcpServers()
  showServerDialog.value = false
}

const deleteServer = async (server) => {
  try {
    await ElMessageBox.confirm(
        `确定要删除服务器 "${server.name}" 吗？`,
        '确认删除',
        { type: 'warning' }
    )

    await mcpApi.removeServer(server.id)
    await loadMcpServers()
    if (selectedServer.value?.id === server.id) {
      selectedServer.value = mcpServers.value[0] || null
    }
    ElMessage.success('服务器删除成功')
  } catch (e) {
    if (isCancelError(e)) return // 用户取消
    ElMessage.error('删除失败，请重试')
  }
}

const refreshServices = async () => {
  await loadMcpServices()
  ElMessage.success('服务列表已刷新')
  addLog('info', '刷新MCP服务列表')
}

const toggleService = async (service) => {
  // el-switch 已翻转 enabled,这里持久化;失败时回滚开关并提示
  try {
    await mcpApi.toggleService(service.id, service.enabled)
  } catch (e) {
    service.enabled = !service.enabled
    ElMessage.error('操作失败，请重试')
    addLog('error', 'MCP服务启停失败')
    return
  }
  if(service.enabled){
    ElMessage.success('MCP客户端启动中...')
    addLog('info', 'MCP客户端启动成功')
  } else {
    ElMessage.success('MCP客户端已停止')
    addLog('info', 'MCP客户端已停止')
  }
}

// 只换选中项,表单回填由面板组件 watch service 完成
const configureService = (service) => {
  selectedService.value = service
}

// 面板保存成功后重载列表并回选(新建 id 由面板从 api 层带回)
const onServiceSaved = async (serviceId) => {
  await loadMcpServices()
  selectedService.value = mcpServices.value.find(s => s.id === serviceId) || null
}
</script>

<style scoped>
.mcp-page {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #f5f7fa;
  padding: 24px;
}

.page-header {
  margin-bottom: 24px;
  text-align: center;
}

.page-header h1 {
  margin: 0;
  font-size: 28px;
  color: #303133;
  font-weight: 600;
}

.mcp-content {
  flex: 1;
  background: white;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  overflow: hidden;
}

.mcp-layout {
  display: flex;
  height: 100%;
}

.mcp-servers-panel {
  width: 280px;
  border-right: 1px solid #e4e7ed;
  display: flex;
  flex-direction: column;
  background: #fafbfc;
}
.mcp-services-panel {
  min-height: 0 !important;
  overflow-y: auto;
  flex: 1;
  display: flex;
  flex-direction: column;
  background: #f5f7fa;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px;
  border-bottom: 1px solid #e4e7ed;
  background: white;
}

.panel-header h3 {
  margin: 0;
  font-size: 16px;
  color: #303133;
  font-weight: 500;
}

.server-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
}

.server-item {
  display: flex;
  align-items: center;
  padding: 12px;
  margin-bottom: 4px;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
  background: white;
  border: 1px solid #e4e7ed;
}

.server-item:hover {
  background-color: #f5f7fa;
}

.server-item.active {
  background-color: #e6f4ff;
  border-color: #409eff;
}

.server-content {
  flex: 1;
}

.server-name {
  font-size: 14px;
  font-weight: 500;
  color: #303133;
  margin-bottom: 4px;
}

.server-url {
  font-size: 12px;
  color: #909399;
}

.server-actions {
  opacity: 0;
  transition: opacity 0.2s;
}

.server-item:hover .server-actions {
  opacity: 1;
}

.more-icon {
  cursor: pointer;
  color: #909399;
  padding: 4px;
  border-radius: 3px;
  transition: all 0.2s;
}

.more-icon:hover {
  background-color: #e6f4ff;
  color: #409eff;
}

.server-actions-footer .el-button {
  flex: 1;
}

/* .config-section 是面板子组件的根元素,scoped 样式随根元素 data 属性生效 */
.services-section,
.config-section,
.logs-section {
  background: white;
  margin: 8px;
  border-radius: 6px;
  border: 1px solid #e4e7ed;
}

.services-section {
  flex: 0 0 280px;
}

.config-section {
  flex: 1;
  min-height: 400px;
}

.logs-section {
  flex: 0 0 180px;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  border-bottom: 1px solid #e4e7ed;
  background: #f8f9fa;
}

.section-header h4 {
  margin: 0;
  font-size: 14px;
  color: #303133;
  font-weight: 500;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.service-count {
  font-size: 12px;
  color: #909399;
}

.services-table {
  overflow-x: auto;
}

.service-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.service-table th,
.service-table td {
  padding: 8px 12px;
  text-align: left;
  border-bottom: 1px solid #f0f0f0;
}

.service-table th {
  background: #fafafa;
  color: #666;
  font-weight: 500;
}

.service-table td {
  color: #333;
}

.config-empty {
  padding: 40px 16px;
  text-align: center;
  color: #909399;
}

.logs-container {
  max-height: 120px;
  overflow-y: auto;
  padding: 8px;
  font-family: 'Courier New', monospace;
  font-size: 11px;
  background: #1e1e1e;
  color: #d4d4d4;
}

.log-entry {
  display: flex;
  gap: 8px;
  padding: 2px 0;
  line-height: 1.4;
}

.log-time {
  color: #569cd6;
  flex-shrink: 0;
}

.log-level {
  flex-shrink: 0;
  width: 50px;
  font-weight: bold;
}

.log-entry.info .log-level {
  color: #4ec9b0;
}

.log-entry.warn .log-level {
  color: #dcdcaa;
}

.log-entry.error .log-level {
  color: #f48771;
}

.log-message {
  flex: 1;
}

/* 确保下拉菜单中的图标和文字对齐 */
:deep(.el-dropdown-menu__item) {
  display: flex;
  align-items: center;
  gap: 8px;
}

:deep(.el-dropdown-menu__item .el-icon) {
  font-size: 14px;
}

/* 响应式设计 */
@media (max-width: 1024px) {
  .mcp-layout {
    flex-direction: column;
    overflow-y: auto;
  }

  .mcp-servers-panel {
    width: 100%;
    max-height: 250px;
    border-right: none;
    border-bottom: 1px solid #e4e7ed;
    flex-shrink: 0;
  }

  .services-header {
    padding: 12px 16px;
  }

  .services-section {
    flex: 0 0 220px;
    margin: 4px;
  }

  .config-section {
    flex: 1;
    min-height: 400px;
    margin: 4px;
  }

  .logs-section {
    flex: 0 0 150px;
    margin: 4px;
  }
}

@media (max-width: 768px) {
  .mcp-page {
    padding: 16px;
  }

  .mcp-servers-panel {
    max-height: 200px;
  }

  .services-header {
    flex-direction: column;
    gap: 8px;
    align-items: stretch;
    padding: 8px 12px;
  }

  .header-controls {
    justify-content: center;
  }

  .panel-header,
  .section-header {
    flex-direction: column;
    gap: 8px;
    align-items: stretch;
    padding: 8px 12px;
  }

  .header-actions {
    justify-content: center;
  }

  .services-section {
    flex: 0 0 180px;
  }

  .config-section {
    min-height: 400px;
  }

  .logs-section {
    flex: 0 0 120px;
  }
}

</style>
