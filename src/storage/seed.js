import { COLLECTIONS } from './driver.js'

/**
 * 种子数据:首次启动(或 reset)时灌入的演示数据。
 * 由各页面原有写死数据合并去重而来,合并规则:
 * - 智能体:5 处名单统一为 agent-001..005(配置页分类 + 弹窗名称 + 群聊工具)
 * - 工作区:HomePage 全字段版 + WorkspacePage 的 type 字段 + 文件树
 * - 任务类型:TaskTypeConfig 完整 schema 为权威,补全「开发任务」;
 *   种子任务的 status 已映射到统一类型的状态 key
 * - 任务:归属工作区 1(workspaceId),验证看板按工作区隔离
 */

const DEMO_FILES = [
  {
    id: 'doc1', name: 'Documents', type: 'folder',
    children: [
      { id: 'doc1-1', name: 'README.md', type: 'file', content: '# 项目说明\n\n这是一个项目的说明文档。' },
      { id: 'doc1-2', name: 'notes.txt', type: 'file', content: '一些笔记内容...' }
    ]
  },
  {
    id: 'src1', name: 'Source', type: 'folder',
    children: [
      { id: 'src1-1', name: 'main.js', type: 'file', content: '// 主入口文件\nconsole.log("hello")' },
      { id: 'src1-2', name: 'utils.js', type: 'file', content: '// 工具函数\nexport function add(a, b) { return a + b }' }
    ]
  }
]

/** 每个工作区独立的文件树副本(共享引用会让直接使用 createSeedData() 的测试互相污染) */
const demoFiles = () => JSON.parse(JSON.stringify(DEMO_FILES))

/** 相对种子生成时刻的偏移 ISO(日期只存 ISO,相对时间由视图层计算,不再预渲染进数据) */
const hoursAgo = (h) => new Date(Date.now() - h * 3600_000).toISOString()

const WELCOME_MESSAGE = (workspaceId) => ({
  id: `welcome-${workspaceId}`,
  workspaceId,
  role: 'agent',
  agentName: '系统',
  content: '欢迎使用智能体团队群聊！使用 @ 可以提及智能体。',
  timestamp: '2024-01-15T10:00:00.000Z'
})

