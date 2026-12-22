import { Suspense, lazy } from 'react';
import PageHeader from '../components/ui/PageHeader';
import SectionTabs, { useQueryTab } from '../components/SectionTabs';
import DataFreshness from '../components/DataFreshness';

const Intelligence = lazy(() => import('./Intelligence'));
const Recomendacoes = lazy(() => import('./Recomendacoes'));
const Projecoes = lazy(() => import('./Projecoes'));
const AlertsBot = lazy(() => import('./AlertsBot'));

const TABS = [
  { key: 'ranking', label: 'Ranking' },
  { key: 'destaques', label: 'Destaques' },
  { key: 'cenarios', label: 'Cenários' },
  { key: 'alertas', label: 'Alertas e bot' },
];

export default function InteligenciaHub() {
  const [tab, setTab] = useQueryTab(TABS.map((t) => t.key), 'ranking');
  return (
    <div className="inteligencia-page">
      <PageHeader
        title="Inteligência"
        subtitle="Ranking, destaques, cenários e alertas. Educacional — não é recomendação."
        meta={<DataFreshness source="B3 · CVM · Banco Central" delayLabel="cotações podem ter atraso" />}
      />
      <SectionTabs tabs={TABS} active={tab} onChange={setTab} label="Seções de Inteligência" />
      <Suspense fallback={<div className="skeleton" style={{ height: 280, borderRadius: 14 }} />}>
        {tab === 'ranking' && <Intelligence embedded />}
        {tab === 'destaques' && <Recomendacoes embedded />}
        {tab === 'cenarios' && <Projecoes embedded />}
        {tab === 'alertas' && <AlertsBot />}
      </Suspense>
    </div>
  );
}
