import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, "dist");
fs.mkdirSync(outDir, { recursive: true });

const result = await esbuild.build({
  entryPoints: [path.join(__dirname, "src", "client.js")],
  bundle: true,
  minify: true,
  write: false,
  format: "esm",
  target: ["es2022"],
});

const bundledJs = result.outputFiles[0].text;

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>MCP 开关</title>
<style>
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    height: 100%;
    background: var(--color-background-primary, #18181b);
    color: var(--color-text-primary, #f4f4f5);
    font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
    -webkit-font-smoothing: antialiased;
  }
  .shell {
    display: flex;
    flex-direction: column;
    height: 100vh;
    overflow: hidden;
  }
  .header {
    padding: 14px 16px 12px;
    border-bottom: 1px solid var(--color-border-primary, rgba(128,128,128,0.18));
    background: var(--color-background-primary, #18181b);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .header-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .brand h1 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    letter-spacing: -0.01em;
    white-space: nowrap;
  }
  .pill {
    font-size: 11px;
    font-weight: 500;
    padding: 2px 8px;
    border-radius: 999px;
    background: var(--color-background-secondary, rgba(128,128,128,0.14));
    color: var(--color-text-secondary, #a1a1aa);
    white-space: nowrap;
  }
  .actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .btn {
    border: 1px solid var(--color-border-primary, rgba(128,128,128,0.22));
    background: var(--color-background-secondary, rgba(128,128,128,0.1));
    color: var(--color-text-primary, #f4f4f5);
    border-radius: 7px;
    padding: 4px 9px;
    font-size: 11.5px;
    font-weight: 500;
    cursor: pointer;
    transition: opacity 0.15s, background 0.15s;
    white-space: nowrap;
  }
  .btn:hover:not(:disabled) {
    background: var(--color-background-tertiary, rgba(128,128,128,0.2));
  }
  .btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  .controls {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .search {
    flex: 1;
    min-width: 120px;
    border: 1px solid var(--color-border-primary, rgba(128,128,128,0.22));
    background: var(--color-background-secondary, rgba(128,128,128,0.08));
    color: var(--color-text-primary, #f4f4f5);
    border-radius: 8px;
    padding: 6px 10px;
    font-size: 12.5px;
    outline: none;
    transition: border-color 0.15s;
  }
  .search:focus {
    border-color: var(--color-ring-info, #3b82f6);
  }
  .seg {
    display: inline-flex;
    padding: 2px;
    border-radius: 8px;
    background: var(--color-background-secondary, rgba(128,128,128,0.12));
    border: 1px solid var(--color-border-primary, rgba(128,128,128,0.14));
  }
  .seg-btn {
    border: none;
    background: transparent;
    color: var(--color-text-secondary, #a1a1aa);
    font-size: 11.5px;
    font-weight: 500;
    padding: 4px 9px;
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.15s;
  }
  .seg-btn.active {
    background: var(--color-background-primary, #27272a);
    color: var(--color-text-primary, #f4f4f5);
    box-shadow: 0 1px 2px rgba(0,0,0,0.12);
  }
  .content {
    flex: 1;
    overflow-y: auto;
    padding: 12px 16px 48px;
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .card {
    border: 1px solid var(--color-border-primary, rgba(128,128,128,0.18));
    background: var(--color-background-secondary, rgba(128,128,128,0.07));
    border-radius: 11px;
    transition: border-color 0.15s, opacity 0.15s;
    overflow: hidden;
  }
  .card.is-off {
    opacity: 0.72;
  }
  .card.is-off:hover {
    opacity: 0.92;
  }
  .card.is-busy {
    opacity: 0.55;
  }
  .card-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 12px;
  }
  .card-main {
    display: flex;
    align-items: center;
    gap: 10px;
    flex: 1;
    min-width: 0;
    border: none;
    background: transparent;
    color: inherit;
    padding: 0;
    text-align: left;
    cursor: pointer;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex-shrink: 0;
    transition: background 0.2s, box-shadow 0.2s;
  }
  .dot.on {
    background: #22c55e;
    box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.18);
  }
  .dot.off {
    background: var(--color-text-tertiary, #71717a);
  }
  .info {
    min-width: 0;
    flex: 1;
  }
  .title-line {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .name {
    font-size: 13.5px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .badge {
    font-size: 10px;
    font-weight: 500;
    padding: 1px 6px;
    border-radius: 5px;
    background: var(--color-background-tertiary, rgba(128,128,128,0.16));
    color: var(--color-text-secondary, #a1a1aa);
    text-transform: uppercase;
    letter-spacing: 0.02em;
    flex-shrink: 0;
  }
  .badge.warn {
    background: rgba(239, 68, 68, 0.15);
    color: #ef4444;
    text-transform: none;
  }
  .badge.subtle {
    text-transform: none;
  }
  .sub {
    margin-top: 2px;
    font-size: 11.5px;
    color: var(--color-text-secondary, #a1a1aa);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .switch {
    position: relative;
    width: 38px;
    height: 22px;
    border-radius: 999px;
    border: none;
    padding: 2px;
    background: var(--color-border-primary, rgba(128,128,128,0.35));
    cursor: pointer;
    flex-shrink: 0;
    transition: background 0.2s ease;
  }
  .switch.checked {
    background: #22c55e;
  }
  .switch:disabled {
    cursor: wait;
  }
  .knob {
    display: block;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: #ffffff;
    box-shadow: 0 1px 3px rgba(0,0,0,0.28);
    transform: translateX(0);
    transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
  }
  .switch.checked .knob {
    transform: translateX(16px);
  }
  .details {
    padding: 8px 12px 10px 30px;
    border-top: 1px solid var(--color-border-primary, rgba(128,128,128,0.12));
    display: flex;
    flex-direction: column;
    gap: 5px;
    font-size: 11.5px;
  }
  .detail-row {
    display: flex;
    gap: 8px;
    align-items: baseline;
  }
  .detail-key {
    color: var(--color-text-secondary, #a1a1aa);
    flex-shrink: 0;
    width: 32px;
  }
  .detail-val {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 11px;
    color: var(--color-text-primary, #e4e4e7);
    word-break: break-all;
  }
  .plugin-section {
    margin-top: 18px;
    border-top: 1px solid var(--color-border-primary, rgba(128,128,128,0.14));
    padding-top: 12px;
  }
  .plugin-toggle {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    border: none;
    background: transparent;
    color: var(--color-text-secondary, #a1a1aa);
    font-size: 12px;
    font-weight: 500;
    padding: 4px 2px;
    cursor: pointer;
    text-align: left;
  }
  .plugin-toggle:hover {
    color: var(--color-text-primary, #f4f4f5);
  }
  .chevron {
    display: inline-block;
    font-size: 10px;
    transition: transform 0.15s;
  }
  .plugin-list {
    margin-top: 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .plugin-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 10px;
    border-radius: 9px;
    border: 1px dashed var(--color-border-primary, rgba(128,128,128,0.2));
    opacity: 0.8;
  }
  .managed-tag {
    font-size: 10.5px;
    color: var(--color-text-tertiary, #71717a);
    white-space: nowrap;
  }
  .empty {
    text-align: center;
    padding: 36px 16px;
    font-size: 13px;
    color: var(--color-text-secondary, #a1a1aa);
  }
  .empty.small {
    padding: 12px;
    font-size: 12px;
  }
  .toast {
    position: fixed;
    left: 50%;
    bottom: 14px;
    transform: translate(-50%, 16px);
    opacity: 0;
    pointer-events: none;
    padding: 7px 14px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 500;
    background: var(--color-background-inverse, #111827);
    color: var(--color-text-inverse, #ffffff);
    box-shadow: 0 6px 20px rgba(0,0,0,0.25);
    transition: opacity 0.2s, transform 0.2s;
    max-width: calc(100vw - 24px);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .toast.error {
    background: #dc2626;
    color: #ffffff;
  }
  .toast.show {
    opacity: 1;
    transform: translate(-50%, 0);
  }
</style>
</head>
<body>
  <div class="shell">
    <header class="header">
      <div class="header-top">
        <div class="brand">
          <h1>MCP 开关</h1>
          <span id="count-pill" class="pill">0 / 0 已开启</span>
        </div>
        <div class="actions">
          <button id="all-on-btn" class="btn" title="开启全部全局 MCP">全开</button>
          <button id="all-off-btn" class="btn" title="关闭全部全局 MCP">全关</button>
          <button id="refresh-btn" class="btn" title="刷新状态并同步 Antigravity">刷新</button>
        </div>
      </div>
      <div class="controls">
        <input id="search-input" class="search" type="search" placeholder="搜索 MCP 服务..." />
        <div class="seg" role="tablist">
          <button class="seg-btn active" data-filter="all">全部</button>
          <button class="seg-btn" data-filter="enabled">已开</button>
          <button class="seg-btn" data-filter="disabled">已关</button>
        </div>
      </div>
    </header>
    <main class="content">
      <div id="server-list" class="list"></div>
      <section class="plugin-section">
        <button id="plugin-toggle" class="plugin-toggle">
          <span id="plugin-chevron" class="chevron">▶</span>
          <span>插件内置 MCP（<span id="plugin-count">0</span>）</span>
        </button>
        <div id="plugin-list" class="plugin-list" hidden></div>
      </section>
    </main>
  </div>
  <div id="toast" class="toast"></div>
  <script type="module">${bundledJs}</script>
</body>
</html>`;

fs.writeFileSync(path.join(outDir, "app.html"), html, "utf8");
console.log("Built dist/app.html:", html.length, "bytes");
