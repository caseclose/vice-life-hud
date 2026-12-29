import React, { useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { api } from '../api';
import { useLang } from '../i18n';
import { LangMenu } from './LangMenu';
import { ViceLogo } from './ViceLogo';

interface Props {
  configured: boolean;
  configError?: string | null;
  onUnlocked: () => void;
}

export const LoginGate: React.FC<Props> = ({ configured, configError, onUnlocked }) => {
  const { lang, t } = useLang();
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
      setErr(ex.message || t('Unlock failed', '解锁失败', 'ロック解除に失敗しました'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-shell">
      <div className="hud-card login-card">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            marginBottom: 4,
          }}
        >
          <div className="login-brand" style={{ marginBottom: 0 }}>
            <ViceLogo size={28} className="brand-emblem" />
            <span className="brand-badge">VICE LIFE</span>
            <span className="pill pill-accent">
              <Lock size={11} /> PRIVATE CLOUD VAULT
            </span>
          </div>
          <LangMenu />
        </div>

        <h1 className="login-title">
          {t('Unlock Life Console', '解锁人生控制台', '人生コンソールをロック解除')}
        </h1>
        <p className="login-sub">
          {t(
            'Private dual-repo live sync (my-life + personal-finance). Zero personal or financial data is bundled statically — fetched live only after authentication.',
            '双仓私有直连（my-life + personal-finance）· 静态包不含个人与财务明文，仅在鉴权通过后实时拉取。',
            'プライベート2リポ直接同期（my-life + personal-finance）。静的バンドルに個人情報や資産データは一切含まれず、認証後のみリアルタイム取得されます。'
          )}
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
            <strong>
              {t(
                'Cloud environment variables not fully configured',
                '云端环境变量尚未配置完成',
                'クラウド環境変数の設定が完了していません'
              )}
            </strong>
            <div style={{ marginTop: 4 }}>
              {configError ||
                t(
                  'Configure the following in Cloudflare Pages / Vercel environment variables:',
                  '请在 Cloudflare Pages / Vercel 环境变量中配置：',
                  'Cloudflare Pages / Vercel の環境変数に以下を設定してください：'
                )}
            </div>
            <ul style={{ margin: '8px 0 0 18px', padding: 0 }}>
              <li>
                <code>HUD_GITHUB_TOKEN</code>{' '}
                {t(
                  '(Fine-Grained PAT scoped strictly to your private repos)',
                  '（仅授权私有数据仓的 Fine-Grained Token）',
                  '（プライベートデータリポ限定の Fine-Grained Token）'
                )}
              </li>
              <li>
                <code>HUD_MYLIFE_REPO</code>{' '}
                {t('(main repo, e.g. ', '（主仓库，如 ', '（メインリポ、例：')}
                <code>your-name/my-life</code>)
              </li>
              <li>
                <code>HUD_FINANCE_REPO</code>{' '}
                {t(
                  '(optional separate finance repo, e.g. ',
                  '（可选：独立财务仓库，如 ',
                  '（任意：独立資産リポ、例：'
                )}
                <code>your-name/personal-finance</code>)
              </li>
              <li>
                <code>HUD_PASSWORD</code>{' '}
                {t('(your private passphrase)', '（你自定的访问口令）', '（設定したパスフレーズ）')}
              </li>
              <li>
                <code>HUD_SESSION_SECRET</code>{' '}
                {t(
                  '(random string for HMAC cookie signing)',
                  '（随机字符串，用于签名 Cookie）',
                  '（Cookie 署名用のランダム文字列）'
                )}
              </li>
            </ul>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="stack" style={{ gap: 14 }}>
            <div>
              <label className="field-label" htmlFor="hud-passphrase">
                {t('Passphrase', '访问口令', 'パスフレーズ')}
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  id="hud-passphrase"
                  className="input"
                  type={showPwd ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t(
                    'Enter your private HUD passphrase',
                    '输入你的 HUD 私有口令',
                    'プライベート HUD パスフレーズを入力'
                  )}
                  autoComplete="current-password"
                  autoFocus
                  style={{ paddingRight: 42 }}
                />
                <button
                  type="button"
                  className="btn btn-icon"
                  onClick={() => setShowPwd((v) => !v)}
                  aria-label={
                    showPwd
                      ? t('Hide passphrase', '隐藏口令', 'パスフレーズを隠す')
                      : t('Show passphrase', '显示口令', 'パスフレーズを表示')
                  }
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
              {t(
                'Remember this device for 30 days (HttpOnly encrypted cookie)',
                '记住这台设备 30 天（HttpOnly 加密 Cookie）',
                'この端末を 30 日間記憶する（HttpOnly 暗号化 Cookie）'
              )}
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
              {busy
                ? t('Verifying & syncing repos...', '正在验证并同步双仓...', '認証してリポジトリ同期中...')
                : t('Unlock HUD', '解锁进入 HUD', 'HUD をロック解除')}
            </button>
          </form>
        )}

        <div className="login-project-links">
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
        </div>
      </div>
    </div>
  );
};
