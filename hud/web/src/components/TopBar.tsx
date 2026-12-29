import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Check,
  Eye,
  EyeOff,
  Languages,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  Sun,
  Target,
  Trophy,
  Volume2,
  VolumeX,
  Wallet,
  Watch,
} from 'lucide-react';
import { IS_DEMO_MODE } from '../api';
import { useLang } from '../i18n';
import { HudMode, HudStyle, ResolvedHudMode, TabId } from '../types';
import { ViceLogo } from './ViceLogo';

interface Props {
  tab: TabId;
  onTab: (t: TabId) => void;
  style: HudStyle;
  onStyle: (s: HudStyle) => void;
  mode: HudMode;
  resolvedMode: ResolvedHudMode;
  onMode: (m: HudMode) => void;
  privacy: boolean;
  onPrivacy: () => void;
  soundOn: boolean;
  onSound: () => void;
  runMode: 'local' | 'cloud';
  sseConnected: boolean;
  syncing: boolean;
  pfConnected: boolean;
  onRefresh: () => void;
  onLogout?: () => void;
  onOpenQuickLog: () => void;
  onOpenVivoImport: () => void;
}

export const TABS: Array<{ id: TabId; label: string; enShort: string; zh: string; Icon: any }> = [
  { id: 'status', label: 'STATUS', enShort: 'Status', zh: '主面板', Icon: Activity },
  { id: 'stats', label: 'STATS', enShort: 'Stats', zh: '数值', Icon: BarChart3 },
  { id: 'missions', label: 'MISSIONS', enShort: 'Quests', zh: '任务', Icon: Target },
  { id: 'finance', label: 'FINANCE', enShort: 'Finance', zh: '财务', Icon: Wallet },
  { id: 'trophies', label: 'TROPHIES', enShort: 'Awards', zh: '奖杯', Icon: Trophy },
  { id: 'codex', label: 'CODEX', enShort: 'Codex', zh: '档案', Icon: BookOpen },
];

