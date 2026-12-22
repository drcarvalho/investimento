#!/usr/bin/env python3
"""Daily orchestration pipeline for the Financial Intelligence Engine & Telegram Bot.

Usage:
    python3 engine/run_daily.py                      # BCB + brapi (stocks/FIIs/ETFs/dividends) + CVM FIIs + Quant + Bot
    python3 engine/run_daily.py --with-cvm           # Also download & parse official CVM DFP + ITR statements
    python3 engine/run_daily.py --send-telegram      # Send report to Telegram (needs TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID)
    python3 engine/run_daily.py --with-ai            # Optional grounded executive summary via gemini-2.5-flash (GEMINI_API_KEY)
"""

from __future__ import annotations

import argparse
import sys
import threading
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from engine.ai_explainer import generate_grounded_summary
from engine.analyzer import run_quantitative_analysis
from engine.bot.daily_bot import run_daily_bot
from engine.bot.evaluator import evaluate_recommendations
from engine.collectors.bcb_collector import sync_bcb_macro
from engine.collectors.cvm_collector import sync_cvm_dfp, sync_cvm_dfp_history, sync_cvm_itr
from engine.collectors.cvm_events_collector import sync_cvm_events
from engine.collectors.cvm_fii_collector import sync_cvm_fiis
from engine.collectors.market_collector import sync_brapi_assets
from engine.db import get_connection, load_env

_CONN_LOCK = threading.Lock()
_WARN_LOCK = threading.Lock()


def safe_step[T](label: str, fn: Callable[[], T], default: T, warnings: list[str]) -> T:
    """Run a pipeline stage isolating network/upstream failures so local analysis never aborts."""
    try:
        return fn()
    except Exception as exc:  # pragma: no cover - defensive isolation for external APIs
        msg = f"{label}: {type(exc).__name__}: {exc}"
        with _WARN_LOCK:
            warnings.append(msg)
        print(f"    [AVISO] Falha isolada em {msg}. Continuando com dados locais...")
        return default


