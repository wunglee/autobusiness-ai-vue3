import WorkspaceLayout from '@/layouts/WorkspaceLayout.vue'
import HomePage from '@/views/HomePage.vue'

// 路由级代码分割:各页面按需加载,首屏只带 Home + Layout
const WorkspaceHomePage = () => import('@/views/Workspace/WorkspaceHomePage.vue')
const WorkspacePage = () => import('@/views/Workspace/WorkspacePage.vue')
const AgentConfigPage = () => import('@/views/AgentConfig/AgentConfigPage.vue')
const McpPage = () => import('@/views/Mcp/McpPage.vue')
const LlmPage = () => import('@/views/LLM/LlmPage.vue')
const DataSourcePage = () => import('@/views/DataSources/DataSourcePage.vue')
const FileSetPage = () => import('@/views/FileSet/FileSetPage.vue')

const routes = [
  {
    path: '/',
    name: 'Home',
    component: HomePage
  },
  {
    path: '/workspace',
    component: WorkspaceLayout,
    children: [
      {
        path: 'workspace',
        name: 'Workspace',
        component: WorkspaceHomePage
      },
      {
        path: 'workspace/:id',
        name: 'WorkspaceDetail',
        component: WorkspacePage
      },
      {
        path: 'agent',
        name: 'AgentConfig',
        component: AgentConfigPage
      },
      {
        path: 'fileset',
        name: 'FileSet',
        component: FileSetPage
      },
      {
        path: 'mcp',
        name: 'Mcp',
        component: McpPage
      },
      {
        path: 'datasource',
        name: 'DataSource',
        component: DataSourcePage
      },
      {
        path: 'llm',
        name: 'Llm',
        component: LlmPage
      },
    ]
  },
  {
    // 未匹配路由回首页(兜底,避免空白页)
    path: '/:pathMatch(.*)*',
    redirect: '/'
  }
]

export default routes