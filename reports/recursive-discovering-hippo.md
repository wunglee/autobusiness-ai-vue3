# 写死数据迁移至本地存储 — 实施计划(三层架构)

## Context

原型程序 48 个文件中,所有业务数据以 `ref/reactive` 常量硬编码在 13 个页面里,且**业务逻辑也散在页面中**(id 生成、默认值模板、级联删除、复制、连接测试、模拟回复)。同一实体多页面重复写死且互不一致(智能体 5 份、工作区 2 份、任务类型 3 份、数据源/文件集各 2-3 份)。

目标架构(用户明确要求的三层,严格分层):

| 层 | 职责 | 规则 |
|---|---|---|
| **页面层** `src/views/` | 纯展示:模板 + 展示状态(选中项、弹窗开关、表单 v-model) | 只调 `api.xxx()`;**禁止** id 生成、push/splice 业务数组、默认值模板、级联逻辑、setTimeout 模拟延迟 |
| **业务逻辑层** `src/api/` | 每实体一个模块,业务语义方法;对页面**位置透明**(不知是本地还是远程) | 全部返回 Promise;内部调存储驱动;业务规则(默认值、id、级联、校验)只许在这一层 |
| **存储层** `src/storage/` | 驱动接口 + 实现,被业务层封装,页面不可见 | 换后端 = 新增 HTTP 驱动 + 改一行注册 |

已确认决策:任务加 `workspaceId` 归属工作区;首启灌入演示种子数据;5 份智能体名单统一为一份。

## 目录结构

```
src/
  storage/
    driver.js             # 接口约定(JSDoc): getCollection(name) / saveCollection(name, items) / reset()
    localDriver.js        # localStorage 实现:key 前缀 wakeai:v1:,含模拟延迟;首启调 seed
    seed.js               # 种子数据(从各页面写死数据合并去重)
    index.js              # 当前驱动注册点:export const driver = localDriver ← 将来唯一切换点
  api/
    workspaceApi.js       # list/get/create(默认值+id)/update/remove;工作区文件树读写
    agentApi.js           # 智能体+分类 CRUD;bindMcp(agentId, serviceIds)
    taskApi.js            # listByWorkspace(workspaceId)/create(算 path/level/id)/update/remove(递归删子任务)
    taskTypeApi.js        # 任务类型+状态机 CRUD(含 statuses/transitions/attributes)
    triggerApi.js         # 触发器 CRUD
    llmApi.js             # CRUD + testConnection(id) + copy(id)
    mcpApi.js             # 服务器/服务 CRUD、启停
    datasourceApi.js      # CRUD + copy + 清理未命名草稿
    filesetApi.js         # 文件/网址 CRUD + 模拟上传
    chatApi.js            # listMessages(workspaceId) / sendMessage(workspaceId, content, mentions) 内部生成模拟回复
    index.js              # 统一出口
```

无 Pinia store 层。页面展示状态用 ref,数据操作后 `await api.xxxList()` 重载。跨页面一致性由"每次从 api 读"保证(localStorage 是唯一真相源)。

## 从页面收编到 api 层的业务逻辑(迁移要点)

- `TaskBoard.vue`:创建任务的 path/level/id 计算 → `taskApi.create`;`deleteTaskAndChildren` 递归 → `taskApi.remove`;`generateSampleData` → seed.js
- `WorkspaceHomePage.vue`:id 自增、新建默认模板 → `workspaceApi.create`
- `DataSourcePage.vue`:复制、未命名草稿清理 → `datasourceApi`
- `LlmPage.vue`:复制、连接测试(模拟)→ `llmApi.copy/testConnection`
- `MCPConfigPanel.vue`:左右穿梭 → `agentApi.bindMcp`;左侧全集 ← `mcpApi.listServices()`
- `AgentTeamChat.vue`:模拟回复 setTimeout → `chatApi.sendMessage` 内部
- `FileSetPage.vue`:模拟上传 → `filesetApi.upload`
- `ConfigTabs/FileSetTab、DatasourceTab`:直改 `props.form.xxx.push()` → 改 emit,由 WorkspaceConfigDialog 处理
- 各页面 setTimeout 模拟延迟 → 收进 `localDriver.js`

## 数据合并规则(迁移时执行)

- **智能体**:5 份并一份 `{id, name, categoryId, description, avatar, tools[], message}`;TaskCreateDialog/TaskEditDialog 的"张三"假名、AgentTeamChat 的"XX助手"改从 `agentApi` 读;任务的 `assignee` 指向真实智能体 id
- **工作区**:以 WorkspaceHomePage 全字段版为准,并入 WorkspacePage 的 `type`;WorkspacePage 删掉重复的 allWorkspaces,`loadWorkspace` 改 `workspaceApi.get(id)`;文件树存为工作区的 `files`
- **任务类型**:以 TaskTypeConfig 完整 schema(statuses/transitions/attributes)为权威;TaskBoard、TypeEditor 的副本删除改从 api 读
- **数据源/文件集**:以各自管理页为权威,WorkspaceConfigDialog 的全局列表改从 api 读
- **任务**:种子任务加 `workspaceId` 分给工作区 1、2,验证看板隔离

**不进存储的常量**(系统能力/UI 定义,非业务数据):AttributeBuilder 的 9 条系统属性、AttributeEditor 属性类型分组、TypeEditor 的 50 个 emoji、模板文案/颜色映射。

## 实施步骤

1. `storage/`(driver 接口 + localDriver + seed + 注册点)→ 验证:控制台读写集合
2. `api/` 10 个模块 → 验证:控制台 `await agentApi.list()` 返回种子
3. 按域逐页改造(每步改完手动验证该页):
   工作区(HomePage/Page/ConfigDialog)→ 智能体(AgentConfigPage/任务弹窗/群聊/MCP面板)→ 任务(TaskBoard/TaskTypeConfig/TypeEditor/TriggerManagement)→ 数据源/文件集 → LLM/MCP → 群聊
4. `npm run build` 通过

## 端到端验证

1. `npm run dev`,各管理页增删改 → 刷新浏览器 → 数据保留
2. 新建工作区 → 详情页看板为空;工作区 1 建任务 → 工作区 2 不可见
3. 任务负责人下拉、工作区绑定弹窗、群聊成员列表 = 智能体配置页同一份数据
4. `localStorage.clear()` 刷新 → 演示数据重新灌入,页面观感与迁移前一致
5. 页面源码抽查:无 `Date.now()` 造 id、无业务数组 push/splice、无写死业务列表
