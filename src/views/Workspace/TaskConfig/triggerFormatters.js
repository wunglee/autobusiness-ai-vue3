// 触发器展示查找表:纯函数,供列表与对话框共用,避免两处漂移

const TRIGGER_TYPE_NAMES = {
  condition: '条件触发',
  time: '时间触发',
  event: '事件触发',
  manual: '手动触发'
}

const TRIGGER_TYPE_COLORS = {
  condition: 'warning',
  time: 'success',
  event: 'primary',
  manual: 'info'
}

const CATEGORY_NAMES = {
  time: '时间类',
  event: '事件类',
  condition: '条件类',
  custom: '自定义'
}

const CATEGORY_COLORS = {
  time: 'success',
  event: 'primary',
  condition: 'warning',
  custom: 'info'
}

const OPERATOR_SYMBOLS = {
  eq: '等于',
  ne: '不等于',
  gt: '大于',
  lt: '小于',
  gte: '大于等于',
  lte: '小于等于',
  contains: '包含',
  not_contains: '不包含',
  empty: '为空',
  not_empty: '不为空'
}

// 未知值原样返回(颜色回退 info):存量数据可能带历史类型,不能渲染成 undefined
export const getTriggerTypeName = (type) => TRIGGER_TYPE_NAMES[type] || type

export const getTriggerTypeColor = (type) => TRIGGER_TYPE_COLORS[type] || 'info'

export const getCategoryName = (category) => CATEGORY_NAMES[category] || category

export const getTriggerCategoryColor = (category) => CATEGORY_COLORS[category] || 'info'

export const getOperatorSymbol = (operator) => OPERATOR_SYMBOLS[operator] || operator
