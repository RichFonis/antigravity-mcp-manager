import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "MCP 开关", version: "1.0.0" }, {});

const state = {
  servers: [],
  pluginServers: [],
  counts: { total: 0, enabled: 0, disabled: 0, plugins: 0 },
  configPath: "",
  search: "",
  filter: "all", // all | enabled | disabled
  expanded: new Set(),
  pending: new Set(),
  busyAll: false,
  showPlugins: false,
  loaded: false,
};

let toastTimer = null;

const el = {
  countPill: document.getElementById("count-pill"),
  refreshBtn: document.getElementById("refresh-btn"),
  allOnBtn: document.getElementById("all-on-btn"),
  allOffBtn: document.getElementById("all-off-btn"),
  searchInput: document.getElementById("search-input"),
  filterBtns: Array.from(document.querySelectorAll(".seg-btn")),
  list: document.getElementById("server-list"),
  pluginToggle: document.getElementById("plugin-toggle"),
  pluginCount: document.getElementById("plugin-count"),
  pluginList: document.getElementById("plugin-list"),
  pluginChevron: document.getElementById("plugin-chevron"),
  toast: document.getElementById("toast"),
};

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function showToast(text, isError = false) {
  if (!el.toast) return;
  el.toast.textContent = text;
  el.toast.classList.toggle("error", isError);
  el.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.classList.remove("show");
  }, 2600);
}

function applyStructuredContent(sc) {
  if (!sc) return;
  if (Array.isArray(sc.servers)) state.servers = sc.servers;
  if (Array.isArray(sc.pluginServers)) state.pluginServers = sc.pluginServers;
  if (sc.counts) state.counts = sc.counts;
  if (sc.configPath) state.configPath = sc.configPath;
  state.loaded = true;

  if (sc.error) {
    showToast(`操作失败：${sc.error}`, true);
  } else if (sc.action) {
    const syncNote = sc.action.refreshed
      ? "已自动同步"
      : "已保存（点 MCP 刷新即可生效）";
    if (sc.action.type === "toggle") {
      showToast(
        `${sc.action.enabled ? "已开启" : "已关闭"} ${sc.action.name} · ${syncNote}`
      );
    } else if (sc.action.type === "batch") {
      showToast(
        `${sc.action.enabled ? "已全部开启" : "已全部关闭"}（${sc.action.count} 项）· ${syncNote}`
      );
    } else if (sc.action.type === "refresh") {
      showToast(sc.action.refreshed ? "已同步刷新 MCP 状态" : "已重新读取本地配置");
    }
  }
  render();
}

function getFilteredServers() {
  const q = state.search.trim().toLowerCase();
  return state.servers.filter((s) => {
    if (state.filter === "enabled" && !s.enabled) return false;
    if (state.filter === "disabled" && s.enabled) return false;
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.subtitle.toLowerCase().includes(q) ||
      s.target.toLowerCase().includes(q)
    );
  });
}

