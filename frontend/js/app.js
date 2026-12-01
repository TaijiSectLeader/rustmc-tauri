/* RustMC Launcher · Tauri 前端主脚本：路由 + 页面渲染 + 后端命令调用 */

const invoke = window.__TAURI__.core.invoke;

const state = {
  tab: 'play',
  config: null,
  manifest: null,
  localVersions: [],
  playSelected: null,
  tasks: [],
  aiMessages: [],
  aiChatOpen: false,
  content: {
    category: 'vanilla', // vanilla | modpack | mod | shader | resourcepack | world
    query: '',
    filter: '全部',
    results: [],
    installed: [],
    selectedProject: null,
    versions: [],
    selectedVersion: null,
    vanillaSelected: null,
  },
  loader: {
    kind: 'fabric',   // fabric | quilt | forge | neoforge | optifine
    mc: '',           // 目标 MC 版本
    versions: [],
  },
};

/* ---------------- 工具 ---------------- */

function setStatus(text) {
  document.getElementById('status-text').textContent = text;
}

async function call(cmd, args = {}) {
  try {
    return await invoke(cmd, args);
  } catch (e) {
    setStatus(`出错：${e}`);
    console.error(cmd, e);
    throw e;
  }
}

const $ = (sel) => document.querySelector(sel);

/* ---------------- 路由 ---------------- */

const TAB_LABELS = {
  play: '启动',
  content: '下载',
  settings: '设置',
  java: 'java下载',
  'ai-config': '启动器AI设置',
  tasks: '后台任务列表',
};

function switchTab(tab) {
  state.tab = tab;
  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });
  render();
}

function render() {
  const view = $('#view');
  switch (state.tab) {
    case 'play': renderPlay(view); break;
    case 'content':
    case 'loader': renderContent(view); break;
    case 'settings': renderSettings(view); break;
    case 'java': renderJava(view); break;
    case 'ai-config': (state.aiChatOpen ? renderAiChat(view) : renderAiConfig(view)); break;
    case 'tasks': renderTasks(view); break;
    default: view.innerHTML = '<div class="empty-hint">未实现页面</div>';
  }
}

/* ---------------- 启动页 ---------------- */

async function renderPlay(view) {
  view.innerHTML = `
    <div class="play-layout">
      <aside class="play-side">
        <div class="card account-card">
          <div class="avatar">?</div>
          <div>
            <div class="account-name" id="acc-name">未登录</div>
            <div class="account-kind" id="acc-kind">点击下方账号管理添加离线 / 微软账号</div>
          </div>
        </div>
        <button class="btn" id="btn-manage-account">账号管理</button>
        <button class="btn" id="btn-export-log">导出游戏日志</button>
        <button class="btn" id="btn-instance-manage">实例管理</button>
        <button class="btn" id="btn-instance-settings">实例设置</button>
        <div class="card" id="instance-detail">
          <div class="entry-sub">实例详情</div>
          <div id="detail-body" class="empty-hint">未选择版本</div>
        </div>
      </aside>
      <section class="play-main-wrap">
        <div class="card play-main" id="play-main">
          <div class="entry-sub" style="margin-bottom:10px">已安装版本（选择要启动的实例）</div>
          <div class="entry-list" id="play-version-list"></div>
        </div>
        <div class="play-footer card">
          <div class="mem-info" id="mem-info">内存：-- MB</div>
          <button class="btn primary" id="btn-launch">▶ 启动游戏</button>
        </div>
      </section>
    </div>`;

  const cfg = state.config || (await call('get_config').catch(() => null));
  state.config = cfg;
  const KIND_LABEL = { offline: '离线', microsoft: '微软正版', thirdparty: '第三方' };
  if (cfg && cfg.accounts && cfg.accounts.length) {
    const active = cfg.accounts.find((a) => a.uuid === cfg.active_account) || cfg.accounts[0];
    $('#acc-name').textContent = active.name;
    $('#acc-kind').textContent = KIND_LABEL[active.kind] || active.kind || '离线';
  }
  if (cfg) {
    $('#mem-info').textContent = `内存：${cfg.min_memory_mb} – ${cfg.max_memory_mb} MB`;
  }

  await ensureManifest();
  renderLocalVersionList();

  $('#btn-launch').addEventListener('click', async () => {
    if (!state.playSelected) { setStatus('请先选择一个版本'); return; }
    setStatus(`正在启动 ${state.playSelected}…`);
    try {
      await call('launch_version', { versionId: state.playSelected });
      setStatus('游戏已退出');
    } catch (e) { setStatus(`启动失败：${e}`); }
  });
  $('#btn-export-log').addEventListener('click', () => setStatus('导出游戏日志待接入'));
  $('#btn-manage-account').addEventListener('click', openAccountDialog);
  $('#btn-instance-manage').addEventListener('click', () => setStatus('实例管理（实例列表展开）待接入'));
  $('#btn-instance-settings').addEventListener('click', () => setStatus('实例设置待接入'));
}