export function createSeedData() {
  return {
    [COLLECTIONS.WORKSPACE_CATEGORIES]: [
      { id: 1, name: '个人项目' },
      { id: 2, name: '团队协作' },
      { id: 3, name: '归档' }
    ],

    [COLLECTIONS.WORKSPACES]: [
      {
        id: 1, name: '私域项目', categoryId: 1, type: 'private',
        description: '私有文件和个人开发项目管理',
        icon: '🔒', status: 'active', progress: 65,
        taskCount: 12, agentCount: 3, fileCount: 28,
        createdAt: hoursAgo(24 * 30), updatedAt: hoursAgo(2),
        color: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
        files: demoFiles()
      },
      {
        id: 2, name: '醒客智能体', categoryId: 1, type: 'private',
        description: '醒客自主智能体前端开发项目',
        icon: '🤖', status: 'active', progress: 42,
        taskCount: 8, agentCount: 5, fileCount: 15,
        createdAt: hoursAgo(24 * 20), updatedAt: hoursAgo(0.5),
        color: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
        files: demoFiles()
      },
      {
        id: 3, name: '数据分析平台', categoryId: 2, type: 'public',
        description: '团队共享的数据分析和可视化平台',
        icon: '📊', status: 'active', progress: 30,
        taskCount: 5, agentCount: 2, fileCount: 10,
        createdAt: hoursAgo(24 * 15), updatedAt: hoursAgo(24),
        color: 'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)',
        files: demoFiles()
      },
      {
        id: 4, name: 'API 文档管理', categoryId: 2, type: 'public',
        description: '团队 API 文档的统一管理和维护',
        icon: '📖', status: 'pending', progress: 10,
        taskCount: 3, agentCount: 1, fileCount: 6,
        createdAt: hoursAgo(24 * 10), updatedAt: hoursAgo(72),
        color: 'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)',
        files: demoFiles()
      },
      {
        id: 5, name: '旧版后台系统', categoryId: 3, type: 'public',
        description: '已完成的旧版管理后台，仅供参考',
        icon: '📦', status: 'archived', progress: 100,
        taskCount: 20, agentCount: 4, fileCount: 56,
        createdAt: hoursAgo(24 * 90), updatedAt: hoursAgo(24 * 14),
        color: 'linear-gradient(135deg, #a8a8a8 0%, #c0c0c0 100%)',
        files: demoFiles()
      }
    ],

    [COLLECTIONS.AGENT_CATEGORIES]: [
      { id: 1, name: '开发工具' },
      { id: 2, name: '数据分析' },
      { id: 3, name: '文档工具' },
      { id: 4, name: '管理工具' },
      { id: 5, name: '测试工具' }
    ],

    [COLLECTIONS.AGENTS]: [
      { id: 'agent-001', name: '编程助手', categoryId: 1, description: '专业的编程和代码优化助手', message: '专业的编程和代码优化助手', avatar: null, tools: ['代码生成', '代码优化', '错误检查'], mcpServiceIds: [1, 2] },
      { id: 'agent-002', name: '数据分析师', categoryId: 2, description: '数据处理和分析专家', message: '数据处理和分析专家', avatar: null, tools: ['数据清洗', '统计分析', '可视化'], mcpServiceIds: [2] },
      { id: 'agent-003', name: '文档编写员', categoryId: 3, description: '专业的文档编写和格式化助手', message: '专业的文档编写和格式化助手', avatar: null, tools: ['文档生成', '格式转换', '翻译'], mcpServiceIds: [5, 6] },
      { id: 'agent-004', name: '项目经理', categoryId: 4, description: '项目规划和管理助手', message: '项目规划和管理助手', avatar: null, tools: ['任务分配', '进度跟踪'], mcpServiceIds: [] },
      { id: 'agent-005', name: '测试工程师', categoryId: 5, description: '自动化测试和质量保证助手', message: '自动化测试和质量保证助手', avatar: null, tools: ['自动化测试', '质量保证'], mcpServiceIds: [] }
    ],

    [COLLECTIONS.TASK_TYPES]: [
      {
        id: '1',
        name: '需求任务',
        icon: '📋',
        description: '用于管理和跟踪产品需求的任务类型，包含需求分析、评估和验收等环节。',
        color: '#409eff',
        isSystemType: false,
        isActive: true,
        attributes: [
          {
            key: 'priority', label: '优先级', type: 'select', required: true, order: 1,
            config: {
              options: [
                { label: '高', value: 'high', color: '#f56c6c' },
                { label: '中', value: 'medium', color: '#e6a23c' },
                { label: '低', value: 'low', color: '#67c23a' }
              ]
            },
            default: 'medium'
          },
          {
            key: 'source', label: '需求来源', type: 'text', required: false, order: 2,
            placeholder: '请输入需求来源', validation: { maxLength: 100 }
          },
          {
            key: 'acceptance', label: '验收标准', type: 'textarea', required: true, order: 3,
            placeholder: '请详细描述验收标准', validation: { maxLength: 500 }
          }
        ],
        statuses: [
          { key: 'pending', label: '待分析', color: '#909399', order: 1, type: 'initial', position: { x: 50, y: 50 } },
          { key: 'analyzing', label: '分析中', color: '#e6a23c', order: 2, type: 'normal', position: { x: 200, y: 50 } },
          { key: 'designing', label: '设计中', color: '#409eff', order: 3, type: 'normal', position: { x: 350, y: 50 } },
          { key: 'reviewing', label: '待评审', color: '#f56c6c', order: 4, type: 'normal', position: { x: 500, y: 50 } },
          { key: 'completed', label: '已完成', color: '#67c23a', order: 5, type: 'final', position: { x: 300, y: 150 } }
        ],
        transitions: [
          { id: 't1', name: '开始分析', fromStatus: 'pending', toStatus: 'analyzing', conditions: [], actions: [] },
          { id: 't2', name: '进入设计', fromStatus: 'analyzing', toStatus: 'designing', conditions: [{ field: 'acceptance', operator: 'not_empty', value: '', valueType: 'static' }], actions: [] },
          { id: 't3', name: '提交评审', fromStatus: 'designing', toStatus: 'reviewing', conditions: [], actions: [] },
          { id: 't4', name: '评审通过', fromStatus: 'reviewing', toStatus: 'completed', conditions: [], actions: [{ type: 'setAttribute', params: { field: 'progress', value: 100 } }] }
        ],
        allowedChildTypes: ['1', '2', '3'],
        createdAt: '2024-01-01T00:00:00.000Z',
        updatedAt: '2024-01-01T00:00:00.000Z'
      },
      {
        id: '2',
        name: '设计任务',
        icon: '🎨',
        description: 'UI/UX设计任务，包含原型设计、视觉设计等环节。',
        color: '#67c23a',
        isSystemType: false,
        isActive: true,
        attributes: [
          {
            key: 'design_type', label: '设计类型', type: 'radio', required: true, order: 1,
            config: {
              options: [
                { label: 'UI设计', value: 'ui' },
                { label: 'UX设计', value: 'ux' },
                { label: '原型设计', value: 'prototype' }
              ]
            }
          },
          {
            key: 'tools', label: '设计工具', type: 'multiselect', required: false, order: 2,
            config: {
              options: [
                { label: 'Figma', value: 'figma' },
                { label: 'Sketch', value: 'sketch' },
                { label: 'Adobe XD', value: 'xd' },
                { label: 'Photoshop', value: 'ps' }
              ]
            }
          }
        ],
        statuses: [
          { key: 'draft', label: '草稿', color: '#909399', order: 1, type: 'initial', position: { x: 50, y: 50 } },
          { key: 'designing', label: '设计中', color: '#409eff', order: 2, type: 'normal', position: { x: 200, y: 50 } },
          { key: 'review', label: '待审核', color: '#e6a23c', order: 3, type: 'normal', position: { x: 350, y: 50 } },
          { key: 'approved', label: '已通过', color: '#67c23a', order: 4, type: 'final', position: { x: 200, y: 150 } }
        ],
        transitions: [
          { id: 't5', name: '开始设计', fromStatus: 'draft', toStatus: 'designing', conditions: [], actions: [] },
          { id: 't6', name: '提交审核', fromStatus: 'designing', toStatus: 'review', conditions: [], actions: [] },
          { id: 't7', name: '审核通过', fromStatus: 'review', toStatus: 'approved', conditions: [], actions: [] }
        ],
        allowedChildTypes: [],
        createdAt: '2024-01-02T00:00:00.000Z',
        updatedAt: '2024-01-02T00:00:00.000Z'
      },
      {
        id: '3',
        name: '开发任务',
        icon: '💻',
        description: '软件开发任务，包含编码、测试等环节。',
        color: '#606266',
        isSystemType: false,
        isActive: true,
        attributes: [],
        statuses: [
          { key: 'todo', label: '待开发', color: '#909399', order: 1, type: 'initial', position: { x: 50, y: 50 } },
          { key: 'coding', label: '开发中', color: '#409eff', order: 2, type: 'normal', position: { x: 200, y: 50 } },
          { key: 'testing', label: '测试中', color: '#e6a23c', order: 3, type: 'normal', position: { x: 350, y: 50 } },
          { key: 'done', label: '已完成', color: '#67c23a', order: 4, type: 'final', position: { x: 200, y: 150 } }
        ],
        transitions: [
          { id: 't8', name: '开始开发', fromStatus: 'todo', toStatus: 'coding', conditions: [], actions: [] },
          { id: 't9', name: '提交测试', fromStatus: 'coding', toStatus: 'testing', conditions: [], actions: [] },
          { id: 't10', name: '测试通过', fromStatus: 'testing', toStatus: 'done', conditions: [], actions: [] }
        ],
        allowedChildTypes: [],
        createdAt: '2024-01-03T00:00:00.000Z',
        updatedAt: '2024-01-03T00:00:00.000Z'
      }
    ],

    [COLLECTIONS.TASKS]: [
      {
        id: '1', workspaceId: 1,
        title: '用户管理系统', typeId: '1', parentId: null,
        status: 'analyzing', assignee: 'agent-001',
        progress: 25, budget: 50000, remainingBudget: 37500,
        description: '构建完整的用户管理系统，包含注册、登录、权限管理等功能',
        attributes: { priority: 'high', deadline: '2024-03-01' },
        level: 0, path: '1', hasChildren: true,
        createdAt: '2024-01-15T00:00:00.000Z', updatedAt: '2024-01-20T00:00:00.000Z'
      },
      {
        id: '2', workspaceId: 1,
        title: '用户注册功能', typeId: '1', parentId: '1',
        status: 'completed', assignee: 'agent-002',
        progress: 100, budget: 15000, remainingBudget: 3000,
        description: '实现用户注册功能，包含邮箱验证、手机验证等',
        attributes: {},
        level: 1, path: '1.2', hasChildren: true,
        createdAt: '2024-01-16T00:00:00.000Z', updatedAt: '2024-01-20T00:00:00.000Z'
      },
      {
        id: '3', workspaceId: 1,
        title: '注册页面设计', typeId: '2', parentId: '2',
        status: 'approved', assignee: 'agent-003',
        progress: 100, budget: 5000, remainingBudget: 0,
        description: '设计用户注册页面的UI界面',
        attributes: { design_type: 'ui' },
        level: 2, path: '1.2.3', hasChildren: false,
        createdAt: '2024-01-17T00:00:00.000Z', updatedAt: '2024-01-20T00:00:00.000Z'
      },
      {
        id: '4', workspaceId: 1,
        title: '注册功能开发', typeId: '3', parentId: '2',
        status: 'coding', assignee: 'agent-004',
        progress: 60, budget: 8000, remainingBudget: 3200,
        description: '实现注册功能的后端API和前端交互',
        attributes: {},
        level: 2, path: '1.2.4', hasChildren: false,
        createdAt: '2024-01-18T00:00:00.000Z', updatedAt: '2024-01-20T00:00:00.000Z'
      },
      {
        id: '5', workspaceId: 1,
        title: '用户登录功能', typeId: '1', parentId: '1',
        status: 'pending', assignee: 'agent-005',
        progress: 0, budget: 12000, remainingBudget: 12000,
        description: '实现用户登录功能，支持多种登录方式',
        attributes: {},
        level: 1, path: '1.5', hasChildren: false,
        createdAt: '2024-01-19T00:00:00.000Z', updatedAt: '2024-01-20T00:00:00.000Z'
      }
    ],

    [COLLECTIONS.TRIGGERS]: [
      {
        id: 1,
        name: '高优先级任务检查',
        description: '检查任务优先级和进度，当高优先级任务完成度达标时自动转换',
        category: 'condition',
        enabled: true,
        system: false,
        usageCount: 15,
        lastTriggered: '2024-06-06T00:00:00.000Z',
        successRate: 92,
        createdAt: '2024-03-01T00:00:00.000Z',
        parameters: { checkInterval: '60', priority: 'high' },
        parametersList: [
          { key: 'checkInterval', value: '60', type: 'number' },
          { key: 'priority', value: 'high', type: 'text' }
        ],
        conditions: [
          { attribute: 'priority', operator: '等于', value: 'high' },
          { attribute: 'progress', operator: '大于', value: '80' }
        ]
      },
      {
        id: 2,
        name: '截止日期预警',
        description: '监控任务截止日期，在临近时自动触发预警转换',
        category: 'time',
        enabled: false,
        system: false,
        usageCount: 3,
        lastTriggered: '2024-05-20T00:00:00.000Z',
        successRate: 100,
        createdAt: '2024-04-01T00:00:00.000Z',
        parameters: { warningDays: '3', checkTime: '08:00' },
        parametersList: [
          { key: 'warningDays', value: '3', type: 'number' },
          { key: 'checkTime', value: '08:00', type: 'text' }
        ],
        conditions: [
          // attribute 必须存在于任务类型的 attributes 中(此前悬空引用 due_date)
          { attribute: 'progress', operator: '小于', value: '80' }
        ]
      }
    ],

    [COLLECTIONS.LLMS]: [
      { id: 1, name: 'GPT-4', type: 'OpenAI', url: 'https://api.openai.com/v1', model: 'gpt-4o', status: 'tested', temperature: 0.7, maxTokens: 4096, description: 'OpenAI GPT-4 模型' },
      { id: 2, name: 'Claude-3.5', type: 'Anthropic', url: 'https://api.anthropic.com', model: 'claude-3-5-sonnet-20241022', status: 'tested', temperature: 0.5, maxTokens: 8192, description: 'Anthropic Claude 3.5 模型' },
      { id: 3, name: 'Gemini Pro', type: 'Google', url: 'https://generativelanguage.googleapis.com/v1', model: 'gemini-pro', status: 'untested', temperature: 0.8, maxTokens: 2048, description: 'Google Gemini Pro 模型' }
    ],

    [COLLECTIONS.MCP_SERVERS]: [
      { id: 1, name: '服务器1', url: 'http://localhost:8080', description: 'MCP服务器1' },
      { id: 2, name: '服务器2', url: 'http://localhost:8081', description: 'MCP服务器2' }
    ],

    [COLLECTIONS.MCP_SERVICES]: [
      { id: 1, name: 'FileProcessor', description: '文件处理服务', enabled: true, command: 'mcp-file-processor', args: '--port 3001', env: 'NODE_ENV=production', version: '1.2.0', features: ['文件读取', '格式转换'] },
      { id: 2, name: 'DataAnalyzer', description: '数据分析服务', enabled: true, command: 'mcp-data-analyzer', args: '--port 3002', env: 'NODE_ENV=production', version: '2.0.1', features: ['数据清洗', '统计分析'] },
      { id: 3, name: 'WebScraper', description: '网页抓取服务', enabled: false, command: 'mcp-web-scraper', args: '--port 3003', env: 'NODE_ENV=development', version: '0.9.5', features: ['网页抓取', '内容提取'] },
      { id: 4, name: 'ImageProcessor', description: '图像处理服务', enabled: false, command: 'mcp-image-processor', args: '--port 3004', env: 'NODE_ENV=development', version: '1.0.3', features: ['图像识别', '格式转换'] },
      { id: 5, name: 'TextParser', description: '文本解析服务', enabled: false, command: 'mcp-text-parser', args: '--port 3005', env: 'NODE_ENV=development', version: '1.1.0', features: ['文本解析', '实体提取'] },
      { id: 6, name: 'DatabaseConnector', description: '数据库连接服务', enabled: true, command: 'mcp-db-connector', args: '--port 3006', env: 'NODE_ENV=production', version: '1.3.2', features: ['SQL查询', '数据同步'] }
    ],

    [COLLECTIONS.DATASOURCES]: [
      // 演示用假凭证,非真实密码(仅原型;真实凭证的存储契约见 localDriver.js 头注释)
      { id: 1, name: '用户数据库', type: 'mysql', host: 'localhost', port: 3306, database: 'user_db', username: 'root', password: '123456', status: 'tested', description: '用户相关数据存储' },
      { id: 2, name: '产品数据库', type: 'postgresql', host: '192.168.1.100', port: 5432, database: 'product_db', username: 'admin', password: 'admin123', status: 'untested', description: '产品信息数据库' },
      { id: 3, name: 'Redis缓存', type: 'redis', host: 'redis.example.com', port: 6379, username: '', password: 'redis_pass', status: 'failed', description: '缓存数据库' }
    ],

    [COLLECTIONS.FILES]: [
      { id: 1, name: 'project-doc.pdf', path: '/uploads/docs/project-doc.pdf', size: '2.5MB', type: 'PDF', createdAt: hoursAgo(24 * 10) },
      { id: 2, name: 'data-sample.xlsx', path: '/uploads/data/data-sample.xlsx', size: '1.2MB', type: 'Excel', createdAt: hoursAgo(24 * 9) },
      { id: 3, name: 'image-gallery.zip', path: '/uploads/images/image-gallery.zip', size: '15.8MB', type: 'ZIP', createdAt: hoursAgo(24 * 8) },
      { id: 4, name: 'user-manual.docx', path: '/uploads/docs/user-manual.docx', size: '800KB', type: 'Word', createdAt: hoursAgo(24 * 7) },
      { id: 5, name: 'presentation.pptx', path: '/uploads/docs/presentation.pptx', size: '5.2MB', type: 'PPT', createdAt: hoursAgo(24 * 6) }
    ],

    [COLLECTIONS.URLS]: [
      { id: 1, name: 'OpenAI API文档', url: 'https://platform.openai.com/docs', description: 'OpenAI官方API文档', createdAt: hoursAgo(24 * 10) },
      { id: 2, name: 'Vue.js官方文档', url: 'https://vuejs.org/guide/', description: 'Vue.js框架官方使用指南', createdAt: hoursAgo(24 * 9) },
      { id: 3, name: 'Element Plus组件库', url: 'https://element-plus.org/', description: 'Element Plus UI组件库文档', createdAt: hoursAgo(24 * 8) },
      { id: 4, name: 'GitHub仓库', url: 'https://github.com/example/project', description: '项目源代码仓库', createdAt: hoursAgo(24 * 7) },
      { id: 5, name: '技术博客', url: 'https://blog.example.com', description: '团队技术博客分享', createdAt: hoursAgo(24 * 6) }
    ],

    [COLLECTIONS.CHAT_MESSAGES]: [
      WELCOME_MESSAGE(1),
      WELCOME_MESSAGE(2)
    ]
  }
}