def run_stage_isolated[T](label: str, fn: Callable[[Any], T], default: T, warnings: list[str]) -> T:
    """Execute a collector with its own DB connection so parallel threads never share sqlite/psycopg handles."""
    with _CONN_LOCK:
        worker_conn = get_connection()
    try:
        return safe_step(label, lambda: fn(worker_conn), default, warnings)
    finally:
        worker_conn.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="Investimento Flash — Motor Quantitativo & Bot Diario")
    parser.add_argument("--with-cvm", action="store_true", help="Baixar DFP anual + ITR trimestral + IPE eventos oficiais da CVM")
    parser.add_argument("--with-history", action="store_true", help="Baixar historico de 5 anos de balancos anuais (CVM DFP)")
    parser.add_argument("--history-years", type=int, default=5, help="Quantidade de anos do historico DFP (padrao: 5)")
    parser.add_argument("--with-events", action="store_true", help="Baixar Fatos Relevantes e Comunicados (CVM IPE)")
    parser.add_argument("--skip-cvm-fiis", action="store_true", help="Pular download do Informe Mensal de FIIs da CVM")
    parser.add_argument("--with-ai", action="store_true", help="Adicionar resumo executivo via Gemini 2.5 Flash (requer GEMINI_API_KEY)")
    parser.add_argument("--send-telegram", action="store_true", help="Enviar relatorio diario para o Telegram")
    parser.add_argument("--skip-network", action="store_true", help="Rodar apenas analise e bot sobre o banco local")
    parser.add_argument("--top", type=int, default=5, help="Numero de ativos destaque no relatorio")
    args = parser.parse_args()

    load_env()
    conn = get_connection()
    warnings: list[str] = []
    try:
        macro: list[dict[str, Any]] = []
        if not args.skip_network:
            print("1-2/6 Sincronizando macro (BCB SGS) e cotações B3 (brapi.dev) em paralelo...")
            with ThreadPoolExecutor(max_workers=2) as pool:
                macro_future = pool.submit(run_stage_isolated, "BCB SGS", sync_bcb_macro, [], warnings)
                brapi_future = pool.submit(
                    run_stage_isolated,
                    "brapi.dev",
                    sync_brapi_assets,
                    {"stocks": 0, "fiis": 0, "etfs": 0, "detailed": 0},
                    warnings,
                )
                macro = macro_future.result()
                counts = brapi_future.result()
            print(f"    -> {len(macro)} indicadores macro atualizados.")
            print(
                f"    -> Acoes: {counts['stocks']}, FIIs: {counts['fiis']}, "
                f"ETFs: {counts['etfs']}, Detalhadas+Dividendos: {counts['detailed']}"
            )

            # CVM collectors depend on assets table from step 2, but are mutually independent
            with ThreadPoolExecutor(max_workers=3) as pool:
                fii_future = (
                    pool.submit(run_stage_isolated, "CVM FIIs", sync_cvm_fiis, 0, warnings)
                    if not args.skip_cvm_fiis
                    else None
                )
                events_future = (
                    pool.submit(run_stage_isolated, "CVM IPE", sync_cvm_events, 0, warnings)
                    if (args.with_cvm or args.with_events)
                    else None
                )
                dfp_future = None
                itr_future = None
                if args.with_history:
                    dfp_future = pool.submit(
                        run_stage_isolated,
                        "CVM DFP History",
                        lambda c: sync_cvm_dfp_history(c, years=args.history_years),
                        0,
                        warnings,
                    )
                    itr_future = pool.submit(run_stage_isolated, "CVM ITR", sync_cvm_itr, 0, warnings)
                elif args.with_cvm:
                    dfp_future = pool.submit(run_stage_isolated, "CVM DFP", sync_cvm_dfp, 0, warnings)
                    itr_future = pool.submit(run_stage_isolated, "CVM ITR", sync_cvm_itr, 0, warnings)

                if fii_future is not None:
                    fii_count = fii_future.result()
                    print(f"3/6 CVM FIIs -> {fii_count} FIIs enriquecidos com dados oficiais da CVM.")
                if dfp_future is not None and itr_future is not None:
                    dfp_count = dfp_future.result()
                    itr_count = itr_future.result()
                    print(f"3b/6 CVM DFP/ITR -> DFP: {dfp_count} | ITR: {itr_count} registros.")
                if events_future is not None:
                    ev_count = events_future.result()
                    print(f"3c/6 CVM IPE -> {ev_count} comunicados oficiais sincronizados.")

        print("4/6 Executando motor quantitativo e comparacao setorial...")
        rankings = run_quantitative_analysis(conn)
        print(f"    -> {len(rankings)} empresas ranqueadas.")

        print("5/6 Avaliando desempenho de recomendacoes anteriores...")
        perf = evaluate_recommendations(conn)
        print(f"    -> Avaliadas: {perf['evaluated']} | Retorno medio: {perf['avg_return_pct']}%")

        ai_summary = None
        if args.with_ai:
            if not macro:
                macro = [
                    dict(r)
                    for r in conn.execute("SELECT name, value, unit FROM macro_indicators").fetchall()
                ]
            top_clean = [r for r in rankings if not r.get("deterioration_flags")][: args.top]
            alerts_list = [r for r in rankings if r.get("deterioration_flags")]
            ai_summary = safe_step(
                "Gemini AI",
                lambda: generate_grounded_summary(
                    date.today().isoformat(),
                    top_clean,
                    alerts_list,
                    macro,
                ),
                None,
                warnings,
            )

        print("6/6 Gerando relatorio diario do Bot...")
        bot_result = run_daily_bot(
            conn,
            top_n=args.top,
            send_telegram=args.send_telegram,
            ai_summary=ai_summary,
        )

        print(
            f"    -> {bot_result['count']} destaques salvos | Alertas: {bot_result['alerts_count']} | "
            f"Preços-alvo: {bot_result.get('target_alerts_count', 0)} | "
            f"Telegram enviado: {bot_result['delivered_telegram']}"
        )
        if warnings:
            print(f"    -> Pipeline concluido com {len(warnings)} aviso(s) de coleta externa.")
        print("\n" + bot_result["report"])
        return 0
    finally:
        conn.close()


if __name__ == "__main__":
    raise SystemExit(main())
