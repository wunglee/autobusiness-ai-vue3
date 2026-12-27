import { test, expect } from '@playwright/test'

/**
 * 补 jsdom 撞墙的 el-form 运行时校验——真实浏览器里 async-validator 正常拦截。
 * 这是 E2E 层存在的核心理由:规则配置错误时,只有这里能抓到。
 */
test('创建工作区:名称为空被校验拦截(不弹成功、不落库)', async ({ page }) => {
  await page.goto('/workspace/workspace')
  // dev server 冷启动时页面块需编译,给按钮多点余量
  await page.getByRole('button', { name: '创建空间' }).click({ timeout: 15_000 })

  // 对话框打开后直接点确认(名称为空)
  const dialog = page.locator('.el-dialog')
  await dialog.getByRole('button', { name: '确认' }).click()

  // 校验提示出现,对话框保持打开
  await expect(page.getByText('请输入工作区名称')).toBeVisible()
  await expect(dialog).toBeVisible()
})

test('创建工作区:合法填写后成功落库并出现在列表', async ({ page }) => {
  await page.goto('/workspace/workspace')
  await page.getByRole('button', { name: '创建空间' }).click()

  const dialog = page.locator('.el-dialog')
  await dialog.locator('input').first().fill('E2E 测试空间')
  await dialog.getByRole('button', { name: '确认' }).click()

  // 成功提示 + 对话框关闭 + 列表出现新空间
  await expect(page.getByText('工作空间已创建')).toBeVisible()
  await expect(page.getByText('E2E 测试空间')).toBeVisible()

  // 刷新后仍在(真的落库了 localStorage)
  await page.reload()
  await expect(page.getByText('E2E 测试空间')).toBeVisible()
})
