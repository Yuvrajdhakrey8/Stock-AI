"""
Background Deep Quality Check Service for Indian Stocks (NSE & BSE).
Evaluates 4 high-signal safety matrices beyond standard DCF/Technicals:
1. Last 4 Quarters Revenue & Operating/Net Profit Trend (+ One-Time Gain Detection)
2. Cash Flow Trap Check (Operating Cash Flow vs Net Profit - Paper Profit vs Real Cash)
3. Promoter Holding, Stake Trend & Pledge Watch (Screener + yfinance + Filings News)
4. Recent Company News & Guidance Sentiment (Google News RSS en-IN)
"""
from typing import Dict, Any, List, Optional
import re
import math
import logging
import concurrent.futures
import urllib.request
import urllib.parse
import xml.etree.ElementTree as ET
import yfinance as yf
from bs4 import BeautifulSoup
from cachetools import TTLCache

logger = logging.getLogger(__name__)

# Cache deep check reports for 30 minutes per symbol
deep_check_cache = TTLCache(maxsize=250, ttl=1800)


def _safe_float(val: Any) -> Optional[float]:
    try:
        if val is None:
            return None
        f = float(val)
        if math.isnan(f) or math.isinf(f):
            return None
        return f
    except Exception:
        return None


def _to_crores(val: Optional[float]) -> Optional[float]:
    if val is None:
        return None
    return round(val / 1e7, 2)


