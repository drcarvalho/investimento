import { Suspense, lazy } from 'react';
import PageHeader from '../components/ui/PageHeader';
import SectionTabs, { useQueryTab } from '../components/SectionTabs';
import DataFreshness from '../components/DataFreshness';

const Screener = lazy(() => import('./Screener'));
const Assets = lazy(() => import('./Assets'));
const DividendAgenda = lazy(() => import('./DividendAgenda'));

const TABS = [
  { key: 'acoes', label: 'Ações' },
  { key: 'fiis', label: 'FIIs e ETFs' },
  { key: 'dividendos', label: 'Dividendos' },
];

export default function Explorar() {
  const [tab, setTab] = useQueryTab(TABS.map((t) => t.key), 'acoes');
  return (
    <div className="explorar-page">
      <PageHeader
        title="Explorar"
        subtitle="Ações, FIIs, ETFs e dividendos."
        meta={<DataFreshness source="B3 · CVM" delayLabel="cotações podem ter atraso" />}
      />
      <SectionTabs tabs={TABS} active={tab} onChange={setTab} label="Seções de Explorar" />
      <Suspense fallback={<div className="skeleton" style={{ height: 280, borderRadius: 14 }} />}>
        {tab === 'acoes' && <Screener embedded />}
        {tab === 'fiis' && <Assets embedded />}
        {tab === 'dividendos' && <DividendAgenda embedded />}
      </Suspense>
    </div>
  );
}
