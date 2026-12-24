import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "MCP 开关", version: "1.1.0" }, {});

const state = {
  servers: [],
  pluginServers: [],
  profiles: [],
  counts: { total: 0, enabled: 0, disabled: 0, plugins: 0 },
  configPath: "",
  vaultPath: "",
  search: "",
  filter: "all", // all | enabled | disabled
  expanded: new Set(),
  pending: new Set(),
  probing: new Set(),
  health: new Map(), // name -> { ok, summary, error }
  confirmDelete: null,
  busyAll: false,
  showPlugins: false,
  addingProfile: false,
  editor: null, // null | { mode: 'add'|'edit', name, transport, target, argsText, envText, enabled }
  loaded: false,
};

let toastTimer = null;

const el = {
  topLoader: document.getElementById("top-loader"),
  countPill: document.getElementById("count-pill"),
  addBtn: document.getElementById("add-btn"),
  refreshBtn: document.getElementById("refresh-btn"),
  allOnBtn: document.getElementById("all-on-btn"),
  allOffBtn: document.getElementById("all-off-btn"),
  searchInput: document.getElementById("search-input"),
  filterBtns: Array.from(document.querySelectorAll(".seg-btn")),
  presetBar: document.getElementById("preset-bar"),
  list: document.getElementById("server-list"),
  pluginToggle: document.getElementById("plugin-toggle"),
  pluginCount: document.getElementById("plugin-count"),
  pluginList: document.getElementById("plugin-list"),
  pluginChevron: document.getElementById("plugin-chevron"),
  vaultNote: document.getElementById("vault-note"),
  modalRoot: document.getElementById("modal-root"),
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
  if (Array.isArray(sc.profiles)) state.profiles = sc.profiles;
  if (sc.counts) state.counts = sc.counts;
  if (sc.configPath) state.configPath = sc.configPath;
  if (sc.vaultPath) state.vaultPath = sc.vaultPath;
  state.loaded = true;

  if (sc.error) {
    showToast(`操作失败：${sc.error}`, true);
  } else if (sc.action) {
    const syncNote = sc.action.refreshed
      ? "已自动同步"
      : "已保存（点 MCP 刷新生效）";
    switch (sc.action.type) {
      case "toggle":
        showToast(
          `${sc.action.enabled ? "已开启" : "已关闭"} ${sc.action.name} · ${syncNote}`
        );
        break;
      case "batch":
        showToast(
          `${sc.action.enabled ? "已全部开启" : "已全部关闭"}（${sc.action.count} 项）· ${syncNote}`
        );
        break;
      case "save":
        showToast(`已保存 ${sc.action.name} · ${syncNote}`);
        break;
      case "delete":
        showToast(`已删除 ${sc.action.name} · ${syncNote}`);
        break;
      case "profile_save":
        showToast(`已保存预设「${sc.action.name}」（${sc.action.count} 项开启）`);
        break;
      case "profile_apply":
        showToast(`已切换预设「${sc.action.name}」· ${syncNote}`);
        break;
      case "profile_delete":
        showToast(`已删除预设「${sc.action.name}」`);
        break;
      case "refresh":
        showToast(sc.action.refreshed ? "已同步刷新 MCP 状态" : "已重新读取本地配置");
        break;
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

function isProfileActive(profile) {
  const currentEnabled = state.servers.filter((s) => s.enabled).map((s) => s.name);
  if (currentEnabled.length !== profile.enabled.length) return false;
  const set = new Set(profile.enabled);
  return currentEnabled.every((n) => set.has(n));
}

function renderPresets() {
  if (!state.loaded) {
    el.presetBar.innerHTML = "";
    return;
  }

  const pillsHtml = state.profiles
    .map((p) => {
      const active = isProfileActive(p);
      return `
        <div class="preset-chip ${active ? "active" : ""}">
          <button class="preset-apply" data-apply-profile="${escapeHtml(p.name)}" title="应用预设（开启 ${p.enabled.length} 项）">
            ${escapeHtml(p.name)}
          </button>
          <button class="preset-del" data-del-profile="${escapeHtml(p.name)}" title="删除预设">×</button>
        </div>
      `;
    })
    .join("");

  const addHtml = state.addingProfile
    ? `
      <form id="preset-form" class="preset-form">
        <input id="preset-input" class="preset-input" type="text" placeholder="预设名称（如：科研模式）" maxlength="24" />
        <button type="submit" class="mini-btn primary">保存</button>
        <button type="button" id="preset-cancel" class="mini-btn">取消</button>
      </form>
    `
    : `<button id="preset-add-btn" class="preset-add" title="将当前开启的服务存为场景预设">+ 存为预设</button>`;

  el.presetBar.innerHTML = `<span class="preset-label">预设</span>${pillsHtml}${addHtml}`;

  el.presetBar.querySelectorAll("[data-apply-profile]").forEach((btn) => {
    btn.addEventListener("click", () => applyProfile(btn.getAttribute("data-apply-profile")));
  });
  el.presetBar.querySelectorAll("[data-del-profile]").forEach((btn) => {
    btn.addEventListener("click", () => deleteProfile(btn.getAttribute("data-del-profile")));
  });

  const addBtn = document.getElementById("preset-add-btn");
  if (addBtn) {
    addBtn.addEventListener("click", () => {
      state.addingProfile = true;
      renderPresets();
      document.getElementById("preset-input")?.focus();
    });
  }
  const form = document.getElementById("preset-form");
  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const val = document.getElementById("preset-input")?.value?.trim();
      if (!val) return;
      state.addingProfile = false;
      await saveProfile(val);
    });
  }
  const cancelBtn = document.getElementById("preset-cancel");
  if (cancelBtn) {
    cancelBtn.addEventListener("click", () => {
      state.addingProfile = false;
      renderPresets();
    });
  }
}

