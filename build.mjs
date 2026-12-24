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
  :root {
    --mm-bg: var(--color-background-primary, #18181b);
    --mm-bg-2: var(--color-background-secondary, rgba(128,128,128,0.09));
    --mm-fg: var(--color-text-primary, #f4f4f5);
    --mm-fg-2: var(--color-text-secondary, #a1a1aa);
    --mm-border: var(--color-border-primary, rgba(128,128,128,0.18));
  }
  @media (prefers-color-scheme: light) {
    :root {
      --mm-bg: var(--color-background-primary, #ffffff);
      --mm-bg-2: var(--color-background-secondary, #f4f4f5);
      --mm-fg: var(--color-text-primary, #18181b);
      --mm-fg-2: var(--color-text-secondary, #52525b);
      --mm-border: var(--color-border-primary, rgba(0,0,0,0.1));
    }
  }
  html, body {
    margin: 0;
    padding: 0;
    height: 100%;
    background: var(--mm-bg);
    color: var(--mm-fg);
    font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
    -webkit-font-smoothing: antialiased;
  }
  .shell {
    position: relative;
    display: flex;
    flex-direction: column;
    height: 100vh;
    overflow: hidden;
  }
  .top-loader {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 2px;
    overflow: hidden;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.2s ease;
    z-index: 30;
  }
  .top-loader.active { opacity: 1; }
  .top-loader::after {
    content: "";
    display: block;
    width: 42%;
    height: 100%;
    background: linear-gradient(90deg, transparent, #38bdf8, #818cf8, transparent);
    animation: slideBar 1.15s cubic-bezier(0.4, 0, 0.2, 1) infinite;
  }
  @keyframes slideBar {
    0% { transform: translateX(-110%); }
    100% { transform: translateX(260%); }
  }
  .loader-wrap {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 20px 0 12px;
    gap: 10px;
  }
  .loader-orb {
    position: relative;
    width: 52px;
    height: 52px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .loader-ring {
    position: absolute;
    inset: 0;
    border-radius: 50%;
    border: 2px solid transparent;
    border-top-color: #38bdf8;
    border-right-color: #818cf8;
    animation: spinRing 0.95s linear infinite;
  }
  .loader-logo {
    width: 34px;
    height: 34px;
    animation: pulseLogo 1.8s ease-in-out infinite;
  }
  .loader-text {
    font-size: 12px;
    color: var(--mm-fg-2);
    letter-spacing: 0.01em;
  }
  .skeleton-list {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 8px;
  }
  .skeleton-card {
    height: 58px;
    border-radius: 11px;
    border: 1px solid var(--mm-border);
    background: linear-gradient(
      90deg,
      var(--mm-bg-2) 25%,
      rgba(129, 140, 248, 0.14) 50%,
      var(--mm-bg-2) 75%
    );
    background-size: 220% 100%;
    animation: shimmer 1.35s ease-in-out infinite;
  }
  @keyframes spinRing {
    to { transform: rotate(360deg); }
  }
  @keyframes pulseLogo {
    0%, 100% { transform: scale(0.95); opacity: 0.88; }
    50% { transform: scale(1.04); opacity: 1; }
  }
  @keyframes shimmer {
    0% { background-position: 200% 0; }
    100% { background-position: -200% 0; }
  }
  @keyframes fadeInUp {
    from { opacity: 0; transform: translateY(4px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .card {
    animation: fadeInUp 0.2s ease both;
  }
  .header {
    padding: 13px 15px 11px;
    border-bottom: 1px solid var(--color-border-primary, rgba(128,128,128,0.18));
    background: var(--color-background-primary, #18181b);
    display: flex;
    flex-direction: column;
    gap: 9px;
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
    gap: 7px;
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
    padding: 2px 7px;
    border-radius: 999px;
    background: var(--color-background-secondary, rgba(128,128,128,0.14));
    color: var(--color-text-secondary, #a1a1aa);
    white-space: nowrap;
  }
  .actions {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .btn {
    border: 1px solid var(--color-border-primary, rgba(128,128,128,0.22));
    background: var(--color-background-secondary, rgba(128,128,128,0.1));
    color: var(--color-text-primary, #f4f4f5);
    border-radius: 7px;
    padding: 4px 8px;
    font-size: 11.5px;
    font-weight: 500;
    cursor: pointer;
    transition: opacity 0.15s, background 0.15s;
    white-space: nowrap;
  }
  .btn.primary {
    background: #3b82f6;
    border-color: #3b82f6;
    color: #ffffff;
  }
  .btn.primary:hover:not(:disabled) { opacity: 0.9; }
  .btn:hover:not(:disabled):not(.primary) {
    background: var(--color-background-tertiary, rgba(128,128,128,0.2));
  }
  .btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  .controls {
    display: flex;
    align-items: center;
    gap: 7px;
    flex-wrap: wrap;
  }
  .search {
    flex: 1;
    min-width: 115px;
    border: 1px solid var(--color-border-primary, rgba(128,128,128,0.22));
    background: var(--color-background-secondary, rgba(128,128,128,0.08));
    color: var(--color-text-primary, #f4f4f5);
    border-radius: 8px;
    padding: 5px 10px;
    font-size: 12px;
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
  .seg.full { width: 100%; }
  .seg.full .seg-btn { flex: 1; }
  .seg-btn {
    border: none;
    background: transparent;
    color: var(--color-text-secondary, #a1a1aa);
    font-size: 11.5px;
    font-weight: 500;
    padding: 4px 8px;
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.15s;
  }
  .seg-btn.active {
    background: var(--color-background-primary, #27272a);
    color: var(--color-text-primary, #f4f4f5);
    box-shadow: 0 1px 2px rgba(0,0,0,0.12);
  }
  .preset-bar {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    min-height: 24px;
  }
  .preset-label {
    font-size: 11px;
    color: var(--color-text-tertiary, #71717a);
  }
  .preset-chip {
    display: inline-flex;
    align-items: center;
    border-radius: 999px;
    border: 1px solid var(--color-border-primary, rgba(128,128,128,0.22));
    background: var(--color-background-secondary, rgba(128,128,128,0.1));
    overflow: hidden;
  }
  .preset-chip.active {
    border-color: rgba(59, 130, 246, 0.55);
    background: rgba(59, 130, 246, 0.14);
  }
  .preset-apply {
    border: none;
    background: transparent;
    color: var(--color-text-primary, #f4f4f5);
    font-size: 11px;
    padding: 2px 7px 2px 9px;
    cursor: pointer;
  }
  .preset-del {
    border: none;
    background: transparent;
    color: var(--color-text-tertiary, #71717a);
    font-size: 12px;
    padding: 1px 6px 2px 2px;
    cursor: pointer;
  }
  .preset-del:hover { color: #ef4444; }
  .preset-add {
    border: 1px dashed var(--color-border-primary, rgba(128,128,128,0.3));
    background: transparent;
    color: var(--color-text-secondary, #a1a1aa);
    border-radius: 999px;
    font-size: 11px;
    padding: 2px 8px;
    cursor: pointer;
  }
  .preset-add:hover {
    color: var(--color-text-primary, #f4f4f5);
    border-color: var(--color-text-secondary, #a1a1aa);
  }
  .preset-form {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .preset-input {
    width: 130px;
    border: 1px solid var(--color-ring-info, #3b82f6);
    background: var(--color-background-secondary, rgba(128,128,128,0.1));
    color: var(--color-text-primary, #f4f4f5);
    border-radius: 6px;
    padding: 2px 7px;
    font-size: 11.5px;
    outline: none;
  }
  .content {
    flex: 1;
    overflow-y: auto;
    padding: 12px 15px 48px;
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
  .card.is-off { opacity: 0.72; }
  .card.is-off:hover { opacity: 0.94; }
  .card.is-busy { opacity: 0.55; }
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
  .dot.off { background: var(--color-text-tertiary, #71717a); }
  .info { min-width: 0; flex: 1; }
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
  .badge.subtle { text-transform: none; }
  .sub {
    margin-top: 2px;
    font-size: 11.5px;
    color: var(--color-text-secondary, #a1a1aa);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .health {
    margin-top: 4px;
    font-size: 11px;
    font-weight: 500;
  }
  .health.ok { color: #22c55e; }
  .health.err { color: #ef4444; }
  .health.checking { color: #3b82f6; }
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
  .switch.checked { background: #22c55e; }
  .switch:disabled { cursor: wait; }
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
  .switch.checked .knob { transform: translateX(16px); }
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
  .detail-actions {
    display: flex;
    gap: 6px;
    margin-top: 6px;
    flex-wrap: wrap;
  }
  .mini-btn {
    border: 1px solid var(--color-border-primary, rgba(128,128,128,0.22));
    background: var(--color-background-primary, rgba(128,128,128,0.08));
    color: var(--color-text-primary, #f4f4f5);
    border-radius: 6px;
    padding: 3px 8px;
    font-size: 11px;
    cursor: pointer;
  }
  .mini-btn:hover:not(:disabled) { opacity: 0.85; }
  .mini-btn:disabled { opacity: 0.45; cursor: wait; }
  .mini-btn.primary {
    background: #3b82f6;
    border-color: #3b82f6;
    color: #fff;
  }
  .mini-btn.danger {
    color: #ef4444;
    border-color: rgba(239, 68, 68, 0.35);
  }
  .plugin-section {
    margin-top: 16px;
    border-top: 1px solid var(--color-border-primary, rgba(128,128,128,0.14));
    padding-top: 10px;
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
  .plugin-toggle:hover { color: var(--color-text-primary, #f4f4f5); }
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
    opacity: 0.82;
  }
  .managed-tag {
    font-size: 10.5px;
    color: var(--color-text-tertiary, #71717a);
    white-space: nowrap;
  }
  .vault-note {
    margin-top: 10px;
    font-size: 10.5px;
    color: var(--color-text-tertiary, #71717a);
    word-break: break-all;
  }
  .empty {
    text-align: center;
    padding: 36px 16px;
    font-size: 13px;
    color: var(--color-text-secondary, #a1a1aa);
  }
  .empty.small { padding: 12px; font-size: 12px; }
  .modal-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.52);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 14px;
    z-index: 50;
  }
  .modal {
    width: 100%;
    max-width: 390px;
    border-radius: 12px;
    border: 1px solid var(--color-border-primary, rgba(128,128,128,0.24));
    background: var(--color-background-primary, #1f1f23);
    box-shadow: 0 18px 40px rgba(0,0,0,0.38);
    overflow: hidden;
  }
  .modal-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 14px;
    border-bottom: 1px solid var(--color-border-primary, rgba(128,128,128,0.16));
  }
  .modal-head h2 { margin: 0; font-size: 14px; font-weight: 600; }
  .icon-close {
    border: none;
    background: transparent;
    color: var(--color-text-secondary, #a1a1aa);
    font-size: 18px;
    cursor: pointer;
    line-height: 1;
  }
  .modal-body {
    padding: 12px 14px 14px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 11.5px;
    color: var(--color-text-secondary, #a1a1aa);
  }
  .field input, .field textarea {
    border: 1px solid var(--color-border-primary, rgba(128,128,128,0.25));
    background: var(--color-background-secondary, rgba(128,128,128,0.1));
    color: var(--color-text-primary, #f4f4f5);
    border-radius: 7px;
    padding: 6px 9px;
    font-size: 12px;
    font-family: inherit;
    outline: none;
    resize: vertical;
  }
  .field input:focus, .field textarea:focus {
    border-color: #3b82f6;
  }
  .field input:disabled { opacity: 0.6; }
  .modal-foot {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 4px;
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
    z-index: 60;
  }
  .toast.error { background: #dc2626; color: #ffffff; }
  .toast.show { opacity: 1; transform: translate(-50%, 0); }
</style>
</head>
<body>
  <div class="shell">
    <div id="top-loader" class="top-loader active"></div>
    <header class="header">
      <div class="header-top">
        <div class="brand">
          <svg width="22" height="22" viewBox="0 0 64 64" fill="none" aria-hidden="true">
            <defs>
              <linearGradient id="mmBg" x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#1E1B4B"/>
                <stop offset="100%" stop-color="#0F172A"/>
              </linearGradient>
              <linearGradient id="mmInk" x1="10" y1="18" x2="54" y2="46" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#F8FAFC"/>
                <stop offset="55%" stop-color="#BAE6FD"/>
                <stop offset="100%" stop-color="#A5B4FC"/>
              </linearGradient>
            </defs>
            <rect x="2" y="2" width="60" height="60" rx="15" fill="url(#mmBg)" stroke="#818CF8" stroke-opacity="0.65" stroke-width="2"/>
            <path d="M7.5 40.5 C6.8 44.8, 10.6 46.2, 12.6 42.2 L17.6 21.5 C18.2 19.2, 19.4 19.4, 19.6 21.8 L20.4 33.8 C20.5 35.4, 21.5 35.5, 22.3 33.9 L27.6 22.2 C28.5 20.2, 29.8 20.6, 29.4 23.0 L26.5 41.2 C26.2 43.2, 27.6 44.2, 29.5 42.5" stroke="url(#mmInk)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M33.2 41.2 L38.2 21.5 C38.8 19.2, 40.0 19.4, 40.2 21.8 L41.0 33.8 C41.1 35.4, 42.1 35.5, 42.9 33.9 L48.2 22.2 C49.1 20.2, 50.4 20.6, 50.0 23.0 L47.1 40.6 C46.6 44.2, 50.6 45.6, 55.2 40.4" stroke="url(#mmInk)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
            <circle cx="52.5" cy="12.5" r="4" fill="#22C55E"/>
          </svg>
          <h1>MCP 开关</h1>
          <span id="count-pill" class="pill">0 / 0</span>
        </div>
        <div class="actions">
          <button id="add-btn" class="btn primary" title="新增 MCP 服务">+ 添加</button>
          <button id="all-on-btn" class="btn" title="开启全部">全开</button>
          <button id="all-off-btn" class="btn" title="关闭全部">全关</button>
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
      <div id="preset-bar" class="preset-bar"></div>
    </header>
    <main class="content">
      <div id="server-list" class="list">
        <div class="loader-wrap">
          <div class="loader-orb">
            <div class="loader-ring"></div>
            <svg class="loader-logo" viewBox="0 0 64 64" fill="none" aria-hidden="true">
              <defs>
                <linearGradient id="ldBg" x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stop-color="#1E1B4B"/>
                  <stop offset="100%" stop-color="#0F172A"/>
                </linearGradient>
                <linearGradient id="ldInk" x1="10" y1="18" x2="54" y2="46" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stop-color="#F8FAFC"/>
                  <stop offset="55%" stop-color="#BAE6FD"/>
                  <stop offset="100%" stop-color="#A5B4FC"/>
                </linearGradient>
              </defs>
              <rect x="2" y="2" width="60" height="60" rx="15" fill="url(#ldBg)" stroke="#818CF8" stroke-opacity="0.65" stroke-width="2"/>
              <path d="M7.5 40.5 C6.8 44.8, 10.6 46.2, 12.6 42.2 L17.6 21.5 C18.2 19.2, 19.4 19.4, 19.6 21.8 L20.4 33.8 C20.5 35.4, 21.5 35.5, 22.3 33.9 L27.6 22.2 C28.5 20.2, 29.8 20.6, 29.4 23.0 L26.5 41.2 C26.2 43.2, 27.6 44.2, 29.5 42.5" stroke="url(#ldInk)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M33.2 41.2 L38.2 21.5 C38.8 19.2, 40.0 19.4, 40.2 21.8 L41.0 33.8 C41.1 35.4, 42.1 35.5, 42.9 33.9 L48.2 22.2 C49.1 20.2, 50.4 20.6, 50.0 23.0 L47.1 40.6 C46.6 44.2, 50.6 45.6, 55.2 40.4" stroke="url(#ldInk)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
              <circle cx="52.5" cy="12.5" r="4" fill="#22C55E"/>
            </svg>
          </div>
          <div class="loader-text">正在加载本地 MCP 服务...</div>
          <div class="skeleton-list">
            <div class="skeleton-card"></div>
            <div class="skeleton-card"></div>
            <div class="skeleton-card"></div>
          </div>
        </div>
      </div>
      <section class="plugin-section">
        <button id="plugin-toggle" class="plugin-toggle">
          <span id="plugin-chevron" class="chevron">▶</span>
          <span>插件内置 MCP（<span id="plugin-count">0</span>）</span>
        </button>
        <div id="plugin-list" class="plugin-list" hidden></div>
        <div id="vault-note" class="vault-note"></div>
      </section>
    </main>
  </div>
  <div id="modal-root"></div>
  <div id="toast" class="toast"></div>
  <script type="module">${bundledJs}</script>
</body>
</html>`;

fs.writeFileSync(path.join(outDir, "app.html"), html, "utf8");
console.log("Built dist/app.html:", html.length, "bytes");
