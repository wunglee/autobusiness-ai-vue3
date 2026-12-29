// 可选择的触发器类型(与 TriggerManagement.vue 中预设的触发器保持一致)
// 静态目录数据:不随实例变化,无需响应式
export const availableTriggers = [
  {
    id: 1,
    name: '定时触发器',
    description: '基于时间间隔或特定时间点触发状态迁移',
    category: 'time',
    icon: '⏰',
    enabled: true
  },
  {
    id: 2,
    name: '事件触发器',
    description: '响应特定事件触发状态迁移',
    category: 'event',
    icon: '⚡',
    enabled: true
  },
  {
    id: 3,
    name: '条件触发器',
    description: '基于状态属性条件判断触发状态迁移',
    category: 'condition',
    icon: '🎯',
    enabled: true
  }
]
