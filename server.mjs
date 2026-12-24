import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VERSION = "1.1.0";
const APP_URI = "ui://mcp-manager/app.html";
const APP_HTML_PATH = path.join(__dirname, "dist", "app.html");

const CONFIG_DIR = path.join(os.homedir(), ".gemini", "config");
const MCP_CONFIG_PATH = path.join(CONFIG_DIR, "mcp_config.json");
const DISABLED_VAULT_PATH = path.join(CONFIG_DIR, "mcp_config.disabled.json");
const PLUGINS_DIR = path.join(CONFIG_DIR, "plugins");

function parseDataDir() {
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith("--data_dir=")) {
      const val = arg.slice("--data_dir=".length).trim();
      if (val) return val;
    }
  }
  return path.join(__dirname, "data");
}

const DATA_DIR = parseDataDir();
const LEGACY_VAULT_PATH = path.join(DATA_DIR, "disabled_servers.json");
const PROFILES_PATH = path.join(CONFIG_DIR, "mcp_manager.profiles.json");

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
    if (!raw.trim()) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJsonSafe(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const content = JSON.stringify(data, null, 2) + "\n";
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(tmpPath, content, "utf8");
    fs.renameSync(tmpPath, filePath);
  } catch {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    fs.writeFileSync(filePath, content, "utf8");
  }
}

function migrateLegacyVaultIfNeeded() {
  try {
    if (!fs.existsSync(LEGACY_VAULT_PATH)) return;
    const legacy = readJsonSafe(LEGACY_VAULT_PATH, null);
    const legacyMap = legacy?.disabledServers;
    if (!legacyMap || typeof legacyMap !== "object" || Object.keys(legacyMap).length === 0) {
      return;
    }
    const current = readJsonSafe(DISABLED_VAULT_PATH, { disabledServers: {} });
    if (!current.disabledServers || typeof current.disabledServers !== "object") {
      current.disabledServers = {};
    }
    let changed = false;
    for (const [k, v] of Object.entries(legacyMap)) {
      if (!current.disabledServers[k]) {
        current.disabledServers[k] = v;
        changed = true;
      }
    }
    if (changed) writeJsonSafe(DISABLED_VAULT_PATH, current);
  } catch {
    // non-fatal
  }
}

function ensureInitialBackup() {
  try {
    const backupPath = path.join(DATA_DIR, "mcp_config.initial.bak.json");
    if (fs.existsSync(MCP_CONFIG_PATH) && !fs.existsSync(backupPath)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.copyFileSync(MCP_CONFIG_PATH, backupPath);
    }
  } catch {
    // non-fatal
  }
}

function summarizeConfig(name, cfg, enabled) {
  const isHttp = Boolean(cfg?.url || cfg?.serverUrl);
  const transport = isHttp ? "http" : "stdio";
  const target = isHttp
    ? String(cfg.url || cfg.serverUrl)
    : String(cfg?.command || "");
  const args = Array.isArray(cfg?.args) ? cfg.args.map(String) : [];
  const envKeys =
    cfg?.env && typeof cfg.env === "object" ? Object.keys(cfg.env) : [];

  let subtitle = target;
  if (!isHttp && target) {
    const base = path.basename(target);
    const argHint = args.find(
      (a) =>
        !a.startsWith("-") &&
        a.length > 0 &&
        !a.includes('"') &&
        !a.includes("[")
    );
    if (argHint) {
      const nmMatch = argHint
        .replace(/\\/g, "/")
        .match(/node_modules\/((?:@[^/]+\/)?[^/]+)/);
      if (nmMatch) {
        const extraFlag = args.find((a) => a.startsWith("--"));
        subtitle = extraFlag ? `${nmMatch[1]} · ${extraFlag}` : nmMatch[1];
      } else {
        const hintBase =
          argHint.includes("\\") || argHint.includes("/")
            ? path.basename(argHint)
            : argHint;
        subtitle = `${base} · ${hintBase}`;
      }
    } else {
      subtitle = base;
    }
  }

  let pathExists = true;
  if (!isHttp && target && (target.includes("\\") || target.includes("/"))) {
    pathExists = fs.existsSync(target);
  }

  return {
    name,
    enabled,
    transport,
    subtitle: subtitle || "(未设置启动命令)",
    target,
    args,
    envKeys,
    pathExists,
  };
}

