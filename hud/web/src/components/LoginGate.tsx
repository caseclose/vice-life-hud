import React, { useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { api } from '../api';
import { ViceLogo } from './ViceLogo';

interface Props {
  configured: boolean;
  configError?: string | null;
  onUnlocked: () => void;
}

export const LoginGate: React.FC<Props> = ({ configured, configError, onUnlocked }) => {
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim() || busy) return;
    setBusy(true);
    setErr('');
    try {
      await api.login(password, remember);
      setPassword('');
      onUnlocked();
    } catch (ex: any) {
      setErr(ex.message || '解锁失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-shell">
      <div className="hud-card login-card">
        <div className="login-brand">
          <ViceLogo size={28} className="brand-emblem" />
          <span className="brand-badge">VICE LIFE</span>
          <span className="pill pill-accent">
            <Lock size={11} /> PRIVATE CLOUD VAULT
          </span>
        </div>

        <h1 className="login-title">解锁人生控制台</h1>
        <p className="login-sub">
          双仓私有直连（my-life + personal-finance）· 静态包不含个人与财务明文，仅在鉴权通过后实时拉取。
        </p>

        {!configured ? (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 'var(--radius)',
              background: 'var(--danger-soft)',
              border: '1px solid var(--danger)',
              color: 'var(--danger)',
              fontSize: 13,
              lineHeight: 1.6,
            }}
          >
            <strong>云端环境变量尚未配置完成</strong>
            <div style={{ marginTop: 4 }}>{configError || '请在 Cloudflare Pages / Vercel 环境变量中配置：'}</div>
            <ul style={{ margin: '8px 0 0 18px', padding: 0 }}>
              <li><code>HUD_GITHUB_TOKEN</code>（仅授权私有数据仓的 Fine-Grained Token）</li>
              <li><code>HUD_MYLIFE_REPO</code>（主仓库，如 <code>your-name/my-life</code>）</li>
              <li><code>HUD_FINANCE_REPO</code>（可选：独立财务仓库，如 <code>your-name/personal-finance</code>）</li>
              <li><code>HUD_PASSWORD</code>（你自定的访问口令）</li>
              <li><code>HUD_SESSION_SECRET</code>（随机字符串，用于签名 Cookie）</li>
            </ul>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="stack" style={{ gap: 14 }}>
            <div>
              <label className="field-label" htmlFor="hud-passphrase">
                访问口令
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  id="hud-passphrase"
                  className="input"
                  type={showPwd ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="输入你的 HUD 私有口令"
                  autoComplete="current-password"
                  autoFocus
                  style={{ paddingRight: 42 }}
                />
                <button
                  type="button"
                  className="btn btn-icon"
                  onClick={() => setShowPwd((v) => !v)}
                  aria-label={showPwd ? '隐藏口令' : '显示口令'}
                  style={{
                    position: 'absolute',
                    right: 4,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    border: 'none',
                    background: 'transparent',
                  }}
                >
                  {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 13,
                color: 'var(--ink-dim)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                style={{ width: 16, height: 16, accentColor: 'var(--primary)' }}
              />
              记住这台设备 30 天（HttpOnly 加密 Cookie）
            </label>

            {err && (
              <div
                style={{
                  padding: '9px 12px',
                  borderRadius: 'var(--radius)',
                  background: 'var(--danger-soft)',
                  color: 'var(--danger)',
                  fontSize: 13,
                }}
              >
                {err}
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary"
              disabled={busy || !password.trim()}
              style={{ width: '100%', justifyContent: 'center', padding: '12px 16px', fontSize: 14 }}
            >
              <ShieldCheck size={16} />
              {busy ? '正在验证并同步双仓...' : '解锁进入 HUD'}
            </button>
          </form>
        )}

        <div className="login-project-links">
          <a href="https://caseclose.github.io/vice-life-hud/" target="_blank" rel="noopener noreferrer">
            Homepage ↗
          </a>
          <span aria-hidden="true">·</span>
          <a href="https://github.com/caseclose/vice-life-hud" target="_blank" rel="noopener noreferrer">
            GitHub ↗
          </a>
        </div>
      </div>
    </div>
  );
};