/* ---------------- 账号管理弹层 ---------------- */

function openAccountDialog() {
  const existing = state.config?.accounts || [];
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal card">
      <h3>账号管理</h3>
      <div class="entry-list" id="acc-list">
        ${existing.length ? existing.map((a) => `
          <div class="entry">
            <div class="entry-main">
              <div class="entry-title">${escapeHtml(a.name)}</div>
              <div class="entry-sub">${escapeHtml(a.kind)} · ${escapeHtml(a.uuid)}</div>
            </div>
            <div class="entry-meta">
              <button class="btn btn-mini" data-select="${a.uuid}">切换</button>
              <button class="btn btn-mini danger" data-remove="${a.uuid}">删除</button>
            </div>
          </div>`).join('') : '<div class="empty-hint">还没有账号，先添加一个离线账号。</div>'}
      </div>
      <div class="form-row" style="margin-top:12px">
        <label>添加离线账号（输入玩家名）</label>
        <div class="toolbar">
          <input class="input" id="new-acc-name" placeholder="玩家昵称">
          <button class="btn primary" id="btn-add-offline">添加离线</button>
        </div>
      </div>
      <div class="form-actions" style="margin-top:12px">
        <button class="btn" id="btn-close-acc">关闭</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  overlay.querySelector('#btn-close-acc').addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });

  overlay.querySelector('#btn-add-offline').addEventListener('click', async () => {
    const name = $('#new-acc-name').value.trim();
    if (!name) { setStatus('请输入玩家名'); return; }
    try {
      state.config.accounts = await call('add_offline_account', { name });
      setStatus('离线账号已添加');
      overlay.remove();
      render();
    } catch { setStatus('添加账号失败'); }
  });

  overlay.querySelectorAll('[data-select]').forEach((b) =>
    b.addEventListener('click', async () => {
      await call('select_account', { uuid: b.dataset.select });
      state.config.active_account = b.dataset.select;
      setStatus('已切换账号');
      overlay.remove();
      render();
    }));

  overlay.querySelectorAll('[data-remove]').forEach((b) =>
    b.addEventListener('click', async () => {
      state.config.accounts = await call('remove_account', { uuid: b.dataset.remove });
      setStatus('账号已删除');
      overlay.remove();
      render();
    }));
}

async function ensureManifest() {
  if (state.manifest) return;
  setStatus('正在加载版本清单…');
  try { state.manifest = await call('get_manifest'); } catch { /* 保留空 */ }
  try { state.localVersions = await call('list_local_versions'); } catch { state.localVersions = []; }
  setStatus('就绪');
}

function renderLocalVersionList() {
  const list = $('#play-version-list');
  if (!list) return;
  const entries = state.localVersions || [];
  if (!entries.length) {
    list.innerHTML = '<div class="empty-hint">（暂无已安装版本，可在「下载」页获取原版或加载器）</div>';
    return;
  }
  list.innerHTML = entries.map((v) => {
    const active = state.playSelected === v.id ? 'active' : '';
    const vt = v.type || v.version_type || '';
    const tag = vt === 'release' ? 'release' : (vt === 'snapshot' ? 'snapshot' : 'release');
    const tagLabel = vt === 'release' ? '正式版' : (vt === 'snapshot' ? '快照版' : '本地');
    return `
      <div class="entry ${active}" data-id="${v.id}">
        <div class="entry-icon"></div>
        <div class="entry-main">
          <div class="entry-title">${v.id}</div>
          <div class="entry-sub"><span class="type-tag ${tag}">${tagLabel}</span></div>
        </div>
      </div>`;
  }).join('');
  list.querySelectorAll('.entry').forEach((el) => {
    el.addEventListener('click', () => {
      state.playSelected = el.dataset.id;
      renderLocalVersionList();
      updateInstanceDetail(el.dataset.id);
    });
  });
  updateInstanceDetail(state.playSelected);
}

