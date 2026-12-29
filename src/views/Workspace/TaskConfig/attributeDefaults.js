// 属性类型的默认 config/validation 与类型分组
// 纯数据模块:不依赖 Vue,便于单测与复用

// 每种属性类型的默认 config
// 为什么按类型分开:切换类型时旧类型的配置字段会成为脏数据,必须整体重置
export const getDefaultConfig = (type) => {
  const configs = {
    'select': { options: [] },
    'multiselect': { options: [] },
    'radio': { options: [] },
    'checkbox': { options: [] },
    'textarea': { rows: 3 },
    'currency': { currency: 'CNY' },
    'date': { format: 'YYYY-MM-DD' },
    'datetime': { format: 'YYYY-MM-DD HH:mm:ss' },
    'file': { accept: '', maxSize: 10, maxCount: 1 }
  }
  return configs[type] || {}
}

// 每种属性类型的默认验证规则
export const getDefaultValidation = (type) => {
  const validations = {
    'text': { maxLength: 255 },
    'textarea': { maxLength: 1000 },
    'url': { maxLength: 500, isUrl: true },
    'number': { min: null, max: null, precision: 0 },
    'currency': { min: 0, max: 999999999, precision: 2 },
    'percentage': { min: 0, max: 100, precision: 2 },
    'file': { fileTypes: '', maxFileSize: 10 }
  }
  return validations[type] || {}
}

// 属性类型分组(类型选择器的静态配置)
export const attributeTypeGroups = [
  {
    label: '文本输入',
    types: [
      { label: '单行文本', value: 'text', icon: '📝' },
      { label: '多行文本', value: 'textarea', icon: '📄' },
      { label: '链接', value: 'url', icon: '🔗' }
    ]
  },
  {
    label: '数值输入',
    types: [
      { label: '数字', value: 'number', icon: '🔢' },
      { label: '货币', value: 'currency', icon: '💰' },
      { label: '百分比', value: 'percentage', icon: '📊' }
    ]
  },
  {
    label: '选择输入',
    types: [
      { label: '单选下拉', value: 'select', icon: '📋' },
      { label: '多选下拉', value: 'multiselect', icon: '☑️' },
      { label: '单选按钮', value: 'radio', icon: '🔘' },
      { label: '复选框', value: 'checkbox', icon: '✅' }
    ]
  },
  {
    label: '日期时间',
    types: [
      { label: '日期', value: 'date', icon: '📅' },
      { label: '日期时间', value: 'datetime', icon: '🕐' }
    ]
  },
  {
    label: '其他',
    types: [
      { label: '文件上传', value: 'file', icon: '📎' },
      { label: '用户选择', value: 'user_select', icon: '👤' },
      { label: '智能体选择', value: 'agent_select', icon: '🤖' }
    ]
  }
]
