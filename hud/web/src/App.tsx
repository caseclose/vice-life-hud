import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, Clock, ExternalLink, RefreshCw, RotateCcw, Star } from 'lucide-react';
import { api, AuthSession, IS_DEMO_MODE, resetDemoSandbox, setApiFeedbackHandler } from './api';
import {
  getSystemMode,
  HUD_MODE_STORAGE_KEY,
  readStoredMode,
  resolveHudMode,
  subscribeSystemMode,
  themeColorFor,
} from './colorMode';
import { EvidenceDrawer } from './components/EvidenceDrawer';
import { LoginGate } from './components/LoginGate';
import { MarkdownModal } from './components/MarkdownModal';
import { MenuBarPanel } from './components/MenuBarPanel';
import { QuickLogModal, QuickPresetId } from './components/QuickLogModal';
import { RadioDock } from './components/RadioDock';
import { ToastBanner } from './components/ToastBanner';
import { MobileBottomNav, TopBar } from './components/TopBar';
import { VivoImportModal } from './components/VivoImportModal';
import { localizeAttrLabel, useLang } from './i18n';
import { playHudSound } from './sound';
import { CodexTab } from './tabs/CodexTab';
import { FinanceTab } from './tabs/FinanceTab';
import { MissionsTab } from './tabs/MissionsTab';
import { StatsTab } from './tabs/StatsTab';
import { StatusTab } from './tabs/StatusTab';
import { TrophiesTab } from './tabs/TrophiesTab';
import { AttributeStat, HudMode, HudState, HudStyle, ResolvedHudMode, TabId, ToastPayload } from './types';

function readLS<T extends string>(key: string, fallback: T): T {
  try {
    return (localStorage.getItem(key) as T) || fallback;
  } catch {
    return fallback;
  }
}

function initPrivacy(): boolean {
  if (IS_DEMO_MODE) return false;
  try {
    const saved = localStorage.getItem('hud_privacy');
    if (saved !== null) return saved === '1';
  } catch {
    // ignore
  }
  return typeof window !== 'undefined' && window.innerWidth <= 768;
}

function formatBeijingTime(iso: string | null | undefined, variant: 'short' | 'full' = 'short'): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(d);
    const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
    const y = get('year');
    const mo = get('month');
    const da = get('day');
    const h = get('hour') === '24' ? '00' : get('hour');
    const mi = get('minute');
    return variant === 'full' ? `${y}-${mo}-${da} ${h}:${mi}` : `${mo}-${da} ${h}:${mi}`;
  } catch {
    const bj = new Date(d.getTime() + 8 * 3600 * 1000);
    const y = bj.getUTCFullYear();
    const mo = String(bj.getUTCMonth() + 1).padStart(2, '0');
    const da = String(bj.getUTCDate()).padStart(2, '0');
    const h = String(bj.getUTCHours()).padStart(2, '0');
    const mi = String(bj.getUTCMinutes()).padStart(2, '0');
    return variant === 'full' ? `${y}-${mo}-${da} ${h}:${mi}` : `${mo}-${da} ${h}:${mi}`;
  }
}

function detectMenuBarSurface(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const q = new URLSearchParams(window.location.search);
    return q.get('surface') === 'menubar' || q.get('menubar') === '1';
  } catch {
    return false;
  }
}