function renderModal() {
  const ed = state.editor;
  if (!ed) {
    el.modalRoot.innerHTML = "";
    return;
  }
  const isEdit = ed.mode === "edit";
  const isHttp = ed.transport === "http";

  el.modalRoot.innerHTML = `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal" role="dialog" aria-modal="true">
        <div class="modal-head">
          <h2>${isEdit ? `编辑 ${escapeHtml(ed.name)}` : "添加 MCP 服务"}</h2>
          <button class="icon-close" id="modal-close" aria-label="关闭">×</button>
        </div>
        <form id="editor-form" class="modal-body">
          <label class="field">
            <span>服务名称</span>
            <input id="f-name" type="text" value="${escapeHtml(ed.name)}" placeholder="例如：my-mcp" ${isEdit ? "disabled" : "required"} />
          </label>
          <div class="field">
            <span>传输类型</span>
            <div class="seg full">
              <button type="button" class="seg-btn ${!isHttp ? "active" : ""}" data-transport="stdio">stdio（本地进程）</button>
              <button type="button" class="seg-btn ${isHttp ? "active" : ""}" data-transport="http">http（远程 URL）</button>
            </div>
          </div>
          <label class="field">
            <span>${isHttp ? "服务 URL" : "启动命令（Executable）"}</span>
            <input id="f-target" type="text" value="${escapeHtml(ed.target)}" placeholder="${isHttp ? "https://example.com/mcp" : "node 或可执行文件绝对路径"}" required />
          </label>
          ${
            !isHttp
              ? `
            <label class="field">
              <span>启动参数（每行一个参数，可选）</span>
              <textarea id="f-args" rows="3" placeholder="--flag&#10;/path/to/script.js">${escapeHtml(ed.argsText)}</textarea>
            </label>
            <label class="field">
              <span>新增/覆盖环境变量（KEY=VALUE，每行一个，留空则保留现有）</span>
              <textarea id="f-env" rows="2" placeholder="API_KEY=xxx">${escapeHtml(ed.envText)}</textarea>
            </label>
          `
              : ""
          }
          <div class="modal-foot">
            <button type="button" class="btn" id="modal-cancel">取消</button>
            <button type="submit" class="btn primary">保存配置</button>
          </div>
        </form>
      </div>
    </div>
  `;

  const closeModal = () => {
    state.editor = null;
    renderModal();
  };

  document.getElementById("modal-close")?.addEventListener("click", closeModal);
  document.getElementById("modal-cancel")?.addEventListener("click", closeModal);
  document.getElementById("modal-backdrop")?.addEventListener("click", (e) => {
    if (e.target.id === "modal-backdrop") closeModal();
  });

  el.modalRoot.querySelectorAll("[data-transport]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.editor.name = document.getElementById("f-name")?.value ?? state.editor.name;
      state.editor.target = document.getElementById("f-target")?.value ?? state.editor.target;
      state.editor.argsText = document.getElementById("f-args")?.value ?? state.editor.argsText;
      state.editor.envText = document.getElementById("f-env")?.value ?? state.editor.envText;
      state.editor.transport = btn.getAttribute("data-transport");
      renderModal();
    });
  });

  document.getElementById("editor-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = isEdit ? ed.name : (document.getElementById("f-name")?.value || "").trim();
    const target = (document.getElementById("f-target")?.value || "").trim();
    const argsRaw = document.getElementById("f-args")?.value || "";
    const envRaw = document.getElementById("f-env")?.value || "";
    const args = argsRaw
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    const env = {};
    for (const line of envRaw.split(/\r?\n/)) {
      const idx = line.indexOf("=");
      if (idx > 0) {
        const k = line.slice(0, idx).trim();
        const v = line.slice(idx + 1).trim();
        if (k) env[k] = v;
      }
    }
    state.editor = null;
    renderModal();
    await upsertServer({
      name,
      transport: ed.transport,
      target,
      args,
      env: Object.keys(env).length ? env : undefined,
      enabled: ed.enabled,
    });
  });
}