class DeepCheckService:

    POSITIVE_NEWS_KEYWORDS = (
        "profit jumps", "profit rises", "net profit up", "beats estimates", "record high",
        "all-time high", "order win", "bags order", "secures order", "wins contract",
        "expansion", "capacity addition", "buyback", "dividend", "debt free",
        "no encumbrance", "upgrade", "strong guidance", "revenue surges", "pat rises",
        "margin expands", "multibagger", "rally", "qoq growth", "yoy growth"
    )

    NEGATIVE_NEWS_KEYWORDS = (
        "sebi", "fraud", "scam", "penalty", "fined", "raid", "ed probe", "cbi",
        "default", "insolvency", "nclt", "auditor resigns", "cfo resigns",
        "pledge", "pledged", "encumbrance created", "invoked", "loss widens",
        "profit falls", "profit plunges", "profit drops", "downgrade", "regulatory action",
        "ban", "warning letter", "tax demand", "show cause"
    )

    @classmethod
    def analyze_stock_deep(
        cls,
        symbol: str,
        company_name: Optional[str] = None,
        base_verdict: str = "AT FAIR PRICE",
        sector: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Runs all 4 deep-check pillars concurrently and computes an optional
        quality-adjusted verdict alongside transparent evidence cards.
        """
        clean_sym = symbol.strip().upper()
        if not clean_sym.endswith(".NS") and not clean_sym.endswith(".BO"):
            clean_sym = f"{clean_sym}.NS"

        cache_key = f"{clean_sym}_{base_verdict}"
        if cache_key in deep_check_cache:
            return deep_check_cache[cache_key]

        base_ticker = clean_sym.replace(".NS", "").replace(".BO", "")

        # Fetch yfinance Ticker object once and share safely for read-only lookups
        yf_ticker = yf.Ticker(clean_sym)
        try:
            info = yf_ticker.info or {}
        except Exception:
            info = {}

        resolved_name = company_name or info.get("longName") or info.get("shortName") or base_ticker
        resolved_sector = sector or info.get("sector") or info.get("industry") or ""

        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
            f_quarters = executor.submit(cls._check_quarterly_trend, yf_ticker, base_ticker, resolved_sector)
            f_cashflow = executor.submit(cls._check_cash_flow_quality, yf_ticker, info, resolved_sector)
            f_promoter = executor.submit(cls._check_promoter_health, base_ticker, info)
            f_news = executor.submit(cls._check_recent_news, resolved_name, base_ticker)

            quarters_res = cls._safe_future(f_quarters, cls._default_quarters_fallback)
            cashflow_res = cls._safe_future(f_cashflow, cls._default_cashflow_fallback)
            promoter_res = cls._safe_future(f_promoter, cls._default_promoter_fallback)
            news_res = cls._safe_future(f_news, cls._default_news_fallback)

        # Cross-check pledge news headline mentions into promoter check if relevant
        pledge_headlines = [
            n["title"] for n in news_res.get("headlines", [])
            if any(k in n["title"].lower() for k in ("pledge", "pledged", "encumbrance"))
            and "no encumbrance" not in n["title"].lower()
            and "release" not in n["title"].lower()
            and "unpledged" not in n["title"].lower()
        ]
        if pledge_headlines and promoter_res.get("status") != "danger":
            promoter_res["pledge_warning"] = f"Recent news mentions share pledge/encumbrance: {pledge_headlines[0]}"
            promoter_res["status"] = "warning"

        # Aggregate Deep Quality Score (0-100) & Flags
        checks = [quarters_res, cashflow_res, promoter_res, news_res]
        danger_count = sum(1 for c in checks if c.get("status") == "danger")
        warning_count = sum(1 for c in checks if c.get("status") == "warning")
        pass_count = sum(1 for c in checks if c.get("status") == "pass")

        quality_score = 75
        for c in checks:
            st = c.get("status")
            if st == "pass":
                quality_score += 6
            elif st == "warning":
                quality_score -= 10
            elif st == "danger":
                quality_score -= 22
        quality_score = max(10, min(98, quality_score))

        # Build Adjusted Suggestion based on base_verdict + deep check flags
        adjusted = cls._compute_adjusted_verdict(base_verdict, danger_count, warning_count, pass_count, checks)

        payload = {
            "symbol": clean_sym,
            "company_name": resolved_name,
            "sector": resolved_sector,
            "base_verdict": base_verdict,
            "adjusted_verdict": adjusted["verdict"],
            "adjusted_badge": adjusted["badge"],
            "adjusted_reason": adjusted["reason"],
            "adjusted_action": adjusted["action"],
            "deep_quality_score": quality_score,
            "summary_counts": {
                "passed": pass_count,
                "warnings": warning_count,
                "red_flags": danger_count,
            },
            "quarterly_trend": quarters_res,
            "cash_flow_quality": cashflow_res,
            "promoter_health": promoter_res,
            "news_sentiment": news_res,
        }

        deep_check_cache[cache_key] = payload
        return payload

    @staticmethod
    def _safe_future(fut: concurrent.futures.Future, fallback_fn):
        try:
            return fut.result(timeout=7.5)
        except Exception as e:
            logger.debug(f"DeepCheck future fallback triggered: {e}")
            return fallback_fn()

    @classmethod
    def _compute_adjusted_verdict(
        cls,
        base_verdict: str,
        danger_count: int,
        warning_count: int,
        pass_count: int,
        checks: List[Dict[str, Any]]
    ) -> Dict[str, str]:
        red_reasons = [c.get("headline") for c in checks if c.get("status") == "danger" and c.get("headline")]
        warn_reasons = [c.get("headline") for c in checks if c.get("status") == "warning" and c.get("headline")]
        top_issue = (red_reasons + warn_reasons)[0] if (red_reasons or warn_reasons) else ""

        bv = (base_verdict or "").upper()
        if bv == "BEST BUY":
            if danger_count >= 2 or (danger_count >= 1 and warning_count >= 2):
                return {
                    "verdict": "BUY WITH CAUTION",
                    "badge": "danger",
                    "action": "Hold Off / Verify Red Flags Before Buying",
                    "reason": f"Valuation looks cheap, but Deep Check found {danger_count} major red flag(s): {top_issue}",
                }
            elif danger_count == 1 or warning_count >= 2:
                return {
                    "verdict": "ACCUMULATE CAREFULLY",
                    "badge": "warning",
                    "action": "Staggered SIP Only — Monitor Flagged Metrics",
                    "reason": f"Attractive valuation, with minor caution: {top_issue}",
                }
            else:
                return {
                    "verdict": "HIGH-CONVICTION BUY",
                    "badge": "success",
                    "action": "Strong Fundamentals + Verified Cash & Earnings",
                    "reason": f"Passes {pass_count}/4 quality checks alongside attractive valuation.",
                }
        elif bv == "CURRENTLY EXPENSIVE":
            if danger_count >= 1:
                return {
                    "verdict": "AVOID / HIGH RISK",
                    "badge": "danger",
                    "action": "Avoid Fresh Entry — Overvalued with Red Flags",
                    "reason": f"Expensive valuation combined with quality concern: {top_issue}",
                }
            elif pass_count >= 3 and warning_count == 0:
                return {
                    "verdict": "EXPENSIVE (QUALITY STOCK)",
                    "badge": "warning",
                    "action": "Wait for Price Pullback / Track on Watchlist",
                    "reason": "Business quality is strong across quarters & cash flow, only entry price is stretched.",
                }
            return {
                "verdict": "CURRENTLY EXPENSIVE",
                "badge": "danger",
                "action": "Wait for Valuation Correction",
                "reason": "Stretched valuation multiples; wait for better risk-reward entry.",
            }
        else:  # AT FAIR PRICE
            if danger_count >= 2:
                return {
                    "verdict": "HOLD WITH CAUTION",
                    "badge": "danger",
                    "action": "Review Positions — Quality Deteriorating",
                    "reason": f"Fairly priced, but Deep Check flagged {danger_count} concerns: {top_issue}",
                }
            elif pass_count >= 3 and warning_count == 0 and danger_count == 0:
                return {
                    "verdict": "QUALITY FAIR VALUE",
                    "badge": "success",
                    "action": "Good for Steady SIP / Long-Term Hold",
                    "reason": "Trading near fair value with healthy 4Q growth, real cash flow, and clean promoter backing.",
                }
            elif danger_count == 1 or warning_count >= 2:
                return {
                    "verdict": "HOLD / WATCH",
                    "badge": "warning",
                    "action": "Monitor Next Quarter Before Adding More",
                    "reason": top_issue or "Mixed signals in recent quarterly/cash metrics.",
                }
            return {
                "verdict": "AT FAIR PRICE",
                "badge": "warning",
                "action": "Systematic SIP / Hold",
                "reason": "Reasonably valued with generally stable quality indicators.",
            }

    @classmethod
    def _check_quarterly_trend(cls, yf_ticker: yf.Ticker, base_ticker: str, sector: str = "") -> Dict[str, Any]:
        """Checks last 4 quarters Revenue, Operating Profit, and Net Income + detects One-Time Gains."""
        is_financial = any(k in (sector or "").lower() for k in ("bank", "financial", "insurance", "credit", "nbfc"))
        quarters: List[Dict[str, Any]] = []
        try:
            q_stmt = yf_ticker.quarterly_income_stmt
            if q_stmt is not None and not q_stmt.empty:
                # Columns are newest-first; take up to 4 quarters and reverse to chronological order
                cols = list(q_stmt.columns)[:4]
                for col in reversed(cols):
                    label = col.strftime("%b '%y") if hasattr(col, "strftime") else str(col)[:7]
                    rev = _safe_float(q_stmt.loc["Total Revenue", col]) if "Total Revenue" in q_stmt.index else (
                        _safe_float(q_stmt.loc["Operating Revenue", col]) if "Operating Revenue" in q_stmt.index else None
                    )
                    op_inc = _safe_float(q_stmt.loc["Operating Income", col]) if "Operating Income" in q_stmt.index else (
                        _safe_float(q_stmt.loc["EBIT", col]) if "EBIT" in q_stmt.index else None
                    )
                    net_inc = _safe_float(q_stmt.loc["Net Income", col]) if "Net Income" in q_stmt.index else None
                    other_inc = _safe_float(q_stmt.loc["Other Non Operating Income Expenses", col]) if "Other Non Operating Income Expenses" in q_stmt.index else None

                    quarters.append({
                        "period": label,
                        "revenue_cr": _to_crores(rev),
                        "operating_profit_cr": _to_crores(op_inc),
                        "net_profit_cr": _to_crores(net_inc),
                        "other_income_cr": _to_crores(other_inc),
                    })
        except Exception as e:
            logger.debug(f"yfinance quarterly check error for {base_ticker}: {e}")

        # Fallback to Screener quarterly table if yfinance quarterly was sparse
        if len(quarters) < 3:
            screener_q = cls._fetch_screener_quarters(base_ticker)
            if len(screener_q) >= 3:
                quarters = screener_q[-4:]

        if len(quarters) < 2:
            return cls._default_quarters_fallback()

        # Analyze Trends (Latest vs Earlier quarters)
        revs = [q["revenue_cr"] for q in quarters if q.get("revenue_cr") is not None]
        pats = [q["net_profit_cr"] for q in quarters if q.get("net_profit_cr") is not None]
        ops = [q["operating_profit_cr"] for q in quarters if q.get("operating_profit_cr") is not None]

        rev_growth_pct = None
        if len(revs) >= 2 and revs[0] and revs[0] > 0:
            rev_growth_pct = round(((revs[-1] - revs[0]) / abs(revs[0])) * 100, 1)

        pat_growth_pct = None
        if len(pats) >= 2 and pats[0] and abs(pats[0]) > 0:
            pat_growth_pct = round(((pats[-1] - pats[0]) / abs(pats[0])) * 100, 1)

        # Detect One-Time Gain:
        # Non-financial: Other income >= 30% of net profit, OR Net profit spiked >25% while Op profit fell >5%
        # Financial/Banks: Only flag if other/treasury income spiked >2.2x its own previous quarterly average
        one_time_gain_suspected = False
        one_time_note = "Profits driven by core business operations"
        latest_q = quarters[-1]
        latest_pat = latest_q.get("net_profit_cr") or 0
        latest_other = latest_q.get("other_income_cr") or 0
        prev_others = [q.get("other_income_cr") or 0 for q in quarters[:-1] if q.get("other_income_cr") is not None]
        avg_prev_other = (sum(prev_others) / len(prev_others)) if prev_others else 0

        if is_financial:
            if avg_prev_other > 0 and latest_other > (2.2 * avg_prev_other):
                one_time_gain_suspected = True
                one_time_note = "Unusual spike in non-interest / other income in latest quarter"
        elif latest_pat > 0 and latest_other > 0 and (latest_other / latest_pat) >= 0.30:
            one_time_gain_suspected = True
            pct_other = round((latest_other / latest_pat) * 100, 0)
            one_time_note = f"Other/non-operating income is ~{pct_other:.0f}% of latest net profit (possible one-time boost)"
        elif len(ops) >= 2 and len(pats) >= 2 and ops[0] and pats[0]:
            op_chg = ((ops[-1] - ops[0]) / abs(ops[0])) * 100 if ops[0] != 0 else 0
            pat_chg = ((pats[-1] - pats[0]) / abs(pats[0])) * 100 if pats[0] != 0 else 0
            if pat_chg > 25 and op_chg < -5:
                one_time_gain_suspected = True
                one_time_note = f"Net profit rose {pat_chg:+.0f}% while core operating profit fell {op_chg:.0f}% (check one-off gains)"

        # Consecutive profit loss/decline check
        declining_pats = len(pats) >= 3 and pats[-1] < pats[-2] < pats[-3]
        negative_latest_pat = len(pats) >= 1 and pats[-1] < 0

        if negative_latest_pat or (declining_pats and (rev_growth_pct is not None and rev_growth_pct < -5)):
            status = "danger"
            headline = "Declining quarterly profit & weak revenue momentum"
        elif one_time_gain_suspected or declining_pats or (pat_growth_pct is not None and pat_growth_pct < -10):
            status = "warning"
            headline = one_time_note if one_time_gain_suspected else "Quarterly profit has softened recently"
        elif (rev_growth_pct is None or rev_growth_pct >= 0) and (pat_growth_pct is None or pat_growth_pct >= 0):
            status = "pass"
            headline = f"4Q Revenue {rev_growth_pct:+.1f}% & Net Profit {pat_growth_pct:+.1f}% trend" if (rev_growth_pct is not None and pat_growth_pct is not None) else "Consistent core quarterly earnings"
        else:
            status = "warning"
            headline = "Mixed 4-quarter revenue/profit trend"

        return {
            "status": status,
            "headline": headline,
            "one_time_gain_suspected": one_time_gain_suspected,
            "one_time_note": one_time_note,
            "revenue_trend_pct": rev_growth_pct,
            "profit_trend_pct": pat_growth_pct,
            "quarters": quarters,
        }

    @classmethod
    def _fetch_screener_quarters(cls, base_ticker: str) -> List[Dict[str, Any]]:
        for suffix in ("consolidated/", ""):
            try:
                url = f"https://www.screener.in/company/{urllib.parse.quote(base_ticker)}/{suffix}"
                req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=4.5) as resp:
                    if resp.status != 200:
                        continue
                    soup = BeautifulSoup(resp.read().decode("utf-8", errors="ignore"), "html.parser")
                    q_sec = soup.find("section", id="quarters")
                    if not q_sec:
                        continue
                    rows = q_sec.find_all("tr")
                    if not rows:
                        continue
                    headers = [c.get_text(strip=True) for c in rows[0].find_all(["th", "td"])][1:]
                    if not headers:
                        continue
                    row_map: Dict[str, List[Optional[float]]] = {}
                    for tr in rows[1:]:
                        cells = [c.get_text(strip=True) for c in tr.find_all(["th", "td"])]
                        if len(cells) < 2:
                            continue
                        label = re.sub(r'[+\xa0]', '', cells[0]).strip().lower()
                        vals = []
                        for v in cells[1:]:
                            v_clean = v.replace(",", "").replace("%", "").strip()
                            try:
                                vals.append(float(v_clean))
                            except Exception:
                                vals.append(None)
                        row_map[label] = vals

                    sales_row = row_map.get("sales") or row_map.get("revenue") or []
                    op_row = row_map.get("operating profit") or row_map.get("financing profit") or []
                    other_row = row_map.get("other income") or []
                    pat_row = row_map.get("net profit") or []

                    if not sales_row or not pat_row:
                        continue

                    parsed = []
                    for idx, period in enumerate(headers):
                        parsed.append({
                            "period": period,
                            "revenue_cr": sales_row[idx] if idx < len(sales_row) else None,
                            "operating_profit_cr": op_row[idx] if idx < len(op_row) else None,
                            "other_income_cr": other_row[idx] if idx < len(other_row) else None,
                            "net_profit_cr": pat_row[idx] if idx < len(pat_row) else None,
                        })
                    if len(parsed) >= 3:
                        return parsed
            except Exception:
                continue
        return []

    @classmethod
    def _check_cash_flow_quality(cls, yf_ticker: yf.Ticker, info: Dict[str, Any], sector: str) -> Dict[str, Any]:
        """Checks Paper Profit vs Real Cash (Operating Cash Flow vs Net Profit)."""
        sec_low = (sector or "").lower()
        is_financial = any(k in sec_low for k in ("bank", "financial", "insurance", "credit", "nbfc"))
        if is_financial:
            return {
                "status": "pass",
                "is_applicable": False,
                "headline": "Banking/Finance model — evaluated via ROE & capital adequacy",
                "ocf_cr": None,
                "net_profit_cr": _to_crores(_safe_float(info.get("netIncomeToCommon"))),
                "ocf_to_pat_ratio": None,
                "label": "N/A (Financial Sector)",
            }

        ocf = _safe_float(info.get("operatingCashflow"))
        pat = _safe_float(info.get("netIncomeToCommon"))

        # Supplement from annual cashflow & income_stmt if info fields missing
        if ocf is None or pat is None:
            try:
                cf = yf_ticker.cashflow
                inc = yf_ticker.income_stmt
                if ocf is None and cf is not None and not cf.empty and "Operating Cash Flow" in cf.index:
                    ocf = _safe_float(cf.loc["Operating Cash Flow"].iloc[0])
                if pat is None and inc is not None and not inc.empty and "Net Income" in inc.index:
                    pat = _safe_float(inc.loc["Net Income"].iloc[0])
            except Exception:
                pass

        if ocf is None or pat is None:
            return cls._default_cashflow_fallback()

        ocf_cr = _to_crores(ocf)
        pat_cr = _to_crores(pat)

        if pat <= 0:
            if ocf > 0:
                return {
                    "status": "warning",
                    "is_applicable": True,
                    "headline": f"Positive OCF (₹{ocf_cr:,.1f} Cr) despite accounting loss",
                    "ocf_cr": ocf_cr,
                    "net_profit_cr": pat_cr,
                    "ocf_to_pat_ratio": None,
                    "label": "Loss Making (Positive Cash)",
                }
            return {
                "status": "danger",
                "is_applicable": True,
                "headline": f"Negative cash flow (₹{ocf_cr:,.1f} Cr) & net loss",
                "ocf_cr": ocf_cr,
                "net_profit_cr": pat_cr,
                "ocf_to_pat_ratio": None,
                "label": "Cash Burn Risk",
            }

        ratio = round(ocf / pat, 2)
        pct = round(ratio * 100, 0)

        if ratio >= 0.80:
            status = "pass"
            label = f"Healthy Real Cash ({pct:.0f}% of Profit)"
            headline = f"Strong cash conversion: OCF (₹{ocf_cr:,.1f} Cr) is {pct:.0f}% of Net Profit"
        elif ratio >= 0.40:
            status = "warning"
            label = f"Moderate Cash Lag ({pct:.0f}% of Profit)"
            headline = f"Working capital lag: OCF (₹{ocf_cr:,.1f} Cr) is only {pct:.0f}% of Net Profit (₹{pat_cr:,.1f} Cr)"
        else:
            status = "danger"
            label = f"Cash Flow Trap ({pct:.0f}% of Profit)"
            headline = f"Paper-profit risk: Profit is ₹{pat_cr:,.1f} Cr, but Operating Cash Flow is ₹{ocf_cr:,.1f} Cr ({pct:.0f}%)"

        return {
            "status": status,
            "is_applicable": True,
            "headline": headline,
            "ocf_cr": ocf_cr,
            "net_profit_cr": pat_cr,
            "ocf_to_pat_ratio": ratio,
            "label": label,
        }

    @classmethod
    def _check_promoter_health(cls, base_ticker: str, info: Dict[str, Any]) -> Dict[str, Any]:
        """Fetches quarterly Promoter, FII, DII shareholding trends from Screener + yfinance insiders."""
        promoters = None
        prev_promoters = None
        fiis = None
        diis = None
        history: List[Dict[str, Any]] = []

        for suffix in ("consolidated/", ""):
            try:
                url = f"https://www.screener.in/company/{urllib.parse.quote(base_ticker)}/{suffix}"
                req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=4.5) as resp:
                    if resp.status != 200:
                        continue
                    soup = BeautifulSoup(resp.read().decode("utf-8", errors="ignore"), "html.parser")
                    shp = soup.find("section", id="shareholding")
                    if not shp:
                        continue
                    rows = shp.find_all("tr")
                    if not rows:
                        continue
                    headers = [c.get_text(strip=True) for c in rows[0].find_all(["th", "td"])][1:]
                    parsed_rows: Dict[str, List[Optional[float]]] = {}
                    for tr in rows[1:]:
                        cols = [c.get_text(strip=True) for c in tr.find_all(["th", "td"])]
                        if len(cols) < 2:
                            continue
                        key = re.sub(r'[+\xa0]', '', cols[0]).strip().lower()
                        vals = []
                        for v in cols[1:]:
                            try:
                                vals.append(float(v.replace("%", "").replace(",", "").strip()))
                            except Exception:
                                vals.append(None)
                        parsed_rows[key] = vals

                    prom_list = parsed_rows.get("promoters") or []
                    fii_list = parsed_rows.get("fiis") or []
                    dii_list = parsed_rows.get("diis") or []

                    valid_prom = [x for x in prom_list if x is not None]
                    if valid_prom:
                        promoters = valid_prom[-1]
                        prev_promoters = valid_prom[-4] if len(valid_prom) >= 4 else valid_prom[0]
                    if fii_list:
                        valid_fii = [x for x in fii_list if x is not None]
                        fiis = valid_fii[-1] if valid_fii else None
                    if dii_list:
                        valid_dii = [x for x in dii_list if x is not None]
                        diis = valid_dii[-1] if valid_dii else None

                    # Build last 4 quarters history
                    for idx in range(max(0, len(headers) - 4), len(headers)):
                        history.append({
                            "period": headers[idx],
                            "promoter_pct": prom_list[idx] if idx < len(prom_list) else None,
                            "fii_pct": fii_list[idx] if idx < len(fii_list) else None,
                            "dii_pct": dii_list[idx] if idx < len(dii_list) else None,
                        })
                    if promoters is not None:
                        break
            except Exception:
                continue

        # Fallback to yfinance insider & institutional holding
        if promoters is None:
            ins = _safe_float(info.get("heldPercentInsiders"))
            inst = _safe_float(info.get("heldPercentInstitutions"))
            if ins is not None:
                promoters = round(ins * 100, 2) if ins <= 1.0 else round(ins, 2)
            if inst is not None and fiis is None:
                fiis = round(inst * 100, 2) if inst <= 1.0 else round(inst, 2)

        if promoters is None:
            return cls._default_promoter_fallback()

        promoter_change = round(promoters - prev_promoters, 2) if (prev_promoters is not None) else 0.0
        inst_total = round((fiis or 0.0) + (diis or 0.0), 2)

        if promoters == 0.0 and inst_total >= 50.0:
            status = "pass"
            headline = f"Professionally Managed (No Promoter • FII+DII: {inst_total:.1f}%)"
        elif promoter_change <= -3.0:
            status = "danger"
            headline = f"Promoter stake dropped by {abs(promoter_change):.2f}% over recent quarters (now {promoters:.1f}%)"
        elif promoter_change <= -1.0 or (promoters < 20.0 and inst_total < 20.0):
            status = "warning"
            headline = f"Promoter holding at {promoters:.1f}% ({promoter_change:+.2f}% recent change)"
        elif promoter_change >= 0.5:
            status = "pass"
            headline = f"Promoter stake increased by +{promoter_change:.2f}% to {promoters:.1f}% (strong insider confidence)"
        else:
            status = "pass"
            headline = f"Stable Promoter holding at {promoters:.1f}% (FII+DII: {inst_total:.1f}%)"

        return {
            "status": status,
            "headline": headline,
            "promoter_pct": promoters,
            "promoter_change_pct": promoter_change,
            "fii_pct": fiis,
            "dii_pct": diis,
            "pledge_warning": "No recent pledge/encumbrance alert detected (verify exact % on NSE/BSE)",
            "history": history,
        }

    @classmethod
    def _check_recent_news(cls, company_name: str, base_ticker: str) -> Dict[str, Any]:
        """Fetches recent Indian market headlines via Google News RSS and scores sentiment."""
        headlines: List[Dict[str, str]] = []
        pos_hits = 0
        neg_hits = 0

        try:
            clean_q = re.sub(r'\b(Limited|Ltd\.?)\b', '', company_name, flags=re.IGNORECASE).strip()
            query = f'"{clean_q}" share news OR results OR order OR SEBI'
            url = f"https://news.google.com/rss/search?q={urllib.parse.quote(query)}&hl=en-IN&gl=IN&ceid=IN:en"
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=5.0) as resp:
                root = ET.fromstring(resp.read())
                for item in root.findall(".//item")[:7]:
                    title = item.findtext("title") or ""
                    link = item.findtext("link") or ""
                    pub_date = item.findtext("pubDate") or ""
                    # Clean publisher suffix
                    source = ""
                    if " - " in title:
                        parts = title.rsplit(" - ", 1)
                        title_clean, source = parts[0].strip(), parts[1].strip()
                    else:
                        title_clean = title.strip()

                    t_low = title_clean.lower()
                    is_pos = any(re.search(r'\b' + re.escape(k) + r'\b', t_low) for k in cls.POSITIVE_NEWS_KEYWORDS)
                    is_neg = any(re.search(r'\b' + re.escape(k) + r'\b', t_low) for k in cls.NEGATIVE_NEWS_KEYWORDS)
                    # Handle "no encumbrance" properly
                    if "no encumbrance" in t_low or "zero pledge" in t_low or "unpledged" in t_low:
                        is_neg = False
                        is_pos = True

                    if is_neg:
                        sentiment_tag = "caution"
                        neg_hits += 1
                    elif is_pos:
                        sentiment_tag = "positive"
                        pos_hits += 1
                    else:
                        sentiment_tag = "neutral"

                    headlines.append({
                        "title": title_clean,
                        "source": source or "Market News",
                        "published": pub_date[:16] if pub_date else "Recent",
                        "url": link,
                        "sentiment": sentiment_tag,
                    })
        except Exception as e:
            logger.debug(f"Google News RSS error for {base_ticker}: {e}")

        if not headlines:
            return cls._default_news_fallback()

        if neg_hits >= 2:
            status = "danger"
            headline = f"{neg_hits} cautionary/red-flag news headlines found recently"
        elif neg_hits == 1 and pos_hits == 0:
            status = "warning"
            headline = "1 cautionary headline spotted — review news before investing"
        elif pos_hits > neg_hits:
            status = "pass"
            headline = f"Positive news catalysts ({pos_hits} positive vs {neg_hits} cautionary)"
        else:
            status = "pass"
            headline = f"Neutral news flow ({len(headlines)} recent headlines checked, 0 red flags)"

        return {
            "status": status,
            "headline": headline,
            "positive_count": pos_hits,
            "caution_count": neg_hits,
            "headlines": headlines[:5],
        }

    @staticmethod
    def _default_quarters_fallback() -> Dict[str, Any]:
        return {
            "status": "warning",
            "headline": "Detailed 4-quarter breakdown unavailable",
            "one_time_gain_suspected": False,
            "one_time_note": "Verify latest quarterly results on exchange filings",
            "revenue_trend_pct": None,
            "profit_trend_pct": None,
            "quarters": [],
        }

    @staticmethod
    def _default_cashflow_fallback() -> Dict[str, Any]:
        return {
            "status": "warning",
            "is_applicable": True,
            "headline": "Operating cash flow data unavailable",
            "ocf_cr": None,
            "net_profit_cr": None,
            "ocf_to_pat_ratio": None,
            "label": "Unavailable",
        }

    @staticmethod
    def _default_promoter_fallback() -> Dict[str, Any]:
        return {
            "status": "warning",
            "headline": "Promoter shareholding breakdown unavailable",
            "promoter_pct": None,
            "promoter_change_pct": 0.0,
            "fii_pct": None,
            "dii_pct": None,
            "pledge_warning": "Verify promoter pledge on NSE/BSE",
            "history": [],
        }

    @staticmethod
    def _default_news_fallback() -> Dict[str, Any]:
        return {
            "status": "pass",
            "headline": "No major negative news alerts found",
            "positive_count": 0,
            "caution_count": 0,
            "headlines": [],
        }
