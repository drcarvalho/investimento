import PageHeader from '../components/ui/PageHeader';

function LegalPage({ title, children }) {
  return (
    <div style={{ maxWidth: 760 }}>
      <PageHeader title={title} />
      <div className="card disclaimer-banner disclaimer-banner-warn" role="note" style={{ marginBottom: '1.15rem' }}>
        <strong>Minuta:</strong> ainda passará por revisão jurídica antes de valer como documento oficial.
      </div>
      <div className="card" style={{ padding: '1.3rem 1.45rem', fontSize: '0.92rem', color: 'var(--text-secondary)', lineHeight: 1.7 }}>
        {children}
      </div>
    </div>
  );
}

const h2 = { fontSize: '1.02rem', fontWeight: 800, color: 'var(--text-primary)', margin: '1.3rem 0 0.4rem' };

export function Termos() {
  return (
    <LegalPage title="Termos de Uso">
      <h2 style={{ ...h2, marginTop: 0 }}>O que é</h2>
      <p>
        Ferramenta educacional para estudar ativos da B3: cotações, indicadores, ranking, carteira e alertas. Não é corretora, não executa ordens e não guarda seu dinheiro.
      </p>
      <h2 style={h2}>Não é recomendação</h2>
      <p>
        Nada aqui — ranking, destaques, cenários, alertas ou bot — é recomendação de compra ou venda, nem promessa de rentabilidade. Cenários usam dados passados; rentabilidade passada não garante a futura. A decisão é sua; considere um profissional habilitado (analista credenciado CVM).
      </p>
      <h2 style={h2}>Dados e atraso</h2>
      <p>
        Dados públicos e de fornecedores (B3, CVM, Banco Central, provedores de cotação). Cotações podem ter atraso, erros ou interrupções. Confira a fonte oficial antes de decidir.
      </p>
      <h2 style={h2}>Sua conta e seus dados</h2>
      <p>
        Você responde pelo que cadastra e pela segurança da conta. Exportar ou apagar seus dados: página de Planos (LGPD).
      </p>
      <h2 style={h2}>Planos pagos</h2>
      <p>
        Preço e limites aparecem em Planos antes da contratação. Em modo demonstração, nenhuma cobrança é feita.
      </p>
      <h2 style={h2}>Limitação de responsabilidade</h2>
      <p>
        Não garantimos disponibilidade contínua nem exatidão absoluta. Decisões com base no conteúdo educacional são suas.
      </p>
    </LegalPage>
  );
}

export function Privacidade() {
  return (
    <LegalPage title="Privacidade (LGPD)">
      <h2 style={{ ...h2, marginTop: 0 }}>Quais dados coletamos</h2>
      <p>
        Só o necessário: conta (e-mail, se houver login), carteira, favoritos, listas, teses, alertas e vínculo com o Telegram, se conectar. Nunca senha de corretora ou dados bancários.
      </p>
      <h2 style={h2}>Para que usamos</h2>
      <p>
        Para mostrar sua carteira, disparar seus alertas e enviar as mensagens escolhidas. Não vendemos seus dados.
      </p>
      <h2 style={h2}>Bot e Telegram</h2>
      <p>
        Guardamos o identificador para enviar mensagens. Parar (opt-out) ou desvincular: Inteligência → Alertas e bot.
      </p>
      <h2 style={h2}>Seus direitos (LGPD)</h2>
      <p>
        Acessar, exportar e apagar: página de Planos. Correção ou informações: canais de contato do serviço.
      </p>
      <h2 style={h2}>Segurança e retenção</h2>
      <p>
        Dados mantidos enquanto a conta estiver ativa ou até você apagar. Nenhum sistema é 100% imune — use senha forte e exclusiva.
      </p>
      <h2 style={h2}>Cookies e armazenamento local</h2>
      <p>
        Armazenamento do navegador para tema, favoritos e preferências. Sem ele, partes podem não funcionar.
      </p>
    </LegalPage>
  );
}
