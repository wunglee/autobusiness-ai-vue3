import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHistory } from 'vue-router'
import App from './App.vue'
import routes from './router/index.js'

// Element Plus 按需引入:vite.config.js 的 ElementPlusResolver 自动注册
// 模板里用到的组件并注入对应 CSS,不再全量打包(约省 400+ kB gzip)

const app = createApp(App)
const pinia = createPinia()
const router = createRouter({
  history: createWebHistory(),
  routes
})

app.use(pinia)
app.use(router)

app.mount('#app')