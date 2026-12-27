import { defineConfig } from '@playwright/test'

/**
 * E2E 层:真实 Chromium + 真实 localStorage 驱动,覆盖 jsdom 测不了的行为
 * (el-form 校验、真实交互链路)。
 *
 * webServer 会自动起 vite dev server;测试互不依赖,每个用例从新浏览器上下文开始
 * (localStorage 天然隔离)。
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  retries: 0,
  use: {
    baseURL: 'http://localhost:5173',
    headless: true
  },
  webServer: {
    // 用生产构建 + preview:dev server 的按需编译在冷启动时会让动态导入的
    // 页面块超时(实测踩过),preview 直接服务构建产物,快且确定
    command: 'npm run build && npm run preview -- --port 5173 --strictPort',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000
  }
})