function detectInitialTab(): TabId {
  if (typeof window === 'undefined') return 'status';
  const raw = window.location.hash.replace(/^#/, '') as TabId;
  const valid: TabId[] = ['status', 'stats', 'missions', 'finance', 'trophies', 'codex'];
  return valid.includes(raw) ? raw : 'status';
}

export default function App() {
  const isMenuBar = detectMenuBarSurface();
  const { lang, t } = useLang();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [state, setState] = useState<HudState | null>(null);
  const [err, setErr] = useState('');
  const [sseConnected, setSseConnected] = useState(IS_DEMO_MODE);
  const [syncing, setSyncing] = useState(false);
  const lastSyncRef = useRef<number>(0);

  const [tab, setTab] = useState<TabId>(detectInitialTab);
  const [style, setStyle] = useState<HudStyle>(() => readLS('hud_style', 'vice'));
  const [mode, setMode] = useState<HudMode>(() => readStoredMode('system'));
  const [systemMode, setSystemMode] = useState<ResolvedHudMode>(() => getSystemMode());
  const [privacy, setPrivacy] = useState<boolean>(initPrivacy);
  const [soundOn, setSoundOn] = useState<boolean>(() => readLS<string>('hud_sound', '1') === '1');
  const resolvedMode = resolveHudMode(mode, systemMode);

  useEffect(() => subscribeSystemMode(setSystemMode), []);

  useEffect(() => {
    if (!isMenuBar) return;
    document.documentElement.classList.add('is-menubar');
    return () => document.documentElement.classList.remove('is-menubar');
  }, [isMenuBar]);

  const [selectedAttrId, setSelectedAttrId] = useState<string | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickPreset, setQuickPreset] = useState<QuickPresetId>('workout');
  const [vivoOpen, setVivoOpen] = useState(false);
  const [docPath, setDocPath] = useState<string | null>(null);
  const [freshnessOpen, setFreshnessOpen] = useState(false);
  const [busyVital, setBusyVital] = useState<'water' | 'stand' | 'tea' | null>(null);
  const [vitalErr, setVitalErr] = useState('');
  const [toasts, setToasts] = useState<ToastPayload[]>([]);

  useEffect(() => {
    document.documentElement.setAttribute('data-style', style);
    document.documentElement.setAttribute('data-mode', resolvedMode);
    document.documentElement.setAttribute('data-mode-pref', mode);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', themeColorFor(style, resolvedMode));
    }
    try {
      localStorage.setItem('hud_style', style);
      localStorage.setItem(HUD_MODE_STORAGE_KEY, mode);
      localStorage.setItem('hud_privacy', privacy ? '1' : '0');
      localStorage.setItem('hud_sound', soundOn ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [style, mode, resolvedMode, privacy, soundOn]);

  const pushToast = useCallback(
    (itemIn: ToastPayload) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const item = { ...itemIn, id };
      setToasts((prev) => [item, ...prev].slice(0, 4));
      playHudSound(itemIn.kind, soundOn);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((x) => x.id !== id));
      }, 4800);
    },
    [soundOn]
  );

  useEffect(() => {
    setApiFeedbackHandler(({ toast, level_ups, unauthorized }) => {
      if (unauthorized) {
        setState(null);
        setSession((prev) => (prev ? { ...prev, authenticated: false } : prev));
        return;
      }
      if (toast) pushToast(toast);
      if (Array.isArray(level_ups)) {
        for (const lu of level_ups) {
          const dimLabel = localizeAttrLabel(lu.dim, lu.zh || lu.code, lang);
          pushToast({
            kind: 'levelup',
            headline: `LEVEL UP! ${lu.code} → LV.${lu.level}`,
            detail: t(
              `${dimLabel} reached a new level · Compounding progress logged`,
              `${lu.zh} 突破新等级 · 长期复利已入账`,
              `${dimLabel} がレベルアップ · 長期複利を記録しました`
            ),
          });
        }
      }
    });
    return () => setApiFeedbackHandler(null);
  }, [pushToast, lang, t]);

  const loadState = useCallback(
    async (forceRefresh = false) => {
      setSyncing(true);
      setErr('');
      try {
        const next = await api.getState(forceRefresh);
        setState(next);
        lastSyncRef.current = Date.now();
      } catch (e: any) {
        if (!e.authRequired) {
          setErr(e.message || t('Unable to connect to HUD server', '无法连接 HUD 服务', 'HUD サーバーに接続できません'));
        }
      } finally {
        setSyncing(false);
      }
    },
    [t]
  );

  useEffect(() => {
    api
      .getSession()
      .then((s) => {
        setSession(s);
        if (s.authenticated) {
          loadState(false);
        }
      })
      .catch(() => {
        setSession({ mode: 'local', auth_required: false, authenticated: true, configured: true });
        loadState(false);
      });
  }, [loadState]);

  useEffect(() => {
    if (IS_DEMO_MODE) {
      setSseConnected(true);
      return;
    }
    if (!session || session.mode !== 'local' || !session.authenticated) return;
    const es = new EventSource('/api/events/stream');
    es.addEventListener('connected', () => setSseConnected(true));
    es.addEventListener('state_updated', (ev: MessageEvent) => {
      try {
        const data = JSON.parse(ev.data);
        if (data.state) setState(data.state);
        if (data.toast) pushToast(data.toast);
        if (Array.isArray(data.level_ups)) {
          for (const lu of data.level_ups) {
            const dimLabel = localizeAttrLabel(lu.dim, lu.zh || lu.code, lang);
            pushToast({
              kind: 'levelup',
              headline: `LEVEL UP! ${lu.code} → LV.${lu.level}`,
              detail: t(
                `${dimLabel} reached a new level`,
                `${lu.zh} 突破新等级 · 长期复利已入账`,
                `${dimLabel} が新レベルに到達しました`
              ),
            });
          }
        }
      } catch {
        // ignore parse errors
      }
    });
    es.onerror = () => setSseConnected(false);
    return () => es.close();
  }, [session, pushToast, lang, t]);

  useEffect(() => {
    if (IS_DEMO_MODE || !session || session.mode !== 'cloud' || !session.authenticated) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastSyncRef.current > 30_000) {
        loadState(true);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    const timer = isMenuBar ? window.setInterval(() => loadState(true), 5 * 60_000) : null;
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      if (timer !== null) window.clearInterval(timer);
    };
  }, [session, loadState, isMenuBar]);

  const handleUnlocked = () => {
    setSession((prev) =>
      prev ? { ...prev, authenticated: true } : { mode: 'cloud', auth_required: true, authenticated: true, configured: true }
    );
    loadState(true);
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setState(null);
    setSession((prev) => (prev ? { ...prev, authenticated: false } : prev));
  };

  const openQuick = (preset: QuickPresetId) => {
    setQuickPreset(preset);
    setQuickOpen(true);
  };

  const handleResetDemo = () => {
    const fresh = resetDemoSandbox();
    if (fresh) {
      setState(fresh);
      pushToast({
        kind: 'xp',
        headline: t('Demo sandbox reset', '演示沙盒已重置', 'デモサンドボックスをリセットしました'),
        detail: t(
          'Restored initial synthetic Alex profile',
          '已恢复初始虚构示例数据',
          '初期デモデータ（Alex）を復元しました'
        ),
      });
    }
  };

  if (!session) {
    return (
      <div className="login-shell">
        <div className="hud-card" style={{ textAlign: 'center', padding: 36, color: 'var(--ink-dim)' }}>
          {t('Connecting to VICE LIFE HUD...', '正在连接 VICE LIFE HUD...', 'VICE LIFE HUD に接続中...')}
        </div>
      </div>
    );
  }

  if (session.auth_required && !session.authenticated) {
    return (
      <LoginGate
        configured={session.configured}
        configError={session.config_error}
        onUnlocked={handleUnlocked}
      />
    );
  }

  if (isMenuBar) {
    return (
      <MenuBarPanel
        state={state}
        err={err}
        syncing={syncing}
        sseConnected={sseConnected}
        runMode={session.mode}
        style={style}
        onStyle={setStyle}
        mode={mode}
        resolvedMode={resolvedMode}
        onMode={setMode}
        privacy={privacy}
        onPrivacy={() => setPrivacy((v) => !v)}
        soundOn={soundOn}
        onRefresh={() => loadState(true)}
        onUpdated={setState}
      />
    );
  }

  const selectedAttr: AttributeStat | null =
    selectedAttrId && state ? state.attributes.find((a) => a.id === selectedAttrId) || null : null;

  const contentUpdatedIso =
    state?.freshness?.content_updated_at || state?.content_updated_at || state?.generated_at || null;
  const contentUpdatedShort = formatBeijingTime(contentUpdatedIso, 'short');
  const myLifeUpdatedFull = formatBeijingTime(state?.freshness?.my_life_updated_at, 'full');
  const financeUpdatedFull = formatBeijingTime(state?.freshness?.finance_updated_at, 'full');
  const lastFetchedFull = formatBeijingTime(state?.generated_at, 'full');
  const buildTimeText = typeof __HUD_BUILD_TIME__ !== 'undefined' ? __HUD_BUILD_TIME__ : '—';

  return (
    <div className="hud-shell">
      {IS_DEMO_MODE && (
        <div className="demo-sandbox-bar">
          <div className="demo-sandbox-left">
            <span className="pill pill-accent">LIVE SANDBOX</span>
            <span>
              {t(
                '100% synthetic demo data (Alex) · Edits stay in browser memory · All 49 VICE FM stations play live',
                '100% 虚构示例数据 (Alex) · 所有操作仅存于当前浏览器内存 · 49 台 VICE FM 支持实时收听',
                '100% 架空のデモデータ（Alex）· 操作はブラウザメモリ内のみに保存 · 全49局の VICE FM が生放送再生可能'
              )}
            </span>
          </div>
          <div className="demo-sandbox-actions">
            <button type="button" className="btn btn-sm" onClick={handleResetDemo}>
              <RotateCcw size={12} /> {t('Reset', '重置', 'リセット')}
            </button>
            <a className="btn btn-sm" href={`../?lang=${lang}`}>
              <ArrowLeft size={12} /> {t('Project Home', '返回主页', 'プロジェクトHP')}
            </a>
            <a
              className="btn btn-sm btn-primary"
              href="https://github.com/caseclose/vice-life-hud"
              target="_blank"
              rel="noopener noreferrer"
            >
              <Star size={12} /> {t('Star on GitHub', 'Star 支持', 'GitHub で Star')} <ExternalLink size={12} />
            </a>
          </div>
        </div>
      )}

      <TopBar
        tab={tab}
        onTab={setTab}
        style={style}
        onStyle={setStyle}
        mode={mode}
        resolvedMode={resolvedMode}
        onMode={setMode}
        privacy={privacy}
        onPrivacy={() => setPrivacy((v) => !v)}
        soundOn={soundOn}
        onSound={() => setSoundOn((v) => !v)}
        runMode={session.mode}
        sseConnected={sseConnected}
        syncing={syncing}
        pfConnected={Boolean(state?.repos.personal_finance_connected)}
        onRefresh={() => loadState(true)}
        onLogout={session.mode === 'cloud' ? handleLogout : undefined}
        onOpenQuickLog={() => openQuick('workout')}
        onOpenVivoImport={() => setVivoOpen(true)}
      />

      {state && (
        <div className="freshness-wrap">
          <button
            type="button"
            className={`freshness-bar ${freshnessOpen ? 'is-open' : ''}`}
            onClick={() => setFreshnessOpen((v) => !v)}
            aria-expanded={freshnessOpen}
          >
            <span className="freshness-main">
              <Clock size={12} />
              <span className="freshness-label">
                {t(
                  `Content updated: ${contentUpdatedShort}`,
                  `最新内容更新：${contentUpdatedShort}`,
                  `最新データ更新：${contentUpdatedShort}`
                )}
              </span>
            </span>
            <span className="freshness-right">
              <span className="freshness-build-badge">
                {t(`Built: ${buildTimeText}`, `页面构建：${buildTimeText}`, `ビルド：${buildTimeText}`)}
              </span>
              <span className="freshness-chevron" aria-hidden="true">
                {freshnessOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </span>
            </span>
          </button>

          {freshnessOpen && (
            <div className="freshness-detail">
              <div className="freshness-detail-grid">
                <div className="freshness-detail-item">
                  <span className="freshness-detail-k">
                    {t('Life Repo Content', '主仓最新内容', 'メインリポ最新更新')}
                  </span>
                  <span className="freshness-detail-v">
                    <span>{myLifeUpdatedFull}</span>
                    {state.freshness?.my_life_sha && (
                      <code className="freshness-sha">{state.freshness.my_life_sha}</code>
                    )}
                  </span>
                </div>
                <div className="freshness-detail-item">
                  <span className="freshness-detail-k">
                    {t('Finance Repo Content', '财务仓最新内容', '資産リポ最新更新')}
                  </span>
                  <span className="freshness-detail-v">
                    <span>
                      {state.freshness?.finance_updated_at
                        ? financeUpdatedFull
                        : state.repos.personal_finance_connected
                        ? t('Connected (no timestamp)', '已连接（无记录）', '接続済み（記録なし）')
                        : t('Not connected', '未连接', '未接続')}
                    </span>
                    {state.freshness?.finance_sha && (
                      <code className="freshness-sha">{state.freshness.finance_sha}</code>
                    )}
                  </span>
                </div>
                <div className="freshness-detail-item">
                  <span className="freshness-detail-k">
                    {t('Frontend Build', '前端站点构建', 'フロントエンド構築')}
                  </span>
                  <span className="freshness-detail-v">{buildTimeText}</span>
                </div>
                <div className="freshness-detail-item">
                  <span className="freshness-detail-k">
                    {t('Last Synced', '最近拉取刷新', '最終同期時刻')}
                  </span>
                  <span className="freshness-detail-v">{lastFetchedFull}</span>
                </div>
              </div>
              <div className="freshness-detail-foot">
                <span className="card-sub">
                  {t('Timezone: UTC+8', '时区口径：北京时间 (UTC+8)', 'タイムゾーン：UTC+8')}
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={syncing}
                  onClick={() => loadState(true)}
                >
                  <RefreshCw size={12} className={syncing ? 'spin-icon' : ''} />
                  <span>
                    {syncing
                      ? t('Syncing...', '同步中...', '同期中...')
                      : t('Sync Now', '立即同步', '今すぐ同期')}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <ToastBanner toasts={toasts} onDismiss={(id) => setToasts((prev) => prev.filter((x) => x.id !== id))} />

      {err && (
        <div className="hud-card" style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}>
          {t('Failed to load:', '加载失败：', '読み込み失敗：')} {err}
          {session.mode === 'local' && !IS_DEMO_MODE ? (
            <>
              {' '}
              {t('Make sure you started ', '。请确认已运行 ', '。ローカル起動を確認してください：')}
              <code>python3 tools/start_hud.py</code>.
            </>
          ) : (
            <button className="btn btn-sm" style={{ marginLeft: 10 }} onClick={() => loadState(true)}>
              {t('Retry Sync', '重试同步', '再同期')}
            </button>
          )}
        </div>
      )}

      {!state && !err && (
        <div className="hud-card" style={{ textAlign: 'center', padding: 48, color: 'var(--ink-dim)' }}>
          {t(
            'Loading VICE LIFE HUD & dual-repo state...',
            '正在装载 VICE LIFE HUD 与双仓数据...',
            'VICE LIFE HUD とリポジトリデータを読み込み中...'
          )}
        </div>
      )}

      {state && (
        <main>
          {tab === 'status' && (
            <StatusTab
              state={state}
              privacy={privacy}
              soundOn={soundOn}
              busyVital={busyVital}
              vitalErr={vitalErr}
              onBusyVitalChange={setBusyVital}
              onVitalErrChange={setVitalErr}
              onUpdated={setState}
              onSelectAttr={(a) => setSelectedAttrId(a.id)}
              onQuickPreset={openQuick}
              onOpenVivoImport={() => setVivoOpen(true)}
              onGoTab={setTab}
              onOpenDoc={setDocPath}
            />
          )}
          {tab === 'stats' && (
            <StatsTab state={state} onUpdated={setState} onOpenDoc={setDocPath} onQuickPreset={openQuick} />
          )}
          {tab === 'missions' && <MissionsTab state={state} onUpdated={setState} onOpenDoc={setDocPath} />}
          {tab === 'finance' && <FinanceTab state={state} privacy={privacy} onUpdated={setState} />}
          {tab === 'trophies' && <TrophiesTab state={state} onOpenDoc={setDocPath} />}
          {tab === 'codex' && <CodexTab state={state} onOpenDoc={setDocPath} />}
        </main>
      )}

      {state && <RadioDock soundOn={soundOn} today={state.today} onUpdated={setState} />}

      <MobileBottomNav tab={tab} onTab={setTab} />

      <footer className="hud-mini-footer">
        <a
          href={`https://caseclose.github.io/vice-life-hud/?lang=${lang}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('Homepage ↗', '项目主页 ↗', 'プロジェクトHP ↗')}
        </a>
        <span aria-hidden="true">·</span>
        <a href="https://github.com/caseclose/vice-life-hud" target="_blank" rel="noopener noreferrer">
          GitHub ↗
        </a>
      </footer>

      <EvidenceDrawer attr={selectedAttr} onClose={() => setSelectedAttrId(null)} onOpenDoc={setDocPath} />

      <QuickLogModal
        open={quickOpen}
        initialPreset={quickPreset}
        today={state?.today || new Date().toISOString().slice(0, 10)}
        dailyHabits={state?.cores.daily_habits}
        baselines={state?.baselines}
        onClose={() => setQuickOpen(false)}
        onUpdated={setState}
      />

      <VivoImportModal open={vivoOpen} onClose={() => setVivoOpen(false)} onUpdated={setState} />

      <MarkdownModal docPath={docPath} onClose={() => setDocPath(null)} />
    </div>
  );
}
