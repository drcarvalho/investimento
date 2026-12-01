// Computes real-time B3 (Bolsa Brasileira) trading session status in America/Sao_Paulo time.
export function getB3SessionStatus(now = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Sao_Paulo',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    const weekday = map.weekday;
    const hour = Number(map.hour);
    const minute = Number(map.minute);
    const totalMinutes = hour * 60 + minute;

    const isWeekend = weekday === 'Sat' || weekday === 'Sun';
    if (isWeekend) {
      return {
        open: false,
        state: 'closed',
        label: 'Mercado encerrado',
        detail: 'Pregão regular B3: seg–sex, 10h às 17h (BRT)',
      };
    }

    if (totalMinutes >= 585 && totalMinutes < 600) {
      return {
        open: true,
        state: 'pre',
        label: 'Pré-abertura B3',
        detail: 'Leilão de pré-abertura (09h45–10h00 BRT)',
      };
    }
    if (totalMinutes >= 600 && totalMinutes < 1020) {
      return {
        open: true,
        state: 'open',
        label: 'Pregão aberto',
        detail: 'Negociação regular na B3 (10h00–17h00 BRT)',
      };
    }
    if (totalMinutes >= 1020 && totalMinutes <= 1050) {
      return {
        open: true,
        state: 'after',
        label: 'After-Market B3',
        detail: 'Negociação pós-fechamento (17h00–17h30 BRT)',
      };
    }

    return {
      open: false,
      state: 'closed',
      label: 'Mercado encerrado',
      detail: 'Pregão regular B3: seg–sex, 10h às 17h (BRT)',
    };
  } catch {
    return {
      open: true,
      state: 'open',
      label: 'B3',
      detail: 'Cotações da B3',
    };
  }
}
