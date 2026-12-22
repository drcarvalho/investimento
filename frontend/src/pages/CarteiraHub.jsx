import { Suspense, lazy } from 'react';
import PageHeader from '../components/ui/PageHeader';
import SectionTabs, { useQueryTab } from '../components/SectionTabs';
import DataFreshness from '../components/DataFreshness';

const Portfolio = lazy(() => import('./Portfolio'));
const Studies = lazy(() => import('./Studies'));

const TABS = [
  { key: 'resumo', label: 'Resumo' },
  { key: 'dividendos', label: 'Dividendos' },
  { key: 'listas', label: 'Listas e teses' },
  { key: 'movimentacoes', label: 'Movimentações' },
];

export default function CarteiraHub() {
  const [tab, setTab] = useQueryTab(TABS.map((t) => t.key), 'resumo');
  return (
    <div>
      <PageHeader
        eyebrow="Acompanhamento patrimonial"
        title="Carteira"
        subtitle="Resumo primeiro: patrimônio, resultado e dividendos. Posições, listas, teses e movimentações nas abas."
        meta={<DataFreshness source="Suas posições · cotações B3" delayLabel="cotações podem ter atraso" />}
      />
      <SectionTabs tabs={TABS} active={tab} onChange={setTab} label="Seções da Carteira" />
      <Suspense fallback={<div className="skeleton" style={{ height: 280, borderRadius: 14 }} />}>
        {tab === 'listas' ? (
          <Studies embedded />
        ) : (
          <Portfolio embedded section={tab} onSectionChange={setTab} />
        )}
      </Suspense>
    </div>
  );
}
