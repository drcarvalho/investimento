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
  const btnRefs = React.useRef({});

  // No mobile as abas rolam na horizontal: garante a ativa visível
  // (sem rolar a página — só a faixa, via block/inline 'nearest').
  React.useEffect(() => {
    btnRefs.current[active]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active]);

  const move = (dir) => {
    const idx = tabs.findIndex((t) => t.key === active);
    const next = tabs[(idx + dir + tabs.length) % tabs.length];
    onChange(next.key);
    btnRefs.current[next.key]?.focus();
  };

  return (
    <div
      className="tabs-bar"
      role="tablist"
      aria-label={label}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          move(1);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          move(-1);
        }
      }}
    >
      {tabs.map((t) => (
        <button
          type="button"
          key={t.key}
          ref={(el) => {
            btnRefs.current[t.key] = el;
          }}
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
