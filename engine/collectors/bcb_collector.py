"""Official Banco Central do Brasil (SGS) open-data macro collector (free, ODbL)."""

from __future__ import annotations

import json
import sqlite3
import urllib.request
from datetime import UTC, datetime, timedelta

BCB_SERIES = [
    ("selic", 432, "Meta Selic", "% a.a."),
    ("ipca_12m", 13522, "IPCA (12 meses)", "%"),
    ("ipca_mensal", 433, "IPCA (Mensal)", "%"),
    ("ptax_usd", 10813, "Dólar PTAX", "R$"),
]


def _fetch_json(url: str, timeout: int = 10) -> list[dict]:
    req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "InvestAnalytics/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data: list[dict] = json.loads(resp.read().decode("utf-8"))
        return data


def _fetch_bcb_series(code: int, key: str) -> tuple[float, str, str] | None:
    """Fetch latest BCB SGS observation with 90-day window and IBGE SIDRA fallbacks."""
    primary_url = f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{code}/dados/ultimos/1?formato=json"
    try:
        rows = _fetch_json(primary_url)
        if rows:
            latest = rows[-1]
            return float(str(latest["valor"]).replace(",", ".")), str(latest["data"]), "BCB SGS"
    except Exception:
        pass

    end_dt = datetime.now(UTC)
    start_dt = end_dt - timedelta(days=90)
    window_url = (
        f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{code}/dados?formato=json"
        f"&dataInicial={start_dt.strftime('%d/%m/%Y')}&dataFinal={end_dt.strftime('%d/%m/%Y')}"
    )
    try:
        rows = _fetch_json(window_url)
        if rows:
            latest = rows[-1]
            return float(str(latest["valor"]).replace(",", ".")), str(latest["data"]), "BCB SGS"
    except Exception as exc:
        if key != "ipca_mensal":
            raise exc

    if key == "ipca_mensal":
        sidra_url = "https://apisidra.ibge.gov.br/values/t/1737/n1/all/v/63/p/last%201?formato=json"
        rows = _fetch_json(sidra_url)
        if isinstance(rows, list) and len(rows) >= 2:
            latest = rows[-1]
            val = float(str(latest["V"]).replace(",", "."))
            ref_date = str(latest.get("D3N") or end_dt.strftime("%d/%m/%Y"))
            return val, ref_date, "IBGE SIDRA"
    return None


def sync_bcb_macro(conn: sqlite3.Connection) -> list[dict]:
    """Fetch latest official BCB SGS values and persist to macro_indicators."""
    now = datetime.now(UTC).isoformat()
    synced: list[dict] = []

    for key, code, name, unit in BCB_SERIES:
        try:
            fetched = _fetch_bcb_series(code, key)
            if not fetched:
                continue
            value, ref_date, source = fetched
            conn.execute(
                """
                INSERT INTO macro_indicators (key, name, value, unit, ref_date, source, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET
                    name = excluded.name,
                    value = excluded.value,
                    unit = excluded.unit,
                    ref_date = excluded.ref_date,
                    source = excluded.source,
                    updated_at = excluded.updated_at
                """,
                (key, name, value, unit, ref_date, source, now),
            )
            synced.append({"key": key, "name": name, "value": value, "unit": unit, "ref_date": ref_date})
        except Exception as exc:
            print(f"[BCB] Falha ao buscar serie {key} ({code}): {exc}")

    conn.commit()
    return synced

