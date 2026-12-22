import React from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../api';
import { useWatchlist } from '../hooks/useWatchlist';
import { StarIcon, XIcon } from './Icons';

const DONE_KEY = 'investimento_onboarding_v1';
const PROFILE_KEY = 'investimento_profile_v1';

const GOALS = [
  { key: 'dividendos', label: 'Renda com dividendos' },
  { key: 'crescimento', label: 'Crescimento no longo prazo' },
  { key: 'aprender', label: 'Aprender a analisar' },
  { key: 'acompanhar', label: 'Só acompanhar o mercado' },
];
const PROFILES = [
  { key: 'iniciante', label: 'Iniciante' },
  { key: 'intermediario', label: 'Intermediário' },
  { key: 'avancado', label: 'Avançado' },
];
const SUGGESTED = ['PETR4', 'VALE3', 'ITUB4', 'MXRF11', 'BOVA11', 'WEGE3'];

/**
 * Onboarding de 1 minuto: 3 passos, sempre pulável, nunca trava a navegação.
 * Aparece só na primeira visita (localStorage).
 */
export default function Onboarding() {
  const navigate = useNavigate();
  const { isStarred, toggle } = useWatchlist();
  const [visible, setVisible] = React.useState(() => {
    try {
      return !localStorage.getItem(DONE_KEY);
    } catch {
      return false;
    }
  });
  const [step, setStep] = React.useState(0);
  const [goal, setGoal] = React.useState('');
  const [profile, setProfile] = React.useState('');

  const finish = React.useCallback(
    (destination) => {
      try {
        localStorage.setItem(DONE_KEY, '1');
        if (goal || profile) {
          localStorage.setItem(PROFILE_KEY, JSON.stringify({ goal, profile }));
        }
      } catch {}
      if (goal || profile) {
        // Best-effort: salvar no servidor nunca bloqueia o fluxo.
        apiFetch('/api/account/profile', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profile: profile || null, goal: goal || null }),
          skipAuthPrompt: true,
        }).catch(() => {});
      }
      setVisible(false);
      if (destination) navigate(destination);
    },
    [goal, profile, navigate]
  );

  React.useEffect(() => {
    if (!visible) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') finish();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [visible, finish]);

  if (!visible) return null;

  const chip = (active) => ({
    padding: '0.45rem 0.8rem',
    fontSize: '0.82rem',
    borderColor: active ? 'var(--brand)' : undefined,
    color: active ? 'var(--brand-text)' : undefined,
    fontWeight: active ? 700 : 500,
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Boas-vindas ao Investimento Flash"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 90,
        background: 'rgba(0,0,0,0.55)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) finish();
      }}
    >
      <div className="card" style={{ maxWidth: 520, width: '100%', padding: '1.4rem 1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <span className="page-eyebrow">Passo {step + 1} de 3 · menos de 1 minuto</span>
          <button type="button" className="icon-btn" onClick={() => finish()} aria-label="Pular introdução">
            <XIcon size={15} />
          </button>
        </div>

        {step === 0 && (
          <>
            <h2 style={titleStyle}>O que você quer fazer aqui?</h2>
            <p style={descStyle}>
              Conte seu objetivo para a tela Hoje ficar pessoal. É só para organizar a
              experiência — nada aqui é recomendação de investimento.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginBottom: '0.9rem' }}>
              {GOALS.map((g) => (
                <button
                  key={g.key}
                  type="button"
                  className="chip-btn"
                  style={chip(goal === g.key)}
                  aria-pressed={goal === g.key}
                  onClick={() => setGoal(g.key)}
                >
                  {g.label}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }} aria-label="Seu perfil de experiência">
              {PROFILES.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  className="chip-btn"
                  style={chip(profile === p.key)}
                  aria-pressed={profile === p.key}
                  onClick={() => setProfile(p.key)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <h2 style={titleStyle}>Escolha favoritos ou importe sua carteira</h2>
            <p style={descStyle}>
              Favorite alguns ativos para acompanhar na tela Hoje, ou importe suas posições
              por CSV na Carteira.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginBottom: '0.9rem' }}>
              {SUGGESTED.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  className="chip-btn mono"
                  style={chip(isStarred(sym))}
                  aria-pressed={isStarred(sym)}
                  onClick={() => toggle(sym)}
                >
                  <StarIcon size={13} filled={isStarred(sym)} /> {sym}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => finish('/carteira?tab=movimentacoes')}
            >
              Importar minha carteira (CSV)
            </button>
          </>
        )}

        {step === 2 && (
          <>
            <h2 style={titleStyle}>Receba avisos no Telegram (opcional)</h2>
            <p style={descStyle}>
              Conecte o bot para receber alertas dos seus ativos, dividendos e um resumo do
              dia. Você pode fazer isso depois em Inteligência → Alertas e bot.
            </p>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => finish('/inteligencia?tab=alertas')}
            >
              Conectar o bot
            </button>
          </>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.6rem', marginTop: '1.3rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => finish()}>
            Pular
          </button>
          {step < 2 ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setStep(step + 1)}>
              Continuar
            </button>
          ) : (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => finish()}>
              Começar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const titleStyle = {
  margin: '0.2rem 0 0.4rem',
  fontSize: '1.2rem',
  fontWeight: 800,
  color: 'var(--text-primary)',
};
const descStyle = { margin: '0 0 1rem', fontSize: '0.88rem', color: 'var(--text-muted)', lineHeight: 1.55 };
