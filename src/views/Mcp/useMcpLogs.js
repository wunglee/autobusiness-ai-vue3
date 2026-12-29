import { ref } from 'vue'
import { ElMessage } from 'element-plus'

// 会话级内存日志:不入存储层,页面刷新即丢,避免把调试噪音写进持久层
export function useMcpLogs() {
  const logs = ref([])

  // unshift 保证最新在前;100 条上限防长时间运行内存无限增长
  const addLog = (level, message) => {
    logs.value.unshift({
      id: Date.now(),
      time: new Date().toLocaleString('zh-CN'),
      level,
      message
    })

    if (logs.value.length > 100) {
      logs.value = logs.value.slice(0, 100)
    }
  }

  const clearLogs = () => {
    logs.value = []
    ElMessage.success('日志已清空')
  }

  const exportLogs = () => {
    const logText = logs.value.map(log =>
      `[${log.time}] ${log.level.toUpperCase()}: ${log.message}`
    ).join('\n')

    const blob = new Blob([logText], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `mcp-logs-${new Date().toISOString().slice(0, 10)}.txt`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)

    ElMessage.success('日志已导出')
  }

  return { logs, addLog, clearLogs, exportLogs }
}
