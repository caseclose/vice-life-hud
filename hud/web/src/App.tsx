import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Clock, RefreshCw } from 'lucide-react';
import { api, AuthSession, setApiFeedbackHandler } from './api';
import { EvidenceDrawer } from './components/EvidenceDrawer';
import { LoginGate } from './components/LoginGate';
import { MarkdownModal } from './components/MarkdownModal';
import { QuickLogModal, QuickPresetId } from './components/QuickLogModal';
import { RadioDock } from './components/RadioDock';
import { ToastBanner } from './components/ToastBanner';
import { MobileBottomNav, TopBar } from './components/TopBar';
import { VivoImportModal } from './components/VivoImportModal';
import { playHudSound } from './sound';
import { CodexTab } from './tabs/CodexTab';
import { FinanceTab } from './tabs/FinanceTab';
import { MissionsTab } from './tabs/MissionsTab';
import { StatsTab } from './tabs/StatsTab';
import { StatusTab } from './tabs/StatusTab';
import { TrophiesTab } from './tabs/TrophiesTab';
import { AttributeStat, HudMode, HudState, HudStyle, TabId, ToastPayload } from './types';

function readLS<T extends string>(key: string, fallback: T): T {
  try {
    return (localStorage.getItem(key) as T) || fallback;
  } catch {
    return fallback;
  }
}