function listPluginServers() {
  const list = [];
  if (!fs.existsSync(PLUGINS_DIR)) return list;
  let entries = [];
  try {
    entries = fs.readdirSync(PLUGINS_DIR, { withFileTypes: true });
  } catch {
    return list;
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const pluginMcpPath = path.join(PLUGINS_DIR, entry.name, "mcp_config.json");
    if (!fs.existsSync(pluginMcpPath)) continue;
    const cfg = readJsonSafe(pluginMcpPath, null);
    const servers = cfg?.mcpServers;
    if (!servers || typeof servers !== "object") continue;
    for (const [srvName, srvCfg] of Object.entries(servers)) {
      const summary = summarizeConfig(`${entry.name}_${srvName}`, srvCfg, true);
      list.push({
        ...summary,
        plugin: entry.name,
        shortName: srvName,
      });
    }
  }
  list.sort((a, b) => a.name.localeCompare(b.name));
  return list;
}

function loadProfiles() {
  const raw = readJsonSafe(PROFILES_PATH, { profiles: [] });
  if (!Array.isArray(raw?.profiles)) return [];
  return raw.profiles
    .filter((p) => p && typeof p.name === "string" && Array.isArray(p.enabled))
    .map((p) => ({
      name: p.name.trim(),
      enabled: p.enabled.map(String),
    }));
}

function saveProfiles(profiles) {
  writeJsonSafe(PROFILES_PATH, { profiles });
}

function getAllRawServerMaps() {
  migrateLegacyVaultIfNeeded();
  const config = readJsonSafe(MCP_CONFIG_PATH, { mcpServers: {} });
  if (!config.mcpServers || typeof config.mcpServers !== "object") {
    config.mcpServers = {};
  }
  const vault = readJsonSafe(DISABLED_VAULT_PATH, { disabledServers: {} });
  if (!vault.disabledServers || typeof vault.disabledServers !== "object") {
    vault.disabledServers = {};
  }
  return { config, vault };
}

function loadState() {
  const { config, vault } = getAllRawServerMaps();
  const servers = [];
  const seen = new Set();

  for (const [name, cfg] of Object.entries(config.mcpServers)) {
    seen.add(name);
    const isMarkedDisabled = Boolean(cfg?.disabled);
    servers.push(summarizeConfig(name, cfg, !isMarkedDisabled));
  }
  for (const [name, cfg] of Object.entries(vault.disabledServers)) {
    if (seen.has(name)) continue;
    seen.add(name);
    servers.push(summarizeConfig(name, cfg, false));
  }

  servers.sort((a, b) =>
    a.name.localeCompare(b.name, "en", { sensitivity: "base" })
  );

  const enabledCount = servers.filter((s) => s.enabled).length;
  const pluginServers = listPluginServers();
  const profiles = loadProfiles();

  return {
    version: VERSION,
    configPath: MCP_CONFIG_PATH,
    vaultPath: DISABLED_VAULT_PATH,
    servers,
    pluginServers,
    profiles,
    counts: {
      total: servers.length,
      enabled: enabledCount,
      disabled: servers.length - enabledCount,
      plugins: pluginServers.length,
    },
    canAutoRefresh: Boolean(
      process.env.ANTIGRAVITY_LS_ADDRESS && process.env.ANTIGRAVITY_CSRF_TOKEN
    ),
  };
}

async function triggerAntigravityRefresh() {
  const addr = process.env.ANTIGRAVITY_LS_ADDRESS;
  const token = process.env.ANTIGRAVITY_CSRF_TOKEN;
  if (!addr || !token) {
    return { refreshed: false, reason: "no_ls_env" };
  }
  const url = `http://${addr}/exa.language_server_pb.LanguageServerService/RefreshMcpServers`;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-codeium-csrf-token": token,
      },
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(4000),
    });
    return { refreshed: res.ok, status: res.status };
  } catch (err) {
    return { refreshed: false, reason: err?.message || "request_failed" };
  }
}

