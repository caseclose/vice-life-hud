(() => {
  const I18N = {
    en: {
      page_title: 'VICE LIFE HUD — Local-First, Git-Backed, AI-Native Life OS',
      nav_preview: 'Preview',
      nav_features: 'Features',
      nav_radio: 'VICE FM',
      nav_arch: 'Architecture',
      nav_start: 'Quick Start',
      theme_study: 'Study',
      mode_system: 'System',
      mode_light: 'Light',
      mode_dark: 'Dark',
      cta_star_short: 'Star',
      cta_star_hero: 'Star on GitHub',
      cta_try_short: '▶ Live Demo',
      hero_kicker: 'OPEN SOURCE · MIT LICENSE · ZERO DATABASE · EN / 中文',
      crafted_by: 'Crafted by',
      hero_title:
        'Your Life OS in <span class="grad-text">Plain-Text Git</span>.<br />Played Like a Real-Time HUD.',
      hero_desc:
        'Local-first, AI-agent native personal console powered by Markdown journals, append-only JSONL events, and an isolated private finance repo. Built for sustainable compounding — never streak anxiety.',
      cta_sandbox: 'Launch Live Interactive Sandbox',
      cta_github: 'View on GitHub',
      btn_copy: 'Copy',
      btn_copied: 'Copied!',
      stat_db: 'Databases (100% Git)',
      stat_fm: 'Live HD FM Stations',
      stat_themes: 'Visual Themes',
      stat_privacy: 'Finance Privacy Isolation',
      stat_python: 'Pure Python Stdlib Server',
      show_eyebrow: 'LIVE PRODUCT GALLERY',
      show_title: 'Every Theme, Tab & Language — Ready Out of the Box',
      show_sub:
        'Switch between EN and 中文 in the top bar — every screenshot below automatically switches to the matching real UI capture.',
      shot_vice: 'Vice Neon Dark',
      shot_study: 'Warm Study Light',
      shot_finance: 'Finance Pulse & Runway',
      shot_mobile: '360px Mobile · VICE FM',
      shot_menubar: 'Desktop Tray / Menu Bar',
      shot_open: 'Open Live ↗',
      shot_hint: 'Click image to zoom · Synthetic Alex demo data',
      cap_vice: 'Vice Neon Dark · Six-Axis RPG Attributes, Overload Wanted Stars, Core Rings & Daily Vitals (+1 Cup / +1x).',
      cap_study: 'Warm Study Light · Eye-friendly archival palette for calm daily journaling, mission review, and reading.',
      cap_finance: 'Finance Pulse · Interactive Freedom Runway Simulator, Asset Mix Donut, Net Worth Trend & Monthly Leisure Hard Cap.',
      cap_mobile: '360px Mobile PWA · VICE FM 49 curated live global stations, instant search, shuffle & offline procedural Rain Layer.',
      cap_menubar: 'Desktop Tray & Menu Bar Companion (macOS · Windows · Linux) · Sculpted XP-ring icon, one-tap Daily Vitals, Runway & Mission pulse, and background VICE FM.',
      feat_eyebrow: 'WHY VICE LIFE HUD',
      feat_title: 'Built for 20-Year Longevity, Not SaaS Lock-In',
      f1_title: 'Plain-Text Git Truth',
      f1_desc:
        'Markdown journals, append-only JSONL behavioral events, and append-only CSV snapshots. Readable in any editor, diffable in Git, portable forever.',
      f2_title: 'Anti-Burnout Gamification',
      f2_desc:
        'Missing logs never penalize you. Overload Wanted Stars detect sleep debt and stress signals to nudge recovery, while every XP bar reveals its exact formula and raw file evidence.',
      f3_title: 'Dual-Repo Financial Privacy',
      f3_desc:
        'Keep net-worth snapshots and expense logs in a separate private finance repo. Includes an interactive Freedom Runway Simulator, monthly leisure hard cap, and one-tap Boss Blur Mode.',
      f4_title: 'AI-Agent Native (AGENTS.md)',
      f4_desc:
        'Ships with structured rules for Cursor, Claude Code & Codex: appends real habits from chat, separates facts from plans, audits AI advice in a ledger, and reminds due decision retrospectives.',
      axis_title: 'Six-Axis RPG Attributes · Transparent Compounding',
      axis_sub: 'Customize XP weights, missions, and daily targets directly in metrics/config.json.',
      axis_try: 'Inspect Live Formulas ↗',
      ax_phy: 'Sleep · Workouts · Daily Vitals',
      ax_cra: 'Deep Work · Milestones · Shipping',
      ax_com: 'Talks · Writing · Structured Clarity',
      ax_dis: '24h Cooling-Off Brakes · Index DCA',
      ax_bon: 'Quality Time · Pure Leisure Roaming',
      ax_run: 'Defensive Liquidity · Freedom Buffer',
      rad_eyebrow: 'BUILT-IN COMPANION AUDIO',
      rad_title: 'VICE FM — 49 Live Global Stations + Offline Ambient Synth',
      rad_desc:
        'Stays alive as you switch across all 6 HUD tabs. Tune into curated ad-free streams from Seattle, New York, London, Paris, Berlin, and Tokyo — or layer procedural Web Audio rain over any channel with zero bandwidth.',
      reg_na: 'North America · 20',
      reg_eu: 'Europe · 15',
      reg_ap: 'Asia-Pacific · 7',
      reg_vc: 'Vice Synthwave · 7',
      reg_amb: '4 Offline Synths + Rain Layer',
      reg_foc: 'Focus Timer (+CRAFT XP)',
      rad_cta: '▶ Open Sandbox & Play VICE FM Live',
      arch_eyebrow: 'DUAL EXECUTION MODES',
      arch_title: 'Run Locally in Seconds — Or Deploy Your Private Cloud PWA',
      m1_badge: 'MODE A · LOCAL REAL-TIME',
      m1_title: 'Zero-Dependency Python Stdlib + SSE',
      m1_desc:
        'Binds strictly to 127.0.0.1:8765. Watches both your main repo and optional sibling ../personal-finance directory, pushing instant Server-Sent Events whenever you or your AI agent edits a file.',
      m1_l1: 'Zero pip install required (pure Python 3.10+ stdlib)',
      m1_l2: 'Instant millisecond live reload across all tabs',
      m1_l3: 'Desktop Tray / Menu Bar companion for macOS (native Swift), Windows & Linux + offline fallback',
      m2_badge: 'MODE B · CLOUD PRIVATE PWA',
      m2_title: 'Cloudflare Pages / Vercel / Render / Docker',
      m2_desc:
        'Zero personal data baked into the frontend bundle. Locks all APIs behind a passphrase + HMAC-SHA256 HttpOnly cookie, then reads/writes your private GitHub repos via Fine-Grained PAT with optimistic concurrency retry.',
      m2_l1: 'Zero-cold-start Cloudflare Pages Functions edge backend (TypeScript)',
      m2_l2: 'Installable 360px mobile PWA + macOS / Windows / Linux tray sync via Cloud URL',
      m2_l3: 'Works with single-repo or optional dual-repo HUD_FINANCE_REPO',
      qs_eyebrow: '1-MINUTE SETUP',
      qs_title: 'Clone, Build, Launch — Zero Config Required',
      qs_local_head: 'Local Quick Start (Includes Synthetic Demo Data)',
      qs_cloud_head: 'Cloudflare Pages / Vercel / Docker Secrets (.env.example)',
      priv_title: 'Privacy First Reminder:',
      priv_body:
        'All data in this public repository (Alex @alex, sample journals, and sample-finance/*.csv) is 100% synthetic. Before writing your own real records, always create a Private repository for your life log and a separate Private repository for finance.',
      footer_note:
        'Released under the MIT License · Local-first, Git-backed, AI-native Personal OS Template.',
      footer_demo: 'Live Sandbox',
      footer_home: 'Homepage',
    },
    zh: {
      page_title: 'VICE LIFE HUD — 本地优先、Git 驱动、AI 原生的实时人生控制台',
      nav_preview: '界面预览',
      nav_features: '核心特性',
      nav_radio: 'VICE FM',
      nav_arch: '双模式架构',
      nav_start: '快速开始',
      theme_study: '书房',
      mode_system: '跟随系统',
      mode_light: '浅色模式',
      mode_dark: '深色模式',
      cta_star_short: 'Star',
      cta_star_hero: '点个 Star 支持',
      cta_try_short: '▶ 在线体验',
      hero_kicker: 'MIT 开源 · 零数据库 · 本地 + 云端 PWA · 中英双语',
      crafted_by: '作者',
      hero_title:
        '用<span class="grad-text">纯文本 Git</span> 打造个人操作系统，<br />像实时游戏 HUD 一样掌控人生。',
      hero_desc:
        '本地优先、AI Coding Agent 原生协作的实时人生控制台：Markdown 日记、只追加 JSONL 行为事件流与独立私有财务仓。专注长期可持续复利，拒绝打卡焦虑。',
      cta_sandbox: '进入在线可交互 HUD 沙盒',
      cta_github: '查看 GitHub 源码',
      btn_copy: '复制',
      btn_copied: '已复制',
      stat_db: '数据库（100% 纯文本 Git）',
      stat_fm: '实测高清全球直播 FM',
      stat_themes: '视觉主题（3风格×深/浅）',
      stat_privacy: '双仓物理财务隐私隔离',
      stat_python: '零 pip 依赖 Python 后端',
      show_eyebrow: '实机界面画廊',
      show_title: '6 套主题、财务护城河与移动端电台 — 开箱即用',
      show_sub: '在顶部一键切换 EN / 中文 时，下方全部 5 张实机界面截图（含跨平台桌面状态栏/托盘看板）也会随语言自动联动切换。',
      shot_vice: 'Vice 霓虹深色',
      shot_study: '温润书房浅色',
      shot_finance: '财务护城河看板',
      shot_mobile: '360px 移动端 · VICE FM',
      shot_menubar: '桌面状态栏 / 托盘',
      shot_open: '打开在线沙盒 ↗',
      shot_hint: '点击大图缩放查看 · 全程采用虚构角色 Alex 示例数据',
      cap_vice: 'Vice 霓虹深色 · 六维 RPG 属性、过载警星、核心状态环与 Daily Vitals 一键 +1杯 / +1次。',
      cap_study: '温润书房浅色 · 护眼纸感书房配色，适合沉静复盘、日记阅读与主线任务整理。',
      cap_finance: '财务护城河看板 · 自由底气缓冲滑块模拟器、资产结构甜甜圈、净值走势与月度娱乐硬顶血条。',
      cap_mobile: '360px 移动端 PWA · VICE FM 49 台全球高清电台、关键词秒搜、随机切台与离线雨声叠底。',
      cap_menubar: '跨平台桌面状态栏 / 托盘看板（macOS · Windows · Linux）· 雕塑 XP 进度环图标、一键速打今日四项、财务与主线速览及后台 VICE FM。',
      feat_eyebrow: '为什么选择 VICE LIFE HUD',
      feat_title: '面向二十年的纯文本长期主义，拒绝 SaaS 锁死',
      f1_title: '纯文本 Git 唯一真相源',
      f1_desc: '日记是 Markdown，行为流水是只追加 JSONL，财务快照是只追加 CSV。任何编辑器可读、Git 可溯源、永久带得走。',
      f2_title: '反焦虑的游戏化机制',
      f2_desc: '缺记录绝不扣分；Overload Wanted 过载警星监测熬夜与高压信号提醒先恢复精力；每条属性均可点开透明计算公式与原始证据。',
      f3_title: '财务双仓物理隔离',
      f3_desc: '敏感资产快照与流水独立存放在私有财务仓，内置自由缓冲月数滑块、24h 冷静消费省钱统计与一键 Boss 隐私模糊。',
      f4_title: 'AI Agent 原生协作 (AGENTS.md)',
      f4_desc: '内置面向 Cursor / Claude Code / Codex 的协作规范：聊天顺手记习惯、严格区分事实与计划、台账跟踪 AI 建议与决策回填提醒。',
      axis_title: '六维角色属性 · 每一点复利都有原始文件证据',
      axis_sub: '在 metrics/config.json 中自由定制 XP 权重、主线任务与每日目标。',
      axis_try: '去沙盒点开实时公式 ↗',
      ax_phy: '睡眠 · 运动 · 喝水/起立/步数',
      ax_cra: '深度工作 · 里程碑 · 核心产出',
      ax_com: '技术分享 · 写作 · 结构化表达',
      ax_dis: '24h 冷静刹车 · 宽基指数定投',
      ax_bon: '高质量陪伴 · 纯体验漫游',
      ax_run: '防守流动性 · 自由缓冲月数',
      rad_eyebrow: '内置全局伴随电台',
      rad_title: 'VICE FM — 49 台实测高清全球 FM + 离线氛围合成',
      rad_desc: '切换全部 6 个看板页不中断播放：一键收听西雅图、纽约、伦敦、巴黎、柏林、东京精选无广告电台，或叠加零流量 Web Audio 离线雨声。',
      reg_na: '北美 · 20 台',
      reg_eu: '欧洲 · 15 台',
      reg_ap: '亚太 · 7 台',
      reg_vc: 'Vice 合成器波 · 7 台',
      reg_amb: '4 路离线白噪音 + 雨声叠底',
      reg_foc: '专注倒计时 (+CRAFT XP)',
      rad_cta: '▶ 打开沙盒实听 VICE FM 电台',
      arch_eyebrow: '本地实时 + 云端私有 PWA',
      arch_title: '1 分钟本机起飞，或零冷启动部署到 Cloudflare 边缘',
      m1_badge: '模式 A · 本地毫秒级实时',
      m1_title: '零依赖 Python 标准库 + SSE 推送',
      m1_desc: '严格监听 127.0.0.1:8765，同时监控主仓与同级 ../personal-finance 财务仓，你或 AI 改完任意文件即刻毫秒刷新页面。',
      m1_l1: '无需 pip install，纯 Python 3.10+ 标准库即可运行',
      m1_l2: 'SSE 实时推送状态变更与升级音效',
      m1_l3: '全平台桌面状态栏 / 托盘伴侣（macOS 原生 Swift + Windows / Linux 托盘）与离线单文件兜底',
      m2_badge: '模式 B · 云端私有加密 PWA',
      m2_title: 'Cloudflare Pages / Vercel / Render / Docker',
      m2_desc: '前端构建物不含任何个人明文，所有接口由访问口令 + HMAC-SHA256 HttpOnly Cookie 保护，通过 Fine-Grained Token 并发安全读写你的私有仓库。',
      m2_l1: '内置 Cloudflare Pages Functions 全球边缘 TypeScript 后端',
      m2_l2: '360px 移动端可安装 PWA + macOS / Windows / Linux 桌面托盘直连云端实时同步',
      m2_l3: '支持纯单仓运行，也可随时配置 HUD_FINANCE_REPO 启用双仓财务',
      qs_eyebrow: '1 分钟极速上手',
      qs_title: 'Clone、构建、启动 — 内置全套虚构 Demo 开箱即玩',
      qs_local_head: '本地一键启动（内置 Alex 模拟数据与财务 CSV）',
      qs_cloud_head: 'Cloudflare Pages / Vercel / Docker 加密环境变量 (.env.example)',
      priv_title: '隐私安全提示：',
      priv_body:
        '本开源仓库内置的所有角色（Alex @alex）、日记与 sample-finance/*.csv 均为 100% 虚构数据。在你录入任何真实生活或财务记录前，请务必先新建 Private（私有）仓库。',
      footer_note: '基于 MIT 协议开源 · 本地优先、Git 驱动、AI 原生协作的个人操作系统模板。',
      footer_demo: '在线沙盒',
      footer_home: '项目主页',
    },
  };

  const SHOTS = {
    vice: { file: 'desktop-vice-dark.png', capKey: 'cap_vice', mobile: false },
    study: { file: 'desktop-study-light.png', capKey: 'cap_study', mobile: false },
    finance: { file: 'desktop-finance.png', capKey: 'cap_finance', mobile: false },
    mobile: { file: 'mobile-vice-fm.png', capKey: 'cap_mobile', mobile: true },
    menubar: { file: 'menubar-vice-dark.png', capKey: 'cap_menubar', mobile: true, query: 'surface=menubar&' },
  };

  function detectLang() {
    try {
      const q = new URLSearchParams(window.location.search).get('lang')?.toLowerCase();
      if (q === 'zh' || q === 'zh-cn') return 'zh';
      if (q === 'en') return 'en';
    } catch {}
    try {
      const saved = localStorage.getItem('vice_site_lang');
      if (saved === 'en' || saved === 'zh') return saved;
    } catch {}
    return 'en'; // Default English!
  }

  let lang = detectLang();
  let currentShot = 'vice';
  const modeMedia =
    typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  let systemMode = modeMedia && !modeMedia.matches ? 'light' : 'dark';
  let style = localStorage.getItem('vice_site_style') || 'vice';
  const savedMode = localStorage.getItem('vice_site_mode_v2');
  let mode = savedMode === 'system' || savedMode === 'dark' || savedMode === 'light' ? savedMode : 'system';

  const stageImg = document.getElementById('stageImg');
  const stageFrame = document.getElementById('stageFrame');
  const shotCaption = document.getElementById('shotCaption');
  const shotUrl = document.getElementById('shotUrl');
  const langToggle = document.getElementById('langToggle');
  const modeMenuWrap = document.getElementById('modeMenuWrap');
  const modeToggle = document.getElementById('modeToggle');
  const modeIcon = document.getElementById('modeIcon');
  const modeAutoDot = document.getElementById('modeAutoDot');
  const modePopover = document.getElementById('modePopover');
  const modeSystemSub = document.getElementById('modeSystemSub');
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightboxImg');
  const lightboxClose = document.getElementById('lightboxClose');

  const MODE_ICONS = {
    system:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/></svg>',
    light:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>',
    dark:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
  };

  function setModeMenuOpen(open) {
    if (!modePopover || !modeToggle) return;
    modePopover.hidden = !open;
    modeToggle.classList.toggle('mode-open', open);
    modeToggle.setAttribute('aria-expanded', String(open));
  }

  function applyTheme() {
    const resolved = mode === 'system' ? systemMode : mode;
    document.documentElement.setAttribute('data-style', style);
    document.documentElement.setAttribute('data-mode', resolved);
    if (modeIcon) modeIcon.innerHTML = MODE_ICONS[mode] || MODE_ICONS.system;
    if (modeAutoDot) modeAutoDot.hidden = mode !== 'system';
    const dict = I18N[lang];
    const resolvedText = resolved === 'dark' ? (lang === 'en' ? 'Dark' : '深色') : (lang === 'en' ? 'Light' : '浅色');
    if (modeSystemSub) modeSystemSub.textContent = resolvedText;
    if (modeToggle) {
      const label =
        mode === 'system'
          ? `${dict.mode_system} (${resolvedText})`
          : mode === 'dark'
          ? dict.mode_dark
          : dict.mode_light;
      modeToggle.title = label;
      modeToggle.setAttribute('aria-label', label);
    }
    document.querySelectorAll('[data-mode-opt]').forEach((btn) => {
      const active = btn.getAttribute('data-mode-opt') === mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', String(active));
    });
    document.querySelectorAll('[data-theme-btn]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-theme-btn') === style);
    });
    try {
      localStorage.setItem('vice_site_style', style);
      localStorage.setItem('vice_site_mode_v2', mode);
    } catch {}
  }

  if (modeMedia) {
    const onSystemChange = (e) => {
      systemMode = e.matches ? 'dark' : 'light';
      if (mode === 'system') applyTheme();
    };
    if (typeof modeMedia.addEventListener === 'function') {
      modeMedia.addEventListener('change', onSystemChange);
    } else if (typeof modeMedia.addListener === 'function') {
      modeMedia.addListener(onSystemChange);
    }
  }

  function renderShot() {
    const meta = SHOTS[currentShot] || SHOTS.vice;
    const src = `./screenshots/${lang}/${meta.file}`;
    const qPrefix = meta.query || '';
    stageImg.src = src;
    stageImg.alt = I18N[lang][meta.capKey];
    stageFrame.classList.toggle('is-mobile', Boolean(meta.mobile));
    shotCaption.textContent = I18N[lang][meta.capKey];
    shotUrl.textContent = `https://caseclose.github.io/vice-life-hud/demo/?${qPrefix}lang=${lang}`;
    const shotOpenLink = document.getElementById('shotOpenLink');
    if (shotOpenLink) shotOpenLink.setAttribute('href', `./demo/?${qPrefix}lang=${lang}`);
    document.querySelectorAll('.gallery-tab').forEach((btn) => {
      const active = btn.getAttribute('data-shot') === currentShot;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
  }

  function applyLang() {
    const dict = I18N[lang];
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    document.title = dict.page_title;

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key && dict[key] !== undefined) el.textContent = dict[key];
    });
    document.querySelectorAll('[data-i18n-html]').forEach((el) => {
      const key = el.getAttribute('data-i18n-html');
      if (key && dict[key] !== undefined) el.innerHTML = dict[key];
    });

    langToggle.querySelector('.lang-code').textContent = lang === 'en' ? '中文' : 'EN';
    document.querySelectorAll('.demo-link').forEach((a) => {
      a.setAttribute('href', `./demo/?lang=${lang}`);
    });

    renderShot();
    applyTheme();

    try {
      localStorage.setItem('vice_site_lang', lang);
    } catch {}
  }

  // Event bindings
  langToggle.addEventListener('click', () => {
    lang = lang === 'en' ? 'zh' : 'en';
    applyLang();
  });

  modeToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    setModeMenuOpen(modePopover ? modePopover.hidden : false);
  });

  document.querySelectorAll('[data-mode-opt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-mode-opt');
      if (next === 'system' || next === 'light' || next === 'dark') {
        mode = next;
        applyTheme();
      }
      setModeMenuOpen(false);
    });
  });

  window.addEventListener('pointerdown', (e) => {
    if (modeMenuWrap && !modeMenuWrap.contains(e.target)) {
      setModeMenuOpen(false);
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setModeMenuOpen(false);
  });

  document.querySelectorAll('[data-theme-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      style = btn.getAttribute('data-theme-btn') || 'vice';
      if (mode !== 'system') {
        if (style === 'archive') mode = 'light';
        if (style === 'vice') mode = 'dark';
      }
      applyTheme();
    });
  });

  document.querySelectorAll('.gallery-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentShot = btn.getAttribute('data-shot') || 'vice';
      renderShot();
    });
  });

  // Lightbox zoom
  stageImg.addEventListener('click', () => {
    lightboxImg.src = stageImg.src;
    lightbox.classList.add('open');
    lightbox.setAttribute('aria-hidden', 'false');
  });

  const closeLightbox = () => {
    lightbox.classList.remove('open');
    lightbox.setAttribute('aria-hidden', 'true');
  };
  lightbox.addEventListener('click', closeLightbox);
  lightboxClose.addEventListener('click', closeLightbox);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeLightbox();
  });

  // Copy helpers
  async function copyText(text, btn) {
    try {
      await navigator.clipboard.writeText(text);
      const prev = I18N[lang].btn_copy;
      btn.textContent = I18N[lang].btn_copied;
      setTimeout(() => {
        btn.textContent = I18N[lang].btn_copy || prev;
      }, 1600);
    } catch {}
  }

  const copyClone = document.getElementById('copyClone');
  const cloneCmd = document.getElementById('cloneCmd');
  if (copyClone && cloneCmd) {
    copyClone.addEventListener('click', () => copyText(cloneCmd.textContent || '', copyClone));
  }

  document.querySelectorAll('[data-copy-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.getAttribute('data-copy-target'));
      if (target) copyText(target.textContent || '', btn);
    });
  });

  applyTheme();
  applyLang();

  // Fetch live GitHub star count (gracefully skipped if rate-limited or offline)
  (async function loadStarCount() {
    const CACHE_KEY = 'vice_gh_stars_v1';
    const showCount = (n) => {
      if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return;
      const text = n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
      document.querySelectorAll('[data-star-count]').forEach((el) => {
        el.textContent = text;
        el.hidden = false;
      });
    };
    try {
      const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
      if (cached && Date.now() - cached.ts < 600_000) {
        showCount(cached.count);
        return;
      }
    } catch {}
    try {
      const res = await fetch('https://api.github.com/repos/caseclose/vice-life-hud', {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (typeof data.stargazers_count === 'number') {
        showCount(data.stargazers_count);
        try {
          sessionStorage.setItem(CACHE_KEY, JSON.stringify({ count: data.stargazers_count, ts: Date.now() }));
        } catch {}
      }
    } catch {}
  })();
})();
