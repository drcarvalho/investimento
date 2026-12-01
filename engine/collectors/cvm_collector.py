"""Official CVM Open Data (DFP Annual + ITR Quarterly) collector — free, public ODbL license.

Downloads official DRE (Demonstração do Resultado) and BPP (Patrimônio Líquido) CSV files
from https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC/ to compute real revenue growth,
net income growth, net margin, and ROE for 40+ major B3 companies.
"""

from __future__ import annotations

import csv
import io
import sqlite3
import urllib.request
import zipfile
from datetime import datetime, timezone

# Official CNPJ (digits only) -> Main B3 ticker mapping (42 major B3 companies)
CNPJ_TO_TICKER: dict[str, str] = {
    "33000167000101": "PETR4",
    "33592510000154": "VALE3",
    "60872504000123": "ITUB4",
    "00000000000191": "BBAS3",
    "60746948000112": "BBDC4",
    "07526557000100": "ABEV3",
    "84429695000111": "WEGE3",
    "16670085000155": "RENT3",
    "16404287000155": "SUZB3",
    "02916265000160": "JBSS3",
    "47960950000121": "MGLU3",
    "92754738000162": "LREN3",
    "17344597000194": "BBSE3",
    "50746577000115": "CSAN3",
    "10629105000168": "PRIO3",
    "00001180000126": "ELET3",
    "30306294000145": "BPAC11",
    "61585865000151": "RADL3",
    "02558157000162": "VIVT3",
    "53113791000122": "TOTS3",
    "90400888000142": "SANB11",
    "09346601000125": "B3SA3",
    "02429144000193": "CPFE3",
    "76483817000120": "CPLE6",
    "17155730000164": "CMIG4",
    "02474103000119": "EGIE3",
    "07859971000130": "TAEE11",
    "03220438000173": "EQTL3",
    "43776517000180": "SBSP3",
    "33611500000119": "GGBR4",
    "33042730000104": "CSNA3",
    "60894730000105": "USIM5",
    "89637490000145": "KLBN11",
    "07689002000189": "EMBR3",
    "02846056000197": "CCRO3",
    "02387241000160": "RAIL3",
    "02421421000111": "TIMS3",
    "01838723000127": "BRFS3",
    "33256439000139": "UGPA3",
    "08343492000120": "VBBR3",
    "06057223000171": "ASAI3",
    "04128563000110": "ENGI11",
    "09611768000176": "RDOR3",
}


def _clean_cnpj(raw: str) -> str:
    return "".join(ch for ch in (raw or "") if ch.isdigit())


def _parse_scale(scale: str) -> float:
    return 1000.0 if (scale or "").strip().upper() == "MIL" else 1.0


def _download_cvm_zip(doc_type: str, year: int) -> tuple[bytes | None, int]:
    """Download DFP or ITR zip, falling back to previous year if current year isn't published yet."""
    doc_upper = doc_type.upper()
    doc_lower = doc_type.lower()
    for y in (year, year - 1):
        url = f"https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC/{doc_upper}/DADOS/{doc_lower}_cia_aberta_{y}.zip"
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "InvestAnalytics/1.0"})
            with urllib.request.urlopen(req, timeout=35) as resp:
                return resp.read(), y
        except Exception as exc:
            print(f"[CVM {doc_upper}] Ano {y} indisponivel ({type(exc).__name__})")
    return None, year


def _normalize_company_name(raw: str) -> str:
    txt = (raw or "").upper()
    for noise in (" S.A.", " S/A", " S.A", " SA", " ON", " PN", " PNA", " PNB", " UNT", " PARTICIPACOES", " PARTICIPAÇÕES", " HOLDING", " BRASIL", ".", ",", "-"):
        txt = txt.replace(noise, " ")
    return " ".join(txt.split())


def build_dynamic_cnpj_map(conn: sqlite3.Connection) -> dict[str, str]:
    """Expand CNPJ_TO_TICKER dynamically using official CVM cad_cia_aberta.csv matched against B3 assets."""
    mapping = dict(CNPJ_TO_TICKER)
    try:
        asset_rows = conn.execute(
            "SELECT symbol, name FROM assets WHERE asset_type = 'stock' AND name IS NOT NULL"
        ).fetchall()
    except Exception:
        return mapping

    if not asset_rows:
        return mapping

    # Index B3 assets by normalized first 2 tokens of company name
    name_to_symbol: dict[str, str] = {}
    for row in asset_rows:
        sym = str(row["symbol"]).upper()
        norm = _normalize_company_name(row["name"])
        if len(norm) >= 4:
            key = " ".join(norm.split()[:2])
            name_to_symbol.setdefault(key, sym)

    url = "https://dados.cvm.gov.br/dados/CIA_ABERTA/CAD/DADOS/cad_cia_aberta.csv"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "InvestAnalytics/1.0"})
        with urllib.request.urlopen(req, timeout=20) as resp:
            text = resp.read().decode("latin-1", errors="ignore")
        reader = csv.DictReader(io.StringIO(text), delimiter=";")
        for row in reader:
            if (row.get("SIT") or "").strip().upper() != "ATIVO":
                continue
            cnpj = _clean_cnpj(row.get("CNPJ_CIA", ""))
            if not cnpj or cnpj in mapping:
                continue
            denom = _normalize_company_name(row.get("DENOM_COMERC") or row.get("DENOM_SOCIAL") or "")
            if not denom:
                continue
            key = " ".join(denom.split()[:2])
            matched = name_to_symbol.get(key)
            if matched:
                mapping[cnpj] = matched
    except Exception as exc:
        print(f"[CVM CAD] Cadastro dinamico indisponivel ({type(exc).__name__}); usando mapa base ({len(mapping)} empresas).")
    return mapping


