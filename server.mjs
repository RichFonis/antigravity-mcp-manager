import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_URI = "ui://mcp-manager/app.html";
const APP_HTML_PATH = path.join(__dirname, "dist", "app.html");

const CONFIG_DIR = path.join(os.homedir(), ".gemini", "config");
const MCP_CONFIG_PATH = path.join(CONFIG_DIR, "mcp_config.json");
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
const DISABLED_VAULT_PATH = path.join(DATA_DIR, "disabled_servers.json");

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
      (a) => !a.startsWith("-") && a.length > 0 && !a.includes('"') && !a.includes("[")
    );
    if (argHint) {
      const nmMatch = argHint.replace(/\\/g, "/").match(/node_modules\/((?:@[^/]+\/)?[^/]+)/);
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

function loadState() {
  const config = readJsonSafe(MCP_CONFIG_PATH, { mcpServers: {} });
  const activeMap =
    config?.mcpServers && typeof config.mcpServers === "object"
      ? config.mcpServers
      : {};
  const vault = readJsonSafe(DISABLED_VAULT_PATH, { disabledServers: {} });
  const disabledMap =
    vault?.disabledServers && typeof vault.disabledServers === "object"
      ? vault.disabledServers
      : {};

  const servers = [];
  const seen = new Set();

  for (const [name, cfg] of Object.entries(activeMap)) {
    seen.add(name);
    const isMarkedDisabled = Boolean(cfg?.disabled);
    servers.push(summarizeConfig(name, cfg, !isMarkedDisabled));
  }
  for (const [name, cfg] of Object.entries(disabledMap)) {
    if (seen.has(name)) continue;
    seen.add(name);
    servers.push(summarizeConfig(name, cfg, false));
  }

  servers.sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));

  const enabledCount = servers.filter((s) => s.enabled).length;
  const pluginServers = listPluginServers();

  return {
    configPath: MCP_CONFIG_PATH,
    servers,
    pluginServers,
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
  const config = readJsonSafe(MCP_CONFIG_PATH, { mcpServers: {} });
  if (!config.mcpServers || typeof config.mcpServers !== "object") {
    config.mcpServers = {};
  }
  const vault = readJsonSafe(DISABLED_VAULT_PATH, { disabledServers: {} });
  if (!vault.disabledServers || typeof vault.disabledServers !== "object") {
    vault.disabledServers = {};
  }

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

const server = new McpServer({
  name: "mcp-manager",
  version: "1.0.0",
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
        text: fs.readFileSync(APP_HTML_PATH, "utf8"),
      },
    ],
  })
);

server.registerTool(
  "open_mcp_manager",
  {
    title: "MCP 开关",
    description: "Open the MCP server toggle panel in the side pane to enable or disable local MCP servers.",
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
          text: `Opened MCP Manager (${state.counts.enabled}/${state.counts.total} global MCP servers enabled, ${state.counts.plugins} plugin MCP servers).`,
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
    description: "App-only tool to refresh the list of local MCP servers.",
    inputSchema: {},
    _meta: {
      ui: { visibility: ["app"] },
    },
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
    _meta: {
      ui: { visibility: ["app"] },
    },
  },
  async ({ name, enabled }) => {
    try {
      setServerEnabled(name, enabled);
      const refreshResult = await triggerAntigravityRefresh();
      const state = loadState();
      return {
        content: [
          {
            type: "text",
            text: `${enabled ? "Enabled" : "Disabled"} ${name}`,
          },
        ],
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
    _meta: {
      ui: { visibility: ["app"] },
    },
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
          {
            type: "text",
            text: `${enabled ? "Enabled" : "Disabled"} ${targets.length} MCP servers.`,
          },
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
  "app_refresh_all",
  {
    title: "Refresh MCP servers",
    description: "App-only tool to trigger Antigravity MCP refresh and reload config.",
    inputSchema: {},
    _meta: {
      ui: { visibility: ["app"] },
    },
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
