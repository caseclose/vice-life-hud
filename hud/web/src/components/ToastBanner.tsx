import React from 'react';
import { localizeText, useLang } from '../i18n';
import { ToastPayload } from '../types';

export const ToastBanner: React.FC<{
  toasts: ToastPayload[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  const { lang } = useLang();
  if (!toasts.length) return null;
  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`gta-toast ${t.kind}`}
          onClick={() => t.id && onDismiss(t.id)}
          style={{ cursor: 'pointer' }}
        >
          <div className="gta-toast-head">{localizeText(t.headline, lang)}</div>
          <div className="gta-toast-detail">{localizeText(t.detail, lang)}</div>
        </div>
      ))}
    </div>
  );
};
