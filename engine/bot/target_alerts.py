"""Target-price alert checker comparing user stock_notes against live B3 prices."""

from __future__ import annotations

import html
import os
import sqlite3
from typing import Any


def check_target_price_alerts(conn: sqlite3.Connection, user_id: str | None = None) -> list[dict[str, Any]]:
    """Return assets whose live price is at or below the target user's saved target_price."""
    target_user = (user_id if user_id is not None else os.environ.get("TARGET_ALERT_USER_ID", "default")).strip() or "default"
    try:
        rows = conn.execute(
            """
            SELECT n.symbol, n.target_price, n.thesis, a.price AS current_price, a.name
            FROM stock_notes n
            JOIN assets a ON UPPER(a.symbol) = UPPER(n.symbol)
            WHERE COALESCE(n.user_id, 'default') = ?
              AND n.target_price IS NOT NULL
              AND n.target_price > 0
              AND a.price IS NOT NULL
              AND a.price > 0
              AND a.price <= n.target_price
            ORDER BY ((n.target_price - a.price) / n.target_price) DESC
            LIMIT 10
            """,
            (target_user,),
        ).fetchall()
    except Exception:
        # Fallback for legacy schemas without user_id column or minimal standalone engine DBs
        try:
            rows = conn.execute(
                """
                SELECT n.symbol, n.target_price, n.thesis, a.price AS current_price, a.name
                FROM stock_notes n
                JOIN assets a ON UPPER(a.symbol) = UPPER(n.symbol)
                WHERE n.target_price IS NOT NULL
                  AND n.target_price > 0
                  AND a.price IS NOT NULL
                  AND a.price > 0
                  AND a.price <= n.target_price
                ORDER BY ((n.target_price - a.price) / n.target_price) DESC
                LIMIT 10
                """
            ).fetchall()
        except Exception:
            return []

    alerts: list[dict[str, Any]] = []
    for r in rows:
        cur = float(r["current_price"])
        tgt = float(r["target_price"])
        discount_pct = round(((tgt - cur) / tgt) * 100.0, 2) if tgt > 0 else 0.0
        alerts.append(
            {
                "symbol": str(r["symbol"]).upper(),
                "name": r["name"] or str(r["symbol"]).upper(),
                "current_price": round(cur, 2),
                "target_price": round(tgt, 2),
                "discount_pct": discount_pct,
                "thesis": (r["thesis"] or "").strip()[:140],
            }
        )
    return alerts


def format_target_alerts_html(alerts: list[dict[str, Any]]) -> str:
    """Format triggered target-price alerts as an HTML-safe Telegram section."""
    if not alerts:
        return ""
    lines = ["", "<b>🎯 Alertas de Preço-Alvo Atingido</b>"]
    for a in alerts[:6]:
        sym = html.escape(str(a["symbol"]))
        cur = f"R$ {a['current_price']:.2f}".replace(".", ",")
        tgt = f"R$ {a['target_price']:.2f}".replace(".", ",")
        disc = f"{a['discount_pct']:.1f}%".replace(".", ",")
        lines.append(f"• <b>{sym}</b>: {cur} (alvo {tgt} | -{disc})")
    return "\n".join(lines)
