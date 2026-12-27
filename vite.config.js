import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'

// mode === 'test'(vitest)时不启用按需引入——测试经 mountView 全量注册,
// 两种解析方式并存会互相干扰;构建/开发时才按需打包
export default defineConfig(({ mode }) => ({
  plugins: [
    vue(),
    ...(mode === 'test' ? [] : [
      AutoImport({ resolvers: [ElementPlusResolver()] }),
      Components({ resolvers: [ElementPlusResolver()] })
    ])
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['tests/setup.js'],
    // 显式圈定 vitest 领地:只收 tests/;e2e/ 归 Playwright
    // (vitest 默认 include 是 **/*.spec.ts,全仓库扫描,目录隔离挡不住,必须显式 include)
    include: ['tests/**/*.{test,spec}.{js,ts}'],
    coverage: {
      provider: 'v8',
      include: ['src/api/**', 'src/storage/**', 'src/views/**', 'src/components/**']
    }
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src')
    }
  },
  server: {
    port: 3000,
    open: true
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets'
  }
}))