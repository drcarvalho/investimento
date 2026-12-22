import React from 'react';
import { useSearchParams } from 'react-router-dom';

/** Aba ativa via query string (?tab=...), preservando os demais parâmetros. */
export function useQueryTab(validTabs, defaultTab) {
  const [searchParams, setSearchParams] = useSearchParams();
  const param = searchParams.get('tab');
  const tab = validTabs.includes(param) ? param : defaultTab;
  const setTab = React.useCallback(
    (next) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          params.set('tab', next);
          return params;
        },
        { replace: false }
      );
    },
    [setSearchParams]
  );
  return [tab, setTab];
}

export default function SectionTabs({ tabs, active, onChange, label }) {
  return (
    <div
      className="tabs-bar"
      role="tablist"
      aria-label={label}
      onKeyDown={(e) => {
        const idx = tabs.findIndex((t) => t.key === active);
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          onChange(tabs[(idx + 1) % tabs.length].key);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          onChange(tabs[(idx - 1 + tabs.length) % tabs.length].key);
        }
      }}
    >
      {tabs.map((t) => (
        <button
          type="button"
          key={t.key}
          role="tab"
          aria-selected={active === t.key}
          tabIndex={active === t.key ? 0 : -1}
          className={`tab-btn ${active === t.key ? 'active' : ''}`}
          onClick={() => onChange(t.key)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
