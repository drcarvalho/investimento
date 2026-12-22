import PageHeader from '../components/ui/PageHeader';

function LegalPage({ eyebrow, title, children }) {
  return (
    <div style={{ maxWidth: 760 }}>
      <PageHeader eyebrow={eyebrow} title={title} />
      <div className="card disclaimer-banner disclaimer-banner-warn" role="note" style={{ marginBottom: '1.15rem' }}>
        <strong>Minuta para revisão jurídica.</strong> Este texto é uma versão inicial, em
        linguagem clara, e ainda passará por revisão de um advogado antes de valer como
        documento oficial.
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
    <LegalPage eyebrow="Legal" title="Termos de Uso">
      <h2 style={{ ...h2, marginTop: 0 }}>O que é o Investimento Flash</h2>
      <p>
        O Investimento Flash é uma ferramenta educacional de estudo e acompanhamento de
        ativos da B3: cotações, indicadores, ranking quantitativo, carteira, alertas e
        avisos pelo Telegram. Ele não é corretora, não executa ordens e não guarda seu
        dinheiro.
      </p>
      <h2 style={h2}>Não é recomendação de investimento</h2>
      <p>
        Nenhum conteúdo aqui — rankings, destaques, cenários, alertas ou mensagens do bot —
        é recomendação personalizada de compra ou venda, nem promessa de rentabilidade.
        Cenários e simulações são exercícios educacionais baseados em dados passados;
        rentabilidade passada não garante rentabilidade futura. Decisões de investimento
        são suas, e você pode consultar um profissional habilitado (analista credenciado
        conforme a regulamentação da CVM) antes de investir.
      </p>
      <h2 style={h2}>Dados e atraso</h2>
      <p>
        Usamos dados públicos e de fornecedores (B3, CVM, Banco Central e provedores de
        cotação). Cotações podem ter atraso em relação ao pregão e podem conter erros ou
        interrupções. Confira sempre a fonte oficial antes de tomar qualquer decisão.
      </p>
      <h2 style={h2}>Sua conta e seus dados</h2>
      <p>
        Você é responsável pelas informações que cadastra (carteira, listas, teses e
        alertas) e pela segurança do acesso à sua conta. Você pode exportar ou apagar seus
        dados a qualquer momento na página de Planos, conforme a LGPD.
      </p>
      <h2 style={h2}>Planos pagos</h2>
      <p>
        Recursos pagos, quando ativos, serão descritos na página de Planos com preço e
        limites claros antes da contratação. Enquanto o pagamento estiver em modo
        demonstração, nenhuma cobrança será feita.
      </p>
      <h2 style={h2}>Limitação de responsabilidade</h2>
      <p>
        Fazemos o melhor para manter os dados corretos e o serviço no ar, mas não
        garantimos disponibilidade contínua nem exatidão absoluta das informações. Não nos
        responsabilizamos por decisões tomadas com base no conteúdo educacional da
        plataforma.
      </p>
    </LegalPage>
  );
}

export function Privacidade() {
  return (
    <LegalPage eyebrow="Legal · LGPD" title="Política de Privacidade">
      <h2 style={{ ...h2, marginTop: 0 }}>Quais dados coletamos</h2>
      <p>
        Apenas o necessário para o serviço funcionar: dados da conta (como e-mail, quando
        houver login), carteira e movimentações que você cadastra, favoritos, listas,
        teses, alertas, preferências do bot e o vínculo com o Telegram, se você conectar.
        Não pedimos senha de corretora nem dados bancários.
      </p>
      <h2 style={h2}>Para que usamos</h2>
      <p>
        Para mostrar sua carteira e seus favoritos, disparar os alertas que você criou,
        enviar as mensagens do bot que você escolheu e melhorar a experiência. Não
        vendemos seus dados pessoais.
      </p>
      <h2 style={h2}>Bot e Telegram</h2>
      <p>
        Se você vincular o Telegram, guardamos o identificador necessário para enviar as
        mensagens. Você pode parar de receber (opt-out) ou desvincular a qualquer momento
        em Inteligência → Alertas e bot.
      </p>
      <h2 style={h2}>Seus direitos (LGPD)</h2>
      <p>
        Você pode acessar, exportar e apagar seus dados na página de Planos (seção Conta e
        seus dados). Também pode pedir correção ou informações sobre o tratamento dos seus
        dados pelos canais de contato do serviço.
      </p>
      <h2 style={h2}>Segurança e retenção</h2>
      <p>
        Mantemos seus dados enquanto sua conta estiver ativa ou até você apagá-los.
        Aplicamos medidas razoáveis de segurança, mas nenhum sistema é 100% imune — use uma
        senha forte e exclusiva.
      </p>
      <h2 style={h2}>Cookies e armazenamento local</h2>
      <p>
        Usamos o armazenamento do navegador para tema, favoritos em cache e preferências de
        interface. Sem esses itens, partes da experiência podem não funcionar como esperado.
      </p>
    </LegalPage>
  );
}