function setServerEnabled(name, enabled) {
  ensureInitialBackup();
  const { config, vault } = getAllRawServerMaps();

  if (enabled) {
    if (vault.disabledServers[name]) {
      const restored = { ...vault.disabledServers[name] };
      delete restored.disabled;
      config.mcpServers[name] = restored;
      delete vault.disabledServers[name];
    } else if (config.mcpServers[name]) {
      delete config.mcpServers[name].disabled;
    } else {
      throw new Error(`未找到服务 "${name}"`);
    }
  } else {
    if (config.mcpServers[name]) {
      const saved = { ...config.mcpServers[name] };
      delete saved.disabled;
      vault.disabledServers[name] = saved;
      delete config.mcpServers[name];
    } else if (!vault.disabledServers[name]) {
      throw new Error(`未找到服务 "${name}"`);
    }
  }

  writeJsonSafe(MCP_CONFIG_PATH, config);
  writeJsonSafe(DISABLED_VAULT_PATH, vault);
}

function upsertServer({ name, transport, target, args, env, enabled }) {
  const cleanName = name.trim();
  if (!cleanName) throw new Error("服务名称不能为空");
  if (!target.trim()) throw new Error(transport === "http" ? "URL 不能为空" : "启动命令不能为空");

  ensureInitialBackup();
  const { config, vault } = getAllRawServerMaps();
  const existing = config.mcpServers[cleanName] || vault.disabledServers[cleanName] || {};

  let entry;
  if (transport === "http") {
    entry = { url: target.trim() };
  } else {
    entry = {
      command: target.trim(),
      args: Array.isArray(args) ? args : [],
    };
    const mergedEnv = { ...(existing.env || {}) };
    if (env && typeof env === "object") {
      for (const [k, v] of Object.entries(env)) {
        const key = k.trim();
        if (!key) continue;
        if (v === "") {
          delete mergedEnv[key];
        } else {
          mergedEnv[key] = String(v);
        }
      }
    }
    if (Object.keys(mergedEnv).length > 0) {
      entry.env = mergedEnv;
    }
  }

  const shouldEnable =
    typeof enabled === "boolean"
      ? enabled
      : Boolean(config.mcpServers[cleanName] || !vault.disabledServers[cleanName]);

  delete config.mcpServers[cleanName];
  delete vault.disabledServers[cleanName];

  if (shouldEnable) {
    config.mcpServers[cleanName] = entry;
  } else {
    vault.disabledServers[cleanName] = entry;
  }

  writeJsonSafe(MCP_CONFIG_PATH, config);
  writeJsonSafe(DISABLED_VAULT_PATH, vault);
}

function deleteServer(name) {
  ensureInitialBackup();
  const { config, vault } = getAllRawServerMaps();
  const existed = Boolean(config.mcpServers[name] || vault.disabledServers[name]);
  if (!existed) throw new Error(`未找到服务 "${name}"`);
  delete config.mcpServers[name];
  delete vault.disabledServers[name];
  writeJsonSafe(MCP_CONFIG_PATH, config);
  writeJsonSafe(DISABLED_VAULT_PATH, vault);
}