function updateInstanceDetail(id) {
  const body = $('#detail-body');
  if (!body) return;
  if (!id) { body.innerHTML = '<span class="empty-hint">未选择版本</span>'; return; }
  const all = [...(state.localVersions || []), ...(state.manifest ? state.manifest.versions : [])];
  const v = all.find((x) => x.id === id);
  const t = v ? (v.version_type || v.type || '') : '';
  const type = t === 'release' ? '正式版' : (t === 'snapshot' ? '快照版' : '本地');
  body.innerHTML = `<div>版本：<b>${id}</b></div><div class="entry-sub">类型：${type}</div>`;
}

/* ---------------- 下载页 ---------------- */

const CONTENT_CATEGORIES = [
  { key: 'vanilla', label: '游戏下载' },
  { key: 'modpack', label: '整合包下载' },
  { key: 'mod', label: '模组下载' },
  { key: 'shader', label: '光影下载' },
  { key: 'resourcepack', label: '资源包下载' },
  { key: 'world', label: '世界下载' },
  { key: 'loader', label: '加载器下载' },
];

function renderContent(view) {
  const c = state.content;
  if (state.tab === 'loader') c.category = 'loader';
  const catItems = CONTENT_CATEGORIES.map(
    (cat) => `<button class="cat-item ${c.category === cat.key ? 'active' : ''}" data-cat="${cat.key}">${cat.label}</button>`
  ).join('');

  view.innerHTML = `
    <div class="content-layout">
      <aside class="content-side">${catItems}</aside>
      <section class="content-main" id="content-main"></section>
    </div>`;

  view.querySelectorAll('.cat-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      c.category = btn.dataset.cat;
      c.selectedProject = null;
      c.results = [];
      c.versions = [];
      renderContent(view);
      if (c.category !== 'vanilla' && c.category !== 'loader') searchContent();
    });
  });

  if (c.category === 'vanilla') renderVanilla();
  else if (c.category === 'loader') renderLoader();
  else renderContentList();
}