function render() {
  el.countPill.textContent = `${state.counts.enabled} / ${state.counts.total} 已开启`;
  el.allOnBtn.disabled = state.busyAll || state.counts.disabled === 0;
  el.allOffBtn.disabled = state.busyAll || state.counts.enabled === 0;
  el.refreshBtn.disabled = state.busyAll;

  el.filterBtns.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.filter === state.filter);
  });

  if (!state.loaded) {
    el.list.innerHTML = `<div class="empty">正在读取本地 MCP 配置...</div>`;
    return;
  }

  const items = getFilteredServers();
  if (items.length === 0) {
    el.list.innerHTML = `<div class="empty">${
      state.servers.length === 0
        ? "mcp_config.json 中暂无配置任何全局 MCP 服务"
        : "没有匹配的服务"
    }</div>`;
  } else {
    el.list.innerHTML = items
      .map((s) => {
        const isPending = state.pending.has(s.name) || state.busyAll;
        const isExpanded = state.expanded.has(s.name);
        const warnBadge = !s.pathExists
          ? `<span class="badge warn" title="本地可执行文件路径不存在">路径缺失</span>`
          : "";
        const argsStr = s.args.length ? s.args.join(" ") : "（无参数）";
        const envStr = s.envKeys.length ? s.envKeys.join(", ") : "（无环境变量）";

        return `
          <div class="card ${s.enabled ? "is-on" : "is-off"} ${isPending ? "is-busy" : ""}">
            <div class="card-row">
              <button class="card-main" data-expand="${escapeHtml(s.name)}" title="点击展开配置详情">
                <span class="dot ${s.enabled ? "on" : "off"}"></span>
                <div class="info">
                  <div class="title-line">
                    <span class="name">${escapeHtml(s.name)}</span>
                    <span class="badge">${escapeHtml(s.transport)}</span>
                    ${warnBadge}
                  </div>
                  <div class="sub" title="${escapeHtml(s.target)}">${escapeHtml(s.subtitle)}</div>
                </div>
              </button>
              <button
                class="switch ${s.enabled ? "checked" : ""}"
                role="switch"
                aria-checked="${s.enabled ? "true" : "false"}"
                aria-label="切换 ${escapeHtml(s.name)}"
                data-toggle="${escapeHtml(s.name)}"
                data-next="${s.enabled ? "false" : "true"}"
                ${isPending ? "disabled" : ""}
              >
                <span class="knob"></span>
              </button>
            </div>
            ${
              isExpanded
                ? `
              <div class="details">
                <div class="detail-row">
                  <span class="detail-key">${s.transport === "http" ? "URL" : "命令"}</span>
                  <code class="detail-val">${escapeHtml(s.target || "—")}</code>
                </div>
                ${
                  s.transport === "stdio"
                    ? `
                  <div class="detail-row">
                    <span class="detail-key">参数</span>
                    <code class="detail-val">${escapeHtml(argsStr)}</code>
                  </div>
                  <div class="detail-row">
                    <span class="detail-key">环境</span>
                    <code class="detail-val">${escapeHtml(envStr)}</code>
                  </div>
                `
                    : ""
                }
              </div>
            `
                : ""
            }
          </div>
        `;
      })
      .join("");
  }

  // Bind card events
  el.list.querySelectorAll("[data-toggle]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const name = btn.getAttribute("data-toggle");
      const next = btn.getAttribute("data-next") === "true";
      await toggleOne(name, next);
    });
  });

  el.list.querySelectorAll("[data-expand]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const name = btn.getAttribute("data-expand");
      if (state.expanded.has(name)) state.expanded.delete(name);
      else state.expanded.add(name);
      render();
    });
  });

  // Plugin MCPs section
  el.pluginCount.textContent = String(state.pluginServers.length);
  el.pluginChevron.style.transform = state.showPlugins ? "rotate(90deg)" : "";
  if (state.showPlugins) {
    el.pluginList.hidden = false;
    el.pluginList.innerHTML = state.pluginServers.length
      ? state.pluginServers
          .map(
            (p) => `
          <div class="plugin-row">
            <div class="info">
              <div class="title-line">
                <span class="name">${escapeHtml(p.name)}</span>
                <span class="badge subtle">插件</span>
              </div>
              <div class="sub">${escapeHtml(p.subtitle)}</div>
            </div>
            <span class="managed-tag">插件管理中控制</span>
          </div>
        `
          )
          .join("")
      : `<div class="empty small">暂无插件内置 MCP</div>`;
  } else {
    el.pluginList.hidden = true;
  }
}

async function toggleOne(name, enabled) {
  if (!name || state.pending.has(name)) return;
  state.pending.add(name);
  // Optimistic UI update for crisp feel
  const target = state.servers.find((s) => s.name === name);
  const prev = target ? target.enabled : !enabled;
  if (target) target.enabled = enabled;
  render();
  try {
    const res = await app.callServerTool({
      name: "app_toggle_server",
      arguments: { name, enabled },
    });
    state.pending.delete(name);
    applyStructuredContent(res?.structuredContent);
  } catch (err) {
    state.pending.delete(name);
    if (target) target.enabled = prev;
    render();
    showToast(`切换失败：${err?.message || err}`, true);
  }
}

async function batchToggle(enabled) {
  if (state.busyAll) return;
  state.busyAll = true;
  render();
  try {
    const res = await app.callServerTool({
      name: "app_batch_toggle",
      arguments: { enabled },
    });
    state.busyAll = false;
    applyStructuredContent(res?.structuredContent);
  } catch (err) {
    state.busyAll = false;
    render();
    showToast(`批量操作失败：${err?.message || err}`, true);
  }
}

async function refreshAll() {
  if (state.busyAll) return;
  state.busyAll = true;
  render();
  try {
    const res = await app.callServerTool({
      name: "app_refresh_all",
      arguments: {},
    });
    state.busyAll = false;
    applyStructuredContent(res?.structuredContent);
  } catch (err) {
    state.busyAll = false;
    render();
    showToast(`刷新失败：${err?.message || err}`, true);
  }
}

el.searchInput.addEventListener("input", (e) => {
  state.search = e.target.value;
  render();
});

el.filterBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    state.filter = btn.dataset.filter || "all";
    render();
  });
});

el.refreshBtn.addEventListener("click", refreshAll);
el.allOnBtn.addEventListener("click", () => batchToggle(true));
el.allOffBtn.addEventListener("click", () => batchToggle(false));
el.pluginToggle.addEventListener("click", () => {
  state.showPlugins = !state.showPlugins;
  render();
});

app.ontoolresult = (result) => {
  applyStructuredContent(result?.structuredContent);
};

app.onhostcontextchanged = (ctx) => {
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

await app.connect();
const ctx = app.getHostContext();
if (ctx?.theme) applyDocumentTheme(ctx.theme);
if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);

if (!state.loaded) {
  try {
    const res = await app.callServerTool({
      name: "app_list_servers",
      arguments: {},
    });
    applyStructuredContent(res?.structuredContent);
  } catch {
    render();
  }
} else {
  render();
}
