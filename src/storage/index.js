import { localDriver } from './localDriver.js'

/**
 * 存储驱动注册点 —— 切换后端时唯一的改动位置。
 * 将来:实现一个符合 driver.js 接口的 httpDriver,把下面这行换掉即可。
 */
export const driver = localDriver