/* 游戏下载：原版版本列表 */
async function renderVanilla() {
  const main = $('#content-main');
  const c = state.content;
  main.innerHTML = `
    <div class="toolbar">
      <input class="input search" id="vanilla-query" placeholder="搜索版本号，如 1.21" value="${c.query}">
      <label>版本:
        <select class="input" id="vanilla-filter">
          ${['全部', '正式版', '快照版'].map((f) => `<option ${c.filter === f ? 'selected' : ''}>${f}</option>`).join('')}
        </select>
      </label>
    </div>
    <div class="entry-list" id="vanilla-list" style="margin-top:12px"></div>
    <div style="margin-top:12px" id="vanilla-action"></div>`;

  $('#vanilla-query').addEventListener('input', (e) => { c.query = e.target.value; renderVanilla(); });
  $('#vanilla-filter').addEventListener('change', (e) => { c.filter = e.target.value; renderVanilla(); });

  if (!state.manifest) {
    const vl = $('#vanilla-list');
    if (vl) vl.innerHTML = loadingText('正在加载版本清单…');
    setStatus('正在加载版本清单…');
    try { state.manifest = await call('get_manifest'); } catch { /* 保留空 */ }
    try { state.localVersions = await call('list_local_versions'); } catch { state.localVersions = []; }
    setStatus('就绪');
  }

  const installed = new Set(state.localVersions.map((v) => v.id));
  let entries = (state.manifest ? state.manifest.versions : []).slice();
  if (c.filter === '正式版') entries = entries.filter((v) => (v.type || v.version_type) === 'release');
  if (c.filter === '快照版') entries = entries.filter((v) => (v.type || v.version_type) === 'snapshot');
  const q = c.query.trim().toLowerCase();
  if (q) entries = entries.filter((v) => v.id.toLowerCase().includes(q));
  entries.sort((a, b) => (installed.has(a.id) === installed.has(b.id) ? a.id.localeCompare(b.id) : installed.has(a.id) ? -1 : 1));

  const list = $('#vanilla-list');
  if (!entries.length) {
    list.innerHTML = '<div class="empty-hint">（没有匹配的版本）</div>';
  } else {
    list.innerHTML = entries.map((v) => {
      const isInst = installed.has(v.id);
      const vt = v.type || v.version_type || '';
      const tag = vt === 'release' ? 'release' : 'snapshot';
      const tagLabel = vt === 'release' ? '正式版' : '快照版';
      const active = c.vanillaSelected === v.id ? 'active' : '';
      return `
        <div class="entry ${active}" data-id="${v.id}">
          <div class="entry-icon"></div>
          <div class="entry-main">
            <div class="entry-title">${v.id}</div>
            <div class="entry-sub"><span class="type-tag ${tag}">${tagLabel}</span></div>
          </div>
          <div class="entry-meta">
            ${v.releaseTime ? `<div>${String(v.releaseTime).slice(0, 10)}</div>` : ''}
            ${isInst ? '<div style="color:var(--green)">✓ 已安装</div>' : ''}
          </div>
        </div>`;
    }).join('');
    list.querySelectorAll('.entry').forEach((el) => {
      el.addEventListener('click', () => {
        c.vanillaSelected = el.dataset.id;
        renderVanilla();
      });
    });
  }

  const action = $('#vanilla-action');
  if (c.vanillaSelected) {
    const isInst = installed.has(c.vanillaSelected);
    action.innerHTML = `<button class="btn primary" id="btn-dl-vanilla" ${isInst ? 'disabled' : ''}>${isInst ? '✓ 已安装' : '⬇ 下载此版本'}</button>`;
    const dlBtn = $('#btn-dl-vanilla');
    if (dlBtn) dlBtn.addEventListener('click', async () => {
      setStatus(`正在下载 ${c.vanillaSelected}…`);
      try {
        await call('download_version', { versionId: c.vanillaSelected });
        setStatus('版本下载完成');
        state.localVersions = await call('list_local_versions').catch(() => state.localVersions);
      } catch (e) { setStatus(`下载失败：${e}`); }
    });
  } else {
    action.innerHTML = '<span class="empty-hint">请先在列表中选择一个版本</span>';
  }
}

/* 加载器下载：Fabric / Quilt / Forge / NeoForge / OptiFine */
const LOADER_KINDS = [
  { key: 'fabric', label: 'Fabric' },
  { key: 'quilt', label: 'Quilt' },
  { key: 'forge', label: 'Forge' },
  { key: 'neoforge', label: 'NeoForge' },
  { key: 'optifine', label: 'OptiFine' },
];

async function renderLoader() {
  const main = $('#content-main');
  const L = state.loader;
  main.innerHTML = `
    <div class="toolbar">
      <input class="input search" id="loader-mc" placeholder="目标 MC 版本，如 1.20.1" value="${escapeHtml(L.mc)}">
    </div>
    <div class="toolbar" style="gap:8px">
      ${LOADER_KINDS.map(k => `<button class="btn btn-mini ${L.kind === k.key ? 'primary' : ''}" data-lkind="${k.key}">${k.label}</button>`).join('')}
    </div>
    <div class="entry-list" id="loader-list" style="margin-top:12px"></div>`;

  $('#loader-mc').addEventListener('input', (e) => { L.mc = e.target.value.trim(); });
  main.querySelectorAll('[data-lkind]').forEach((b) =>
    b.addEventListener('click', () => { L.kind = b.dataset.lkind; renderLoader(); }));

  await loadLoaderVersions();
}

async function loadLoaderVersions() {
  const L = state.loader;
  const list = $('#loader-list');
  if (!list) return;
  list.innerHTML = loadingText('正在获取加载器版本…');
  try {
    L.versions = await call('list_loader', { kind: L.kind, mc: L.mc });
  } catch (e) { L.versions = []; }
  renderLoaderList();
}