async function probeServerHealth(name) {
  const { config, vault } = getAllRawServerMaps();
  const cfg = config.mcpServers[name] || vault.disabledServers[name];
  if (!cfg) {
    return { name, ok: false, error: "未找到配置" };
  }

  const startedAt = Date.now();
  const isHttp = Boolean(cfg.url || cfg.serverUrl);

  if (isHttp) {
    const url = String(cfg.url || cfg.serverUrl);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {
            protocolVersion: "2024-11-05",
            capabilities: {},
            clientInfo: { name: "mcp-manager-probe", version: VERSION },
          },
        }),
        signal: AbortSignal.timeout(5000),
      });
      const latencyMs = Date.now() - startedAt;
      if (res.ok) {
        return { name, ok: true, latencyMs, summary: `HTTP ${res.status} · ${latencyMs}ms` };
      }
      return { name, ok: false, latencyMs, error: `HTTP ${res.status}` };
    } catch (err) {
      return { name, ok: false, error: err?.message || "连接失败" };
    }
  }

  const command = String(cfg.command || "");
  const args = Array.isArray(cfg.args) ? cfg.args.map(String) : [];
  if (!command) return { name, ok: false, error: "缺少启动命令" };
  if ((command.includes("\\") || command.includes("/")) && !fs.existsSync(command)) {
    return { name, ok: false, error: "可执行文件不存在" };
  }

  return await new Promise((resolve) => {
    let settled = false;
    let stdoutBuf = "";
    let stderrBuf = "";
    let initDone = false;

    const child = spawn(command, args, {
      env: { ...process.env, ...(cfg.env || {}) },
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        child.kill();
      } catch {
        // ignore
      }
      resolve(result);
    };

    const timer = setTimeout(() => {
      const errSnippet = stderrBuf.trim().split(/\r?\n/).slice(-1)[0];
      finish({
        name,
        ok: false,
        error: errSnippet ? `超时: ${errSnippet.slice(0, 80)}` : "启动超时（6s 未响应 MCP 握手）",
      });
    }, 6000);

    child.on("error", (err) => {
      finish({ name, ok: false, error: err?.message || "进程启动失败" });
    });

    child.on("exit", (code) => {
      if (!settled) {
        const errSnippet = stderrBuf.trim().split(/\r?\n/).slice(-1)[0];
        finish({
          name,
          ok: false,
          error: errSnippet
            ? `退出(${code}): ${errSnippet.slice(0, 80)}`
            : `进程提前退出 (code ${code})`,
        });
      }
    });

    child.stderr.on("data", (chunk) => {
      if (stderrBuf.length < 2048) stderrBuf += chunk.toString("utf8");
    });

    child.stdout.on("data", (chunk) => {
      stdoutBuf += chunk.toString("utf8");
      const lines = stdoutBuf.split(/\r?\n/);
      stdoutBuf = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("{")) continue;
        let msg;
        try {
          msg = JSON.parse(trimmed);
        } catch {
          continue;
        }
        if (msg.id === 1 && msg.result && !initDone) {
          initDone = true;
          try {
            child.stdin.write(
              JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) +
                "\n" +
                JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }) +
                "\n"
            );
          } catch {
            const latencyMs = Date.now() - startedAt;
            finish({ name, ok: true, latencyMs, summary: `握手正常 · ${latencyMs}ms` });
          }
        } else if (msg.id === 2) {
          const latencyMs = Date.now() - startedAt;
          const toolCount = Array.isArray(msg.result?.tools)
            ? msg.result.tools.length
            : null;
          finish({
            name,
            ok: true,
            latencyMs,
            toolCount,
            summary:
              toolCount !== null
                ? `正常 · ${toolCount} 个工具 · ${latencyMs}ms`
                : `握手正常 · ${latencyMs}ms`,
          });
        }
      }
    });

    try {
      child.stdin.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {
            protocolVersion: "2024-11-05",
            capabilities: {},
            clientInfo: { name: "mcp-manager-probe", version: VERSION },
          },
        }) + "\n"
      );
    } catch (err) {
      finish({ name, ok: false, error: err?.message || "写入 stdin 失败" });
    }
  });
}

