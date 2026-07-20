# TestSnap - 测试随手记

> 浏览器扩展：测试过程中随手记录场景，无需切换页面。浮层输入，自动关联页面信息，事后统一回顾。

## 安装方法

### 开发模式安装（本地）

1. 打开 Chrome/Edge，进入扩展管理页：
   - Chrome: `chrome://extensions/`
   - Edge: `edge://extensions/`
2. 开启右上角 **"开发者模式"**
3. 点击 **"加载已解压的扩展"**，选择 `testsnap-extension` 文件夹
4. 安装完成，工具栏出现 TestSnap 图标

### 生成图标（可选）

如果图标文件缺失，运行：

```bash
npm install sharp
node generate-icons.js
```

或在浏览器中打开 `icons/generate-icons.html` 手动下载各尺寸 PNG。

## 使用方式

### 记录笔记

| 操作 | 快捷键/方式 |
|------|------------|
| 唤起浮层输入卡片 | `Ctrl+Shift+U` 或点击页面右下角悬浮按钮 ✏️ |
| 保存笔记 | `Ctrl+Q`（在浮层输入框中） |
| 关闭浮层 | `Esc` |

> **注意**：若快捷键与其他扩展或浏览器功能冲突，可在 `chrome://extensions/shortcuts` 中自定义。

### 标签语法

在输入框中直接输入 `#标签名`，保存时自动解析。也可在标签栏中手动添加/删除。

### 回顾笔记

点击浏览器工具栏的 TestSnap 图标 → 打开侧边栏：
- 左侧列表浏览所有笔记
- 右侧查看笔记详情
- 支持搜索（内容/标签/页面标题）
- 支持按状态、标签、域名筛选
- 支持编辑、删除、复制、打开源页面

### 导出笔记

侧边栏顶部点击 📥 导出按钮 → 自动下载 Markdown 文件。

## 项目结构

```
testsnap-extension/
├── manifest.json                # Manifest V3 配置
├── background/
│   └── service-worker.js        # 消息路由、数据 CRUD、快捷键转发
├── content-script/              # 注入页面的浮层系统
│   ├── content.js               # 入口：Shadow DOM 容器、SPA 监听
│   ├── floating-button.js       # 可拖拽悬浮按钮
│   ├── note-panel.js            # 浮层输入卡片
│   └── content.css              # 浮层样式（Shadow DOM 隔离）
├── sidepanel/                   # 侧边栏笔记管理
│   ├── sidepanel.html
│   ├── sidepanel.js             # 列表/搜索/筛选/详情/编辑/删除
│   └── sidepanel.css
├── storage/
│   └── db.js                    # IndexedDB 封装（Service Worker 端）
├── utils/
│   ├── constants.js             # 共享常量
│   └── helpers.js               # 共享工具函数
├── icons/                       # 扩展图标
└── generate-icons.js            # 图标生成脚本
```

## 技术栈

- **平台**: Chrome/Edge 浏览器扩展（Manifest V3）
- **前端**: 原生 JavaScript + CSS，零框架依赖
- **存储**: IndexedDB（扩展自身 origin）
- **样式隔离**: Shadow DOM（`mode: closed`）
- **架构**: Content Script → Service Worker → IndexedDB

## 限制

- 最多存储 **5000** 条笔记
- 每条笔记最多 **10** 个标签
- 标签名最长 **20** 个字符
- 笔记内容最长 **5000** 字符