def _parse_and_persist_cvm(conn: sqlite3.Connection, raw_zip: bytes, doc_type: str, target_year: int, cnpj_map: dict[str, str] | None = None) -> int:
    doc_lower = doc_type.lower()
    doc_upper = doc_type.upper()

    def _parse_versao(raw_v: str | None) -> int:
        try:
            return int(str(raw_v or "0").strip())
        except ValueError:
            return 0

    dre_data: dict[str, dict[str, dict[str, float]]] = {}
    dre_latest_key: dict[tuple[str, str], tuple[str, int]] = {}
    latest_ref_date: dict[str, str] = {}
    equity_data: dict[str, float] = {}
    equity_latest_key: dict[str, tuple[str, int]] = {}

    with zipfile.ZipFile(io.BytesIO(raw_zip)) as zf:
        dre_name = f"{doc_lower}_cia_aberta_DRE_con_{target_year}.csv"
        if dre_name in zf.namelist():
            with zf.open(dre_name) as fp:
                reader = csv.DictReader(io.TextIOWrapper(fp, encoding="latin-1"), delimiter=";")
                for row in reader:
                    cnpj = _clean_cnpj(row.get("CNPJ_CIA", ""))
                    active_map = cnpj_map or CNPJ_TO_TICKER
                    ticker = active_map.get(cnpj)
                    if not ticker:
                        continue
                    cd = (row.get("CD_CONTA") or "").strip()
                    if cd not in ("3.01", "3.11"):
                        continue
                    ordem = (row.get("ORDEM_EXERC") or "").strip().upper()
                    if ordem not in ("ÚLTIMO", "PENÚLTIMO"):
                        continue
                    dt_fim = (row.get("DT_FIM_EXERC") or "").strip()
                    ver = _parse_versao(row.get("VERSAO"))
                    cur_key = (dt_fim, ver)
                    # Keep the most recent reference date and highest restatement version
                    prev_key = dre_latest_key.get((ticker, ordem), ("", -1))
                    if cur_key < prev_key:
                        continue
                    if cur_key > prev_key:
                        dre_latest_key[(ticker, ordem)] = cur_key
                        dre_data.setdefault(ticker, {})[ordem] = {}
                    if ordem == "ÚLTIMO" and dt_fim > latest_ref_date.get(ticker, ""):
                        latest_ref_date[ticker] = dt_fim
                    try:
                        val = float(row.get("VL_CONTA") or 0) * _parse_scale(row.get("ESCALA_MOEDA", ""))
                    except ValueError:
                        continue
                    dre_data.setdefault(ticker, {}).setdefault(ordem, {})[cd] = val

        bpp_name = f"{doc_lower}_cia_aberta_BPP_con_{target_year}.csv"
        if bpp_name in zf.namelist():
            with zf.open(bpp_name) as fp:
                reader = csv.DictReader(io.TextIOWrapper(fp, encoding="latin-1"), delimiter=";")
                for row in reader:
                    cnpj = _clean_cnpj(row.get("CNPJ_CIA", ""))
                    active_map = cnpj_map or CNPJ_TO_TICKER
                    ticker = active_map.get(cnpj)
                    if not ticker:
                        continue
                    if (row.get("CD_CONTA") or "").strip() != "2.03":
                        continue
                    if (row.get("ORDEM_EXERC") or "").strip().upper() != "ÚLTIMO":
                        continue
                    dt_fim = (row.get("DT_FIM_EXERC") or "").strip()
                    ver = _parse_versao(row.get("VERSAO"))
                    cur_key = (dt_fim, ver)
                    if cur_key < equity_latest_key.get(ticker, ("", -1)):
                        continue
                    try:
                        val = float(row.get("VL_CONTA") or 0) * _parse_scale(row.get("ESCALA_MOEDA", ""))
                    except ValueError:
                        continue
                    equity_latest_key[ticker] = cur_key
                    equity_data[ticker] = val

    now = datetime.now(timezone.utc).isoformat()
    updated = 0
    for ticker, by_ordem in dre_data.items():
        curr = by_ordem.get("ÚLTIMO", {})
        prev = by_ordem.get("PENÚLTIMO", {})

        rev_curr = curr.get("3.01")
        rev_prev = prev.get("3.01")
        ni_curr = curr.get("3.11")
        ni_prev = prev.get("3.11")
        eq = equity_data.get(ticker)

        rev_growth = (
            round(((rev_curr - rev_prev) / rev_prev) * 100, 2)
            if (rev_curr is not None and rev_curr > 0 and rev_prev is not None and rev_prev > 0)
            else None
        )
        ni_growth = round(((ni_curr - ni_prev) / ni_prev) * 100, 2) if (ni_curr is not None and ni_prev is not None and ni_prev > 0) else None
        net_margin = round((ni_curr / rev_curr) * 100, 2) if (ni_curr is not None and rev_curr is not None and rev_curr > 0) else None
        # Only compute annual ROE from DFP (ITR is partial-year net income)
        roe = (
            round((ni_curr / eq) * 100, 2)
            if (doc_upper == "DFP" and ni_curr is not None and eq and eq > 0)
            else None
        )

        ref_date = latest_ref_date.get(ticker) or f"{target_year}-12-31"

        conn.execute(
            """
            INSERT INTO fundamentals (
                symbol, roe, margem_liquida, crescimento_receita, crescimento_lucro,
                receita_liquida, lucro_liquido, patrimonio_liquido, source, reference_date, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(symbol) DO UPDATE SET
                roe = COALESCE(excluded.roe, fundamentals.roe),
                margem_liquida = COALESCE(excluded.margem_liquida, fundamentals.margem_liquida),
                crescimento_receita = COALESCE(excluded.crescimento_receita, fundamentals.crescimento_receita),
                crescimento_lucro = COALESCE(excluded.crescimento_lucro, fundamentals.crescimento_lucro),
                receita_liquida = COALESCE(excluded.receita_liquida, fundamentals.receita_liquida),
                lucro_liquido = COALESCE(excluded.lucro_liquido, fundamentals.lucro_liquido),
                patrimonio_liquido = COALESCE(excluded.patrimonio_liquido, fundamentals.patrimonio_liquido),
                source = excluded.source,
                reference_date = excluded.reference_date,
                updated_at = excluded.updated_at
            """,
            (
                ticker,
                roe,
                net_margin,
                rev_growth,
                ni_growth,
                rev_curr,
                ni_curr,
                eq,
                f"CVM {doc_upper} {target_year}",
                ref_date,
                now,
            ),
        )
        if doc_upper == "DFP":
            conn.execute(
                """
                INSERT INTO fundamentals_history (
                    symbol, fiscal_year, receita_liquida, lucro_liquido, patrimonio_liquido,
                    roe, margem_liquida, source, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(symbol, fiscal_year) DO UPDATE SET
                    receita_liquida = COALESCE(excluded.receita_liquida, fundamentals_history.receita_liquida),
                    lucro_liquido = COALESCE(excluded.lucro_liquido, fundamentals_history.lucro_liquido),
                    patrimonio_liquido = COALESCE(excluded.patrimonio_liquido, fundamentals_history.patrimonio_liquido),
                    roe = COALESCE(excluded.roe, fundamentals_history.roe),
                    margem_liquida = COALESCE(excluded.margem_liquida, fundamentals_history.margem_liquida),
                    source = excluded.source,
                    updated_at = excluded.updated_at
                """,
                (
                    ticker,
                    int(target_year),
                    rev_curr,
                    ni_curr,
                    eq,
                    roe,
                    net_margin,
                    f"CVM DFP {target_year}",
                    now,
                ),
            )
        updated += 1

    conn.commit()
    return updated


