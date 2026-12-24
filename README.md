# <img src="./assets/logo.svg" alt="MM Logo" width="32" align="absmiddle" /> Antigravity MCP Manager

<p align="center">
  <img src="./assets/preview.svg" alt="Antigravity MCP Manager Preview" width="840" />
</p>

一个专为 **Google Antigravity** 打造的轻量、简洁的侧边栏 **MCP App 插件**，让你直接在右侧边栏或全局侧边栏中一键开关、自检、增删改与按场景切换本地 `mcp_config.json` 里的 MCP 服务。

A lightweight, clean **MCP App** plugin for **Google Antigravity** that lets you toggle, health-check, edit, and switch presets for local MCP servers directly from the side pane or sidebar.

---

## 核心特性 / Features

- **一键滑动开关 / Instant Toggles**：在 Antigravity 侧边栏中直接开启或关闭任意全局 MCP 服务（支持 `stdio` / `http`），按需释放后台内存与上下文窗口。
- **场景预设 / Scene Presets (`v1.1.0`)**：一键将当前开启的服务组合保存为命名预设（如 `网页模式`、`科研计算`、`极简日常`），随时一键切换或删除。
- **真实 MCP 协议健康自检 / Live Handshake Probe (`v1.1.0`)**：点击展开卡片中的 **「自检连接」**，实际发起 MCP `initialize` + `tools/list` 握手，返回真实可用状态、暴露工具数与响应耗时（例如 `✓ 正常 · 25 个工具 · 307ms`）或具体报错。
- **可视化增删改 / Add, Edit & Delete (`v1.1.0`)**：支持在侧边栏直接新增、编辑或删除 `stdio` / `http` MCP 服务（环境变量只展示键名，不回显密钥值）。
- **防卸载丢配置 / Uninstall-Safe Vault (`v1.1.0`)**：
  - 关闭服务时将完整配置暂存至 `~/.gemini/config/mcp_config.disabled.json`（紧邻 `mcp_config.json`），**即使卸载本插件也不会丢失已停用的配置**。
  - 首次修改前自动备份原始配置为 `mcp_config.initial.bak.json`。
- **自动同步刷新 / Live Refresh**：变更配置后自动调用 Antigravity 的 `RefreshMcpServers` 接口同步生效。
- **零白屏兜底 & 明暗主题自适应 / Resilient & Theme-Aware**：原生适配 Antigravity 浅色/深色主题；若未构建 `dist/app.html` 自动展示引导页而非崩溃白屏。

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

> **提示 / Tips**：
> 1. `npm install` 会通过 `postinstall` 自动构建 `dist/app.html`。如果高版本 npm 拦截了安装脚本导致界面提示缺少 `dist/app.html`，在插件目录手动执行一次 `npm run build` 即可。
> 2. **Windows PATH 提示**：如果 Antigravity 启动时找不到全局 `node` 命令，可将 `mcp_config.json` 中的 `"command": "node"` 改为 Node.js 绝对路径（例如 `"C:\\Program Files\\nodejs\\node.exe"`）。

### 2. 打开侧边栏面板

1. 如界面未自动识别新插件，刷新或重启一次 Antigravity。
2. 点击右侧边栏 **`+`** 菜单（或左侧全局侧边栏），选择 **`MCP 开关`** 即可使用。

---

## 数据文件说明 / Config Files

| 文件 | 用途 |
| :--- | :--- |
| `~/.gemini/config/mcp_config.json` | Antigravity 读取的活跃全局 MCP 配置 |
| `~/.gemini/config/mcp_config.disabled.json` | 被关闭的 MCP 配置暂存库（卸载插件不丢失） |
| `~/.gemini/config/mcp_manager.profiles.json` | 已保存的场景预设列表 |

---

## 开发与构建 / Development

修改 `src/client.js` 或 `build.mjs` 后，重新打包单文件 UI：

```bash
npm run build
```

目录结构：

```text
antigravity-mcp-manager/
├── plugin.json        # Antigravity 插件清单
├── mcp_config.json    # MCP 服务入口配置
├── server.mjs         # MCP 后端（配置读写 / 预设 / 协议自检 / 自动刷新）
├── src/client.js      # 侧边栏前端交互逻辑
├── build.mjs          # esbuild 单文件 HTML 打包脚本
└── assets/
    ├── logo.svg       # 插件图标
    └── preview.svg    # 界面预览图
```

---

## License

[MIT](./LICENSE)
