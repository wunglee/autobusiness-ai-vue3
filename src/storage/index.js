import { localDriver } from './localDriver.js'
import { httpDriver } from './httpDriver.js'

/**
 * 存储驱动注册点 —— 切换后端时唯一的改动位置。
 *
 * 默认 localStorage(localDriver);设环境变量 VITE_DRIVER=http
 * 即切换到 HTTP 后端(httpDriver),api 层与页面层零改动。
 * (这就是三层架构的毕业验证:驱动可插拔)
 */
export const driver =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_DRIVER === 'http')
    ? httpDriver
    : localDriver
