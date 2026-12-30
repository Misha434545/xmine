'use strict';

const THEMES = [
  { id: 'neotribal', name: 'Неотрайбал', bg: '#ece9e3', side: '#f0ede7', surface: '#d8d4cb', accent: '#0a0a0a', text: '#0a0a0a', mascot: 'cat' },
  { id: 'neotribal-blood', name: 'Неотрайбал · Кров', bg: '#0b0506', side: '#170809', surface: '#3a1013', accent: '#dc2626', text: '#f7eaea', mascot: 'fang' },
  { id: 'neotribal-ash', name: 'Неотрайбал · Попіл', bg: '#262626', side: '#323232', surface: '#4a4a4a', accent: '#d9d8d3', text: '#ecebe7', mascot: 'wolf' },
  { id: 'neotribal-acid', name: 'Неотрайбал · Кислота', bg: '#0a0d06', side: '#121809', surface: '#243012', accent: '#a3e635', text: '#eef7df', mascot: 'fang' },
  { id: 'neotribal-void', name: 'Неотрайбал · Безодня', bg: '#05040b', side: '#0b0918', surface: '#221c44', accent: '#c4b5fd', text: '#f3efff', mascot: 'eye' },
  { id: 'neotribal-frost', name: 'Неотрайбал · Іній', bg: '#071017', side: '#0d1c27', surface: '#1a3244', accent: '#bae6fd', text: '#effaff', mascot: 'wolf' },
  { id: 'monochrome', name: 'Чорно-білий', bg: '#ffffff', side: '#f4f4f4', surface: '#e6e6e6', accent: '#000000', text: '#000000', mascot: 'cat' },
  { id: 'cyberpunk', name: 'Кіберпанк', bg: '#11091c', side: '#1d0e30', surface: '#351a55', accent: '#ff2fb9', text: '#fdf4ff', mascot: 'eye' },
  { id: 'retro-crt', name: 'Ретро CRT', bg: '#041007', side: '#071c0c', surface: '#0e2e16', accent: '#4ade80', text: '#b9ffcb', mascot: 'pixel' },
  { id: 'arcane', name: 'Аркан', bg: '#120e1f', side: '#1b1530', surface: '#2d2350', accent: '#e5c158', text: '#f5efff', mascot: 'wolf' },
  { id: 'ocean', name: 'Океан', bg: '#071923', side: '#0c2a3a', surface: '#143c50', accent: '#22d3ee', text: '#e6fbff', mascot: 'eye' },
  { id: 'sakura', name: 'Сакура', bg: '#fdf4f6', side: '#f9e6ec', surface: '#f9d9e5', accent: '#ec4899', text: '#3b1f2b', mascot: 'cat' },
  { id: 'obsidian', name: 'Обсидіан', bg: '#090912', side: '#141428', surface: '#232344', accent: '#7c5cff', text: '#f3f2ff', mascot: 'cat' },
  { id: 'sunrise', name: 'Світанок', bg: '#f4f1ec', side: '#fffdf9', surface: '#f3e7db', accent: '#ea580c', text: '#241c18', mascot: 'wolf' },
  { id: 'neon', name: 'Неон', bg: '#05070e', side: '#0a1020', surface: '#10243c', accent: '#00e5ff', text: '#eafcff', mascot: 'pixel' },
  { id: 'bamboo', name: 'Бамбук', bg: '#12100c', side: '#1c1812', surface: '#34291d', accent: '#d98b4a', text: '#f7efe2', mascot: 'cat' },
  { id: 'midnight', name: 'Полічна ніч', bg: '#060e20', side: '#0b1934', surface: '#17325c', accent: '#eab308', text: '#eff6ff', mascot: 'eye' }
];

const VIEW_META = {
  home: ['Готові до пригоди?', 'Оберіть версію та запустіть гру одним натиском'],
  profile: ['Особистий кабінет', 'Твій скін, режим та перегляд гравців'],
  builds: ['Мої збірки', 'Створюй власні версії з модлоадером, OptiFine та модами'],
  versions: ['Версії та інстанси', 'Керування встановленими версіями й архівами'],
  mods: ['Каталог модів', 'Онлайн-пошук, версії, галерея та автоматичні залежності'],
  console: ['Жива консоль', 'Підготовка та вихід гри в реальному часі'],
  settings: ['Налаштування', 'Теми, анімації, продуктивність та сервер']
};

const app = {
  snapshot: null,
  cfg: {},
  view: 'home',
  logs: [],
  logFilter: 'all',
  mods: [],
  modFilter: 'all',
  modSearch: '',
  progressDetail: '',
  serverStatus: null
};

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function api(path, body) {
  const res = await fetch('/api' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return res.json();
}

function hexToRgb(hex) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
  return m ? `${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}` : '10, 10, 10';
}

function applyTheme(themeId, accent, animate = true) {
  const html = document.documentElement;
  if (animate && html.dataset.theme && html.dataset.theme !== themeId) {
    html.classList.add('theme-transition');
    setTimeout(() => html.classList.remove('theme-transition'), 500);
  }
  html.dataset.theme = themeId || 'neotribal';
  if (accent) {
    html.style.setProperty('--accent', accent);
    html.style.setProperty('--accent-rgb', hexToRgb(accent));
  }
  html.dataset.animations = app.cfg.animations === false ? 'off' : 'on';
  renderMascot(themeId);
  renderThemeGallery();
  updateSwatches();
}

function renderMascot(themeId) {
  const t = THEMES.find(x => x.id === themeId) || THEMES[0];
  const m = XM_MASCOTS[t.mascot] || XM_MASCOTS.cat;
  const svg = $('mascotSvg');
  if (svg) svg.innerHTML = m.svg;
  const cap = $('mascotCaption');
  if (cap) cap.textContent = `${m.name} · ${t.name}`;
}

function toast(text, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = text;
  $('toastStack').appendChild(el);
  setTimeout(() => { el.classList.add('hide'); setTimeout(() => el.remove(), 320); }, 4200);
}

function burst(btn) {
  if (app.cfg.animations === false) return;
  const r = btn.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  for (let i = 0; i < 18; i++) {
    const p = document.createElement('i');
    p.className = 'burst-particle';
    const angle = (Math.PI * 2 * i) / 18 + Math.random() * .3;
    const dist = 55 + Math.random() * 85;
    p.style.left = cx + 'px'; p.style.top = cy + 'px';
    p.style.width = p.style.height = (4 + Math.random() * 6) + 'px';
    p.style.setProperty('--dx', Math.cos(angle) * dist + 'px');
    p.style.setProperty('--dy', Math.sin(angle) * dist + 'px');
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 760);
  }
}

function setView(view) {
  if (!VIEW_META[view]) view = 'home';
  app.view = view;
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + view));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  const idx = ['home', 'profile', 'builds', 'versions', 'mods'].indexOf(view);
  $('navIndicator').style.transform = `translateY(${Math.max(0, idx) * 64}px)`;
  document.documentElement.dataset.viewConsole = String(view === 'console');
  $('pageTitle').textContent = VIEW_META[view][0];
  $('pageSubtitle').textContent = VIEW_META[view][1];
  if (view === 'mods') initModsView();
  if (view === 'settings') renderSettings();
  if (view === 'versions') renderVersions();
  if (view === 'builds') renderBuilds();
  if (view === 'profile') loadProfile();
}

function selectedInstance() {
  const list = app.snapshot?.instances || [];
  return list.find(i => i.id === app.cfg.selectedInstance) || list[0] || null;
}

