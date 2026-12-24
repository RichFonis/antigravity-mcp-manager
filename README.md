# Antigravity MCP Manager

一个专为 **Google Antigravity** 打造的轻量、简洁的侧边栏 **MCP App 插件**，让你直接在右侧边栏或全局侧边栏中一键启用 / 禁用本地 `mcp_config.json` 里的 MCP 服务。

A lightweight, clean **MCP App** plugin for **Google Antigravity** that lets you toggle local MCP servers in `~/.gemini/config/mcp_config.json` directly from the side pane or sidebar.

---

## 核心特性 / Features

- **一键滑动开关 / Instant Toggles**：在 Antigravity 侧边栏中直接开启或关闭任意全局 MCP 服务（`stdio` / `http` 均支持），按需释放后台内存与上下文窗口。
- **安全暂存，不丢配置 / Safe Vault & Auto Backup**：
  - 关闭服务时，将原始配置（`command` / `args` / `env` / `url` 等）完整暂存至插件数据目录的 `disabled_servers.json`，并从 `mcp_config.json` 移除，确保客户端不再拉起进程。
  - 重新开启时原样恢复，并在首次写入前自动备份原始配置为 `mcp_config.initial.bak.json`。
- **自动同步刷新 / Live Refresh**：切换开关后自动调用 Antigravity 的 `RefreshMcpServers` 接口同步生效。
- **搜索、筛选与批量操作 / Search, Filter & Batch**：支持关键字搜索、`全部 / 已开 / 已关` 筛选，以及 `全开 / 全关 / 刷新` 快捷按钮。
- **详情展开与隐私保护 / Clean Details & Privacy**：点击服务卡片可查看启动命令、参数与环境变量名（仅展示键名，不暴露密钥值）；同时校验本地可执行文件路径是否存在。
- **插件内置 MCP 视图 / Plugin MCP Overview**：底部折叠区展示插件托管的 MCP 服务，避免误操作。
- **自适应明暗主题 / Theme Aware**：原生接入 Antigravity 主题变量，无缝适配浅色与深色模式。

---

## 快速安装 / Installation

前置条件：本机已安装 **Node.js 18+**。

### 1. 克隆到 Antigravity 插件目录

**macOS / Linux:**
```bash
git clone https://github.com/RichFonis/antigravity-mcp-manager.git ~/.gemini/config/plugins/mcp-manager
cd ~/.gemini/config/plugins/mcp-manager
npm install
```

**Windows (PowerShell):**
```powershell
git clone https://github.com/RichFonis/antigravity-mcp-manager.git "$env:USERPROFILE\.gemini\config\plugins\mcp-manager"
Set-Location "$env:USERPROFILE\.gemini\config\plugins\mcp-manager"
npm install
```

> **Windows 提示**：如果 Antigravity 启动时找不到全局 `node` 命令，可将 `mcp_config.json` 中的 `"command": "node"` 改为 Node.js 的绝对路径（例如 `"C:\\Program Files\\nodejs\\node.exe"`）。

### 2. 打开侧边栏面板

1. 如界面未自动识别新插件，刷新或重启一次 Antigravity。
2. 点击右侧边栏 **`+`** 菜单（或左侧全局侧边栏），选择 **`MCP 开关`** 即可使用。

---

## 工作原理 / How It Works

- 读取 `~/.gemini/config/mcp_config.json`（活跃服务）与 `${PLUGIN_DATA}/disabled_servers.json`（已停用服务），合并展示完整列表。
- 切换状态时以原子写方式更新两个 JSON 文件，随后向本地 Antigravity Language Server 的 `RefreshMcpServers` 端点发起刷新请求。
- 前端界面通过 `@modelcontextprotocol/ext-apps` 在 `npm install`（`postinstall`）时自动打包为单个离线 HTML 文件（`dist/app.html`），零外链请求，遵循严格 CSP 沙箱策略。

---

## 开发与构建 / Development

修改 `src/client.js` 或 `build.mjs` 中的界面样式后，运行以下命令重新打包 `dist/app.html`：

```bash
npm run build
```

目录结构：

```text
antigravity-mcp-manager/
├── plugin.json        # Antigravity 插件清单
├── mcp_config.json    # MCP 服务入口配置
├── server.mjs         # MCP 后端与配置读写/刷新逻辑
├── src/client.js      # 侧边栏前端交互逻辑
├── build.mjs          # esbuild 单文件 HTML 打包脚本
├── dist/app.html      # 编译后的单文件 MCP App UI
└── assets/logo.svg    # 插件图标
```

---

## License

[MIT](./LICENSE)
