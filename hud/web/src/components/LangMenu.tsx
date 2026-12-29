import React, { useEffect, useRef, useState } from 'react';
import { Check, Languages } from 'lucide-react';
import { HudLang, HudLangPref, useLang } from '../i18n';

interface Props {
  compact?: boolean;
  onSelectPref?: (pref: HudLangPref, resolved: HudLang) => void;
}

const SHORT_CODE: Record<HudLang, string> = {
  zh: '中',
  en: 'EN',
  ja: '日',
};

const FULL_NAME: Record<HudLang, string> = {
  zh: '中文',
  en: 'English',
  ja: '日本語',
};

export const LangMenu: React.FC<Props> = ({ compact = false, onSelectPref }) => {
  const { lang, langPref, systemLang, setLangPref, t } = useLang();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const options: Array<{ id: HudLangPref; label: string; sub?: string }> = [
    {
      id: 'auto',
      label: t('System', '跟随系统', 'システム言語'),
      sub: FULL_NAME[systemLang],
    },
    { id: 'zh', label: '中文', sub: '简体' },
    { id: 'en', label: 'English', sub: 'EN' },
    { id: 'ja', label: '日本語', sub: 'JA' },
  ];

  const handlePick = (next: HudLangPref) => {
    setLangPref(next);
    const resolved = next === 'auto' ? systemLang : next;
    if (onSelectPref) onSelectPref(next, resolved);
    setOpen(false);
  };

  const title = t(
    `Language: ${langPref === 'auto' ? `System (${FULL_NAME[systemLang]})` : FULL_NAME[lang]}`,
    `界面语言：${langPref === 'auto' ? `跟随系统（${FULL_NAME[systemLang]}）` : FULL_NAME[lang]}`,
    `表示言語：${langPref === 'auto' ? `システム（${FULL_NAME[systemLang]}）` : FULL_NAME[lang]}`
  );

  return (
    <div className="mode-menu-wrap" ref={wrapRef}>
      <button
        type="button"
        className={
          compact
            ? `mb-icon-btn ${open ? 'is-active' : ''}`
            : `btn btn-sm mode-trigger ${open ? 'mode-open' : ''}`
        }
        onClick={() => setOpen((v) => !v)}
        title={title}
        aria-label={title}
        aria-haspopup="menu"
        aria-expanded={open}
        style={
          compact
            ? { fontFamily: 'var(--font-mono)', fontSize: 10.5, fontWeight: 800, position: 'relative' }
            : { paddingInline: 8, fontFamily: 'var(--font-mono)', fontWeight: 700, position: 'relative' }
        }
      >
        {!compact && <Languages size={13} />}
        <span>{SHORT_CODE[lang]}</span>
        {langPref === 'auto' && <span className="mode-auto-dot" aria-hidden="true" />}
      </button>

      {open && (
        <div
          className="mode-menu-popover"
          role="menu"
          aria-label={t('Select language', '选择界面语言', '表示言語を選択')}
        >
          {options.map((opt) => {
            const active = langPref === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                className={`mode-menu-item ${active ? 'active' : ''}`}
                onClick={() => handlePick(opt.id)}
              >
                <span className="mode-menu-item-left">
                  <span>{opt.label}</span>
                  {opt.sub && <span className="mode-menu-sub">{opt.sub}</span>}
                </span>
                {active && <Check size={13} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
