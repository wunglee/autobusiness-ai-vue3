import WorkspaceLayout from '@/layouts/WorkspaceLayout.vue'
import HomePage from '@/views/HomePage.vue'
import WorkspaceHomePage from '@/views/Workspace/WorkspaceHomePage.vue'
import WorkspacePage from '@/views/Workspace/WorkspacePage.vue'
import AgentConfigPage from '@/views/AgentConfig/AgentConfigPage.vue'
import McpPage from '@/views/Mcp/McpPage.vue'
import LlmPage from '@/views/llm/LlmPage.vue'
import DataSourcePage from '@/views/DataSources/DataSourcePage.vue'
import FileSetPage from '@/views/FileSet/FileSetPage.vue'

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
        component: WorkspacePage,
        props: true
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
  }
]

export default routes