function renderLoaderList() {
  const L = state.loader;
  const list = $('#loader-list');
  if (!list) return;
  if (!L.versions.length) {
    list.innerHTML = '<div class="empty-hint">（暂无可用版本，确认 MC 版本后重试）</div>';
    return;
  }
  list.innerHTML = L.versions.map((v, i) => {
    let title, sub;
    if (typeof v === 'string') { title = v; sub = ''; }
    else if (v.mcversion) { title = `${v.mcversion} ${v.of_type || ''} ${v.patch || ''}`; sub = v.filename || ''; }
    else { title = v.version; sub = v.stable ? '稳定版' : '预览版'; }
    return `
      <div class="entry" data-lidx="${i}">
        <div class="entry-main">
          <div class="entry-title">${escapeHtml(title)}</div>
          <div class="entry-sub">${escapeHtml(sub)}</div>
        </div>
        <div class="entry-meta"><button class="btn btn-mini primary" data-install-loader>安装</button></div>
      </div>`;
  }).join('');

  list.querySelectorAll('[data-install-loader]').forEach((b) => {
    b.addEventListener('click', async (e) => {
      e.stopPropagation();
      const idx = Number(b.closest('[data-lidx]').dataset.lidx);
      const ver = L.versions[idx];
      const loader = typeof ver === 'string' ? ver : (ver.version || ver.filename || '');
      setStatus(`正在安装 ${L.kind} 加载器…`);
      try {
        await call('install_loader', { kind: L.kind, mc: L.mc, loader });
        setStatus('加载器安装完成');
        state.localVersions = await call('list_local_versions').catch(() => state.localVersions);
      } catch (err) { setStatus(`加载器安装失败：${err}`); }
    });
  });
}

/* 五类内容搜索结果 */
async function searchContent() {
  const c = state.content;
  setStatus('搜索中…');
  const list = $('#content-list');
  if (list) list.innerHTML = loadingText('正在搜索内容…');
  try {
    const resp = await call('search_content', {
      query: c.query,
      kind: c.category,
      mcVersion: null,
      loader: null,
      offset: 0,
      limit: 30,
    });
    c.results = resp.hits || [];
  } catch { c.results = []; }
  renderContentList();
}

function renderContentList() {
  const main = $('#content-main');
  const c = state.content;
  const hits = c.results;
  main.innerHTML = `
    <div class="toolbar">
      <input class="input search" id="content-query" placeholder="输入关键词，回车搜索" value="${c.query}">
      <button class="btn" id="btn-search">🔍 搜索</button>
    </div>
    <div class="entry-list" id="content-list" style="margin-top:12px"></div>`;

  $('#content-query').addEventListener('input', (e) => { c.query = e.target.value; });
  $('#btn-search').addEventListener('click', searchContent);

  const list = $('#content-list');
  if (!hits.length) {
    list.innerHTML = '<div class="empty-hint">（暂无结果，点击搜索）</div>';
    return;
  }
  list.innerHTML = hits.map((h) => `
    <div class="entry ${c.selectedProject === h.project_id ? 'active' : ''}" data-id="${h.project_id}">
      <div class="entry-icon"></div>
      <div class="entry-main">
        <div class="entry-title">${h.title}</div>
        <div class="entry-sub">${h.author || ''} · ⬇ ${h.downloads ?? 0}</div>
      </div>
      <div class="entry-meta"><span class="type-tag">${kindLabel(c.category)}</span></div>
    </div>`).join('');
  list.querySelectorAll('.entry').forEach((el) => {
    el.addEventListener('click', () => {
      c.selectedProject = el.dataset.id;
      renderContentList();
      loadProjectVersions(el.dataset.id);
    });
  });
}

async function loadProjectVersions(projectId) {
  const c = state.content;
  try {
    c.versions = await call('project_versions', { projectId, mcVersion: null, loader: null });
  } catch { c.versions = []; }
  c.selectedVersion = null;
  renderVersionPanel();
}