function initPrivacy(): boolean {
  try {
    const saved = localStorage.getItem('hud_privacy');
    if (saved !== null) return saved === '1';
  } catch {
    // ignore
  }
  // On mobile viewports, default to privacy blur on first visit to prevent shoulder-surfing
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
    // Fallback via UTC+8 offset
    const bj = new Date(d.getTime() + 8 * 3600 * 1000);
    const y = bj.getUTCFullYear();
    const mo = String(bj.getUTCMonth() + 1).padStart(2, '0');
    const da = String(bj.getUTCDate()).padStart(2, '0');
    const h = String(bj.getUTCHours()).padStart(2, '0');
    const mi = String(bj.getUTCMinutes()).padStart(2, '0');
    return variant === 'full' ? `${y}-${mo}-${da} ${h}:${mi}` : `${mo}-${da} ${h}:${mi}`;
  }
}

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [state, setState] = useState<HudState | null>(null);
  const [err, setErr] = useState('');
  const [sseConnected, setSseConnected] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const lastSyncRef = useRef<number>(0);

  const [tab, setTab] = useState<TabId>('status');
  const [style, setStyle] = useState<HudStyle>(() => readLS('hud_style', 'vice'));
  const [mode, setMode] = useState<HudMode>(() => readLS('hud_mode', 'dark'));
  const [privacy, setPrivacy] = useState<boolean>(initPrivacy);
  const [soundOn, setSoundOn] = useState<boolean>(() => readLS<string>('hud_sound', '1') === '1');

  const [selectedAttrId, setSelectedAttrId] = useState<string | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickPreset, setQuickPreset] = useState<QuickPresetId>('workout');
  const [vivoOpen, setVivoOpen] = useState(false);
  const [docPath, setDocPath] = useState<string | null>(null);
  const [freshnessOpen, setFreshnessOpen] = useState(false);
  const [busyVital, setBusyVital] = useState<'water' | 'stand' | null>(null);
  const [vitalErr, setVitalErr] = useState('');
  const [toasts, setToasts] = useState<ToastPayload[]>([]);

  // Apply style & mode to <html> + sync theme-color meta for PWA status bar
  useEffect(() => {
    document.documentElement.setAttribute('data-style', style);
    document.documentElement.setAttribute('data-mode', mode);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', mode === 'dark' ? '#090710' : '#f6f5f9');
    }
    try {
      localStorage.setItem('hud_style', style);
      localStorage.setItem('hud_mode', mode);
      localStorage.setItem('hud_privacy', privacy ? '1' : '0');
      localStorage.setItem('hud_sound', soundOn ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [style, mode, privacy, soundOn]);

  const pushToast = useCallback(
    (t: ToastPayload) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const item = { ...t, id };
      setToasts((prev) => [item, ...prev].slice(0, 4));
      playHudSound(t.kind, soundOn);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((x) => x.id !== id));
      }, 4800);
    },
    [soundOn]
  );

  // Wire cloud mutation toasts + 401 auto-lock handler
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
          pushToast({
            kind: 'levelup',
            headline: `LEVEL UP! ${lu.code} → LV.${lu.level}`,
            detail: `${lu.zh} 突破新等级 · 长期复利已入账`,
          });
        }
      }
    });
    return () => setApiFeedbackHandler(null);
  }, [pushToast]);

  const loadState = useCallback(async (forceRefresh = false) => {
    setSyncing(true);
    setErr('');
    try {
      const next = await api.getState(forceRefresh);
      setState(next);
      lastSyncRef.current = Date.now();
    } catch (e: any) {
      if (!e.authRequired) {
        setErr(e.message || '无法连接 HUD 服务');
      }
    } finally {
      setSyncing(false);
    }
  }, []);

  // Step 1: Check session mode (local vs cloud)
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
        // Fallback for older local server without /api/auth/session
        setSession({ mode: 'local', auth_required: false, authenticated: true, configured: true });
        loadState(false);
      });
  }, [loadState]);

  // Step 2a: Local mode -> live SSE file watcher
  useEffect(() => {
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
            pushToast({
              kind: 'levelup',
              headline: `LEVEL UP! ${lu.code} → LV.${lu.level}`,
              detail: `${lu.zh} 突破新等级 · 长期复利已入账`,
            });
          }
        }
      } catch {
        // ignore parse errors
      }
    });
    es.onerror = () => setSseConnected(false);
    return () => es.close();
  }, [session, pushToast]);

  // Step 2b: Cloud mode -> gentle refresh when returning to app after >30s
  useEffect(() => {
    if (!session || session.mode !== 'cloud' || !session.authenticated) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastSyncRef.current > 30_000) {
        loadState(true);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [session, loadState]);

  const handleUnlocked = () => {
    setSession((prev) => (prev ? { ...prev, authenticated: true } : { mode: 'cloud', auth_required: true, authenticated: true, configured: true }));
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

  if (!session) {
    return (
      <div className="login-shell">
        <div className="hud-card" style={{ textAlign: 'center', padding: 36, color: 'var(--ink-dim)' }}>
          正在连接 VICE LIFE HUD...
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
      <TopBar
        tab={tab}
        onTab={setTab}
        style={style}
        onStyle={setStyle}
        mode={mode}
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
              <span className="freshness-label">最新内容更新：{contentUpdatedShort}</span>
            </span>
            <span className="freshness-right">
              <span className="freshness-build-badge">页面构建：{buildTimeText}</span>
              <span className="freshness-chevron" aria-hidden="true">
                {freshnessOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </span>
            </span>
          </button>

          {freshnessOpen && (
            <div className="freshness-detail">
              <div className="freshness-detail-grid">
                <div className="freshness-detail-item">
                  <span className="freshness-detail-k">my-life 最新内容</span>
                  <span className="freshness-detail-v">
                    <span>{myLifeUpdatedFull}</span>
                    {state.freshness?.my_life_sha && (
                      <code className="freshness-sha">{state.freshness.my_life_sha}</code>
                    )}
                  </span>
                </div>
                <div className="freshness-detail-item">
                  <span className="freshness-detail-k">personal-finance 最新内容</span>
                  <span className="freshness-detail-v">
                    <span>
                      {state.freshness?.finance_updated_at
                        ? financeUpdatedFull
                        : state.repos.personal_finance_connected
                        ? '已连接（无记录）'
                        : '未连接'}
                    </span>
                    {state.freshness?.finance_sha && (
                      <code className="freshness-sha">{state.freshness.finance_sha}</code>
                    )}
                  </span>
                </div>
                <div className="freshness-detail-item">
                  <span className="freshness-detail-k">前端站点构建</span>
                  <span className="freshness-detail-v">{buildTimeText}</span>
                </div>
                <div className="freshness-detail-item">
                  <span className="freshness-detail-k">最近拉取刷新</span>
                  <span className="freshness-detail-v">{lastFetchedFull}</span>
                </div>
              </div>
              <div className="freshness-detail-foot">
                <span className="card-sub">时区口径：北京时间 (UTC+8)</span>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={syncing}
                  onClick={() => loadState(true)}
                >
                  <RefreshCw size={12} className={syncing ? 'spin-icon' : ''} />
                  <span>{syncing ? '同步中...' : '立即同步'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <ToastBanner toasts={toasts} onDismiss={(id) => setToasts((prev) => prev.filter((x) => x.id !== id))} />

      {err && (
        <div className="hud-card" style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}>
          加载失败：{err}
          {session.mode === 'local' ? (
            <>
              。请确认已运行 <code>./tools/start_hud.sh</code>。
            </>
          ) : (
            <button
              className="btn btn-sm"
              style={{ marginLeft: 10 }}
              onClick={() => loadState(true)}
            >
              重试同步
            </button>
          )}
        </div>
      )}

      {!state && !err && (
        <div className="hud-card" style={{ textAlign: 'center', padding: 48, color: 'var(--ink-dim)' }}>
          正在装载 VICE LIFE HUD 与双仓数据...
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
