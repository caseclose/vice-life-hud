import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  BarChart3,
  BookOpen,
  Check,
  Eye,
  EyeOff,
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
import { LangMenu } from './LangMenu';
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

export const TABS: Array<{ id: TabId; label: string; enShort: string; zh: string; ja: string; Icon: any }> = [
  { id: 'status', label: 'STATUS', enShort: 'Status', zh: '主面板', ja: 'ホーム', Icon: Activity },
  { id: 'stats', label: 'STATS', enShort: 'Stats', zh: '数值', ja: '統計', Icon: BarChart3 },
  { id: 'missions', label: 'MISSIONS', enShort: 'Quests', zh: '任务', ja: '任務', Icon: Target },
  { id: 'finance', label: 'FINANCE', enShort: 'Finance', zh: '财务', ja: '資産', Icon: Wallet },
  { id: 'trophies', label: 'TROPHIES', enShort: 'Awards', zh: '奖杯', ja: '実績', Icon: Trophy },
  { id: 'codex', label: 'CODEX', enShort: 'Codex', zh: '档案', ja: '書庫', Icon: BookOpen },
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
  const { lang, t } = useLang();
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [modeMenuPos, setModeMenuPos] = useState<{ top: number; right: number } | null>(null);
  const modeMenuRef = useRef<HTMLDivElement | null>(null);
  const modeTriggerRef = useRef<HTMLButtonElement | null>(null);
  const modePopoverRef = useRef<HTMLDivElement | null>(null);

  const updateModeMenuPos = useCallback(() => {
    const btn = modeTriggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuWidth = 176;
    const rawRight = window.innerWidth - rect.right;
    const maxRight = Math.max(8, window.innerWidth - menuWidth - 8);
    const right = Math.min(Math.max(8, rawRight), maxRight);
    const top = Math.min(rect.bottom + 7, Math.max(8, window.innerHeight - 150));
    setModeMenuPos({ top, right });
  }, []);

  useLayoutEffect(() => {
    if (!modeMenuOpen) return;
    updateModeMenuPos();
  }, [modeMenuOpen, updateModeMenuPos]);

  useEffect(() => {
    if (!modeMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        modeMenuRef.current &&
        !modeMenuRef.current.contains(target) &&
        (!modePopoverRef.current || !modePopoverRef.current.contains(target))
      ) {
        setModeMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModeMenuOpen(false);
    };
    const onViewportChange = () => updateModeMenuPos();
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [modeMenuOpen, updateModeMenuPos]);

  const resolvedLabel = resolvedMode === 'dark' ? t('Dark', '深色', 'ダーク') : t('Light', '浅色', 'ライト');
  const modeTitle =
    mode === 'system'
      ? t(
          `Color mode: System (${resolvedLabel})`,
          `外观模式：跟随系统（当前：${resolvedLabel}）`,
          `外観モード：システム設定（現在：${resolvedLabel}）`
        )
      : mode === 'dark'
      ? t('Color mode: Dark', '外观模式：深色模式', '外観モード：ダーク')
      : t('Color mode: Light', '外观模式：浅色模式', '外観モード：ライト');

  const modeOptions: Array<{ id: HudMode; label: string; sub?: string; Icon: any }> = [
    { id: 'system', label: t('System', '跟随系统', 'システム'), sub: resolvedLabel, Icon: Monitor },
    { id: 'light', label: t('Light', '浅色模式', 'ライト'), Icon: Sun },
    { id: 'dark', label: t('Dark', '深色模式', 'ダーク'), Icon: Moon },
  ];
  const isCloud = runMode === 'cloud';
  const online = IS_DEMO_MODE ? true : isCloud ? true : sseConnected;

  const statusText = IS_DEMO_MODE
    ? t('DEMO · Dual-Repo', 'DEMO · 双仓沙盒', 'DEMO · 2リポ体験')
    : isCloud
    ? syncing
      ? t('Syncing...', '同步中...', '同期中...')
      : pfConnected
      ? t('CLOUD · Dual-Repo', 'CLOUD · 双仓同步', 'CLOUD · 2リポ同期')
      : t('CLOUD · Single', 'CLOUD · 单仓', 'CLOUD · 単一')
    : sseConnected
    ? pfConnected
      ? t('LIVE · Dual-Repo', 'LIVE · 双仓联动', 'LIVE · 2リポ連動')
      : t('LIVE · Local', 'LIVE · 单仓', 'LIVE · ローカル')
    : t('Reconnecting', '重连中', '再接続中');

  const shortStatusText = IS_DEMO_MODE
    ? 'DEMO'
    : isCloud
    ? syncing
      ? t('Sync', '同步', '同期')
      : 'CLOUD'
    : sseConnected
    ? 'LIVE'
    : t('Off', '离线', 'オフ');

  const cycleStyle = () => {
    const order: HudStyle[] = ['vice', 'tactical', 'archive'];
    onStyle(order[(order.indexOf(style) + 1) % order.length]);
  };
  const styleLabel =
    style === 'vice' ? 'Vice' : style === 'tactical' ? 'HUD' : t('Study', '书房', '書斎');

  return (
    <header className="topbar">
      <div className="brand">
        <ViceLogo size={24} className="brand-emblem" />
        <span className="brand-badge">VICE LIFE</span>
        <span
          className={`live-pill ${online ? '' : 'offline'}`}
          title={
            IS_DEMO_MODE
              ? t(
                  'Interactive browser sandbox with synthetic demo data',
                  '浏览器内存交互沙盒（虚构示例数据）',
                  'ブラウザ内デモサンドボックス（架空データ）'
                )
              : isCloud
              ? t(
                  'Cloud connected to private GitHub repos',
                  '云端直连 GitHub 私有双仓',
                  'プライベート GitHub リポジトリとクラウド同期中'
                )
              : t(
                  'Local SSE dual-repo file watcher',
                  'SSE 双仓实时监听',
                  'ローカル SSE リアルタイム監視中'
                )
          }
        >
          <span className="live-dot" />
          <span className="live-pill-full">{statusText}</span>
          <span className="live-pill-short">{shortStatusText}</span>
        </span>
      </div>

      <nav className="nav-tabs" aria-label={t('Primary navigation', '主导航', 'メインナビゲーション')}>
        {TABS.map(({ id, label, enShort, zh, ja, Icon }) => (
          <button
            key={id}
            className={`nav-tab ${tab === id ? 'active' : ''}`}
            onClick={() => onTab(id)}
            title={lang === 'zh' ? zh : lang === 'ja' ? ja : enShort}
          >
            <Icon size={14} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <div className="topbar-controls">
        <button className="btn btn-primary btn-sm" onClick={onOpenQuickLog}>
          <Plus size={14} /> <span className="hide-xs-label">{t('Log', '记一笔', '記録')}</span>
        </button>
        <button
          className="btn btn-sm hide-mobile"
          onClick={onOpenVivoImport}
          title={t(
            'Import Wearable / Health CSV & ZIP',
            '穿戴设备 / Keep / 导出包导入',
            'ウェアラブル / ヘルスデータ取込'
          )}
        >
          <Watch size={14} /> {t('Sync', 'vivo', '同期')}
        </button>

        <div
          className="segmented-switch hide-mobile"
          role="group"
          aria-label={t('Theme palette switch', '视觉风格切换', 'テーマ切替')}
        >
          <button className={style === 'vice' ? 'active' : ''} onClick={() => onStyle('vice')}>
            Vice
          </button>
          <button className={style === 'tactical' ? 'active' : ''} onClick={() => onStyle('tactical')}>
            HUD
          </button>
          <button className={style === 'archive' ? 'active' : ''} onClick={() => onStyle('archive')}>
            {t('Study', '书房', '書斎')}
          </button>
        </div>

        <LangMenu />

        <button
          className="btn btn-icon show-mobile-only"
          onClick={cycleStyle}
          title={t(
            `Switch visual theme (current: ${styleLabel})`,
            `切换视觉风格（当前：${styleLabel}）`,
            `テーマ切替（現在：${styleLabel}）`
          )}
        >
          <Palette size={15} />
        </button>

        {isCloud && (
          <button
            className="btn btn-icon"
            onClick={onRefresh}
            disabled={syncing}
            title={t(
              'Refresh from GitHub now',
              '从 GitHub 立即刷新最新双仓数据',
              'GitHub から最新データを今すぐ更新'
            )}
          >
            <RefreshCw size={15} className={syncing ? 'spin-icon' : ''} />
          </button>
        )}

        <div className="mode-menu-wrap" ref={modeMenuRef}>
          <button
            ref={modeTriggerRef}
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

          {modeMenuOpen &&
            modeMenuPos &&
            createPortal(
              <div
                ref={modePopoverRef}
                className="mode-menu-popover mode-menu-popover-portal"
                role="menu"
                aria-label={t('Select color mode', '选择外观模式', '外観モードを選択')}
                style={{ top: modeMenuPos.top, right: modeMenuPos.right }}
              >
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
              </div>,
              document.body
            )}
        </div>

        <button
          className={`btn btn-icon ${privacy ? 'active-toggle' : ''}`}
          onClick={onPrivacy}
          title={
            privacy
              ? t(
                  'Privacy blur active (click to reveal)',
                  '隐私模糊已开启（点击恢复金额）',
                  '金額プライバシーぼかし有効（クリックで表示）'
                )
              : t(
                  'Toggle Privacy / Boss Mode blur',
                  '一键隐藏具体金额（隐私/Boss模式）',
                  '金額プライバシーぼかしを切替'
                )
          }
        >
          {privacy ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>

        <button
          className={`btn btn-icon hide-mobile ${soundOn ? 'active-toggle' : ''}`}
          onClick={onSound}
          title={
            soundOn
              ? t('Mute HUD SFX', '关闭升级音效', '効果音をオフ')
              : t('Enable HUD SFX', '开启升级音效', '効果音をオン')
          }
        >
          {soundOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
        </button>

        {isCloud && onLogout && (
          <button
            className="btn btn-icon"
            onClick={onLogout}
            title={t(
              'Lock & sign out cloud session',
              '锁定并退出当前云端会话',
              'ロックしてクラウドセッションからサインアウト'
            )}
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
    <nav className="mobile-bottom-nav" aria-label={t('Mobile navigation', '移动端主导航', 'モバイルナビゲーション')}>
      {TABS.map(({ id, enShort, zh, ja, Icon }) => (
        <button
          key={id}
          className={`mobile-nav-item ${tab === id ? 'active' : ''}`}
          onClick={() => onTab(id)}
        >
          <Icon size={18} />
          <span>{lang === 'zh' ? zh : lang === 'ja' ? ja : enShort}</span>
        </button>
      ))}
    </nav>
  );
};
