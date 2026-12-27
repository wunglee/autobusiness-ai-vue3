import { test, expect } from '@playwright/test'

/**
 * 工作区主链路:首页 → 列表 → 进入工作区。
 * 验证三层架构在真实浏览器 + 真实 localStorage 下端到端可用。
 */
test('首页进入工作区列表,种子工作区渲染', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toContainText('醒客自主智能体')

  await page.getByRole('button', { name: '开始使用' }).click()
  await expect(page).toHaveURL(/\/workspace\/workspace/)

  // 种子数据经 localDriver 懒播种后渲染
  await expect(page.getByText('私域项目')).toBeVisible()
  await expect(page.getByText('醒客智能体')).toBeVisible()
})

test('进入工作区详情,任务看板加载种子任务', async ({ page }) => {
  await page.goto('/workspace/workspace')
  await page.getByText('私域项目').click()

  // dev server 冷启动时动态导入的页面块需要编译,给足余量
  await expect(page).toHaveURL(/\/workspace\/workspace\/1/, { timeout: 15_000 })
  // 任务树渲染种子任务(.task-title 限定,避开面包屑/详情里的同名文本)
  await expect(page.locator('.task-title').first()).toContainText('用户管理系统')
})

test('访问不存在的工作区:报错并跳回列表(伪工作区防线)', async ({ page }) => {
  await page.goto('/workspace/workspace/9999')
  await expect(page.getByText('工作空间不存在或已被删除')).toBeVisible()
  await expect(page).toHaveURL(/\/workspace\/workspace$/)
})