function renderAll() {
  if (!app.snapshot) return;
  app.cfg = app.snapshot.config || app.cfg;
  applyTheme(app.cfg.theme, app.cfg.accent, false);
  $('accountName').textContent = app.snapshot.account?.username || app.cfg.username;
  $('avatar').textContent = (app.snapshot.account?.username || 'M')[0].toUpperCase();
  renderHome();
  renderVersions();
  renderBuilds();
  renderSettings();
  renderServerSelectors();
  if (app.view === 'mods') initModsView();
  if (profileData) applySkinViewers();
  refreshServerStatus();
}

function renderHome() {
  const inst = selectedInstance();
  const st = app.snapshot.status || {};
  if (!inst) return;

  $('heroBadge').textContent = `${inst.loader} ${inst.mcVersion}`.toUpperCase();
  $('heroLoader').textContent = `${inst.mods?.enabled ?? 0} МОДІВ`;
  $('heroTitle').textContent = inst.name;
  $('heroDesc').textContent = inst.subtitle + (inst.ready ? ' — усе готово до запуску.' : ' — буде підготовлено автоматично при першому запуску.');

  $('heroTags').innerHTML = [
    `<span class="tag">${esc(inst.loader)} ${esc(inst.mcVersion)}</span>`,
    `<span class="tag alt">Java ${inst.javaMajor}</span>`,
    `<span class="tag">${inst.mods?.enabled ?? 0} активних модів</span>`,
    !inst.ready ? '<span class="tag alt">Автоустановка</span>' : ''
  ].join('');

  $('pillText').textContent = inst.name;
  $('pillDot').classList.toggle('pending', !inst.ready);

  const ramGb = (app.cfg.ramMB / 1024).toFixed(app.cfg.ramMB % 1024 ? 1 : 0);
  const stats = [
    { icon: '<path d="M4 6h16v12H4V6Zm2 2v8h12V8H6Zm2 2h8v4H8v-4Z"/>', val: `${ramGb} ГБ`, label: 'Виділено RAM' },
    { icon: '<path d="M10 3a3 3 0 0 1 4.9 2.3V7h2A3 3 0 0 1 20 10v1h1a2 2 0 0 1 0 4h-1v1a3 3 0 0 1-3 3h-2v1.7A3 3 0 0 1 10 23a3 3 0 0 1-3-3v-2H5a3 3 0 0 1-3-3v-2H1a2 2 0 0 1 0-4h1V9a3 3 0 0 1 3-3h2V5.3A3 3 0 0 1 10 3Z"/>', val: inst.mods?.total ?? 0, label: 'Модів в інстансі' },
    { icon: '<path d="M12 2 21 7v10l-9 5-9-5V7l9-5Z"/>', val: (app.snapshot.versions || []).length, label: 'Версій виявлено' },
    { icon: '<path d="M12 3a9 9 0 1 0 9 9h-2a7 7 0 1 1-7-7V3Zm0 4v5l3.5 2 .9-1.5-2.9-1.7V7H12Z"/>', val: st.startedAt ? 'Грає' : 'Готовий', label: 'Поточний стан' }
  ];
  $('statsRow').innerHTML = stats.map(s => `
    <div class="stat-card"><span class="stat-icon"><svg viewBox="0 0 24 24">${s.icon}</svg></span>
      <span class="stat-info"><strong>${esc(s.val)}</strong><small>${esc(s.label)}</small></span></div>`).join('');

  const btn = $('playBtn'), label = $('playLabel'), icon = $('playIcon'), prog = $('playProgress');
  btn.classList.remove('busy', 'running');
  icon.classList.remove('spin');
  document.body.classList.toggle('launching', st.status === 'preparing' || st.status === 'running');
  if (st.status === 'preparing') {
    btn.classList.add('busy'); icon.classList.add('spin');
    icon.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 10 10h-2a8 8 0 1 1-8-8V2Z"/></svg>';
    label.textContent = 'Підготовка…';
    prog.style.width = (st.progress || 0) + '%';
  } else if (st.status === 'running') {
    btn.classList.add('running');
    icon.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6V5Zm8 0h4v14h-4V5Z"/></svg>';
    label.textContent = 'Зупинити гру';
    prog.style.width = '0%';
  } else {
    icon.innerHTML = '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5L7 4.5Z"/></svg>';
    label.textContent = st.status === 'error' ? 'Спробувати ще' : 'Запустити гру';
    prog.style.width = '0%';
  }
  const statusLine = $('statusLine');
  statusLine.classList.toggle('error', st.status === 'error');
  if (st.status === 'preparing') statusLine.textContent = `${st.stage || 'Підготовка'} · ${st.progress || 0}% ${app.progressDetail}`;
  else if (st.status === 'running') statusLine.textContent = `Minecraft запущено (PID ${st.pid}) — приємної гри!`;
  else if (st.status === 'error') statusLine.textContent = st.lastError || 'Сталася помилка запуску';
  else statusLine.textContent = inst.ready ? 'Усе готово до запуску · XmIne без реклами та зайвих процесів' : 'Перший запуск підготує версію та розпакує інстанс автоматично';
}

/* === Server online status === */
function renderServerSelectors() {
  $('serverAddressInline').value = app.cfg.serverAddress || '';
  $('serverAddressInput').value = app.cfg.serverAddress || '';
  $('serverName').textContent = app.cfg.serverName || app.cfg.serverAddress || '—';
}

async function refreshServerStatus(force = false) {
  const address = (app.cfg.serverAddress || '').trim();
  if (!address) {
    $('onlineChipText').textContent = 'Сервер не вказано';
    $('onlineDot').classList.add('off');
    $('serverOnlineNum').textContent = '—';
    $('serverMeta').textContent = 'Вкажи адресу сервера в налаштуваннях';
    return;
  }
  $('onlineChipText').textContent = 'Онлайн: …';
  try {
    const st = await api(`/server/status?address=${encodeURIComponent(address)}${force ? '&force=1' : ''}`);
    app.serverStatus = st;
    const online = Number(st.players?.online) || 0;
    const max = Number(st.players?.max) || 0;
    $('onlineChipText').textContent = st.online ? `Онлайн: ${online}${max ? ' / ' + max : ''}` : 'Сервер офлайн';
    $('onlineDot').classList.toggle('off', !st.online);
    $('serverOnlineNum').textContent = st.online ? String(online) : '0';
    $('serverMaxLabel').textContent = max ? ` / ${max} максимум` : '';
    $('serverBarFill').style.width = (max ? Math.min(100, online / max * 100) : (st.online ? 12 : 0)) + '%';
    $('serverName').textContent = app.cfg.serverName && app.cfg.serverName !== 'Обраний сервер' ? app.cfg.serverName : address;
    const bits = [];
    if (st.online) {
      if (st.version) bits.push(`Java ${st.version}`);
      if (st.latency != null) bits.push(`Пінг ${st.latency} мс`);
      if (st.motd) bits.push(st.motd.slice(0, 90));
    } else {
      bits.push(st.error || 'Сервер не відповідає на статус-запит');
    }
    $('serverMeta').textContent = bits.join('  ·  ');
  } catch {
    if (app.serverStatus && app.serverStatus.online) {
      const online = Number(app.serverStatus.players?.online) || 0;
      const max = Number(app.serverStatus.players?.max) || 0;
      $('onlineChipText').textContent = `Онлайн: ${online}${max ? ' / ' + max : ''}`;
      $('onlineDot').classList.remove('off');
      $('serverOnlineNum').textContent = String(online);
      $('serverMaxLabel').textContent = max ? ` / ${max} максимум` : '';
      $('serverMeta').textContent = 'Останній відомий статус · оновлення тимчасово недоступне';
    } else {
      $('onlineChipText').textContent = 'Онлайн: помилка';
      $('onlineDot').classList.add('off');
      $('serverMeta').textContent = 'Не вдалося отримати статус сервера';
    }
  }
}

