/** 预算使用率阈值与配色:>90 红、>70 橙、其余绿;TaskCard/TaskDetail 曾各抄一份 */
export const BUDGET_WARN_THRESHOLD = 80

export const getBudgetColor = (percentage) => {
  if (percentage > 90) return '#f56c6c'
  if (percentage > 70) return '#e6a23c'
  return '#67c23a'
}
