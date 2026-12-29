<template>
  <!-- 智能体管理对话框:纯受控组件,选中列表数据归宿主(发送/提及共用),这里只做转发 -->
  <el-dialog
      :model-value="modelValue"
      title="管理群成员"
      width="900px"
      :append-to-body="true"
      @update:model-value="emit('update:modelValue', $event)"
  >
    <AgentTab
        :selected-agent-list="selectedAgentList"
        :global-agents="allAgents"
        :show-transfer-buttons="true"
        @update:selected-agent-list="emit('update:selectedAgentList', $event)"
    />

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">取消</el-button>
      <el-button type="primary" @click="emit('save')">保存</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import AgentTab from './ConfigTabs/AgentTab.vue'

defineProps({
  modelValue: Boolean,
  selectedAgentList: { type: Array, default: () => [] },
  allAgents: { type: Array, default: () => [] }
})

const emit = defineEmits(['update:modelValue', 'update:selectedAgentList', 'save'])
</script>