function renderVersionPanel() {
  const c = state.content;
  let panel = $('#version-panel');
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'version-panel';
    $('#content-main').appendChild(panel);
  }
  if (!c.selectedProject) { panel.innerHTML = ''; return; }
  if (!c.versions.length) {
    panel.innerHTML = `<div class="entry-list" style="margin-top:12px">${loadingText('正在加载版本…')}</div>`;
    return;
  }
  panel.innerHTML = `
    <div class="entry-list" style="margin-top:12px">
      ${c.versions.map((v) => `
        <div class="entry ${c.selectedVersion === v.id ? 'active' : ''}" data-vid="${v.id}">
          <div class="entry-main">
            <div class="entry-title">${escapeHtml(v.version_number || v.name)}</div>
            <div class="entry-sub">${(v.game_versions || []).join(' / ')} · ${(v.loaders || []).join(' / ')}</div>
          </div>
          <div class="entry-meta"><button class="btn btn-mini primary" data-install="${v.id}">安装</button></div>
        </div>`).join('')}
    </div>`;
  panel.querySelectorAll('[data-vid]').forEach((el) => {
    el.addEventListener('click', () => {
      c.selectedVersion = el.dataset.vid;
      renderVersionPanel();
    });
  });
  panel.querySelectorAll('[data-install]').forEach((b) => {
    b.addEventListener('click', async (e) => {
      e.stopPropagation();
      const version = c.versions.find((v) => v.id === b.dataset.install);
      if (!version) return;
      setStatus(`正在安装 ${version.version_number || version.name}…`);
      try {
        await call('install_content', { kind: c.category, version });
        setStatus('安装完成');
      } catch (err) { setStatus(`安装失败：${err}`); }
    });
  });
}

function kindLabel(key) {
  return { modpack: '整合包', mod: '模组', shader: '光影', resourcepack: '资源包', world: '世界' }[key] || '';
}

/* ---------------- 设置页 ---------------- */

async function renderSettings(view) {
  const cfg = state.config || (await call('get_config').catch(() => null));
  state.config = cfg;
  view.innerHTML = `
    <div class="page-scroll">
      <div class="card form-card">
        <h3>设置</h3>
        <div class="form-row">
          <label>游戏目录</label>
          <input class="input" id="f-game-dir" value="${escapeHtml(cfg?.game_dir || '')}" placeholder="留空使用默认 .minecraft">
        </div>
        <div class="form-row">
          <label>外部启动器目录</label>
          <input class="input" id="f-external" value="${escapeHtml((cfg?.external_dirs || []).join(', '))}" placeholder="多个目录用逗号分隔">
        </div>
        <div class="form-row two-col">
          <div><label>下载并发线程</label><input class="input" id="f-threads" type="number" min="1" max="256" value="${cfg?.download_threads ?? 0}"></div>
          <div><label>最小内存 (MB)</label><input class="input" id="f-min-mem" type="number" value="${cfg?.min_memory_mb ?? 1024}"></div>
          <div><label>最大内存 (MB)</label><input class="input" id="f-max-mem" type="number" value="${cfg?.max_memory_mb ?? 4096}"></div>
        </div>
        <div class="form-row">
          <label>额外 JVM 参数</label>
          <input class="input" id="f-jvm-args" value="${escapeHtml(cfg?.extra_jvm_args || '')}" placeholder="如 -XX:+UseG1GC">
        </div>
        <div class="form-row">
          <label>额外游戏参数</label>
          <input class="input" id="f-game-args" value="${escapeHtml(cfg?.extra_game_args || '')}" placeholder="如 --server mc.example.com --port 25565">
        </div>
        <div class="form-row checkbox-row">
          <label><input type="checkbox" id="f-isolation" ${cfg?.version_isolation ? 'checked' : ''}> 版本隔离（每个版本独立目录）</label>
        </div>
        <div class="form-actions">
          <button class="btn primary" id="btn-save-settings">保存设置</button>
        </div>
      </div>
    </div>`;

  $('#btn-save-settings').addEventListener('click', async () => {
    const next = {
      ...state.config,
      game_dir: $('#f-game-dir').value.trim(),
      external_dirs: $('#f-external').value.split(',').map((s) => s.trim()).filter(Boolean),
      download_threads: Number($('#f-threads').value) || 0,
      min_memory_mb: Number($('#f-min-mem').value) || 1024,
      max_memory_mb: Number($('#f-max-mem').value) || 4096,
      extra_jvm_args: $('#f-jvm-args').value.trim(),
      extra_game_args: $('#f-game-args').value.trim(),
      version_isolation: $('#f-isolation').checked,
    };
    try {
      await call('save_config', { config: next });
      state.config = next;
      setStatus('设置已保存');
    } catch { setStatus('保存失败'); }
  });
}

/* ---------------- Java 下载页 ---------------- */