function renderVersions() {
  const list = app.snapshot?.instances || [];
  $('instanceGrid').innerHTML = list.map(i => `
    <div class="instance-card ${i.id === app.cfg.selectedInstance ? 'selected' : ''}" style="--inst-accent:${esc(i.accent)}">
      <div class="inst-top">
        <div class="inst-icon">${esc(i.loader === 'NeoForge' ? 'NF' : i.loader === 'Fabric' ? 'FB' : 'MC')}</div>
        <div style="display:flex;align-items:center;gap:4px">
          <button class="inst-delete" data-delete="${esc(i.id)}" title="Видалити версію/збірку">
            <svg viewBox="0 0 24 24"><path d="M6 7h12v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7Zm3-4h6l1 2h4v2H4V5h4l1-2Zm2 6v9h2V9h-2Zm4 0v9h2V9h-2Z"/></svg>
          </button>
          <span class="inst-badge ${i.ready ? '' : 'pending'}">${i.ready ? 'ГОТОВО' : 'ПОТРЕБУЄ ПІДГОТОВКИ'}</span>
        </div>
      </div>
      <div class="inst-name">${esc(i.name)}</div>
      <div class="inst-sub">${esc(i.subtitle)}</div>
      <div class="inst-meta">
        <span>${esc(i.loader)} ${esc(i.mcVersion)}</span><span>Java ${i.javaMajor}</span>
        <span>${i.mods.enabled} активних модів</span>
        ${i.imported ? '<span>Розпаковано</span>' : '<span>У ZIP-архіві</span>'}
      </div>
      <div class="inst-actions">
        <button class="accent-btn" data-select="${esc(i.id)}">${i.id === app.cfg.selectedInstance ? '✓ Вибрано' : 'Вибрати'}</button>
        <button class="ghost-btn" data-launch-inst="${esc(i.id)}">Запустити</button>
      </div>
    </div>`).join('');

  const onboarding = $('onboardingHint');
  if (onboarding) onboarding.hidden = list.some(i => i.ready);

  const zip = app.snapshot?.detectedZip;
  $('detectedZip').innerHTML = zip
    ? `Виявлено на ПК: <code>${esc(zip)}</code> <button class="chip" id="quickImportDetected">Імпортувати зараз</button>`
    : 'Архів не виявлено автоматично — обери ZIP-файл вручну або перетягни його у вікно.';
  const quick = $('quickImportDetected');
  if (quick) quick.onclick = () => doImport(zip);
}

function renderThemeGallery() {
  const el = $('themeGallery');
  if (!el) return;
  el.innerHTML = THEMES.map(t => `
    <button class="theme-card ${app.cfg.theme === t.id ? 'active' : ''}" data-theme-id="${t.id}"
      style="--preview-bg:${t.bg};--preview-side:${t.side};--preview-surface:${t.surface};--preview-accent:${t.accent};--preview-text:${t.text}">
      <div class="theme-preview"><div class="tp-side"><i></i><i></i><i></i></div>
        <div class="tp-main"><div class="tp-hero"></div><div class="tp-btn"></div></div></div>
      <span class="theme-check">✓</span><span class="theme-card-name">${t.name}</span>
    </button>`).join('');
  el.querySelectorAll('.theme-card').forEach(card => card.onclick = () => {
    const t = THEMES.find(x => x.id === card.dataset.themeId);
    saveConfig({ theme: t.id, accent: t.accent });
    toast(`Тема «${t.name}» застосована`, 'success');
  });
}

function updateSwatches() {
  document.querySelectorAll('#accentSwatches .swatch:not(.custom-swatch)').forEach(s => {
    s.classList.toggle('active', s.dataset.color.toLowerCase() === (app.cfg.accent || '').toLowerCase());
  });
  const picker = $('accentPicker');
  if (picker && app.cfg.accent) picker.value = app.cfg.accent;
}

