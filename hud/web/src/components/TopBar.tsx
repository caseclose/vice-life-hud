import React from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Eye,
  EyeOff,
  LogOut,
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
import { HudMode, HudStyle, TabId } from '../types';

interface Props {
  tab: TabId;
  onTab: (t: TabId) => void;
  style: HudStyle;
  onStyle: (s: HudStyle) => void;
  mode: HudMode;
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

export const TABS: Array<{ id: TabId; label: string; zh: string; Icon: any }> = [
  { id: 'status', label: 'STATUS', zh: '主面板', Icon: Activity },
  { id: 'stats', label: 'STATS', zh: '数值', Icon: BarChart3 },
  { id: 'missions', label: 'MISSIONS', zh: '任务', Icon: Target },
  { id: 'finance', label: 'FINANCE', zh: '财务', Icon: Wallet },
  { id: 'trophies', label: 'TROPHIES', zh: '奖杯', Icon: Trophy },
  { id: 'codex', label: 'CODEX', zh: '档案', Icon: BookOpen },
];

export const TopBar: React.FC<Props> = ({
  tab,
  onTab,
  style,
  onStyle,
  mode,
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
  const isCloud = runMode === 'cloud';
  const online = isCloud ? true : sseConnected;
  const statusText = isCloud
    ? syncing
      ? '同步中...'
      : pfConnected
      ? 'CLOUD · 双仓同步'
      : 'CLOUD · 单仓'
    : sseConnected
    ? pfConnected
      ? 'LIVE · 双仓联动'
      : 'LIVE · 单仓'
    : '重连中';
  const shortStatusText = isCloud
    ? syncing
      ? '同步'
      : 'CLOUD'
    : sseConnected
    ? 'LIVE'
    : '离线';
  const cycleStyle = () => {
    const order: HudStyle[] = ['vice', 'tactical', 'archive'];
    onStyle(order[(order.indexOf(style) + 1) % order.length]);
  };
  const styleLabel = style === 'vice' ? 'Vice' : style === 'tactical' ? 'HUD' : '书房';

  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-badge">VICE LIFE</span>
        <span
          className={`live-pill ${online ? '' : 'offline'}`}
          title={isCloud ? '云端直连 GitHub 私有双仓' : 'SSE 双仓实时监听'}
        >
          <span className="live-dot" />
          <span className="live-pill-full">{statusText}</span>
          <span className="live-pill-short">{shortStatusText}</span>
        </span>
      </div>

      <nav className="nav-tabs" aria-label="主导航">
        {TABS.map(({ id, label, zh, Icon }) => (
          <button
            key={id}
            className={`nav-tab ${tab === id ? 'active' : ''}`}
            onClick={() => onTab(id)}
            title={zh}
          >
            <Icon size={14} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <div className="topbar-controls">
        <button className="btn btn-primary btn-sm" onClick={onOpenQuickLog}>
          <Plus size={14} /> <span className="hide-xs-label">记一笔</span>
        </button>
        <button
          className="btn btn-sm hide-mobile"
          onClick={onOpenVivoImport}
          title="vivo Watch GT2 / Keep / 导出包导入"
        >
          <Watch size={14} /> vivo
        </button>

        <div className="segmented-switch hide-mobile" role="group" aria-label="视觉风格切换">
          <button className={style === 'vice' ? 'active' : ''} onClick={() => onStyle('vice')}>
            Vice
          </button>
          <button className={style === 'tactical' ? 'active' : ''} onClick={() => onStyle('tactical')}>
            HUD
          </button>
          <button className={style === 'archive' ? 'active' : ''} onClick={() => onStyle('archive')}>
            书房
          </button>
        </div>

        <button
          className="btn btn-icon show-mobile-only"
          onClick={cycleStyle}
          title={`切换视觉风格（当前：${styleLabel}）`}
        >
          <Palette size={15} />
        </button>

        {isCloud && (
          <button
            className="btn btn-icon"
            onClick={onRefresh}
            disabled={syncing}
            title="从 GitHub 立即刷新最新双仓数据"
          >
            <RefreshCw size={15} className={syncing ? 'spin-icon' : ''} />
          </button>
        )}

        <button
          className="btn btn-icon"
          onClick={() => onMode(mode === 'dark' ? 'light' : 'dark')}
          title={mode === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
        >
          {mode === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>

        <button
          className={`btn btn-icon ${privacy ? 'active-toggle' : ''}`}
          onClick={onPrivacy}
          title={privacy ? '隐私模糊已开启（点击恢复金额）' : '一键隐藏具体金额（隐私/Boss模式）'}
        >
          {privacy ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>

        <button
          className={`btn btn-icon hide-mobile ${soundOn ? 'active-toggle' : ''}`}
          onClick={onSound}
          title={soundOn ? '关闭升级音效' : '开启 GTA 升级音效'}
        >
          {soundOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
        </button>

        {isCloud && onLogout && (
          <button
            className="btn btn-icon"
            onClick={onLogout}
            title="锁定并退出当前云端会话"
          >
            <LogOut size={15} />
          </button>
        )}
      </div>
    </header>
  );
};

export const MobileBottomNav: React.FC<{ tab: TabId; onTab: (t: TabId) => void }> = ({ tab, onTab }) => (
  <nav className="mobile-bottom-nav" aria-label="移动端主导航">
    {TABS.map(({ id, zh, Icon }) => (
      <button
        key={id}
        className={`mobile-nav-item ${tab === id ? 'active' : ''}`}
        onClick={() => onTab(id)}
      >
        <Icon size={18} />
        <span>{zh}</span>
      </button>
    ))}
  </nav>
);