async function renderJava(view) {
  view.innerHTML = `
    <div class="page-scroll">
      <div class="card form-card">
        <h3>java下载</h3>
        <div class="form-row">
          <label>自定义 Java 路径</label>
          <input class="input" id="f-custom-java" value="${escapeHtml(state.config?.custom_java || '')}" placeholder="留空自动检测">
        </div>
        <div class="form-row">
          <label>检测到的 Java</label>
          <div class="entry-list" id="java-list"><div class="empty-hint">正在检测本机 Java 运行环境…</div></div>
        </div>
        <div class="form-actions">
          <button class="btn" id="btn-detect-java">重新检测</button>
          <button class="btn" data-jre="8">下载 JRE 8</button>
          <button class="btn" data-jre="17">下载 JRE 17</button>
          <button class="btn" data-jre="21">下载 JRE 21</button>
        </div>
      </div>
    </div>`;
  await refreshJavaList();
  $('#btn-detect-java').addEventListener('click', refreshJavaList);
  view.querySelectorAll('[data-jre]').forEach((b) =>
    b.addEventListener('click', async () => {
      const ver = Number(b.dataset.jre);
      setStatus(`正在下载 JRE ${ver}…`);
      try {
        const path = await call('download_jre', { featureVersion: ver });
        setStatus(`JRE ${ver} 已就绪：${path}`);
        refreshJavaList();
      } catch (e) { setStatus(`JRE 下载失败：${e}`); }
    }));
}

async function refreshJavaList() {
  const list = $('#java-list');
  if (!list) return;
  let infos = [];
  try { infos = await call('detect_java'); } catch { infos = []; }
  if (!infos.length) {
    list.innerHTML = '<div class="empty-hint">未检测到本机 Java；可在上方下载便携 JRE。</div>';
    return;
  }
  list.innerHTML = infos.map((j) => `
    <div class="entry">
      <div class="entry-main">
        <div class="entry-title">Java ${j.major}</div>
        <div class="entry-sub">${escapeHtml(j.path)}</div>
      </div>
      <div class="entry-meta">${escapeHtml(j.raw_version)}</div>
    </div>`).join('');
}

/* ---------------- 启动器 AI 设置页 ---------------- */

async function renderAiConfig(view) {
  const cfg = state.config || (await call('get_config').catch(() => null));
  state.config = cfg;
  view.innerHTML = `
    <div class="page-scroll">
      <div class="card form-card">
        <h3>启动器AI设置</h3>
        <div class="form-row">
          <label>接口地址 (Base URL)</label>
          <input class="input" id="f-ai-base" value="${escapeHtml(cfg?.ai_api_base || '')}" placeholder="https://api.deepseek.com">
        </div>
        <div class="form-row">
          <label>API Key</label>
          <input class="input" id="f-ai-key" type="password" value="${escapeHtml(cfg?.ai_api_key || '')}" placeholder="仅保存在本地配置文件">
        </div>
        <div class="form-row">
          <label>模型名</label>
          <input class="input" id="f-ai-model" value="${escapeHtml(cfg?.ai_model || '')}" placeholder="deepseek-chat">
        </div>
        <div class="form-actions">
          <button class="btn primary" id="btn-save-ai">保存配置</button>
          <button class="btn" id="btn-open-ai-chat">打开 AI 对话助手</button>
        </div>
      </div>
    </div>`;
  $('#btn-save-ai').addEventListener('click', async () => {
    const next = {
      ...state.config,
      ai_api_base: $('#f-ai-base').value.trim(),
      ai_api_key: $('#f-ai-key').value.trim(),
      ai_model: $('#f-ai-model').value.trim(),
    };
    try {
      await call('save_config', { config: next });
      state.config = next;
      setStatus('AI 配置已保存');
    } catch { setStatus('保存失败'); }
  });
  $('#btn-open-ai-chat').addEventListener('click', () => { state.aiChatOpen = true; render(); });
}

/* ---------------- AI 对话面板 ---------------- */