function renderSettings() {
  renderThemeGallery();
  updateSwatches();
  $('ramSlider').value = app.cfg.ramMB || 8192;
  $('ramValue').textContent = ((app.cfg.ramMB || 8192) / 1024).toFixed(app.cfg.ramMB % 1024 ? 1 : 0) + ' ГБ';
  $('ramHint').textContent = app.cfg.ramMB >= 12288
    ? 'Багато пам’яті — добре для великих модпаків, але залиш RAM для системи'
    : app.cfg.ramMB <= 4096 ? 'Мало для 41 мода — рекомендовано 6–8 ГБ' : 'Рекомендовано 6–8 ГБ для великих модпаків';
  $('animationsToggle').checked = app.cfg.animations !== false;
  $('usernameInput').value = app.cfg.username || 'Mansmana';
  $('windowSizeSelect').value = app.cfg.windowSize || '1280x720';
  $('javaPathInput').value = app.cfg.javaPath === 'auto' ? '' : (app.cfg.javaPath || '');
  $('fullscreenToggle').checked = !!app.cfg.fullscreen;
  $('closeOnLaunchToggle').checked = !!app.cfg.closeOnLaunch;
  $('serverAddressInput').value = app.cfg.serverAddress || '';
  const cfInput = $('cfApiKeyInput');
  if (cfInput) cfInput.value = app.cfg.curseforgeApiKey || '';

  const s = app.snapshot || {};
  $('systemInfo').innerHTML = [
    ['Лаунчер', 'XmIne 1.0.0 · окремий застосунок'],
    ['Папка Minecraft', s.minecraftDir || '—'],
    ['Java', s.javaCandidates || '—'],
    ['Активний інстанс', selectedInstance()?.name || '—'],
    ['Стилів', THEMES.length + ' + свій акцент']
  ].map(([k, v]) => `<div class="info-line"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join('');
}

async function saveConfig(patch) {
  app.cfg = { ...app.cfg, ...patch };
  applyTheme(app.cfg.theme, app.cfg.accent);
  const res = await api('/config', patch);
  if (res.config) app.cfg = res.config;
  renderHome(); renderVersions(); renderServerSelectors();
  if ('serverAddress' in patch) refreshServerStatus(true);
}

async function loadMods() {
  const inst = selectedInstance();
  if (!inst) return;
  const res = await api('/mods?instance=' + encodeURIComponent(inst.id));
  app.mods = res.mods || [];
  $('modsInstanceName').textContent = `Інстанс: ${inst.name} · ${inst.gameDir}`;
  renderMods();
}

function renderMods() {
  $('modsCount').textContent = app.mods.length;
  const q = app.modSearch.trim().toLowerCase();
  const list = app.mods.filter(m => {
    if (app.modFilter === 'enabled' && !m.enabled) return false;
    if (app.modFilter === 'disabled' && m.enabled) return false;
    return !q || m.name.toLowerCase().includes(q) || m.raw.toLowerCase().includes(q);
  });
  if (!list.length) {
    $('modsGrid').innerHTML = '<div class="empty-state">Модів не знайдено. Спочатку імпортуйте або запустіть інстанс із модами.</div>';
    return;
  }
  $('modsGrid').innerHTML = list.map(m => `
    <div class="mod-card ${m.enabled ? '' : 'disabled'}">
      <div class="mod-icon">${esc(m.name.slice(0, 2).toUpperCase())}</div>
      <div class="mod-info"><strong title="${esc(m.raw)}">${esc(m.name)}</strong>
        <small>${(m.size / 1048576).toFixed(1)} МБ · ${m.enabled ? 'увімкнено' : 'вимкнено'}</small></div>
      <label class="switch"><input type="checkbox" data-mod="${esc(m.file)}" ${m.enabled ? 'checked' : ''}><span></span></label>
    </div>`).join('');
  $('modsGrid').querySelectorAll('input[data-mod]').forEach(cb => {
    cb.onchange = async () => {
      await api('/mods/toggle', { instance: selectedInstance().id, file: cb.dataset.mod });
      toast(cb.checked ? 'Мод увімкнено' : 'Мод вимкнено', 'success');
      loadMods(); renderHome();
    };
  });
}

function appendLog(entry) {
  app.logs.push(entry);
  if (app.logs.length > 1500) app.logs.splice(0, app.logs.length - 1500);
  const empty = $('consoleEmpty');
  if (empty) empty.remove();
  if (app.logFilter !== 'all' && entry.level !== app.logFilter) return;
  const body = $('consoleBody');
  const d = new Date(entry.time || Date.now());
  const line = document.createElement('div');
  line.className = `log-line ${entry.level}`;
  line.innerHTML = `<span class="log-time">${d.toTimeString().slice(0, 8)}</span><span class="log-tag">${esc(entry.level)}</span><span class="log-text">${esc(entry.text)}</span>`;
  body.appendChild(line);
  while (body.children.length > 1500) body.firstElementChild.remove();
  if ($('autoScroll').checked) body.scrollTop = body.scrollHeight;
}

function clearConsole() {
  app.logs = [];
  $('consoleBody').innerHTML = '<div class="console-empty" id="consoleEmpty">Консоль очікує запуску гри…</div>';
}

function doImport(zipPath) {
  if (!zipPath) { toast('Вкажи шлях до ZIP-архіву', 'error'); return; }
  $('importProgress').hidden = false;
  $('importFill').style.width = '0%';
  $('importProgressText').textContent = 'Початок розпакування…';
  api('/import', { zipPath }).then(res => {
    if (res.error) toast(res.error, 'error');
  });
}

function handleLaunchButton() {
  const st = app.snapshot?.status || {};
  if (st.status === 'preparing') return;
  if (st.status === 'running') { api('/stop').then(() => toast('Запит на зупинку гри надіслано')); return; }
  const inst = selectedInstance();
  if (!inst) return;
  burst($('playBtn'));
  api('/launch', { instance: inst.id }).then(res => { if (res.error) toast(res.error, 'error'); });
}

function connectEvents() {
  const es = new EventSource('/api/events');
  es.addEventListener('snapshot', e => { app.snapshot = JSON.parse(e.data); renderAll(); });
  es.addEventListener('state', e => {
    const st = JSON.parse(e.data);
    if (!app.snapshot) app.snapshot = {};
    const prev = app.snapshot.status?.status;
    app.snapshot.status = st;
    renderHome();
    if (st.status === 'running' && prev !== 'running' && app.cfg.closeOnLaunch) {
      setTimeout(() => window.xmine ? window.xmine.close() : window.close(), 1500);
    }
    if (st.status === 'error' && st.lastError) toast(st.lastError, 'error');
  });
  es.addEventListener('progressDetail', e => { app.progressDetail = JSON.parse(e.data).detail || ''; renderHome(); });
  es.addEventListener('log', e => appendLog(JSON.parse(e.data)));
  es.addEventListener('config', e => { app.cfg = JSON.parse(e.data); applyTheme(app.cfg.theme, app.cfg.accent, false); renderHome(); });
  es.addEventListener('toast', e => { const t = JSON.parse(e.data); toast(t.text, t.type); });
  es.addEventListener('buildProgress', e => {
    const p = JSON.parse(e.data);
    $('buildInstallProgress').hidden = false;
    $('buildInstallFill').style.width = (p.progress || 0) + '%';
    $('buildInstallText').textContent = `${p.stage || ''} ${p.detail || ''} · ${p.progress || 0}%`;
  });
  es.addEventListener('modInstallProgress', e => {
    const p = JSON.parse(e.data);
    toast(`Завантаження модів: ${p.progress}% (${p.detail || ''})`, 'info');
  });
  es.addEventListener('installProgress', e => {
    const p = JSON.parse(e.data);
    $('versionInstallProgress').hidden = false;
    $('versionFill').style.width = (p.progress || 0) + '%';
    $('versionProgressText').textContent = `Minecraft ${p.version}: ${p.stage || ''} ${p.detail || ''} · ${p.progress || 0}%`;
  });
  es.addEventListener('importProgress', e => {
    const p = JSON.parse(e.data);
    $('importProgress').hidden = false;
    $('importFill').style.width = (p.progress || 0) + '%';
    $('importProgressText').textContent = `${p.stage || ''} ${p.detail || ''} · ${p.progress || 0}%`;
  });
}

async function loadManifest() {
  try {
    const m = await api('/manifest');
    app.mcManifest = m;
    populateVersionSelects();
    const sel = $('mcVersionSelect');
    if (!sel || !m.releases || !m.releases.length) return;
    sel.innerHTML = m.releases.map((v, i) =>
      `<option value="${esc(v.id)}" ${i === 0 ? 'selected' : ''}>Minecraft ${esc(v.id)}${i === 0 ? ' (найновіша)' : ''}</option>`
    ).join('');
  } catch {
    const sel = $('mcVersionSelect');
    if (sel) sel.innerHTML = '<option value="1.21.1">Minecraft 1.21.1</option>';
  }
}

/* === Interactive mascot, tribal trail & delete === */
let lastTrail = 0;
function initInteractivity() {
  const root = document.documentElement;
  const trail = $('cursorTrail');
  window.addEventListener('mousemove', e => {
    const gx = Math.max(-7, Math.min(7, (e.clientX / window.innerWidth - .5) * 14));
    const gy = Math.max(-5, Math.min(5, (e.clientY / window.innerHeight - .5) * 10));
    root.style.setProperty('--gaze-x', gx.toFixed(1) + 'px');
    root.style.setProperty('--gaze-y', gy.toFixed(1) + 'px');
    const theme = app.cfg.theme;
    const now = Date.now();
    if (app.cfg.animations !== false && /^(neotribal|monochrome)/.test(theme) && now - lastTrail > 95) {
      lastTrail = now;
      const s = document.createElement('i');
      s.className = 'cursor-spark';
      s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px';
      trail.appendChild(s);
      setTimeout(() => s.remove(), 580);
    }
  }, { passive: true });
  const stage = $('mascotStage');
  stage.addEventListener('click', () => {
    stage.animate([{ transform:'scale(1)' },{ transform:'scale(1.07) rotate(3deg)' },{ transform:'scale(1)' }], { duration: 420, easing: 'ease-out' });
    viewers.home && viewers.home.pulse();
    viewers.cabinet && viewers.cabinet.pulse();
  });
}

let deleteTarget = null;
function openDeleteModal(instanceId) {
  const inst = (app.snapshot?.instances || []).find(i => i.id === instanceId);
  if (!inst) return;
  deleteTarget = instanceId;
  $('deleteModalText').textContent = `«${inst.name}» та всі його файли в ${inst.gameDir} будуть видалені з цього ПК. Спільні бібліотеки й асети залишаться.`;
  $('deleteModal').hidden = false;
}

/* === Personal Cabinet & Skins === */
const viewers = { home: null, cabinet: null, lookup: null };
let profileData = null;

function initViewers() {
  viewers.home = new SkinViewer($('homeSkinCanvas'), { zoom: 3.8 });
  viewers.cabinet = new SkinViewer($('cabinetSkinCanvas'), { zoom: 6.8 });
  viewers.lookup = new SkinViewer($('lookupSkinCanvas'), { zoom: 3.4 });
  Object.values(viewers).forEach(v => v.start());
  $('homeAvatarCard').addEventListener('click', () => {
    setView('profile');
    Object.values(viewers).forEach(v => v.pulse());
  });
}

function applySkinViewers() {
  const url = profileData ? (profileData.mySkin?.url || profileData.activeSkinUrl) : null;
  viewers.home && viewers.home.setSkin(url);
  viewers.cabinet && viewers.cabinet.setSkin(url);
}

async function loadProfile() {
  try {
    profileData = await api('/profile');
    const cfg = profileData.config;
    $('cabinetName').textContent = profileData.account?.username || cfg.username;
    $('cabinetNickInput').value = profileData.account?.username || cfg.username;
    $('cabinetUuid').textContent = profileData.account?.uuid || '—';
    const modeNames = { tlauncher: 'TLauncher / Спільнота', official: 'Офіційні (Mojang)', solo: 'Соло' };
    const my = profileData.mySkin || {};
    $('cabinetBadges').innerHTML = [
      `<span class="tag">${esc(modeNames[cfg.skinMode] || cfg.skinMode)}</span>`,
      `<span class="tag alt">${my.bound ? 'Скін за ніком' : (cfg.activeSkin ? 'Свій скін' : 'Стандартний Стів')}</span>`
    ].join('');
    $('cabinetSkinSource').innerHTML = cfg.skinMode === 'solo'
      ? 'Показано локальний скін (режим «Соло»).'
      : my.bound
      ? `Зараз показано <strong>${cfg.skinMode === 'official' ? 'офіційний скін Mojang' : 'скін TLauncher'}</strong> для ніка <strong>${esc(my.nick)}</strong>. Перемкни режим, щоб побачити інший скін.`
      : `Скін для ніка <strong>${esc(my.nick || cfg.username)}</strong> не знайдено — показано локальний.`;
    $('cabinetStats').innerHTML = [
      `<div class="cab-stat"><strong>${cfg.launches || 0}</strong><small>Запусків гри</small></div>`,
      `<div class="cab-stat"><strong>${(cfg.ramMB / 1024).toFixed(0)} ГБ</strong><small>Виділено RAM</small></div>`
    ].join('');
    document.querySelectorAll('#skinModeList .mode-card').forEach(b => b.classList.toggle('active', b.dataset.mode === cfg.skinMode));
    $('lookupModeLabel').textContent = modeNames[cfg.skinMode] || cfg.skinMode;
    $('identityNick').value = cfg.skinMode === 'official' ? (cfg.officialNick || '') : (cfg.tlauncherNick || '');
    $('identityModeLabel').textContent = cfg.skinMode === 'official' ? 'Офіційний Mojang' : cfg.skinMode === 'solo' ? 'Соло' : 'TLauncher';
    $('identityHint').textContent = cfg.skinMode === 'official'
      ? 'Вкажи нік свого офіційного акаунта Mojang — скін прив’язаний до ніка й автоматично підтягується з Mojang.'
      : cfg.skinMode === 'tlauncher'
      ? 'Вкажи свій нік TLauncher — скін підтягується з публічного реєстру за ніком.'
      : 'У режимі «Соло» зовнішні ніки не використовуються — показується лише завантажений локальний скін.';
    $('identityNick').disabled = cfg.skinMode === 'solo';
    $('identitySaveBtn').disabled = cfg.skinMode === 'solo';
    $('skinCount').textContent = `${profileData.skins.length} скінів`;
    $('skinLibrary').innerHTML = profileData.skins.length ? profileData.skins.map(s => `
      <div class="skin-card ${cfg.activeSkin === s.file ? 'active' : ''}">
        <button class="skin-card-del" data-del-skin="${esc(s.file)}" title="Видалити скін">×</button>
        <img src="${esc(s.url)}" alt="${esc(s.name)}">
        <span class="skin-card-name">${esc(s.name)}</span>
      </div>`).join('')
      : '<div class="empty-state">Ще немає завантажених скінів. Натисни «Завантажити скін» (PNG 64×64 / 64×128 / HD).</div>';
    applySkinViewers();
  } catch (err) { toast(err.message, 'error'); }
}

async function uploadSkinFile(file, dataBase64) {
  try {
    const res = await api('/skins/upload', { filename: file, dataBase64 });
    if (res.error) throw new Error(res.error);
    toast('Скін завантажено й застосовано', 'success');
    await loadProfile();
    Object.values(viewers).forEach(v => v.pulse());
  } catch (err) { toast(err.message, 'error'); }
}

async function pickSkin() {
  if (window.xmine && window.xmine.pickSkin) {
    const f = await window.xmine.pickSkin();
    if (f) uploadSkinFile(f.name, f.dataBase64);
  } else {
    $('skinFileInput').click();
  }
}

async function lookupPlayer() {
  const nick = $('lookupNick').value.trim();
  if (!nick) { toast('Введи нікнейм гравця', 'error'); return; }
  try {
    const r = await api(`/skins/player?nick=${encodeURIComponent(nick)}&mode=${encodeURIComponent(app.cfg.skinMode || 'tlauncher')}`);
    $('lookupResult').hidden = false;
    viewers.lookup.setSkin(r.found ? r.url : null);
    $('lookupInfo').innerHTML = `<strong>${esc(r.nick)}</strong><small>${esc(r.note || `Скін знайдено · джерело: ${r.source}`)}</small>`;
  } catch (err) { toast(err.message, 'error'); }
}

/* === Builds & Online Mod Catalog === */
app.loaderChoice = 'neoforge';
app.modSource = 'modrinth';
app.selectedBuildId = '';
app.modDetail = null;
app.modResults = [];
app.mcManifest = null;

function populateVersionSelects() {
  const releases = app.mcManifest && app.mcManifest.releases ? app.mcManifest.releases : [];
  if (!releases.length) return;
  const html = releases.map(v => `<option value="${esc(v.id)}" ${v.id === '1.21.1' ? 'selected' : ''}>Minecraft ${esc(v.id)}</option>`).join('');
  $('buildMcSelect').innerHTML = html;
}

function renderBuilds() {
  const builds = app.snapshot?.builds || [];
  const grid = $('buildsGrid');
  if (!grid) return;
  if (!builds.length) {
    grid.innerHTML = '<div class="build-empty">Ще немає власних збірок. Натисни «Створити збірку», обери версію Minecraft, завантажувач та OptiFine — і додай моди з каталогу.</div>';
  } else {
    grid.innerHTML = builds.map(b => `
      <div class="build-card ${app.cfg.selectedInstance === 'build:' + b.id ? 'selected' : ''}">
        <div class="build-card-top">
          <div class="build-loader-icon">${esc(b.loader.toUpperCase())}</div>
          <span class="inst-badge ${b.installed ? '' : 'pending'}">${b.installed ? 'ВСТАНОВЛЕНО' : 'НЕ ВСТАНОВЛЕНО'}</span>
        </div>
        <h3>${esc(b.name)}</h3>
        <div class="build-card-meta">
          <span class="tag">Minecraft ${esc(b.mcVersion)}</span>
          <span class="tag alt">${esc(b.loader)}</span>
          ${b.optifine ? '<span class="tag">OptiFine</span>' : ''}
          <span class="tag">${(b.mods || []).length} модів</span>
        </div>
        <div class="build-card-actions">
          ${b.installed ? `<button class="accent-btn" data-build-select="${esc(b.id)}">Вибрати</button>` : `<button class="accent-btn" data-build-install="${esc(b.id)}">Встановити</button>`}
          <button class="ghost-btn" data-build-mods="${esc(b.id)}">Моди</button>
          <button class="inst-delete" data-build-del="${esc(b.id)}" title="Видалити збірку">
            <svg viewBox="0 0 24 24"><path d="M6 7h12v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7Zm3-4h6l1 2h4v2H4V5h4l1-2Zm2 6v9h2V9h-2Zm4 0v9h2V9h-2Z"/></svg>
          </button>
        </div>
      </div>`).join('');
  }
  renderModBuildSelect();
}

function renderModBuildSelect() {
  const builds = app.snapshot?.builds || [];
  const sel = $('modBuildSelect');
  if (!sel) return;
  if (!builds.length) {
    sel.innerHTML = '<option value="">Спочатку створіть збірку</option>';
    app.selectedBuildId = '';
  } else {
    if (!builds.some(b => b.id === app.selectedBuildId)) app.selectedBuildId = builds[0].id;
    sel.innerHTML = builds.map(b => `<option value="${esc(b.id)}" ${b.id === app.selectedBuildId ? 'selected' : ''}>${esc(b.name)} · ${esc(b.mcVersion)} ${esc(b.loader)}</option>`).join('');
  }
  const b = builds.find(x => x.id === app.selectedBuildId);
  $('modFilterInfo').textContent = b
    ? `Підбір модів для: Minecraft ${b.mcVersion} · ${b.loader}${app.modSource === 'curseforge' ? ' · CurseForge' : ' · Modrinth'}`
    : 'Для завантаження модів спочатку створіть збірку у вкладці «Збірки».';
  renderInstalledMods();
}

function renderInstalledMods() {
  const el = $('installedModsList');
  if (!el) return;
  const b = (app.snapshot?.builds || []).find(x => x.id === app.selectedBuildId);
  const mods = b ? (b.mods || []) : [];
  $('installedModsCount').textContent = String(mods.length);
  el.innerHTML = mods.length ? mods.map(m => `
    <div class="installed-mod-row">
      <strong>${esc(m.name)}</strong>
      <span class="dep-count">${esc(m.fileName)} · ${(m.dependencies || []).length} залежн.</span>
      <button data-remove-mod="${esc(m.versionId)}" data-mod-file="${esc(m.fileName)}" title="Видалити мод">×</button>
    </div>`).join('')
    : '<div class="empty-state">У цій збірці ще немає модів. Знайди їх онлайн вище.</div>';
}

async function searchOnlineMods() {
  const b = (app.snapshot?.builds || []).find(x => x.id === app.selectedBuildId);
  const q = $('modSearchInput').value.trim();
  const resEl = $('modResults');
  resEl.innerHTML = '<div class="empty-state">Пошук модів…</div>';
  try {
    const params = new URLSearchParams({ q, source: app.modSource });
    if (b) { params.set('mc', b.mcVersion); params.set('loader', b.loader); }
    const r = await api(`/mods/search?${params}`);
    if (!r.hits || !r.hits.length) {
      resEl.innerHTML = `<div class="empty-state">Нічого не знайдено${app.modSource === 'curseforge' && !app.cfg.curseforgeApiKey ? ' (для CurseForge додай API-ключ у Налаштуваннях)' : ''}.</div>`;
      return;
    }
    app.modResults = r.hits;
    resEl.innerHTML = r.hits.map(m => `
      <div class="mod-result-card" data-mod-source="${esc(m.source)}" data-mod-id="${esc(m.id)}">
        ${m.icon ? `<img class="mod-result-icon" src="${esc(m.icon)}" alt="">` : '<div class="mod-result-icon"></div>'}
        <div class="mod-result-info">
          <strong>${esc(m.title)}</strong>
          <p>${esc(m.summary || '')}</p>
          <div class="mod-result-meta">
            <span>${esc(m.source === 'curseforge' ? 'CurseForge' : 'Modrinth')}</span>
            ${m.downloads ? `<span>↓ ${(m.downloads / 1000).toFixed(0)}k</span>` : ''}
            ${(m.versions || []).slice(0, 2).map(v => `<span>${esc(v)}</span>`).join('')}
          </div>
        </div>
      </div>`).join('');
    $('modDetailPanel').hidden = true;
  } catch (err) {
    resEl.innerHTML = `<div class="empty-state">Помилка пошуку: ${esc(err.message)}</div>`;
  }
}

function stripMd(md) {
  return String(md || '')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/^#{1,6}\s+(.+)$/gm, '<strong>$1</strong>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .split(/\n{2,}/).map(p => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
}

async function openModDetail(source, id) {
  const b = (app.snapshot?.builds || []).find(x => x.id === app.selectedBuildId);
  const panel = $('modDetailPanel');
  panel.hidden = false;
  panel.innerHTML = '<div class="empty-state">Завантаження опису та версій…</div>';
  try {
    const d = await api(`/mods/project?source=${encodeURIComponent(source)}&id=${encodeURIComponent(id)}&mc=${encodeURIComponent(b ? b.mcVersion : '')}&loader=${encodeURIComponent(b ? b.loader : '')}`);
    app.modDetail = d;
    const versions = d.versionsList || [];
    const sourceName = source === 'curseforge' ? 'CurseForge' : 'Modrinth';
    panel.innerHTML = `
      <div class="mod-detail-head">
        ${d.icon ? `<img src="${esc(d.icon)}" alt="">` : ''}
        <div style="flex:1">
          <h3>${esc(d.title)}</h3>
          <p>${esc(d.summary || '')}</p>
          <div class="mod-result-meta" style="margin-top:8px">
            <span>${sourceName}</span>${d.downloads ? `<span>↓ ${(d.downloads / 1000).toFixed(0)}k завантажень</span>` : ''}
            ${d.url ? `<a href="${esc(d.url)}" target="_blank" rel="noopener" style="color:var(--accent)">Відкрити на ${sourceName}</a>` : ''}
          </div>
        </div>
        <button class="icon-btn" id="closeModDetail" title="Закрити">×</button>
      </div>
      ${d.gallery && d.gallery.length ? `<div class="field-label">Галерея</div><div class="mod-gallery">${d.gallery.map(g => `<img src="${esc(g.url)}" title="${esc(g.title || '')}" alt="">`).join('')}</div>` : ''}
      <div class="field-label">Опис</div>
      <div class="mod-desc">${stripMd(d.body || d.summary || 'Опис відсутній')}</div>
      <div class="mod-detail-grid">
        <div>
          <div class="field-label">Версія для збірки (${versions.length} доступно)</div>
          <select id="modVersionSelect" class="text-input">
            ${versions.map((v, i) => `<option value="${esc(v.id)}" ${i === 0 ? 'selected' : ''}>${esc(v.name)} · ${esc((v.gameVersions || []).slice(0, 3).join(', '))}</option>`).join('') || '<option value="">Немає сумісних версій</option>'}
          </select>
          <div style="margin-top:12px">
            <button class="accent-btn" id="addModToBuildBtn" ${!versions.length || !b ? 'disabled' : ''}>Додати до збірки + залежності</button>
          </div>
          <div class="hint" id="depsPreview"></div>
        </div>
        <div>
          <div class="field-label">Обов'язкові залежності (завантажаться автоматично)</div>
          <div class="dep-list" id="modDepsList"><div class="hint">Обери версію, щоб побачити залежності</div></div>
        </div>
      </div>`;
    $('closeModDetail').onclick = () => { panel.hidden = true; };
    document.querySelectorAll('.mod-gallery img').forEach(img => img.onclick = () => window.open(img.src, '_blank'));
    const updateDeps = async () => {
      const vid = $('modVersionSelect').value;
      if (!vid) return;
      try {
        const p = new URLSearchParams({ source, versionId: vid, mc: b ? b.mcVersion : '', loader: b ? b.loader : '' });
        const r = await api(`/mods/deps?${p}`);
        const reqDeps = (r.files || []).filter(f => f.required);
        $('modDepsList').innerHTML = (r.files || []).map(f => `
          <div class="dep-item ${f.required ? 'req' : ''}">
            <strong>${esc(f.fileName)}</strong><span>${f.required ? 'обов’язкова' : 'основний мод'}</span>
          </div>`).join('') || '<div class="hint">Залежностей немає</div>';
        $('depsPreview').textContent = `Завантажиться файлів: ${(r.files || []).length} (залежностей: ${reqDeps.length})`;
      } catch (err) { $('modDepsList').textContent = err.message; }
    };
    $('modVersionSelect').onchange = updateDeps;
    await updateDeps();
    $('addModToBuildBtn').onclick = async () => {
      const versionId = $('modVersionSelect').value;
      const v = versions.find(x => x.id === versionId) || {};
      const r = await api('/mods/add', {
        buildId: app.selectedBuildId, source, projectId: d.id, versionId,
        name: d.title, fileName: (v.primaryFile && v.primaryFile.filename) || ''
      });
      if (r.error) return toast(r.error, 'error');
      toast(`Додано: ${r.installed} файлів (залежностей: ${r.dependencies})`, 'success');
      renderBuilds();
      renderInstalledMods();
    };
  } catch (err) {
    panel.innerHTML = `<div class="empty-state">Помилка: ${esc(err.message)}</div>`;
  }
}

function initModsView() {
  renderModBuildSelect();
  if (!app.modResults.length && !app.modDetail) searchOnlineMods();
}

function setupBuildsAndMods() {
  populateVersionSelects();
  renderBuilds();
  $('newBuildBtn').onclick = () => { $('buildCreator').hidden = !$('buildCreator').hidden; };
  $('buildCancelBtn').onclick = () => { $('buildCreator').hidden = true; };
  $('loaderPicker').addEventListener('click', e => {
    const c = e.target.closest('.loader-card'); if (!c) return;
    app.loaderChoice = c.dataset.loader;
    $('loaderPicker').querySelectorAll('.loader-card').forEach(x => x.classList.toggle('active', x === c));
  });
  $('buildCreateBtn').onclick = async () => {
    const name = $('buildNameInput').value.trim();
    if (!name) return toast('Введи назву збірки', 'error');
    try {
      const r = await api('/builds/create', { name, mcVersion: $('buildMcSelect').value, loader: app.loaderChoice, optifine: $('buildOptifine').checked });
      if (r.error) throw new Error(r.error);
      $('buildCreator').hidden = true;
      $('buildInstallProgress').hidden = false;
      $('buildInstallFill').style.width = '0%';
      $('buildInstallText').textContent = `Встановлення збірки «${r.build.name}»…`;
      await api('/builds/install', { id: r.build.id });
      toast('Збірку створено, починається встановлення', 'success');
      renderBuilds();
    } catch (err) { toast(err.message, 'error'); }
  };
  $('buildsGrid').addEventListener('click', async e => {
    const sel = e.target.closest('[data-build-select]');
    if (sel) { await saveConfig({ selectedInstance: 'build:' + sel.dataset.buildSelect }); renderBuilds(); renderHome(); toast('Збірку вибрано', 'success'); return; }
    const inst = e.target.closest('[data-build-install]');
    if (inst) { $('buildInstallProgress').hidden = false; await api('/builds/install', { id: inst.dataset.buildInstall }); toast('Встановлення розпочато'); return; }
    const mods = e.target.closest('[data-build-mods]');
    if (mods) { app.selectedBuildId = mods.dataset.buildMods; setView('mods'); return; }
    const del = e.target.closest('[data-build-del]');
    if (del) {
      const b = (app.snapshot?.builds || []).find(x => x.id === del.dataset.buildDel);
      if (!b) return;
      deleteTarget = 'build:' + b.id;
      $('deleteModalText').textContent = `Збірку «${b.name}» та її папку ${b.gameDir} буде видалено.`;
      $('deleteModal').hidden = false;
    }
  });
  $('modBuildSelect').addEventListener('change', e => { app.selectedBuildId = e.target.value; renderModBuildSelect(); });
  $('modSourceChips').addEventListener('click', e => {
    const c = e.target.closest('.chip'); if (!c) return;
    app.modSource = c.dataset.source;
    $('modSourceChips').querySelectorAll('.chip').forEach(x => x.classList.toggle('active', x === c));
    renderModBuildSelect();
    searchOnlineMods();
  });
  $('modSearchBtn').onclick = searchOnlineMods;
  $('modSearchInput').addEventListener('keydown', e => { if (e.key === 'Enter') searchOnlineMods(); });
  $('modResults').addEventListener('click', e => {
    const c = e.target.closest('.mod-result-card'); if (!c) return;
    openModDetail(c.dataset.modSource, c.dataset.modId);
  });
  $('installedModsList').addEventListener('click', async e => {
    const b = e.target.closest('[data-remove-mod]'); if (!b) return;
    await api('/mods/remove', { buildId: app.selectedBuildId, versionId: b.dataset.removeMod, file: b.dataset.modFile });
    toast('Мод видалено зі збірки', 'success');
    renderBuilds(); renderInstalledMods();
  });
  $('cfApiKeyInput').addEventListener('change', e => saveConfig({ curseforgeApiKey: e.target.value.trim() }).then(() => toast('Ключ CurseForge збережено', 'success')));
}

function setupDesktop() {
  if (!window.xmine || !window.xmine.desktop) return;
  document.documentElement.dataset.desktop = 'true';
  $('winMin').onclick = () => window.xmine.minimize();
  $('winMax').onclick = () => window.xmine.maximize();
  $('winClose').onclick = () => window.xmine.close();
  window.xmine.onWindowState(s => { $('winMax').title = s.maximized ? 'Відновити' : 'Розгорнути'; });
  const pick = async target => {
    const file = await window.xmine.pickZip();
    if (file) target.value = file;
  };
  $('browseZipBtn').onclick = () => pick($('zipPathInput'));
  $('modalBrowse').onclick = () => pick($('modalZipInput'));

  // Drag & drop ZIP onto the app window
  document.addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('drag-over'); });
  document.addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drag-over'); });
  document.addEventListener('drop', e => {
    e.preventDefault();
    document.body.classList.remove('drag-over');
    const f = e.dataTransfer.files && e.dataTransfer.files[0];
    if (f && /\.zip$/i.test(f.name)) {
      toast(`Імпорт: ${f.name}`, 'info');
      doImport(f.path);
    }
  });
}

function bindEvents() {
  document.querySelectorAll('[data-view]').forEach(el => el.addEventListener('click', () => setView(el.dataset.view)));
  $('playBtn').addEventListener('click', handleLaunchButton);
  $('heroConsoleBtn').addEventListener('click', () => setView('console'));
  $('themeCycle').addEventListener('click', () => {
    const i = THEMES.findIndex(t => t.id === app.cfg.theme);
    const next = THEMES[(i + 1) % THEMES.length];
    saveConfig({ theme: next.id, accent: next.accent });
    toast(`Тема: ${next.name}`, 'success');
  });
  $('versionPill').addEventListener('click', () => setView('versions'));
  $('accountChip').addEventListener('click', () => setView('settings'));
  $('onlineChip').addEventListener('click', () => refreshServerStatus(true));
  $('serverRefresh').addEventListener('click', () => refreshServerStatus(true));

  const setServer = async (address, name) => {
    if (!address) return;
    await saveConfig({ serverAddress: address, serverName: name || address });
    toast(`Сервер: ${address}`, 'success');
  };
  $('serverAddressInline').addEventListener('change', e => setServer(e.target.value.trim(), e.target.value.trim()));
  $('serverAddressInput').addEventListener('change', e => setServer(e.target.value.trim(), e.target.value.trim()));

  $('instanceGrid').addEventListener('click', e => {
    const sel = e.target.closest('[data-select]');
    if (sel) {
      saveConfig({ selectedInstance: sel.dataset.select });
      renderVersions(); renderHome();
      toast('Активну версію змінено', 'success');
      return;
    }
    const run = e.target.closest('[data-launch-inst]');
    if (run) { burst(run); api('/launch', { instance: run.dataset.launchInst }); }
  });

  $('importBtn').onclick = () => { $('importModal').hidden = false; $('modalZipInput').value = app.snapshot?.detectedZip || ''; };
  $('modalCancel').onclick = () => { $('importModal').hidden = true; };
  $('modalConfirm').onclick = () => { $('importModal').hidden = true; doImport($('modalZipInput').value.trim()); };
  $('importPathBtn').onclick = () => doImport($('zipPathInput').value.trim());
  $('installVersionBtn').onclick = () => {
    const v = $('mcVersionSelect').value;
    if (!v) { toast('Оберіть версію Minecraft', 'error'); return; }
    $('versionInstallProgress').hidden = false;
    $('versionFill').style.width = '0%';
    $('versionProgressText').textContent = `Початок встановлення Minecraft ${v}…`;
    api('/install-version', { version: v }).then(res => { if (res.error) toast(res.error, 'error'); });
  };

  // Delete instance/version
  $('instanceGrid').addEventListener('click', e => {
    const del = e.target.closest('[data-delete]');
    if (del) { e.stopPropagation(); openDeleteModal(del.dataset.delete); }
  });
  $('deleteCancel').onclick = () => { $('deleteModal').hidden = true; deleteTarget = null; };
  $('deleteConfirm').onclick = async () => {
    const t = deleteTarget;
    $('deleteModal').hidden = true; deleteTarget = null;
    if (!t) return;
    try {
      const r = t.startsWith('build:')
        ? await api('/builds/delete', { id: t.slice(6) })
        : await api('/delete', { instance: t });
      if (r.error) throw new Error(r.error);
      toast(`«${r.name}» видалено`, 'success');
    } catch (err) { toast(err.message, 'error'); }
  };

  // Personal cabinet & skins
  $('uploadSkinBtn').onclick = () => pickSkin();
  $('skinFileInput').onchange = e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => uploadSkinFile(f.name, reader.result);
    reader.readAsDataURL(f);
    e.target.value = '';
  };
  $('switchSkinSourceBtn').onclick = async () => {
    const next = (app.cfg.skinMode === 'official') ? 'tlauncher' : 'official';
    await saveConfig({ skinMode: next });
    await loadProfile();
    Object.values(viewers).forEach(v => v.pulse());
    toast(next === 'official' ? 'Офіційний скін Mojang' : 'Скін TLauncher', 'success');
  };
  $('setDefaultSkinBtn').onclick = async () => {
    await saveConfig({ activeSkin: '' });
    await loadProfile();
    toast('Встановлено стандартного Стіва', 'success');
  };
  $('skinModeList').addEventListener('click', async e => {
    const b = e.target.closest('.mode-card'); if (!b) return;
    await saveConfig({ skinMode: b.dataset.mode });
    await loadProfile();
    toast('Режим скінів змінено', 'success');
  });
  $('skinLibrary').addEventListener('click', async e => {
    const del = e.target.closest('[data-del-skin]');
    if (del) {
      const r = await api('/skins/delete', { file: del.dataset.delSkin });
      if (r.error) toast(r.error, 'error'); else await loadProfile();
      return;
    }
    const card = e.target.closest('.skin-card');
    const img = card && card.querySelector('img');
    if (!img) return;
    const file = decodeURIComponent(img.src.split('/api/skin/file/')[1] || '');
    await saveConfig({ activeSkin: file });
    await api('/skins/select', { file });
    await loadProfile();
    toast('Скін застосовано', 'success');
  });
  $('cabinetNickSave').onclick = async () => {
    const nick = $('cabinetNickInput').value.trim();
    if (!/^[A-Za-z0-9_]{2,16}$/.test(nick)) return toast('Нік: 2–16 латинських букв, цифр або _', 'error');
    await saveConfig({ username: nick, tlauncherNick: nick });
    $('accountName').textContent = nick;
    $('avatar').textContent = nick[0].toUpperCase();
    await loadProfile();
    toast(`Ім'я гравця: ${nick}`, 'success');
  };
  $('identitySaveBtn').onclick = async () => {
    const nick = $('identityNick').value.trim();
    const field = app.cfg.skinMode === 'official' ? 'officialNick' : 'tlauncherNick';
    const r = await api('/skins/identity', { [field]: nick });
    if (r.error) toast(r.error, 'error');
    else {
      await loadProfile();
      toast(r.mySkin?.bound ? `Скін для «${nick}» підтягнуто` : `Нік «${nick}» збережено`, r.mySkin?.bound ? 'success' : 'info');
    }
  };
  $('lookupBtn').onclick = lookupPlayer;
  $('lookupNick').addEventListener('keydown', e => { if (e.key === 'Enter') lookupPlayer(); });

  $('logFilters').addEventListener('click', e => {
    const c = e.target.closest('.chip'); if (!c) return;
    app.logFilter = c.dataset.level;
    $('logFilters').querySelectorAll('.chip').forEach(x => x.classList.toggle('active', x === c));
    clearConsole(); app.logs.forEach(appendLog);
  });
  $('clearConsole').onclick = clearConsole;

  $('accentSwatches').addEventListener('click', e => {
    const s = e.target.closest('.swatch[data-color]');
    if (s) saveConfig({ accent: s.dataset.color });
  });
  $('accentPicker').addEventListener('input', e => saveConfig({ accent: e.target.value }));
  $('ramSlider').addEventListener('input', e => saveConfig({ ramMB: Number(e.target.value) }));
  $('animationsToggle').addEventListener('change', e => saveConfig({ animations: e.target.checked }));
  $('usernameInput').addEventListener('change', e => saveConfig({ username: e.target.value.trim() || 'Player' }));
  $('windowSizeSelect').addEventListener('change', e => saveConfig({ windowSize: e.target.value }));
  $('javaPathInput').addEventListener('change', e => saveConfig({ javaPath: e.target.value.trim() || 'auto' }));
  $('fullscreenToggle').addEventListener('change', e => saveConfig({ fullscreen: e.target.checked }));
  $('closeOnLaunchToggle').addEventListener('change', e => saveConfig({ closeOnLaunch: e.target.checked }));

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') $('importModal').hidden = true;
    if (e.key === 'Enter' && app.view === 'home' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) handleLaunchButton();
    if (e.ctrlKey && e.key === ',') { e.preventDefault(); setView('settings'); }
  });
}

setupDesktop();
bindEvents();
setupBuildsAndMods();
initInteractivity();
initViewers();
connectEvents();
loadManifest();
setInterval(() => refreshServerStatus(), 25000);
