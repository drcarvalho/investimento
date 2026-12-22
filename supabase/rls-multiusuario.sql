-- Investimento Flash — RLS opcional para acesso direto via PostgREST (Supabase)
--
-- Contexto: o backend acessa o Postgres com a conexão do dono do banco, que
-- ignora RLS; o isolamento por usuário da API é feito no código (user_id).
-- Este script só é necessário se você expuser as tabelas pela API do Supabase
-- (anon/authenticated). Nesse caso, ele restringe cada usuário autenticado às
-- próprias linhas.
--
-- ATENÇÃO: user_id é TEXT neste projeto ('default' no modo pessoal, UUID do
-- Supabase Auth como texto no modo multiusuário) — por isso as políticas
-- comparam auth.uid()::text = user_id. Linhas do usuário 'default' ficam
-- inacessíveis via PostgREST (só o backend as lê), o que é intencional.
-- Execute apenas depois de supabase/schema.sql e revise antes em produção.

-- Tabelas pessoais: dono lê/escreve só as próprias linhas.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'investments', 'stock_notes', 'watchlists',
    'portfolio_snapshots', 'portfolio_transactions',
    'user_alerts', 'alert_events', 'user_profiles', 'user_subscriptions',
    'telegram_links'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "users_own_rows" ON %I', t);
    EXECUTE format(
      'CREATE POLICY "users_own_rows" ON %I FOR ALL '
      'USING (auth.uid()::text = user_id) '
      'WITH CHECK (auth.uid()::text = user_id)', t);
  END LOOP;
END $$;

-- Itens de lista: dono é o dono da lista.
ALTER TABLE watchlist_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "users_own_watchlist_items" ON watchlist_items;
CREATE POLICY "users_own_watchlist_items" ON watchlist_items
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM watchlists w
      WHERE w.id = watchlist_items.watchlist_id
        AND w.user_id = auth.uid()::text
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM watchlists w
      WHERE w.id = watchlist_items.watchlist_id
        AND w.user_id = auth.uid()::text
    )
  );

-- Códigos de vínculo do Telegram: nenhum acesso direto (só hashes, uso do
-- backend). RLS ligado sem política = negado para anon/authenticated.
ALTER TABLE telegram_link_codes ENABLE ROW LEVEL SECURITY;
