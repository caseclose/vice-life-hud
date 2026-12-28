import React from 'react';
import { ToastPayload } from '../types';

export const ToastBanner: React.FC<{
  toasts: ToastPayload[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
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
          <div className="gta-toast-head">{t.headline}</div>
          <div className="gta-toast-detail">{t.detail}</div>
        </div>
      ))}
    </div>
  );
};
