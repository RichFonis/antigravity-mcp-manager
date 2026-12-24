# Changelog

All notable changes to **Antigravity MCP Manager** are documented in this file.

## [v1.1.0] - 2026-12-25

### Added / 新增
- **场景预设（Scene Presets / Profiles）**：一键将当前开启的服务保存为命名预设（如“科研计算 / 网页模式 / 极简日常”），随时一键切换或删除，预设持久化存储于 `~/.gemini/config/mcp_manager.profiles.json`。
- **真实 MCP 协议健康自检（Live Handshake Probe）**：展开任意服务卡片点击「自检连接」，实际发起 MCP `initialize` + `tools/list` 握手，返回真实状态、工具数量与响应耗时（或具体报错信息）。
- **可视化增删改（Add / Edit / Delete）**：支持在侧边栏直接添加、编辑、删除 `stdio` 与 `http` 类型的全局 MCP 服务，环境变量仅显示键名不回显密钥值。
- **防卸载丢配置（Uninstall-Safe Vault）**：停用的 MCP 配置改存至 `~/.gemini/config/mcp_config.disabled.json`（紧邻 `mcp_config.json`），卸载插件不丢失配置，并自动迁移 v1.0.0 旧暂存数据。
- **定制花体 `MM` 矢量图标（Custom Calligraphic `MM` Logo）**：全新深蓝紫圆角底 + 渐变连笔花体 `MM` SVG 图标，同步应用到插件清单 `plugin.json`、侧边栏标题与 README。
- **首帧加载动画与流光骨架屏（Zero-Flash Loading Animation）**：打开面板 0ms 即显旋转光环 + 呼吸 `MM` 图标 + 流光骨架屏卡片，顶部增加异步流光进度条，并补全浅色/深色系统默认底色，彻底消除打开瞬间的黑屏闪烁。
- **未构建兜底页面（Resilient Fallback UI）**：当 `dist/app.html` 缺失时自动展示构建指引页，避免直接报错或白屏。
- **README 界面预览图**：新增 `assets/preview.svg` 直观展示侧边栏控制面板。

## [v1.0.0] - 2026-12-24

### Added / 新增
- 初始版本发布：支持在 Antigravity 侧边栏一键开关 `~/.gemini/config/mcp_config.json` 中的全局 MCP 服务，支持搜索、筛选、全开/全关、自动调用 `RefreshMcpServers`、插件内置 MCP 折叠区与明暗主题自适应。
