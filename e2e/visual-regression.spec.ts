import { test, expect } from '@playwright/test'

/**
 * #8 视觉回归:锁定拆分/响应式修复后的关键布局。
 * - 四档断点(320/768/1024/1440)首页截图基线
 * - 页面级无横向溢出
 * - 顶部导航文字不竖排挤压(nav-item 高度不超单行阈值)
 * 注:基线在 macOS Chromium 生成;卡片相对时间随墙钟变化,统一 mask 掉防误报。
 */
const BREAKPOINTS = [
  { width: 320, height: 720 },
  { width: 768, height: 1024 },
  { width: 1024, height: 800 },
  { width: 1440, height: 900 }
]

for (const { width, height } of BREAKPOINTS) {
  test(`首页视觉回归 @ ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/workspace/workspace')
    // 等种子数据卡片渲染完成(2 个种子分类内各 2 张真实卡片)
    await expect(page.locator('.workspace-card:not(.create-card)')).toHaveCount(2)

    // 布局不变量(不依赖像素容差的硬约束)
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth - window.innerWidth
    )
    expect(overflow, '页面出现横向滚动溢出').toBeLessThanOrEqual(0)

    // 导航项不得折成多行竖排文字(竖排时高度会涨到 80px+)
    const navHeights = await page.locator('.header .nav-item').evaluateAll(
      els => els.map(el => el.getBoundingClientRect().height)
    )
    expect(Math.max(...navHeights)).toBeLessThan(48)

    await expect(page).toHaveScreenshot(`workspace-home-${width}.png`, {
      animations: 'disabled',
      maxDiffPixelRatio: 0.02,
      mask: [page.locator('.card-time')]
    })
  })
}