function render() {
  if (el.topLoader) {
    el.topLoader.classList.toggle("active", !state.loaded || state.busyAll || state.pending.size > 0);
  }
  el.countPill.textContent = state.loaded
    ? `${state.counts.enabled} / ${state.counts.total}`
    : "加载中";
  el.allOnBtn.disabled = !state.loaded || state.busyAll || state.counts.disabled === 0;
  el.allOffBtn.disabled = !state.loaded || state.busyAll || state.counts.enabled === 0;
  el.refreshBtn.disabled = !state.loaded || state.busyAll;

  el.filterBtns.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.filter === state.filter);
  });

  renderPresets();

  if (!state.loaded) {
    return;
  }

  const items = getFilteredServers();
  if (items.length === 0) {
    el.list.innerHTML = `<div class="empty">${
      state.servers.length === 0
        ? "暂无全局 MCP 服务，点击右上角「+ 添加」新建"
        : "没有匹配的服务"
    }</div>`;
  } else {
    el.list.innerHTML = items
      .map((s) => {
        const isPending = state.pending.has(s.name) || state.busyAll;
        const isExpanded = state.expanded.has(s.name);
        const isProbing = state.probing.has(s.name);
        const health = state.health.get(s.name);
        const isConfirmDel = state.confirmDelete === s.name;

        const warnBadge = !s.pathExists
          ? `<span class="badge warn" title="本地可执行文件路径不存在">路径缺失</span>`
          : "";

        let healthHtml = "";
        if (isProbing) {
          healthHtml = `<div class="health checking">正在进行 MCP 握手自检...</div>`;
        } else if (health) {
          healthHtml = health.ok
            ? `<div class="health ok">✓ ${escapeHtml(health.summary)}</div>`
            : `<div class="health err">✕ ${escapeHtml(health.error)}</div>`;
        }

        const argsStr = s.args.length ? s.args.join(" ") : "（无参数）";
        const envStr = s.envKeys.length ? s.envKeys.join(", ") : "（无环境变量）";

        return `
          <div class="card ${s.enabled ? "is-on" : "is-off"} ${isPending ? "is-busy" : ""}">
            <div class="card-row">
              <button class="card-main" data-expand="${escapeHtml(s.name)}" title="点击展开详情、自检或编辑">
                <span class="dot ${s.enabled ? "on" : "off"}"></span>
                <div class="info">
                  <div class="title-line">
                    <span class="name">${escapeHtml(s.name)}</span>
                    <span class="badge">${escapeHtml(s.transport)}</span>
                    ${warnBadge}
                  </div>
                  <div class="sub" title="${escapeHtml(s.target)}">${escapeHtml(s.subtitle)}</div>
                  ${healthHtml}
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
                <div class="detail-actions">
                  <button class="mini-btn" data-probe="${escapeHtml(s.name)}" ${isProbing ? "disabled" : ""}>
                    ${isProbing ? "自检中..." : "自检连接"}
                  </button>
                  <button class="mini-btn" data-edit="${escapeHtml(s.name)}">编辑</button>
                  <button class="mini-btn danger" data-delete="${escapeHtml(s.name)}">
                    ${isConfirmDel ? "确认删除" : "删除"}
                  </button>
                </div>
              </div>
            `
                : ""
            }
          </div>
        `;
      })
      .join("");
  }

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
      state.confirmDelete = null;
      if (state.expanded.has(name)) state.expanded.delete(name);
      else state.expanded.add(name);
      render();
    });
  });

  el.list.querySelectorAll("[data-probe]").forEach((btn) => {
    btn.addEventListener("click", () => probeOne(btn.getAttribute("data-probe")));
  });

  el.list.querySelectorAll("[data-edit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const name = btn.getAttribute("data-edit");
      const srv = state.servers.find((x) => x.name === name);
      if (!srv) return;
      state.editor = {
        mode: "edit",
        name: srv.name,
        transport: srv.transport,
        target: srv.target,
        argsText: srv.args.join("\n"),
        envText: "",
        enabled: srv.enabled,
      };
      renderModal();
    });
  });

  el.list.querySelectorAll("[data-delete]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const name = btn.getAttribute("data-delete");
      if (state.confirmDelete !== name) {
        state.confirmDelete = name;
        render();
        return;
      }
      state.confirmDelete = null;
      await deleteOne(name);
    });
  });

  el.pluginCount.textContent = String(state.pluginServers.length);
  el.pluginChevron.style.transform = state.showPlugins ? "rotate(90deg)" : "";
  if (state.vaultPath && el.vaultNote) {
    el.vaultNote.textContent = `停用配置安全暂存于 ${state.vaultPath}（卸载插件不丢失）`;
  }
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

async function upsertServer(payload) {
  state.busyAll = true;
  render();
  try {
    const res = await app.callServerTool({
      name: "app_upsert_server",
      arguments: payload,
    });
    state.busyAll = false;
    applyStructuredContent(res?.structuredContent);
  } catch (err) {
    state.busyAll = false;
    render();
    showToast(`保存失败：${err?.message || err}`, true);
  }
}

async function deleteOne(name) {
  state.pending.add(name);
  render();
  try {
    const res = await app.callServerTool({
      name: "app_delete_server",
      arguments: { name },
    });
    state.pending.delete(name);
    state.expanded.delete(name);
    state.health.delete(name);
    applyStructuredContent(res?.structuredContent);
  } catch (err) {
    state.pending.delete(name);
    render();
    showToast(`删除失败：${err?.message || err}`, true);
  }
}

async function probeOne(name) {
  if (!name || state.probing.has(name)) return;
  state.probing.add(name);
  render();
  try {
    const res = await app.callServerTool({
      name: "app_probe_server",
      arguments: { name },
    });
    state.probing.delete(name);
    const h = res?.structuredContent?.health;
    if (h) state.health.set(name, h);
    render();
  } catch (err) {
    state.probing.delete(name);
    state.health.set(name, { ok: false, error: err?.message || "自检异常" });
    render();
  }
}

async function saveProfile(name) {
  try {
    const res = await app.callServerTool({
      name: "app_save_profile",
      arguments: { name },
    });
    applyStructuredContent(res?.structuredContent);
  } catch (err) {
    showToast(`保存预设失败：${err?.message || err}`, true);
  }
}

async function applyProfile(name) {
  if (state.busyAll) return;
  state.busyAll = true;
  render();
  try {
    const res = await app.callServerTool({
      name: "app_apply_profile",
      arguments: { name },
    });
    state.busyAll = false;
    applyStructuredContent(res?.structuredContent);
  } catch (err) {
    state.busyAll = false;
    render();
    showToast(`切换预设失败：${err?.message || err}`, true);
  }
}

async function deleteProfile(name) {
  try {
    const res = await app.callServerTool({
      name: "app_delete_profile",
      arguments: { name },
    });
    applyStructuredContent(res?.structuredContent);
  } catch (err) {
    showToast(`删除预设失败：${err?.message || err}`, true);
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

el.addBtn.addEventListener("click", () => {
  state.editor = {
    mode: "add",
    name: "",
    transport: "stdio",
    target: "",
    argsText: "",
    envText: "",
    enabled: true,
  };
  renderModal();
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
