<template>
  <el-dialog
      :model-value="show"
      title="连接测试结果"
      :width="width"
      @update:model-value="emit('update:show', $event)"
  >
    <div class="test-result">
      <div :class="['result-status', testResult.success ? 'success' : 'error']">
        <el-icon size="24">
          <CircleCheck v-if="testResult.success" />
          <CircleClose v-else />
        </el-icon>
        <span>{{ testResult.success ? '连接成功' : '连接失败' }}</span>
      </div>
      <div class="result-message">
        {{ testResult.message }}
      </div>
      <div v-if="testResult.response" class="result-response">
        <h4>模型响应：</h4>
        <div class="response-content">{{ testResult.response }}</div>
      </div>
      <div v-if="testResult.error" class="result-error">
        <h4>错误详情：</h4>
        <pre>{{ testResult.error }}</pre>
      </div>
      <!-- 数据源页用 details 字段(连接详情),与 LLM 页的 response/error 互不干扰 -->
      <div v-if="testResult.details" class="result-details">
        <h4>连接详情：</h4>
        <pre>{{ testResult.details }}</pre>
      </div>
    </div>
    <template #footer>
      <el-button @click="emit('update:show', false)">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { CircleCheck, CircleClose } from '@element-plus/icons-vue'

defineProps({
  show: {
    type: Boolean,
    default: false
  },
  // 结构与各页 testResult reactive 对齐:LLM 页用 response/error,数据源页用 details
  testResult: {
    type: Object,
    required: true
  },
  width: {
    type: String,
    default: '600px'
  }
})

const emit = defineEmits(['update:show'])
</script>

<style scoped>
.test-result {
  padding: 16px 0;
}

.result-status {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 500;
  margin-bottom: 16px;
}

.result-status.success {
  color: #67c23a;
}

.result-status.error {
  color: #f56c6c;
}

.result-message {
  color: #606266;
  margin-bottom: 16px;
  line-height: 1.5;
}

.result-response h4,
.result-error h4,
.result-details h4 {
  margin: 0 0 8px 0;
  color: #303133;
  font-size: 14px;
}

.response-content {
  background: #f0f9ff;
  padding: 12px;
  border-radius: 4px;
  color: #0369a1;
  line-height: 1.5;
  border-left: 3px solid #0ea5e9;
}

.result-error pre {
  background: #fef2f2;
  padding: 12px;
  border-radius: 4px;
  font-size: 12px;
  color: #dc2626;
  white-space: pre-wrap;
  border-left: 3px solid #ef4444;
}

.result-details pre {
  background: #f5f7fa;
  padding: 12px;
  border-radius: 4px;
  font-size: 12px;
  color: #606266;
  white-space: pre-wrap;
}
</style>