def sync_cvm_dfp_history(conn: sqlite3.Connection, years: int = 5) -> int:
    """Download and persist multi-year annual DFP statements (up to 5 years)."""
    cnpj_map = build_dynamic_cnpj_map(conn)
    latest_year = datetime.now().year - 1
    total = 0
    for y in range(latest_year - max(1, years) + 1, latest_year + 1):
        raw_zip, actual_y = _download_cvm_zip("DFP", y)
        if raw_zip and actual_y == y:
            total += _parse_and_persist_cvm(conn, raw_zip, "DFP", actual_y, cnpj_map=cnpj_map)
    return total


def sync_cvm_dfp(conn: sqlite3.Connection, year: int | None = None) -> int:
    """Download and persist official annual DFP statements."""
    cnpj_map = build_dynamic_cnpj_map(conn)
    raw_zip, y = _download_cvm_zip("DFP", year or (datetime.now().year - 1))
    if not raw_zip:
        return 0
    return _parse_and_persist_cvm(conn, raw_zip, "DFP", y, cnpj_map=cnpj_map)


def sync_cvm_itr(conn: sqlite3.Connection, year: int | None = None) -> int:
    """Download and persist official quarterly ITR statements."""
    cnpj_map = build_dynamic_cnpj_map(conn)
    raw_zip, y = _download_cvm_zip("ITR", year or datetime.now().year)
    if not raw_zip:
        return 0
    return _parse_and_persist_cvm(conn, raw_zip, "ITR", y, cnpj_map=cnpj_map)
