"""Unit tests for the Python Quantitative Engine, Deterioration Detector, and Daily Bot."""

from __future__ import annotations

import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from engine.analyzer import evaluate_company, evaluate_fii, run_quantitative_analysis
from engine.bot.daily_bot import format_telegram_report, run_daily_bot
from engine.bot.evaluator import evaluate_recommendations
from engine.collectors.cvm_collector import CNPJ_TO_TICKER
from engine.collectors.cvm_fii_collector import _isin_to_fii_ticker
from engine.collectors.market_collector import _request_headers
from engine.db import get_connection


class EngineTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp.name) / "test.db"
        self.conn = get_connection(self.db_path)

    def tearDown(self) -> None:
        self.conn.close()
        self.tmp.cleanup()

    def test_evaluate_company_strong_vs_deteriorating(self) -> None:
        strong = evaluate_company(
            {
                "symbol": "TEST4",
                "sector": "Energia",
                "pl": 6.5,
                "pvp": 1.1,
                "dy": 9.2,
                "roe": 22.0,
                "roic": 16.5,
                "margem_liquida": 21.0,
                "divida_liquida_ebitda": 0.9,
                "crescimento_receita": 14.0,
                "crescimento_lucro": 18.0,
            },
            {"pl": 10.0, "roe": 15.0, "dy": 6.0},
            selic=13.75,
        )
        self.assertGreaterEqual(strong["score"], 80.0)
        self.assertEqual(strong["classification"], "Fundamentos Fortes")
        self.assertEqual(strong["deterioration_flags"], [])

        weak = evaluate_company(
            {
                "symbol": "RISC3",
                "sector": "Varejo",
                "pl": -12.0,
                "pvp": 0.8,
                "dy": 0.0,
                "roe": -8.5,
                "margem_liquida": -4.2,
                "divida_liquida_ebitda": 4.8,
                "crescimento_receita": -15.0,
                "crescimento_lucro": -30.0,
            },
            {"pl": 14.0, "roe": 12.0, "dy": 3.0},
            selic=13.75,
        )
        self.assertLess(weak["score"], 40.0)
        self.assertGreaterEqual(len(weak["deterioration_flags"]), 3)

    def test_pipeline_scoring_bot_and_performance_evaluation(self) -> None:
        self.conn.execute(
            "INSERT INTO macro_indicators VALUES ('selic', 'Meta Selic', 13.75, '% a.a.', '01/11/2026', 'BCB', '2026-11-17')"
        )
        self.conn.execute(
            "INSERT INTO assets (symbol, name, asset_type, sector, price) VALUES ('PETR4', 'Petrobras', 'stock', 'Energia', 40.0)"
        )
        self.conn.execute(
            """INSERT INTO fundamentals (symbol, pl, pvp, dy, roe, margem_liquida, divida_liquida_ebitda, crescimento_receita, crescimento_lucro)
               VALUES ('PETR4', 4.5, 1.1, 12.0, 25.0, 23.0, 0.9, 15.0, 20.0)"""
        )
        self.conn.commit()

        ranked = run_quantitative_analysis(self.conn)
        self.assertEqual(len(ranked), 1)
        self.assertEqual(ranked[0]["sector_rank"], 1)

        bot_res = run_daily_bot(self.conn, top_n=3, send_telegram=False, run_date_str="2026-11-10")
        self.assertEqual(bot_res["count"], 1)
        self.assertIn("PETR4", bot_res["report"])
        self.assertIn("Não é recomendação de compra ou venda", bot_res["report"])

        # Simulate price rising from 40.0 -> 44.0 (+10%) and re-evaluate
        self.conn.execute("UPDATE assets SET price = 44.0 WHERE symbol = 'PETR4'")
        self.conn.commit()

        perf = evaluate_recommendations(self.conn)
        self.assertEqual(perf["evaluated"], 1)
        self.assertEqual(perf["avg_return_pct"], 10.0)
        self.assertEqual(perf["hit_rate_pct"], 100.0)

    def test_format_telegram_report_contains_disclaimer_and_escapes_html(self) -> None:
        txt = format_telegram_report(
            "2026-11-17",
            [
                {
                    "symbol": "BBAS3",
                    "sector": "Bancos & Seguros <BR>_test",
                    "score": 88.0,
                    "price": 28.5,
                    "positives": ["P/L < 6x & ROE > 18%"],
                    "risks": ["Risco estatal_macro"],
                }
            ],
            [{"symbol": "RISC3", "score": 25.0, "deterioration_flags": ["ROE < 0%"]}],
            [{"name": "Meta Selic", "value": 13.75, "unit": "%"}],
            ai_summary="Resumo com <tag> & destaque em BBAS3.",
        )
        self.assertIn("<b>BBAS3</b>", txt)
        self.assertIn("Bancos &amp; Seguros &lt;BR&gt;_test", txt)
        self.assertIn("P/L &lt; 6x &amp; ROE &gt; 18%", txt)
        self.assertIn("ROE &lt; 0%", txt)
        self.assertIn("Resumo com &lt;tag&gt; &amp; destaque em BBAS3.", txt)
        self.assertIn("Meta Selic", txt)
        self.assertIn("Não é recomendação de compra ou venda", txt)

    def test_cvm_cnpj_map_preserves_distinct_tickers(self) -> None:
        self.assertEqual(CNPJ_TO_TICKER.get("02846056000197"), "CCRO3")
        self.assertEqual(CNPJ_TO_TICKER.get("02387241000160"), "RAIL3")
        self.assertEqual(CNPJ_TO_TICKER.get("02558157000162"), "VIVT3")

    def test_cvm_isin_to_fii_ticker(self) -> None:
        self.assertEqual(_isin_to_fii_ticker("BRMXRFCTF008"), "MXRF11")
        self.assertEqual(_isin_to_fii_ticker("BRHGLGCTF004"), "HGLG11")
        self.assertIsNone(_isin_to_fii_ticker("BRPETRACNPR6"))
        self.assertIsNone(_isin_to_fii_ticker(""))

    def test_brapi_token_is_sent_only_in_authorization_header(self) -> None:
        previous = os.environ.get("BRAPI_TOKEN")
        try:
            os.environ["BRAPI_TOKEN"] = "test-token"
            headers = _request_headers()
            self.assertEqual(headers["Authorization"], "Bearer test-token")
            self.assertNotIn("token", headers)
        finally:
            if previous is None:
                os.environ.pop("BRAPI_TOKEN", None)
            else:
                os.environ["BRAPI_TOKEN"] = previous

    def test_fetch_v2_quotes_sanitizes_nulls_and_formats_cleanly(self) -> None:
        from engine.collectors.market_collector import fetch_v2_quotes
        mock_payload = {
            "results": [
                {
                    "requestedSymbol": "PETR4",
                    "symbol": "PETR4",
                    "data": {
                        "shortName": "PETR4",
                        "longName": "Petrobras",
                        "regularMarketPrice": 42.5,
                        "regularMarketChange": -0.5,
                        "regularMarketChangePercent": -1.16,
                        "regularMarketVolume": 1000000,
                        "regularMarketOpen": None,
                        "fiftyTwoWeekLow": None,
                        "logourl": None,
                    }
                }
            ]
        }
        with mock.patch("engine.collectors.market_collector._fetch_json", return_value=mock_payload):
            quotes = fetch_v2_quotes(["PETR4"])
            self.assertEqual(len(quotes), 1)
            q = quotes[0]
            self.assertEqual(q["symbol"], "PETR4")
            self.assertEqual(q["price"], 42.5)
            self.assertIsNone(q["open"])
            self.assertIsNone(q["fiftyTwoWeekLow"])
            self.assertEqual(q["logoUrl"], "https://icons.brapi.dev/icons/PETR4.svg")

    def test_run_daily_safe_step_isolates_collector_failures(self):
        from engine.run_daily import safe_step

        warnings = []
        ok_val = safe_step("BCB", lambda: [1, 2, 3], [], warnings)
        self.assertEqual(ok_val, [1, 2, 3])
        self.assertEqual(warnings, [])

        def boom():
            raise RuntimeError("CVM timeout")

        fallback = safe_step("CVM FIIs", boom, 0, warnings)
        self.assertEqual(fallback, 0)
        self.assertEqual(len(warnings), 1)
        self.assertIn("CVM FIIs", warnings[0])

    def test_convert_placeholders_to_pg_preserves_quoted_literals(self):
        from engine.db import convert_placeholders_to_pg, resolve_postgres_url, sanitize_pg_url

        sql = "SELECT * FROM assets WHERE symbol = ? AND name != 'why?' AND sector LIKE ?"
        self.assertEqual(
            convert_placeholders_to_pg(sql),
            "SELECT * FROM assets WHERE symbol = %s AND name != 'why?' AND sector LIKE %s",
        )
        vercel_url = "postgres://u:p@aws-0-sa-east-1.pooler.supabase.com:6543/postgres?sslmode=require&supa=base-pooler.x"
        self.assertEqual(resolve_postgres_url({"POSTGRES_URL": vercel_url}), vercel_url)
        clean = sanitize_pg_url(vercel_url)
        self.assertNotIn("supa=", clean)
        self.assertIn("sslmode=require", clean)



    def test_evaluate_company_edge_cases(self):
        # Negative P/VP and zero P/L should not award valuation points
        neg_pvp = evaluate_company(
            {"symbol": "NEG3", "sector": "Varejo", "pl": 0.0, "pvp": -1.5, "divida_liquida": 500_000_000, "divida_liquida_ebitda": -2.0},
            {"pl": 10.0},
        )
        self.assertEqual(neg_pvp["valuation_score"], 0.0)
        self.assertEqual(neg_pvp["debt_score"], 1.0)
        self.assertTrue(any("Patrimônio líquido negativo" in f for f in neg_pvp["deterioration_flags"]))
        self.assertTrue(any("EBITDA negativo" in f for f in neg_pvp["deterioration_flags"]))

        # Empty metrics should return 0.0 and Dados Insuficientes
        empty = evaluate_company({"symbol": "EMPTY3", "sector": "Outros"}, {})
        self.assertEqual(empty["score"], 0.0)
        self.assertEqual(empty["classification"], "Dados Insuficientes")



    def test_evaluate_financial_sector_and_fii(self):
        bank = evaluate_company(
            {"symbol": "ITUB4", "sector": "Financeiro", "pl": 9.0, "pvp": 1.6, "dy": 7.0, "roe": 21.0, "margem_liquida": 22.0, "divida_liquida_ebitda": 9.5},
            {"pl": 10.0},
            selic=10.5,
        )
        self.assertEqual(bank["criteria"]["sectorModel"], "financial")
        self.assertEqual(bank["debt_score"], 14.0)
        self.assertFalse(any("Alavancagem elevada" in f for f in bank["deterioration_flags"]))

        fii = evaluate_fii({"symbol": "HGLG11", "sector": "Logística", "pvp": 0.90, "dy": 11.2, "market_cap": 1_200_000_000}, selic=10.5)
        self.assertGreaterEqual(fii["score"], 80.0)
        self.assertEqual(fii["classification"], "Fundamentos Fortes")



    def test_db_creates_analytical_indexes_and_cvm_restatement(self):
        import io
        import zipfile

        from engine.collectors.cvm_collector import _parse_and_persist_cvm

        with tempfile.TemporaryDirectory() as tmpdir:
            conn = get_connection(Path(tmpdir) / "idx.db")
            try:
                idx_rows = conn.execute("SELECT name FROM sqlite_master WHERE type='index'").fetchall()
                idx_names = {r["name"] for r in idx_rows}
                for expected in (
                    "idx_assets_type_sector",
                    "idx_bot_recs_date_score",
                    "idx_dividends_symbol_date",
                    "idx_quant_rankings_score",
                ):
                    self.assertIn(expected, idx_names)

                # Build synthetic CVM DFP zip with two restatement versions on same date
                buf = io.BytesIO()
                with zipfile.ZipFile(buf, "w") as zf:
                    dre_csv = (
                        "CNPJ_CIA;CD_CONTA;ORDEM_EXERC;DT_FIM_EXERC;VERSAO;VL_CONTA;ESCALA_MOEDA\n"
                        "33.000.167/0001-01;3.01;ÚLTIMO;2025-12-31;2;2000;MIL\n"
                        "33.000.167/0001-01;3.01;ÚLTIMO;2025-12-31;1;1000;MIL\n"
                        "33.000.167/0001-01;3.11;ÚLTIMO;2025-12-31;2;400;MIL\n"
                        "33.000.167/0001-01;3.01;PENÚLTIMO;2024-12-31;2;1600;MIL\n"
                        "33.000.167/0001-01;3.11;PENÚLTIMO;2024-12-31;2;320;MIL\n"
                    )
                    zf.writestr("dfp_cia_aberta_DRE_con_2025.csv", dre_csv.encode("latin-1"))
                updated = _parse_and_persist_cvm(conn, buf.getvalue(), "DFP", 2025)
                self.assertEqual(updated, 1)
                row = conn.execute("SELECT * FROM fundamentals WHERE symbol = 'PETR4'").fetchone()
                # Must keep VERSAO 2 (2_000_000 revenue, 20% margin, 25% rev growth)
                self.assertAlmostEqual(row["receita_liquida"], 2_000_000.0)
                self.assertAlmostEqual(row["margem_liquida"], 20.0)
                self.assertAlmostEqual(row["crescimento_receita"], 25.0)
            finally:
                conn.close()



    def test_cvm_events_collector_and_fii_ranking_pipeline(self):
        import io
        import zipfile

        from engine.analyzer import run_fii_quantitative_analysis
        from engine.collectors.cvm_events_collector import _parse_and_persist_ipe

        with tempfile.TemporaryDirectory() as tmpdir:
            conn = get_connection(Path(tmpdir) / "v5.db")
            try:
                # 1. Test CVM IPE corporate events parsing & filtering
                buf = io.BytesIO()
                with zipfile.ZipFile(buf, "w") as zf:
                    ipe_csv = (
                        "CNPJ_Companhia;Categoria;Tipo;Assunto;Data_Entrega;Link_Download\n"
                        "33.000.167/0001-01;Fato Relevante;;Distribuição de dividendos extraordinários;2026-10-15;https://www.rad.cvm.gov.br/doc/1\n"
                        "33.000.167/0001-01;Formulário Cadastral;;Atualização cadastral irrelevante;2026-10-10;https://www.rad.cvm.gov.br/doc/2\n"
                        "33.000.167/0001-01;Comunicado ao Mercado;;Plano estratégico 2026-2030;2026-10-01;javascript:alert(1)\n"
                    )
                    zf.writestr("ipe_cia_aberta_2026.csv", ipe_csv.encode("latin-1"))
                inserted = _parse_and_persist_ipe(conn, buf.getvalue(), 2026)
                self.assertEqual(inserted, 2)
                events = conn.execute("SELECT * FROM corporate_events WHERE symbol = 'PETR4' ORDER BY event_date DESC").fetchall()
                self.assertEqual(len(events), 2)
                self.assertEqual(events[0]["category"], "Fato Relevante")
                self.assertEqual(events[0]["link"], "https://www.rad.cvm.gov.br/doc/1")
                # Unsafe javascript: URL must be rejected
                self.assertIsNone(events[1]["link"])

                # 2. Test FII quantitative ranking pipeline
                conn.execute(
                    "INSERT INTO macro_indicators (key, name, value, unit, ref_date, source, updated_at) VALUES ('selic', 'Meta Selic', 10.5, '% a.a.', '2026-10-01', 'BCB', '2026-10-01')"
                )
                conn.execute(
                    "INSERT INTO assets (symbol, name, asset_type, sector, price, volume, market_cap) VALUES ('HGLG11', 'CSHG Logística', 'fii', 'Logística', 155.0, 4000000, 5000000000)"
                )
                conn.execute(
                    "INSERT INTO fundamentals (symbol, pvp, dy, patrimonio_liquido, source) VALUES ('HGLG11', 0.91, 11.4, 5200000000, 'CVM FII 2026')"
                )
                conn.commit()
                fii_ranks = run_fii_quantitative_analysis(conn)
                self.assertEqual(len(fii_ranks), 1)
                self.assertEqual(fii_ranks[0]["symbol"], "HGLG11")
                self.assertEqual(fii_ranks[0]["score"], 100.0)
            finally:
                conn.close()



    def test_fetch_v2_quotes_handles_429_retry_after_and_non_finite_values(self):
        import email.message
        import io
        import urllib.error
        from unittest import mock

        from engine.collectors.market_collector import BrapiError, fetch_v2_quotes

        # 1. Non-finite values (inf, nan) and duplicate symbols
        fake_payload = {
            "results": [
                {
                    "symbol": "PETR4",
                    "data": {
                        "regularMarketPrice": "38.5",
                        "regularMarketChange": float("inf"),
                        "regularMarketVolume": float("nan"),
                    },
                }
            ]
        }
        with mock.patch("engine.collectors.market_collector._fetch_json", return_value=fake_payload) as m_fetch:
            quotes = fetch_v2_quotes(["petr4", "PETR4", "vale3"])
            called_url = m_fetch.call_args[0][0]
            self.assertIn("symbols=PETR4,VALE3", called_url)
            self.assertEqual(len(quotes), 1)
            self.assertEqual(quotes[0]["price"], 38.5)
            self.assertIsNone(quotes[0]["change"])
            self.assertIsNone(quotes[0]["volume"])

        # 2. HTTP 429 with Retry-After header raises BrapiError(status_code=429, retry_after=45)
        hdrs = email.message.Message()
        hdrs["Retry-After"] = "45"
        http_429 = urllib.error.HTTPError(
            url="https://brapi.dev/api/v2/stocks/quote?symbols=PETR4",
            code=429,
            msg="Too Many Requests",
            hdrs=hdrs,
            fp=io.BytesIO(b'{"message":"rate limit"}'),
        )
        with mock.patch("urllib.request.urlopen", side_effect=http_429):
            with self.assertRaises(BrapiError) as ctx:
                fetch_v2_quotes(["PETR4"])
            self.assertEqual(ctx.exception.status_code, 429)
            self.assertEqual(ctx.exception.retry_after, 45)



    def test_target_price_alerts_detect_discount_and_format_telegram_html(self):
        from engine.bot.target_alerts import check_target_price_alerts, format_target_alerts_html

        with tempfile.TemporaryDirectory() as tmpdir:
            conn = get_connection(Path(tmpdir) / "alerts.db")
            try:
                conn.execute(
                    "CREATE TABLE IF NOT EXISTS stock_notes (symbol TEXT PRIMARY KEY, thesis TEXT, risks TEXT, target_price REAL, checklist TEXT, updated_at TEXT)"
                )
                conn.execute(
                    "INSERT INTO assets (symbol, name, asset_type, price) VALUES ('PETR4', 'Petrobras', 'stock', 35.0)"
                )
                conn.execute(
                    "INSERT INTO stock_notes (symbol, thesis, target_price) VALUES ('PETR4', 'Entrada abaixo de 38', 38.0)"
                )
                conn.commit()
                alerts = check_target_price_alerts(conn)
                self.assertEqual(len(alerts), 1)
                self.assertEqual(alerts[0]["symbol"], "PETR4")
                self.assertGreater(alerts[0]["discount_pct"], 7.0)
                html_block = format_target_alerts_html(alerts)
                self.assertIn("PETR4", html_block)
                self.assertIn("35,00", html_block)
            finally:
                conn.close()



    def test_build_dynamic_cnpj_map_matches_b3_assets_from_cvm_cad(self):
        from unittest import mock

        from engine.collectors.cvm_collector import build_dynamic_cnpj_map

        with tempfile.TemporaryDirectory() as tmpdir:
            conn = get_connection(Path(tmpdir) / "cad.db")
            try:
                conn.execute(
                    "INSERT INTO assets (symbol, name, asset_type, price) VALUES ('FLRY3', 'FLEURY S.A.', 'stock', 15.0)"
                )
                conn.commit()
                fake_csv = (
                    "CNPJ_CIA;DENOM_SOCIAL;DENOM_COMERC;SIT\n"
                    "60.840.055/0001-31;FLEURY S.A.;FLEURY;ATIVO\n"
                    "99.999.999/0001-99;INATIVA S.A.;INATIVA;CANCELADA\n"
                ).encode("latin-1")

                class FakeResp:
                    def __enter__(self): return self
                    def __exit__(self, *a): return False
                    def read(self): return fake_csv

                with mock.patch("urllib.request.urlopen", return_value=FakeResp()):
                    mapping = build_dynamic_cnpj_map(conn)
                self.assertEqual(mapping.get("60840055000131"), "FLRY3")
                self.assertNotIn("99999999000199", mapping)
            finally:
                conn.close()



    def test_target_price_alerts_isolated_by_user_id(self):
        from engine.bot.target_alerts import check_target_price_alerts

        with tempfile.TemporaryDirectory() as tmpdir:
            conn = get_connection(Path(tmpdir) / "alerts_user.db")
            try:
                conn.execute(
                    "INSERT INTO assets (symbol, name, asset_type, price) VALUES ('ITUB4', 'Itau', 'stock', 30.0)"
                )
                conn.execute(
                    "INSERT INTO assets (symbol, name, asset_type, price) VALUES ('BBAS3', 'Banco do Brasil', 'stock', 25.0)"
                )
                conn.execute(
                    "INSERT INTO stock_notes (user_id, symbol, thesis, target_price) VALUES ('default', 'ITUB4', 'Alvo default', 32.0)"
                )
                conn.execute(
                    "INSERT INTO stock_notes (user_id, symbol, thesis, target_price) VALUES ('other-user', 'BBAS3', 'Alvo outro', 28.0)"
                )
                conn.commit()
                default_alerts = check_target_price_alerts(conn, user_id="default")
                other_alerts = check_target_price_alerts(conn, user_id="other-user")
                self.assertEqual([a["symbol"] for a in default_alerts], ["ITUB4"])
                self.assertEqual([a["symbol"] for a in other_alerts], ["BBAS3"])
            finally:
                conn.close()

    def test_run_stage_isolated_executes_concurrently_without_locking(self):
        import os
        from concurrent.futures import ThreadPoolExecutor

        from engine.run_daily import run_stage_isolated

        with tempfile.TemporaryDirectory() as tmpdir:
            prev_db = os.environ.get("DB_PATH")
            os.environ["DB_PATH"] = str(Path(tmpdir) / "parallel.db")
            try:
                warnings: list[str] = []

                def stage_ok(worker_conn):
                    worker_conn.execute(
                        "INSERT OR REPLACE INTO macro_indicators (key, name, value, unit, ref_date, source, updated_at) "
                        "VALUES ('test_k', 'Test', 1.0, '%', '2026-10-01', 'UNIT', '2026-10-01')"
                    )
                    worker_conn.commit()
                    return "ok"

                def stage_fail(_worker_conn):
                    raise TimeoutError("upstream timeout")

                with ThreadPoolExecutor(max_workers=2) as pool:
                    f1 = pool.submit(run_stage_isolated, "StageOK", stage_ok, None, warnings)
                    f2 = pool.submit(run_stage_isolated, "StageFail", stage_fail, "fallback", warnings)
                    self.assertEqual(f1.result(), "ok")
                    self.assertEqual(f2.result(), "fallback")
                self.assertEqual(len(warnings), 1)
                self.assertIn("StageFail", warnings[0])
            finally:
                if prev_db is None:
                    os.environ.pop("DB_PATH", None)
                else:
                    os.environ["DB_PATH"] = prev_db


if __name__ == "__main__":
    unittest.main()

