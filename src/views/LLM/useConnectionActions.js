import { ref, reactive } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { llmApi } from '@/api'
import { isCancelError } from '@/components/isCancelError.js'

/**
 * LlmPage 拆分件:大模型表单的选中/保存/测试/下拉命令等操作逻辑。
 * 数据(llmList/selectedLlm/isCreating/llmForm)与加载(loadLlmList)归宿主页面,
 * 本 composable 收操作逻辑与测试态(testing/saving/showTestResult/testResult)。
 */
export function useConnectionActions({ llmList, selectedLlm, isCreating, llmForm, emptyLlmForm, loadLlmList }) {
  const testing = ref(false)
  const saving = ref(false)
  const showTestResult = ref(false)

  const testResult = reactive({
    success: false,
    message: '',
    response: '',
    error: ''
  })

  const selectLlm = (llm) => {
    isCreating.value = false
    selectedLlm.value = llm
    // 先铺默认值再覆盖实值:假值合法(temperature=0 是确定性输出,不能 || 回填)
    Object.assign(llmForm, emptyLlmForm())
    for (const [key, value] of Object.entries(llm)) {
      if (key in llmForm && value !== null && value !== undefined && value !== '') llmForm[key] = value
    }
  }

  // 表单内容变化时，状态恢复为“待测试”
  const onFormChange = () => {
    if (selectedLlm.value && selectedLlm.value.status !== 'untested') {
      selectedLlm.value.status = 'untested'
    }
    llmForm.status = 'untested'
  }

  const saveLlm = async () => {
    if (!llmForm.name.trim()) {
      ElMessage.warning('请输入大模型名称')
      return
    }

    if (!llmForm.url.trim() || !llmForm.token.trim()) {
      ElMessage.warning('请填写API地址和密钥')
      return
    }

    saving.value = true
    try {
      // type 由 api 层根据 url 推断
      if (llmForm.id) {
        await llmApi.update(llmForm.id, { ...llmForm })
        ElMessage.success('大模型配置更新成功')
      } else {
        const created = await llmApi.create({ ...llmForm })
        llmForm.id = created.id
        ElMessage.success('大模型配置创建成功')
        isCreating.value = false
      }
      await loadLlmList()
      selectedLlm.value = llmList.value.find(l => String(l.id) === String(llmForm.id)) || null
    } catch {
      ElMessage.error('保存失败，请重试')
    } finally {
      saving.value = false // api 抛错时按钮不能永久 loading
    }
  }

  const testConnection = async () => {
    if (!llmForm.url.trim() || !llmForm.token.trim()) {
      ElMessage.warning('请填写API地址和密钥后再测试')
      return
    }

    testing.value = true
    try {
      const result = await llmApi.testConnection(llmForm.id, { ...llmForm })
      testResult.success = result.success
      testResult.message = result.message
      testResult.response = result.response
      testResult.error = result.error
      llmForm.status = result.success ? 'tested' : 'failed'

      if (llmForm.id) {
        await loadLlmList()
        selectedLlm.value = llmList.value.find(l => String(l.id) === String(llmForm.id)) || null
      }
      showTestResult.value = true
    } catch {
      ElMessage.error('测试失败，请重试')
    } finally {
      testing.value = false // api 抛错时按钮不能永久 loading
    }
  }

  const handleLlmCommand = async (command, llm) => {
    switch (command) {
      case 'test':
        selectLlm(llm)
        await testConnection() // 必须 await:floating promise 的异常无人接
        break

      case 'edit':
        selectLlm(llm)
        break

      case 'duplicate':
        await llmApi.copy(llm.id)
        await loadLlmList()
        ElMessage.success('大模型配置复制成功')
        break

      case 'delete':
        await deleteLlm(llm)
        break
    }
  }

  const deleteLlm = async (llm) => {
    try {
      await ElMessageBox.confirm(
          `确定要删除大模型配置 "${llm.name}" 吗？`,
          '确认删除',
          { type: 'warning' }
      )

      await llmApi.remove(llm.id)
      await loadLlmList()
      if (selectedLlm.value?.id === llm.id) {
        selectedLlm.value = llmList.value[0] || null
        if (selectedLlm.value) {
          selectLlm(selectedLlm.value)
        }
      }
      ElMessage.success('大模型配置删除成功')
    } catch (e) {
      if (isCancelError(e)) return // 用户取消
      ElMessage.error('删除失败，请重试')
    }
  }

  return {
    testing,
    saving,
    showTestResult,
    testResult,
    selectLlm,
    onFormChange,
    saveLlm,
    testConnection,
    handleLlmCommand
  }
}
