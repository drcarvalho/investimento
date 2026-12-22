import { CalculatorIcon, ShieldCheckIcon, BarChartIcon } from '../components/Icons';
import PageHeader from '../components/ui/PageHeader';

const GLOSSARY = [
  {
    term: 'P/L (Preço / Lucro)',
    formula: 'Cotação ÷ LPA',
    desc: 'Anos de lucro que pagam o preço. Compare no mesmo setor.',
  },
  {
    term: 'P/VP (Preço / Valor Patrimonial)',
    formula: 'Cotação ÷ VPA',
    desc: 'Preço vs. patrimônio contábil. Abaixo de 1,0 sugere desconto.',
  },
  {
    term: 'Dividend Yield (DY)',
    formula: '(Dividendos 12m ÷ Cotação) × 100',
    desc: 'Proventos dos últimos 12 meses sobre o preço.',
  },
  {
    term: 'ROE',
    formula: 'Lucro Líquido ÷ Patrimônio Líquido',
    desc: 'Lucro sobre o capital dos acionistas.',
  },
  {
    term: 'EV / EBITDA',
    formula: 'Enterprise Value ÷ EBITDA',
    desc: 'Valor da firma (com dívida líquida) vs. geração operacional.',
  },
  {
    term: 'Dívida Líquida / EBITDA',
    formula: '(Dívida Total − Caixa) ÷ EBITDA',
    desc: 'Anos de geração operacional para pagar a dívida líquida. Negativo = caixa líquido.',
  },
];

function Sobre() {
  return (
    <div style={{ maxWidth: '960px', margin: '0 auto' }}>
      <PageHeader
        title="Metodologia e fontes"
        subtitle="Fórmulas, scores e fontes. Sem dado na fonte, mostramos —."
      />

      <div style={styles.twoCol}>
        <div className="card" style={{ padding: '1.35rem' }}>
          <h2 className="section-title" style={{ fontSize: '1rem', marginBottom: '0.65rem' }}>
            <span style={{ color: 'var(--brand-text)', display: 'flex' }}><CalculatorIcon size={18} /></span>
            Preço justo
          </h2>
          <div style={styles.formulaBlock}>
            <strong>Graham</strong>
            <div className="mono" style={styles.formulaCode}>VI = √(22,5 × LPA × VPA)</div>
            <p style={styles.bodyText}>
              Referência para empresas lucrativas, com teto de P/L ≤ 15 e P/VP ≤ 1,5.
            </p>
          </div>
          <div style={{ ...styles.formulaBlock, marginBottom: 0 }}>
            <strong>Bazin</strong>
            <div className="mono" style={styles.formulaCode}>Preço teto = dividendo anual ÷ 0,06</div>
            <p style={styles.bodyText}>
              Preço em que o DY passado seria 6% — referência, não garantia de dividendo futuro.
            </p>
          </div>
        </div>

        <div className="card" style={{ padding: '1.35rem' }}>
          <h2 className="section-title" style={{ fontSize: '1rem', marginBottom: '0.65rem' }}>
            <span style={{ color: 'var(--positive)', display: 'flex' }}><ShieldCheckIcon size={18} /></span>
            Scores (0–100)
          </h2>
          <p style={styles.bodyText}>
            Duas pontuações determinísticas e auditáveis, sem inventar indicador ausente:
          </p>
          <div style={{ ...styles.formulaBlock, marginBottom: '0.7rem' }}>
            <strong>1. Selo de saúde (ficha e Explorar)</strong>
            <ul style={{ ...styles.list, marginTop: '0.35rem' }}>
              <li><strong>Valuation (25):</strong> P/L positivo e descontado.</li>
              <li><strong>Rentabilidade (30):</strong> ROE ≥ 15%.</li>
              <li><strong>Proventos (25):</strong> DY ≥ 6%.</li>
              <li><strong>Dívida (20):</strong> Dív. líquida/EBITDA ≤ 2,5x.</li>
            </ul>
          </div>
          <div style={{ ...styles.formulaBlock, marginBottom: 0 }}>
            <strong>2. Ranking (Inteligência)</strong>
            <ul style={{ ...styles.list, marginTop: '0.35rem' }}>
              <li><strong>Valuation (25):</strong> P/L, P/VP, EV/EBITDA e setor.</li>
              <li><strong>Rentabilidade (25):</strong> ROE, ROIC e margem.</li>
              <li><strong>Dividendos (20):</strong> DY vs. Selic e piso Bazin.</li>
              <li><strong>Dívida (15):</strong> Dív. líquida/EBITDA e caixa.</li>
              <li><strong>Crescimento (15):</strong> receita e lucro reportados.</li>
            </ul>
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.85rem' }}>
            <span className="pill viab-azulim">≥ 75 Fundamentos fortes</span>
            <span className="pill viab-viavel">55–74 Viável</span>
            <span className="pill viab-atencao">35–54 Atenção</span>
            <span className="pill viab-risco">&lt; 35 Alto risco</span>
          </div>
        </div>
      </div>

      <div className="card" style={{ padding: '1.25rem 1.35rem', marginTop: '1.15rem' }}>
        <h2 className="section-title" style={{ fontSize: '0.98rem', marginBottom: '0.5rem' }}>
          Fontes
        </h2>
        <p style={{ ...styles.bodyText, margin: 0 }}>
          <strong>Selic, IPCA e PTAX</strong>: Banco Central (SGS). <strong>FIIs e demonstrações</strong>: CVM (informe mensal, DFP/ITR). <strong>Cotações</strong>: brapi.dev, podem ter atraso. Sem dado na fonte: <strong>—</strong>, sem estimativa.
        </p>
      </div>

      <section style={{ marginTop: '1.5rem' }}>
        <div className="section-heading">
          <h2 className="section-title">
            <span style={{ color: 'var(--brand-text)', display: 'flex' }}><BarChartIcon size={18} /></span>
            Glossário
          </h2>
        </div>
        <div style={styles.glossaryGrid}>
          {GLOSSARY.map((item) => (
            <div key={item.term} className="card" style={{ padding: '1.15rem' }}>
              <div style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--text-primary)', marginBottom: '0.25rem' }}>
                {item.term}
              </div>
              <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--brand-text)', marginBottom: '0.5rem' }}>
                {item.formula}
              </div>
              <p style={{ ...styles.bodyText, margin: 0 }}>{item.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

const styles = {
  title: {
    margin: '0 0 0.25rem 0',
    fontSize: '1.45rem',
    fontWeight: 800,
    color: 'var(--text-primary)',
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
  },
  subtitle: { margin: '0 0 1.4rem 0', fontSize: '0.88rem', color: 'var(--text-muted)' },
  twoCol: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
    gap: '1.15rem',
  },
  formulaBlock: {
    background: 'var(--bg-surface-subtle)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '10px',
    padding: '0.85rem 1rem',
    marginBottom: '0.8rem',
  },
  formulaCode: {
    fontSize: '0.82rem',
    color: 'var(--brand-text)',
    margin: '0.3rem 0 0.4rem',
    fontWeight: 700,
  },
  bodyText: {
    fontSize: '0.84rem',
    lineHeight: 1.55,
    color: 'var(--text-secondary)',
    margin: '0 0 0.5rem 0',
  },
  list: {
    margin: '0.5rem 0 0',
    paddingLeft: '1.15rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.4rem',
    fontSize: '0.83rem',
    color: 'var(--text-secondary)',
  },
  glossaryGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))',
    gap: '1rem',
  },
};

export default Sobre;