function getAppHtml() {
  if (fs.existsSync(APP_HTML_PATH)) {
    return fs.readFileSync(APP_HTML_PATH, "utf8");
  }
  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8"><title>MCP 开关</title>
<style>body{font-family:system-ui,sans-serif;padding:24px;line-height:1.6;color:#e4e4e7;background:#18181b}code{background:#27272a;padding:2px 6px;border-radius:4px}</style>
</head><body>
<h3>前端页面尚未构建（缺少 dist/app.html）</h3>
<p>请在插件目录下运行 <code>npm run build</code>，然后重新打开侧边栏面板。</p>
<p>插件目录：<code>${__dirname}</code></p>
</body></html>`;
}

const server = new McpServer({
  name: "mcp-manager",
  version: VERSION,
});

server.registerResource(
  "mcp-manager-app",
  APP_URI,
  {
    mimeType: "text/html;profile=mcp-app",
    _meta: {
      ui: { prefersBorder: false },
    },
  },
  async () => ({
    contents: [
      {
        uri: APP_URI,
        mimeType: "text/html;profile=mcp-app",
        text: getAppHtml(),
      },
    ],
  })
);

server.registerTool(
  "open_mcp_manager",
  {
    title: "MCP 开关",
    description:
      "Open the MCP server toggle panel in the side pane to enable, disable, test, or switch presets for local MCP servers.",
    inputSchema: {},
    _meta: {
      ui: { resourceUri: APP_URI },
      "com.google.antigravity/ui": {
        entrypoints: [
          { type: "aux_pane", title: "MCP 开关" },
          { type: "global", title: "MCP 开关" },
        ],
      },
    },
  },
  async () => {
    const state = loadState();
    return {
      content: [
        {
          type: "text",
          text: `Opened MCP Manager v${VERSION} (${state.counts.enabled}/${state.counts.total} global MCP servers enabled, ${state.profiles.length} presets).`,
        },
      ],
      structuredContent: state,
    };
  }
);

server.registerTool(
  "app_list_servers",
  {
    title: "List MCP servers",
    description: "App-only tool to refresh the list of local MCP servers and presets.",
    inputSchema: {},
    _meta: { ui: { visibility: ["app"] } },
  },
  async () => {
    const state = loadState();
    return {
      content: [{ type: "text", text: `Listed ${state.counts.total} servers.` }],
      structuredContent: state,
    };
  }
);

server.registerTool(
  "app_toggle_server",
  {
    title: "Toggle MCP server",
    description: "App-only tool to enable or disable a single global MCP server.",
    inputSchema: {
      name: z.string(),
      enabled: z.boolean(),
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  async ({ name, enabled }) => {
    try {
      setServerEnabled(name, enabled);
      const refreshResult = await triggerAntigravityRefresh();
      const state = loadState();
      return {
        content: [{ type: "text", text: `${enabled ? "Enabled" : "Disabled"} ${name}` }],
        structuredContent: {
          ...state,
          action: {
            type: "toggle",
            name,
            enabled,
            refreshed: refreshResult.refreshed,
          },
        },
      };
    } catch (err) {
      const msg = err?.message || String(err);
      return {
        isError: true,
        content: [{ type: "text", text: msg }],
        structuredContent: { error: msg, ...loadState() },
      };
    }
  }
);

server.registerTool(
  "app_batch_toggle",
  {
    title: "Batch toggle MCP servers",
    description: "App-only tool to enable or disable multiple global MCP servers at once.",
    inputSchema: {
      enabled: z.boolean(),
      names: z.array(z.string()).optional(),
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  async ({ enabled, names }) => {
    try {
      const current = loadState();
      const targets =
        Array.isArray(names) && names.length > 0
          ? names
          : current.servers.map((s) => s.name);

      for (const name of targets) {
        setServerEnabled(name, enabled);
      }
      const refreshResult = await triggerAntigravityRefresh();
      const state = loadState();
      return {
        content: [
          { type: "text", text: `${enabled ? "Enabled" : "Disabled"} ${targets.length} MCP servers.` },
        ],
        structuredContent: {
          ...state,
          action: {
            type: "batch",
            enabled,
            count: targets.length,
            refreshed: refreshResult.refreshed,
          },
        },
      };
    } catch (err) {
      const msg = err?.message || String(err);
      return {
        isError: true,
        content: [{ type: "text", text: msg }],
        structuredContent: { error: msg, ...loadState() },
      };
    }
  }
);

server.registerTool(
  "app_upsert_server",
  {
    title: "Add or update MCP server",
    description: "App-only tool to add or edit a global MCP server configuration.",
    inputSchema: {
      name: z.string(),
      transport: z.enum(["stdio", "http"]),
      target: z.string(),
      args: z.array(z.string()).optional(),
      env: z.record(z.string(), z.string()).optional(),
      enabled: z.boolean().optional(),
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  async (params) => {
    try {
      upsertServer(params);
      const refreshResult = await triggerAntigravityRefresh();
      const state = loadState();
      return {
        content: [{ type: "text", text: `Saved ${params.name}` }],
        structuredContent: {
          ...state,
          action: {
            type: "save",
            name: params.name.trim(),
            refreshed: refreshResult.refreshed,
          },
        },
      };
    } catch (err) {
      const msg = err?.message || String(err);
      return {
        isError: true,
        content: [{ type: "text", text: msg }],
        structuredContent: { error: msg, ...loadState() },
      };
    }
  }
);

server.registerTool(
  "app_delete_server",
  {
    title: "Delete MCP server",
    description: "App-only tool to remove a global MCP server configuration.",
    inputSchema: {
      name: z.string(),
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  async ({ name }) => {
    try {
      deleteServer(name);
      const refreshResult = await triggerAntigravityRefresh();
      const state = loadState();
      return {
        content: [{ type: "text", text: `Deleted ${name}` }],
        structuredContent: {
          ...state,
          action: {
            type: "delete",
            name,
            refreshed: refreshResult.refreshed,
          },
        },
      };
    } catch (err) {
      const msg = err?.message || String(err);
      return {
        isError: true,
        content: [{ type: "text", text: msg }],
        structuredContent: { error: msg, ...loadState() },
      };
    }
  }
);

server.registerTool(
  "app_probe_server",
  {
    title: "Probe MCP server health",
    description: "App-only tool to test MCP handshake and count tools for a server.",
    inputSchema: {
      name: z.string(),
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  async ({ name }) => {
    const health = await probeServerHealth(name);
    return {
      content: [{ type: "text", text: health.ok ? health.summary : health.error }],
      structuredContent: { health },
    };
  }
);

server.registerTool(
  "app_save_profile",
  {
    title: "Save MCP preset profile",
    description: "App-only tool to save the currently enabled MCP servers as a named preset.",
    inputSchema: {
      name: z.string(),
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  async ({ name }) => {
    try {
      const clean = name.trim();
      if (!clean) throw new Error("预设名称不能为空");
      const current = loadState();
      const enabledNames = current.servers.filter((s) => s.enabled).map((s) => s.name);
      const profiles = loadProfiles().filter((p) => p.name !== clean);
      profiles.push({ name: clean, enabled: enabledNames });
      saveProfiles(profiles);
      const state = loadState();
      return {
        content: [{ type: "text", text: `Saved preset "${clean}"` }],
        structuredContent: {
          ...state,
          action: { type: "profile_save", name: clean, count: enabledNames.length },
        },
      };
    } catch (err) {
      const msg = err?.message || String(err);
      return {
        isError: true,
        content: [{ type: "text", text: msg }],
        structuredContent: { error: msg, ...loadState() },
      };
    }
  }
);

server.registerTool(
  "app_apply_profile",
  {
    title: "Apply MCP preset profile",
    description: "App-only tool to apply a saved preset, enabling its servers and disabling others.",
    inputSchema: {
      name: z.string(),
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  async ({ name }) => {
    try {
      const profiles = loadProfiles();
      const preset = profiles.find((p) => p.name === name);
      if (!preset) throw new Error(`未找到预设 "${name}"`);
      const targetSet = new Set(preset.enabled);
      const current = loadState();
      for (const s of current.servers) {
        const shouldBeOn = targetSet.has(s.name);
        if (s.enabled !== shouldBeOn) {
          setServerEnabled(s.name, shouldBeOn);
        }
      }
      const refreshResult = await triggerAntigravityRefresh();
      const state = loadState();
      return {
        content: [{ type: "text", text: `Applied preset "${name}"` }],
        structuredContent: {
          ...state,
          action: {
            type: "profile_apply",
            name,
            refreshed: refreshResult.refreshed,
          },
        },
      };
    } catch (err) {
      const msg = err?.message || String(err);
      return {
        isError: true,
        content: [{ type: "text", text: msg }],
        structuredContent: { error: msg, ...loadState() },
      };
    }
  }
);

server.registerTool(
  "app_delete_profile",
  {
    title: "Delete MCP preset profile",
    description: "App-only tool to delete a saved preset.",
    inputSchema: {
      name: z.string(),
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  async ({ name }) => {
    const profiles = loadProfiles().filter((p) => p.name !== name);
    saveProfiles(profiles);
    const state = loadState();
    return {
      content: [{ type: "text", text: `Deleted preset "${name}"` }],
      structuredContent: {
        ...state,
        action: { type: "profile_delete", name },
      },
    };
  }
);

server.registerTool(
  "app_refresh_all",
  {
    title: "Refresh MCP servers",
    description: "App-only tool to trigger Antigravity MCP refresh and reload config.",
    inputSchema: {},
    _meta: { ui: { visibility: ["app"] } },
  },
  async () => {
    const refreshResult = await triggerAntigravityRefresh();
    const state = loadState();
    return {
      content: [{ type: "text", text: "Refreshed MCP servers." }],
      structuredContent: {
        ...state,
        action: {
          type: "refresh",
          refreshed: refreshResult.refreshed,
        },
      },
    };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