function renderAiChat(view) {
  const msgs = state.aiMessages;
  view.innerHTML = `
    <div class="page-scroll">
      <div class="card form-card chat-card">
        <div class="form-actions">
          <button class="btn" id="btn-back-ai">← 返回设置</button>
        </div>
        <div class="chat-list" id="chat-list">
          ${msgs.length ? msgs.map((m) => `
            <div class="chat-msg ${m.role}">
              <div class="chat-role">${m.role === 'assistant' ? '助手' : '你'}</div>
              <div class="chat-text">${escapeHtml(m.content || '')}</div>
            </div>`).join('') : '<div class="empty-hint">和启动器 AI 助手聊聊吧（需要先在上方填好接口配置）。</div>'}
        </div>
        <div class="toolbar">
          <input class="input search" id="chat-input" placeholder="输入消息…">
          <button class="btn primary" id="btn-send-chat">发送</button>
        </div>
      </div>
    </div>`;
  $('#btn-back-ai').addEventListener('click', () => { state.aiChatOpen = false; render(); });
  const input = $('#chat-input');
  const send = async () => {
    const text = input.value.trim();
    if (!text) return;
    state.aiMessages.push({ role: 'user', content: text });
    input.value = '';
    renderAiChat(view);
    setStatus('AI 思考中…');
    try {
      const reply = await call('ai_chat', { messages: state.aiMessages });
      state.aiMessages.push({ role: 'assistant', content: reply.content || '' });
      setStatus('就绪');
    } catch (e) {
      state.aiMessages.push({ role: 'assistant', content: `（出错：${e}）` });
    }
    renderAiChat(view);
  };
  $('#btn-send-chat').addEventListener('click', send);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
}

/* ---------------- 后台任务列表页 ---------------- */

function pushTask(title, detail, status = '进行中') {
  const t = { id: `${Date.now()}-${Math.random()}`, title, detail: detail || '', status };
  state.tasks.unshift(t);
  if (state.tab === 'tasks') renderTasks();
  return t.id;
}

function patchTask(id, patch) {
  const t = state.tasks.find((x) => x.id === id);
  if (t) { Object.assign(t, patch); if (state.tab === 'tasks') renderTasks(); }
}

function renderTasks(view) {
  view.innerHTML = `
    <div class="page-scroll">
      <div class="card form-card">
        <h3>后台任务列表</h3>
        <div class="entry-list" id="task-list">
          ${state.tasks.length ? state.tasks.map((t) => `
            <div class="entry">
              <div class="entry-main">
                <div class="entry-title">${escapeHtml(t.title)}</div>
                <div class="entry-sub">${escapeHtml(t.detail)}</div>
              </div>
              <div class="entry-meta"><span class="type-tag ${t.status === '完成' ? 'release' : 'snapshot'}">${escapeHtml(t.status)}</span></div>
            </div>`).join('') : '<div class="empty-hint">暂无后台任务。下载、安装、启动过程中的任务将显示在这里（进度 / 状态）。</div>'}
        </div>
      </div>
    </div>`;
}

/* ---------------- 工具 ---------------- */

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

/* 渐变裁剪文字加载指示（background-clip: text），用于下载页搜索 / 拉取加载中 */
function loadingText(label) {
  return `<div class="loading-clip">${escapeHtml(label)}</div>`;
}

/* ---------------- 启动 ---------------- */

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

(async function init() {
  try { state.config = await call('get_config'); } catch { /* 忽略 */ }

  // 监听后端下载 / 安装 / 加载器进度事件，写入任务队列。
  const listen = window.__TAURI__.event.listen;
  let dlTask = null, instTask = null, loaderTask = null;

  listen('download:progress', (e) => {
    const p = e.payload;
    if (p.phase === 'start') { dlTask = pushTask('原版版本下载', `${p.files} 个文件`); }
    else if (p.phase === 'file' && dlTask) { patchTask(dlTask, { detail: `${p.completed}/${p.total} · ${p.name}` }); }
    else if (p.phase === 'finish' && dlTask) { patchTask(dlTask, { status: '完成', detail: '下载完成' }); dlTask = null; }
    else if (p.phase === 'message' && dlTask) { patchTask(dlTask, { detail: p.message }); }
  });

  listen('install:progress', (e) => {
    const p = e.payload;
    if (p.phase === 'status') {
      if (!instTask) instTask = pushTask('内容安装', p.message);
      else patchTask(instTask, { detail: p.message });
    }
  });

  listen('loader:progress', (e) => {
    const p = e.payload;
    if (p.phase === 'status') {
      if (!loaderTask) loaderTask = pushTask('加载器安装', p.message);
      else patchTask(loaderTask, { detail: p.message });
    }
  });

  switchTab('play');
})();
