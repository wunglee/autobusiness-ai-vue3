import { test, expect } from '@playwright/test'

/**
 * 状态机画布拖拽链路(jsdom 的 getBoundingClientRect 恒为 0,这条链路只能在真浏览器里测):
 * 选中节点 → 按下连接按钮 → 拖到目标节点 → 松手产生新转换。
 * 覆盖 useConnectionDrag 的 handleStartConnect → handleMouseMove → handleMouseUp 全链路。
 */
const openStateMachine = async (page) => {
  await page.goto('/workspace/workspace')
  await page.getByText('私域项目').click()
  await expect(page).toHaveURL(/\/workspace\/workspace\/1/, { timeout: 15_000 })

  await page.getByRole('button', { name: '配置' }).click()
  await page.getByRole('tab', { name: '状态机' }).click()
  await expect(page.locator('.machine-canvas')).toBeVisible()
}

/** 从 source 节点的连接按钮拖到 target 节点中心 */
const dragConnect = async (page, source, target) => {
  const sourceNode = page.locator('.state-node', { hasText: source })
  await sourceNode.click() // 选中后才浮现连接按钮

  const connectBtn = sourceNode.getByTitle('连接到其他状态')
  await expect(connectBtn).toBeVisible()
  const btnBox = await connectBtn.boundingBox()
  const targetBox = await page.locator('.state-node', { hasText: target }).boundingBox()

  await page.mouse.move(btnBox.x + btnBox.width / 2, btnBox.y + btnBox.height / 2)
  await page.mouse.down()
  await page.mouse.move(
    targetBox.x + targetBox.width / 2,
    targetBox.y + targetBox.height / 2,
    { steps: 10 } // 分步移动:canvas 的 mousemove 需要事件序列
  )
  await page.mouse.up()
}

test('拖拽创建新转换:分析中 → 待评审(跳过设计中)', async ({ page }) => {
  await openStateMachine(page)
  // 种子类型「需求任务」线性链 t1-t4
  await expect(page.locator('.transition-group')).toHaveCount(4)

  await dragConnect(page, '分析中', '待评审')

  await expect(page.getByText('转换规则已创建')).toBeVisible()
  await expect(page.locator('.transition-group')).toHaveCount(5)
})

test('重复转换被拒绝:分析中 → 设计中已存在', async ({ page }) => {
  await openStateMachine(page)
  await dragConnect(page, '分析中', '设计中')

  await expect(page.getByText('该转换已存在')).toBeVisible()
  await expect(page.locator('.transition-group')).toHaveCount(4)
})

test('终态不能作为转换起点:已完成(终态)无连接按钮', async ({ page }) => {
  await openStateMachine(page)

  const finalNode = page.locator('.state-node', { hasText: '已完成' })
  await finalNode.click()
  // 终态节点的连接按钮 disabled(状态机规则:UI 层防线,引擎层还有 changeStatus 守卫)
  await expect(finalNode.getByTitle('连接到其他状态')).toBeDisabled()
})