export const TopBar: React.FC<Props> = ({
  tab,
  onTab,
  style,
  onStyle,
  mode,
  resolvedMode,
  onMode,
  privacy,
  onPrivacy,
  soundOn,
  onSound,
  runMode,
  sseConnected,
  syncing,
  pfConnected,
  onRefresh,
  onLogout,
  onOpenQuickLog,
  onOpenVivoImport,
}) => {
  const { lang, toggleLang, t } = useLang();
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const modeMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!modeMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (modeMenuRef.current && !modeMenuRef.current.contains(e.target as Node)) {
        setModeMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModeMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [modeMenuOpen]);

  const resolvedLabel = resolvedMode === 'dark' ? t('Dark', '深色') : t('Light', '浅色');
  const modeTitle =
    mode === 'system'
      ? t(`Color mode: System (${resolvedLabel})`, `外观模式：跟随系统（当前：${resolvedLabel}）`)
      : mode === 'dark'
      ? t('Color mode: Dark', '外观模式：深色模式')
      : t('Color mode: Light', '外观模式：浅色模式');
  const modeOptions: Array<{ id: HudMode; label: string; sub?: string; Icon: any }> = [
    { id: 'system', label: t('System', '跟随系统'), sub: resolvedLabel, Icon: Monitor },
    { id: 'light', label: t('Light', '浅色模式'), Icon: Sun },
    { id: 'dark', label: t('Dark', '深色模式'), Icon: Moon },
  ];
  const isCloud = runMode === 'cloud';
  const online = IS_DEMO_MODE ? true : isCloud ? true : sseConnected;

  const statusText = IS_DEMO_MODE
    ? t('DEMO · Dual-Repo', 'DEMO · 双仓沙盒')
    : isCloud
    ? syncing
      ? t('Syncing...', '同步中...')
      : pfConnected
      ? t('CLOUD · Dual-Repo', 'CLOUD · 双仓同步')
      : t('CLOUD · Single', 'CLOUD · 单仓')
    : sseConnected
    ? pfConnected
      ? t('LIVE · Dual-Repo', 'LIVE · 双仓联动')
      : t('LIVE · Local', 'LIVE · 单仓')
    : t('Reconnecting', '重连中');

  const shortStatusText = IS_DEMO_MODE
    ? 'DEMO'
    : isCloud
    ? syncing
      ? t('Sync', '同步')
      : 'CLOUD'
    : sseConnected
    ? 'LIVE'
    : t('Off', '离线');

  const cycleStyle = () => {
    const order: HudStyle[] = ['vice', 'tactical', 'archive'];
    onStyle(order[(order.indexOf(style) + 1) % order.length]);
  };
  const styleLabel =
    style === 'vice' ? 'Vice' : style === 'tactical' ? 'HUD' : t('Study', '书房');

  return (
    <header className="topbar">
      <div className="brand">
        <ViceLogo size={24} className="brand-emblem" />
        <span className="brand-badge">VICE LIFE</span>
        <span
          className={`live-pill ${online ? '' : 'offline'}`}
          title={
            IS_DEMO_MODE
              ? t('Interactive browser sandbox with synthetic demo data', '浏览器内存交互沙盒（虚构示例数据）')
              : isCloud
              ? t('Cloud connected to private GitHub repos', '云端直连 GitHub 私有双仓')
              : t('Local SSE dual-repo file watcher', 'SSE 双仓实时监听')
          }
        >
          <span className="live-dot" />
          <span className="live-pill-full">{statusText}</span>
          <span className="live-pill-short">{shortStatusText}</span>
        </span>
      </div>

      <nav className="nav-tabs" aria-label={t('Primary navigation', '主导航')}>
        {TABS.map(({ id, label, enShort, zh, Icon }) => (
          <button
            key={id}
            className={`nav-tab ${tab === id ? 'active' : ''}`}
            onClick={() => onTab(id)}
            title={lang === 'en' ? enShort : zh}
          >
            <Icon size={14} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <div className="topbar-controls">
        <button className="btn btn-primary btn-sm" onClick={onOpenQuickLog}>
          <Plus size={14} /> <span className="hide-xs-label">{t('Log', '记一笔')}</span>
        </button>
        <button
          className="btn btn-sm hide-mobile"
          onClick={onOpenVivoImport}
          title={t('Import Wearable / Health CSV & ZIP', '穿戴设备 / Keep / 导出包导入')}
        >
          <Watch size={14} /> {t('Sync', 'vivo')}
        </button>

        <div
          className="segmented-switch hide-mobile"
          role="group"
          aria-label={t('Theme palette switch', '视觉风格切换')}
        >
          <button className={style === 'vice' ? 'active' : ''} onClick={() => onStyle('vice')}>
            Vice
          </button>
          <button className={style === 'tactical' ? 'active' : ''} onClick={() => onStyle('tactical')}>
            HUD
          </button>
          <button className={style === 'archive' ? 'active' : ''} onClick={() => onStyle('archive')}>
            {t('Study', '书房')}
          </button>
        </div>

        <button
          className="btn btn-sm"
          onClick={toggleLang}
          title={t('Switch UI language to 中文', '切换界面语言为 English')}
          aria-label={t('Switch language', '切换语言')}
          style={{ paddingInline: 8, fontFamily: 'var(--font-mono)', fontWeight: 700 }}
        >
          <Languages size={13} />
          <span>{lang === 'en' ? '中' : 'EN'}</span>
        </button>

        <button
          className="btn btn-icon show-mobile-only"
          onClick={cycleStyle}
          title={t(`Switch visual theme (current: ${styleLabel})`, `切换视觉风格（当前：${styleLabel}）`)}
        >
          <Palette size={15} />
        </button>

        {isCloud && (
          <button
            className="btn btn-icon"
            onClick={onRefresh}
            disabled={syncing}
            title={t('Refresh from GitHub now', '从 GitHub 立即刷新最新双仓数据')}
          >
            <RefreshCw size={15} className={syncing ? 'spin-icon' : ''} />
          </button>
        )}

        <div className="mode-menu-wrap" ref={modeMenuRef}>
          <button
            type="button"
            className={`btn btn-icon mode-trigger ${modeMenuOpen ? 'mode-open' : ''}`}
            onClick={() => setModeMenuOpen((v) => !v)}
            title={modeTitle}
            aria-label={modeTitle}
            aria-haspopup="menu"
            aria-expanded={modeMenuOpen}
          >
            {mode === 'system' ? (
              <Monitor size={15} />
            ) : mode === 'dark' ? (
              <Moon size={15} />
            ) : (
              <Sun size={15} />
            )}
            {mode === 'system' && <span className="mode-auto-dot" aria-hidden="true" />}
          </button>

          {modeMenuOpen && (
            <div className="mode-menu-popover" role="menu" aria-label={t('Select color mode', '选择外观模式')}>
              {modeOptions.map(({ id, label, sub, Icon }) => {
                const active = mode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    className={`mode-menu-item ${active ? 'active' : ''}`}
                    onClick={() => {
                      onMode(id);
                      setModeMenuOpen(false);
                    }}
                  >
                    <span className="mode-menu-item-left">
                      <Icon size={14} />
                      <span>{label}</span>
                      {sub && <span className="mode-menu-sub">{sub}</span>}
                    </span>
                    {active && <Check size={13} />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          className={`btn btn-icon ${privacy ? 'active-toggle' : ''}`}
          onClick={onPrivacy}
          title={
            privacy
              ? t('Privacy blur active (click to reveal)', '隐私模糊已开启（点击恢复金额）')
              : t('Toggle Privacy / Boss Mode blur', '一键隐藏具体金额（隐私/Boss模式）')
          }
        >
          {privacy ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>

        <button
          className={`btn btn-icon hide-mobile ${soundOn ? 'active-toggle' : ''}`}
          onClick={onSound}
          title={soundOn ? t('Mute HUD SFX', '关闭升级音效') : t('Enable HUD SFX', '开启升级音效')}
        >
          {soundOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
        </button>

        {isCloud && onLogout && (
          <button
            className="btn btn-icon"
            onClick={onLogout}
            title={t('Lock & sign out cloud session', '锁定并退出当前云端会话')}
          >
            <LogOut size={15} />
          </button>
        )}
      </div>
    </header>
  );
};

export const MobileBottomNav: React.FC<{ tab: TabId; onTab: (t: TabId) => void }> = ({ tab, onTab }) => {
  const { lang, t } = useLang();
  return (
    <nav className="mobile-bottom-nav" aria-label={t('Mobile navigation', '移动端主导航')}>
      {TABS.map(({ id, enShort, zh, Icon }) => (
        <button
          key={id}
          className={`mobile-nav-item ${tab === id ? 'active' : ''}`}
          onClick={() => onTab(id)}
        >
          <Icon size={18} />
          <span>{lang === 'en' ? enShort : zh}</span>
        </button>
      ))}
    </nav>
  );
};
