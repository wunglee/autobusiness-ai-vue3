<template>
  <div class="resizable-divider" @mousedown="startDrag"></div>
</template>
<script setup>
import { onUnmounted } from 'vue'

const emit = defineEmits(['drag'])
let startX
function startDrag(e) {
  startX = e.clientX
  document.addEventListener('mousemove', mouseMove)
  document.addEventListener('mouseup', mouseUp)
}
function mouseMove(e) {
  emit('drag', e.clientX - startX)
  startX = e.clientX
}
function mouseUp() {
  document.removeEventListener('mousemove', mouseMove)
  document.removeEventListener('mouseup', mouseUp)
}
// 拖拽途中组件被卸载也要摘掉全局监听,防止泄漏
onUnmounted(mouseUp)
</script>
<style scoped>
.resizable-divider {
  width: 8px;
  cursor: ew-resize;
  background: #d0d0d0;
  position: relative;
  z-index: 5;
}
</style>