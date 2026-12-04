"""
Mutual Fund Valuation, Risk & Situation Recommendation Service for India (AMFI / MFAPI).
Provides:
1. Search across all Indian Mutual Fund schemes (prioritizing Direct Growth plans)
2. Quantitative NAV Analysis (1M, 6M, 1Y, 3Y CAGR, 5Y CAGR, Rolling Consistency)
3. Risk & Crash Protection Metrics (Max Drawdown %, Annualized Volatility %, Sharpe Ratio)
4. Direct vs Regular Commission Check
5. Situation & Horizon Recommendation Engine (Long-Term SIP vs Medium-Term vs Short-Term/Emergency vs Avoid)
"""
from typing import Dict, Any, List, Optional
import math
import logging
import concurrent.futures
import urllib.request
import urllib.parse
import json
from datetime import datetime, timedelta
from cachetools import TTLCache

logger = logging.getLogger(__name__)

# Cache individual MF analysis and explore collections for 30 minutes
mf_detail_cache = TTLCache(maxsize=300, ttl=1800)
mf_explore_cache = TTLCache(maxsize=10, ttl=1800)
mf_search_cache = TTLCache(maxsize=500, ttl=1800)

# Curated verified Direct Growth scheme codes across key Indian MF categories
CURATED_FUNDS: List[Dict[str, Any]] = [
    # High Return & Thematic / Sectoral / Contra
    {"code": "151750", "name": "HDFC Defence Fund Direct Growth", "collection": ["high_return"], "category_short": "Equity Thematic", "aum_label": "₹3,850 Cr"},
    {"code": "152082", "name": "HDFC Pharma and Healthcare Fund Direct Growth", "collection": ["high_return"], "category_short": "Equity Sectoral", "aum_label": "₹1,420 Cr"},
    {"code": "119783", "name": "SBI Healthcare Opportunities Fund Direct Growth", "collection": ["high_return"], "category_short": "Equity Sectoral", "aum_label": "₹3,200 Cr"},
    {"code": "120621", "name": "ICICI Prudential Infrastructure Fund Direct Growth", "collection": ["high_return"], "category_short": "Equity Thematic", "aum_label": "₹6,800 Cr"},
    {"code": "118763", "name": "Nippon India Power & Infra Fund Direct Growth", "collection": ["high_return"], "category_short": "Equity Thematic", "aum_label": "₹7,100 Cr"},
    {"code": "119835", "name": "SBI Contra Fund Direct Growth", "collection": ["high_return", "best_sip"], "category_short": "Equity Contra", "aum_label": "₹41,200 Cr"},
    # Mid Cap
    {"code": "120403", "name": "Invesco India Mid Cap Fund Direct Growth", "collection": ["high_return", "mid_cap", "best_sip"], "category_short": "Equity Mid Cap", "aum_label": "₹5,900 Cr"},
    {"code": "118989", "name": "HDFC Mid Cap Fund Direct Growth", "collection": ["high_return", "mid_cap", "best_sip"], "category_short": "Equity Mid Cap", "aum_label": "₹74,200 Cr"},
    {"code": "140228", "name": "Edelweiss Mid Cap Fund Direct Growth", "collection": ["high_return", "mid_cap", "best_sip"], "category_short": "Equity Mid Cap", "aum_label": "₹7,800 Cr"},
    {"code": "147622", "name": "Motilal Oswal Nifty Midcap 150 Index Direct Growth", "collection": ["mid_cap", "best_sip"], "category_short": "Equity Mid Cap", "aum_label": "₹2,150 Cr"},
    {"code": "152767", "name": "Kotak Nifty Midcap 50 Index Direct Growth", "collection": ["mid_cap"], "category_short": "Equity Mid Cap", "aum_label": "₹1,120 Cr"},
    {"code": "150313", "name": "UTI Nifty Midcap 150 Quality 50 Index Direct Growth", "collection": ["mid_cap"], "category_short": "Equity Mid Cap", "aum_label": "₹650 Cr"},
    # Small Cap
    {"code": "118778", "name": "Nippon India Small Cap Fund Direct Growth", "collection": ["high_return", "small_cap", "best_sip"], "category_short": "Equity Small Cap", "aum_label": "₹61,500 Cr"},
    {"code": "125497", "name": "SBI Small Cap Fund Direct Growth", "collection": ["small_cap", "best_sip"], "category_short": "Equity Small Cap", "aum_label": "₹33,400 Cr"},
    {"code": "120828", "name": "Quant Small Cap Fund Direct Growth", "collection": ["high_return", "small_cap"], "category_short": "Equity Small Cap", "aum_label": "₹26,800 Cr"},
    {"code": "125354", "name": "Axis Small Cap Fund Direct Growth", "collection": ["small_cap", "best_sip"], "category_short": "Equity Small Cap", "aum_label": "₹23,900 Cr"},
    {"code": "145206", "name": "Tata Small Cap Fund Direct Growth", "collection": ["small_cap", "high_return"], "category_short": "Equity Small Cap", "aum_label": "₹9,400 Cr"},
    {"code": "130503", "name": "HDFC Small Cap Fund Direct Growth", "collection": ["small_cap", "best_sip"], "category_short": "Equity Small Cap", "aum_label": "₹32,700 Cr"},
    {"code": "147946", "name": "Bandhan Small Cap Fund Direct Growth", "collection": ["high_return", "small_cap"], "category_short": "Equity Small Cap", "aum_label": "₹8,950 Cr"},
    # Flexi Cap / Large & Mid / Large Cap
    {"code": "122639", "name": "Parag Parikh Flexi Cap Fund Direct Growth", "collection": ["best_sip", "large_cap"], "category_short": "Equity Flexi Cap", "aum_label": "₹85,400 Cr"},
    {"code": "118955", "name": "HDFC Flexi Cap Fund Direct Growth", "collection": ["best_sip", "high_return", "large_cap"], "category_short": "Equity Flexi Cap", "aum_label": "₹66,200 Cr"},
    {"code": "120843", "name": "Quant Flexi Cap Fund Direct Growth", "collection": ["high_return", "large_cap"], "category_short": "Equity Flexi Cap", "aum_label": "₹7,300 Cr"},
    {"code": "130498", "name": "HDFC Large & Mid Cap Fund Direct Growth", "collection": ["best_sip", "large_cap"], "category_short": "Equity Large & MidCap", "aum_label": "₹23,100 Cr"},
    {"code": "120357", "name": "Invesco India Large & Mid Cap Fund Direct Growth", "collection": ["high_return", "best_sip", "large_cap"], "category_short": "Equity Large & MidCap", "aum_label": "₹6,350 Cr"},
    {"code": "147704", "name": "Motilal Oswal Large and Midcap Fund Direct Growth", "collection": ["high_return", "large_cap", "mid_cap"], "category_short": "Equity Large & MidCap", "aum_label": "₹7,900 Cr"},
    {"code": "118278", "name": "Canara Robeco Large and Mid Cap Fund Direct Growth", "collection": ["best_sip", "large_cap"], "category_short": "Equity Large & MidCap", "aum_label": "₹24,500 Cr"},
    {"code": "120586", "name": "ICICI Prudential Large Cap Fund Direct Growth", "collection": ["large_cap", "best_sip"], "category_short": "Equity Large Cap", "aum_label": "₹64,100 Cr"},
    {"code": "119598", "name": "SBI Large Cap Fund Direct Growth", "collection": ["large_cap", "best_sip"], "category_short": "Equity Large Cap", "aum_label": "₹50,200 Cr"},
    {"code": "118825", "name": "Mirae Asset Large Cap Fund Direct Growth", "collection": ["large_cap", "best_sip"], "category_short": "Equity Large Cap", "aum_label": "₹39,800 Cr"},
    {"code": "143341", "name": "UTI Nifty Next 50 Index Fund Direct Growth", "collection": ["large_cap"], "category_short": "Equity Index", "aum_label": "₹4,400 Cr"},
    {"code": "149288", "name": "HDFC Nifty Next 50 Index Fund Direct Growth", "collection": ["large_cap"], "category_short": "Equity Index", "aum_label": "₹1,650 Cr"},
    {"code": "151739", "name": "UTI Nifty 500 Value 50 Index Fund Direct Growth", "collection": ["large_cap"], "category_short": "Equity Index", "aum_label": "₹890 Cr"},
    # Hybrid / Short Term / Emergency / Liquid
    {"code": "118968", "name": "HDFC Balanced Advantage Fund Direct Growth", "collection": ["best_sip", "short_term"], "category_short": "Hybrid Dynamic", "aum_label": "₹94,600 Cr"},
    {"code": "120377", "name": "ICICI Prudential Balanced Advantage Direct Growth", "collection": ["best_sip", "short_term"], "category_short": "Hybrid Dynamic", "aum_label": "₹60,400 Cr"},
    {"code": "148958", "name": "Parag Parikh Conservative Hybrid Direct Growth", "collection": ["short_term"], "category_short": "Hybrid Conservative", "aum_label": "₹2,350 Cr"},
    {"code": "119771", "name": "Kotak Arbitrage Fund Direct Growth", "collection": ["short_term"], "category_short": "Hybrid Arbitrage", "aum_label": "₹56,800 Cr"},
    {"code": "119574", "name": "SBI Arbitrage Fund Direct Growth", "collection": ["short_term"], "category_short": "Hybrid Arbitrage", "aum_label": "₹31,200 Cr"},
    {"code": "120364", "name": "ICICI Prudential Arbitrage Fund Direct Growth", "collection": ["short_term"], "category_short": "Hybrid Arbitrage", "aum_label": "₹24,600 Cr"},
    {"code": "119766", "name": "Kotak Liquid Fund Direct Growth", "collection": ["short_term"], "category_short": "Debt Liquid", "aum_label": "₹37,400 Cr"},
    {"code": "120197", "name": "ICICI Prudential Liquid Fund Direct Growth", "collection": ["short_term"], "category_short": "Debt Liquid", "aum_label": "₹49,800 Cr"},
    {"code": "119091", "name": "HDFC Liquid Fund Direct Growth", "collection": ["short_term"], "category_short": "Debt Liquid", "aum_label": "₹68,500 Cr"},
    {"code": "119800", "name": "SBI Liquid Fund Direct Growth", "collection": ["short_term"], "category_short": "Debt Liquid", "aum_label": "₹63,100 Cr"},
    # Tax Saver (ELSS)
    {"code": "135781", "name": "Mirae Asset ELSS Tax Saver Fund Direct Growth", "collection": ["tax_saver", "best_sip"], "category_short": "Equity ELSS", "aum_label": "₹24,900 Cr"},
    {"code": "147481", "name": "Parag Parikh ELSS Tax Saver Fund Direct Growth", "collection": ["tax_saver", "best_sip"], "category_short": "Equity ELSS", "aum_label": "₹4,450 Cr"},
    {"code": "119242", "name": "DSP ELSS Tax Saver Fund Direct Growth", "collection": ["tax_saver", "best_sip"], "category_short": "Equity ELSS", "aum_label": "₹16,800 Cr"},
    {"code": "119060", "name": "HDFC ELSS Tax Saver Fund Direct Growth", "collection": ["tax_saver"], "category_short": "Equity ELSS", "aum_label": "₹15,900 Cr"},
    {"code": "120847", "name": "Quant ELSS Tax Saver Fund Direct Growth", "collection": ["tax_saver", "high_return"], "category_short": "Equity ELSS", "aum_label": "₹10,400 Cr"},
    # Gold & Silver Commodities
    {"code": "119788", "name": "SBI Gold Fund Direct Growth", "collection": ["gold_silver"], "category_short": "Commodities Gold", "aum_label": "₹2,800 Cr"},
    {"code": "118663", "name": "Nippon India Gold Savings Fund Direct Growth", "collection": ["gold_silver"], "category_short": "Commodities Gold", "aum_label": "₹2,350 Cr"},
    {"code": "119132", "name": "HDFC Gold ETF Fund of Fund Direct Growth", "collection": ["gold_silver"], "category_short": "Commodities Gold", "aum_label": "₹2,600 Cr"},
    {"code": "151603", "name": "Kotak Silver ETF Fund of Fund Direct Growth", "collection": ["gold_silver", "high_return"], "category_short": "Commodities Silver", "aum_label": "₹1,180 Cr"},
    {"code": "149760", "name": "Nippon India Silver ETF FOF Direct Growth", "collection": ["gold_silver", "high_return"], "category_short": "Commodities Silver", "aum_label": "₹1,450 Cr"},
    {"code": "149775", "name": "ICICI Prudential Silver ETF FOF Direct Growth", "collection": ["gold_silver", "high_return"], "category_short": "Commodities Silver", "aum_label": "₹1,320 Cr"},
    {"code": "154078", "name": "Axis Gold and Silver Passive FOF Direct Growth", "collection": ["gold_silver"], "category_short": "Commodities Gold/Silver", "aum_label": "₹420 Cr"},
]


def _parse_mf_date(date_str: str) -> Optional[datetime]:
    try:
        return datetime.strptime(date_str.strip(), "%d-%m-%Y")
    except Exception:
        return None


class MutualFundService:

    RISK_FREE_RATE = 6.5  # India G-Sec ~6.5% baseline

    @classmethod
    def search_funds(cls, query: str, limit: int = 15) -> List[Dict[str, Any]]:
        """Searches Indian Mutual Funds via AMFI/MFAPI, prioritizing Direct Growth plans cleanly."""
        q_clean = (query or "").strip()
        if not q_clean:
            return [
                {
                    "scheme_code": f["code"],
                    "scheme_name": f["name"],
                    "category_short": f["category_short"],
                    "plan_type": "Direct",
                }
                for f in CURATED_FUNDS[:limit]
            ]

        cache_key = f"{q_clean.lower()}_{limit}"
        if cache_key in mf_search_cache:
            return mf_search_cache[cache_key]

        results: List[Dict[str, Any]] = []
        try:
            url = f"https://api.mfapi.in/mf/search?q={urllib.parse.quote(q_clean)}"
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=6) as resp:
                raw_items = json.loads(resp.read().decode())

            scored = []
            for item in raw_items:
                s_name = item.get("schemeName", "")
                s_code = str(item.get("schemeCode", ""))
                low = s_name.lower()

                is_direct = "direct" in low
                is_idcw = any(k in low for k in ("idcw", "dividend", "payout", "reinvestment", "bonus"))
                is_growth = "growth" in low and not is_idcw

                # Rank Direct + Growth on top, Regular Growth next, IDCW plans last
                score = 0
                if is_direct and is_growth:
                    score = 100
                elif is_growth:
                    score = 60
                elif is_direct:
                    score = 40
                else:
                    score = 10

                scored.append((score, {
                    "scheme_code": s_code,
                    "scheme_name": s_name,
                    "plan_type": "Direct" if is_direct else "Regular",
                    "option_type": "IDCW" if is_idcw else "Growth",
                }))

            scored.sort(key=lambda x: x[0], reverse=True)
            results = [item for _, item in scored[:limit]]
        except Exception as e:
            logger.error(f"MF search error for '{q_clean}': {e}")

        mf_search_cache[cache_key] = results
        return results

    @classmethod
    def get_fund_analysis(cls, scheme_code: str, include_chart: bool = True) -> Optional[Dict[str, Any]]:
        """
        Fetches full daily NAV history from api.mfapi.in and evaluates:
        - Returns (1M, 6M, 1Y, 3Y CAGR, 5Y CAGR)
        - Rolling return consistency
        - Max Drawdown %, Annualized Volatility %, Sharpe Ratio
        - Direct vs Regular check
        - Situation & Horizon Recommendation ('PICK FOR LONG TERM', 'PICK FOR SHORT TERM', 'CAUTION', 'AVOID')
        """
        code = str(scheme_code).strip()
        cache_key = f"{code}_{include_chart}"
        if cache_key in mf_detail_cache:
            return mf_detail_cache[cache_key]

        try:
            url = f"https://api.mfapi.in/mf/{urllib.parse.quote(code)}"
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=8) as resp:
                raw = json.loads(resp.read().decode())

            meta = raw.get("meta") or {}
            nav_data = raw.get("data") or []
            if not meta or not nav_data:
                return None

            # Sort NAVs chronologically (oldest -> newest)
            parsed_navs = []
            for row in reversed(nav_data):
                dt = _parse_mf_date(row.get("date", ""))
                try:
                    nav_val = float(row.get("nav", 0))
                except Exception:
                    continue
                if dt and nav_val > 0:
                    parsed_navs.append((dt, row["date"], nav_val))

            if len(parsed_navs) < 5:
                return None

            latest_dt, latest_date_str, latest_nav = parsed_navs[-1]
            prev_nav = parsed_navs[-2][2] if len(parsed_navs) >= 2 else latest_nav
            day_change_pct = round(((latest_nav - prev_nav) / prev_nav) * 100, 2) if prev_nav > 0 else 0.0

            first_dt = parsed_navs[0][0]
            age_days = (latest_dt - first_dt).days
            age_years = round(age_days / 365.25, 1)

            # Helper to find closest NAV on or before target date
            def find_nav_at_days_ago(days: int) -> Optional[tuple]:
                target_dt = latest_dt - timedelta(days=days)
                if first_dt > target_dt + timedelta(days=15):
                    return None
                best = None
                for dt, _, nav in parsed_navs:
                    if dt <= target_dt:
                        best = (dt, nav)
                    else:
                        break
                if best is None and abs((first_dt - target_dt).days) <= 15:
                    best = (parsed_navs[0][0], parsed_navs[0][2])
                return best

            def calc_abs_return(days: int) -> Optional[float]:
                found = find_nav_at_days_ago(days)
                if not found or found[1] <= 0:
                    return None
                return round(((latest_nav - found[1]) / found[1]) * 100, 2)

            def calc_cagr(years: float) -> Optional[float]:
                found = find_nav_at_days_ago(int(years * 365.25))
                if not found or found[1] <= 0:
                    return None
                actual_yrs = max((latest_dt - found[0]).days / 365.25, 0.5)
                if actual_yrs < years - 0.15:
                    return None
                cagr = ((latest_nav / found[1]) ** (1.0 / actual_yrs) - 1.0) * 100
                return round(cagr, 2)

            ret_1m = calc_abs_return(30)
            ret_6m = calc_abs_return(182)
            ret_1y = calc_abs_return(365)
            ret_3y = calc_cagr(3.0)
            ret_5y = calc_cagr(5.0)

            # Calculate Risk Metrics over up to last 3 years (~750 trading days)
            recent_window = parsed_navs[-750:]
            daily_returns = []
            peak = recent_window[0][2]
            max_drawdown_pct = 0.0

            for idx, (_, _, nav) in enumerate(recent_window):
                if nav > peak:
                    peak = nav
                dd = ((nav - peak) / peak) * 100
                if dd < max_drawdown_pct:
                    max_drawdown_pct = dd
                if idx > 0:
                    prev = recent_window[idx - 1][2]
                    if prev > 0:
                        daily_returns.append((nav - prev) / prev)

            max_drawdown_pct = round(abs(max_drawdown_pct), 2)

            volatility_pct = 0.0
            if len(daily_returns) >= 20:
                mean_r = sum(daily_returns) / len(daily_returns)
                var = sum((r - mean_r) ** 2 for r in daily_returns) / (len(daily_returns) - 1)
                volatility_pct = round(math.sqrt(var) * math.sqrt(252) * 100, 2)

            ref_return = ret_3y if ret_3y is not None else (ret_1y if ret_1y is not None else 0.0)
            sharpe_ratio = round((ref_return - cls.RISK_FREE_RATE) / volatility_pct, 2) if volatility_pct > 0.3 else 1.0

            # Rolling 1Y Consistency over last 5 years (~1250 points)
            rolling_pos_pct = None
            rolling_win_count = 0
            if len(parsed_navs) >= 260:
                lookback_navs = parsed_navs[-1250:]
                positive_1y = 0
                total_1y = 0
                # Sample every ~15 trading days for fast rolling calculation
                for i in range(250, len(lookback_navs), 10):
                    curr_val = lookback_navs[i][2]
                    prev_yr_val = lookback_navs[i - 250][2]
                    if prev_yr_val > 0:
                        total_1y += 1
                        if curr_val > prev_yr_val:
                            positive_1y += 1
                if total_1y > 0:
                    rolling_pos_pct = round((positive_1y / total_1y) * 100, 1)
                    rolling_win_count = total_1y

            # Evaluate Scheme Profile & Situational Suitability
            scheme_name = meta.get("scheme_name", "")
            category_raw = meta.get("scheme_category", "")
            fund_house = meta.get("fund_house", "")

            low_name = scheme_name.lower()
            is_direct = "direct" in low_name
            is_idcw = any(k in low_name for k in ("idcw", "dividend", "payout", "reinvestment"))

            profile = cls._evaluate_fund_situation(
                scheme_name=scheme_name,
                category_raw=category_raw,
                is_direct=is_direct,
                is_idcw=is_idcw,
                age_years=age_years,
                ret_1y=ret_1y,
                ret_3y=ret_3y,
                ret_5y=ret_5y,
                max_drawdown_pct=max_drawdown_pct,
                volatility_pct=volatility_pct,
                sharpe_ratio=sharpe_ratio,
                rolling_pos_pct=rolling_pos_pct,
            )

            # Downsampled chart data (up to last 3 years ~120 points)
            chart_points = []
            if include_chart:
                chart_source = parsed_navs[-750:] if len(parsed_navs) > 750 else parsed_navs
                step = max(1, len(chart_source) // 110)
                sampled = chart_source[::step]
                if sampled[-1] != chart_source[-1]:
                    sampled.append(chart_source[-1])
                for dt, d_str, nav in sampled:
                    chart_points.append({
                        "date": dt.strftime("%Y-%m-%d"),
                        "label": dt.strftime("%b '%y"),
                        "nav": round(nav, 2),
                    })

            result = {
                "scheme_code": code,
                "scheme_name": scheme_name,
                "fund_house": fund_house,
                "category": category_raw,
                "category_short": profile["category_short"],
                "plan_type": "Direct" if is_direct else "Regular",
                "option_type": "IDCW" if is_idcw else "Growth",
                "latest_nav": round(latest_nav, 2),
                "latest_date": latest_date_str,
                "day_change_percent": day_change_pct,
                "fund_age_years": age_years,
                "returns": {
                    "ret_1m": ret_1m,
                    "ret_6m": ret_6m,
                    "ret_1y": ret_1y,
                    "ret_3y": ret_3y,
                    "ret_5y": ret_5y,
                },
                "risk_metrics": {
                    "max_drawdown_pct": max_drawdown_pct,
                    "volatility_pct": volatility_pct,
                    "sharpe_ratio": sharpe_ratio,
                    "risk_level": profile["risk_level"],
                    "rolling_1y_positive_pct": rolling_pos_pct,
                    "rolling_windows_checked": rolling_win_count,
                },
                "recommendation": {
                    "verdict": profile["verdict"],
                    "verdict_badge": profile["verdict_badge"],
                    "quality_score": profile["quality_score"],
                    "ideal_horizon": profile["ideal_horizon"],
                    "summary": profile["summary"],
                    "best_situations": profile["best_situations"],
                    "avoid_situations": profile["avoid_situations"],
                    "pros": profile["pros"],
                    "cons": profile["cons"],
                },
                "chart": chart_points,
            }

            mf_detail_cache[cache_key] = result
            return result

        except Exception as e:
            logger.error(f"Error analyzing MF scheme {code}: {e}")
            return None

    @classmethod
    def _evaluate_fund_situation(
        cls,
        scheme_name: str,
        category_raw: str,
        is_direct: bool,
        is_idcw: bool,
        age_years: float,
        ret_1y: Optional[float],
        ret_3y: Optional[float],
        ret_5y: Optional[float],
        max_drawdown_pct: float,
        volatility_pct: float,
        sharpe_ratio: float,
        rolling_pos_pct: Optional[float],
    ) -> Dict[str, Any]:
        """Classifies a mutual fund's ideal investment situations, pros/cons, and verdict."""
        cat = f"{category_raw} {scheme_name}".lower()

        # 1. Category Classification -> Ideal Horizon & Risk
        if any(k in cat for k in ("liquid", "overnight", "money market", "ultra short", "low duration")):
            cat_short = "Debt / Liquid"
            ideal_horizon = "0 – 12 Months (Emergency / Parking)"
            risk_level = "Low"
            fund_type = "short_term"
        elif "arbitrage" in cat or "short duration" in cat or "conservative hybrid" in cat:
            cat_short = "Hybrid Arbitrage / Short Debt"
            ideal_horizon = "1 – 3 Years (Medium Term Safe)"
            risk_level = "Low to Moderate"
            fund_type = "medium_safe"
        elif any(k in cat for k in ("balanced advantage", "dynamic asset", "equity savings", "aggressive hybrid", "multi asset")):
            cat_short = "Hybrid Balanced"
            ideal_horizon = "3 – 5 Years (Moderate Growth)"
            risk_level = "Moderate"
            fund_type = "balanced"
        elif any(k in cat for k in ("small cap", "smallcap")):
            cat_short = "Equity Small Cap"
            ideal_horizon = "7+ Years (Aggressive SIP)"
            risk_level = "Very High"
            fund_type = "aggressive_equity"
        elif any(k in cat for k in ("mid cap", "midcap")):
            cat_short = "Equity Mid Cap"
            ideal_horizon = "5 – 7+ Years (High Growth SIP)"
            risk_level = "High"
            fund_type = "aggressive_equity"
        elif any(k in cat for k in ("defence", "pharma", "healthcare", "technology", "infra", "banking", "psu", "sectoral", "thematic")):
            cat_short = "Equity Sectoral / Thematic"
            ideal_horizon = "5+ Years (Tactical / Satellite)"
            risk_level = "Very High"
            fund_type = "thematic"
        elif "elss" in cat or "tax" in cat:
            cat_short = "Equity ELSS (Tax Saver)"
            ideal_horizon = "3+ Years (Sec 80C Lock-in)"
            risk_level = "High"
            fund_type = "core_equity"
        elif any(k in cat for k in ("gold", "silver", "commodity")):
            cat_short = "Commodities (Gold/Silver)"
            ideal_horizon = "3 – 5+ Years (Portfolio Hedge)"
            risk_level = "Moderate to High"
            fund_type = "commodity"
        elif any(k in cat for k in ("flexi cap", "multi cap", "multicap", "large & mid", "large and mid", "focused", "value", "contra")):
            cat_short = "Equity Flexi / Multi Cap"
            ideal_horizon = "5+ Years (Core SIP Wealth)"
            risk_level = "High"
            fund_type = "core_equity"
        else:
            cat_short = "Equity Large Cap / Index"
            ideal_horizon = "3 – 5+ Years (Steady Wealth)"
            risk_level = "Moderate to High"
            fund_type = "core_equity"

        # 2. Score Calculation (0-100)
        score = 62.0
        pros: List[str] = []
        cons: List[str] = []

        if is_direct:
            score += 8
            pros.append("Direct Plan: Zero distributor commission keeps 100% compounding for you")
        else:
            score -= 16
            cons.append("Regular Plan warning: ~0.8%–1.2%/yr hidden broker commission reduces returns — pick Direct Plan instead")

        if is_idcw:
            score -= 10
            cons.append("IDCW (Dividend) option interrupts compounding and is tax-inefficient vs Growth option")

        # Return checks based on fund type
        if fund_type in ("short_term", "medium_safe"):
            if ret_1y is not None and ret_1y >= 6.5:
                score += 12
                pros.append(f"Steady 1Y yield of +{ret_1y:.2f}% beats typical savings accounts")
            elif ret_1y is not None and ret_1y < 5.0:
                score -= 8
                cons.append(f"Subdued 1Y yield of {ret_1y:.2f}% relative to category peers")
            if max_drawdown_pct <= 2.0:
                score += 10
                pros.append(f"Capital protection: Max historical dip was only -{max_drawdown_pct:.2f}%")
        else:
            if ret_3y is not None:
                if ret_3y >= 18.0:
                    score += 14
                    pros.append(f"Strong 3Y CAGR of +{ret_3y:.2f}% shows sustained outperformance")
                elif ret_3y >= 13.0:
                    score += 8
                    pros.append(f"Healthy 3Y CAGR of +{ret_3y:.2f}%")
                elif ret_3y < 9.0:
                    score -= 12
                    cons.append(f"Underperforming 3Y CAGR ({ret_3y:.2f}%) relative to risk-free + inflation")
            if ret_5y is not None and ret_5y >= 15.0:
                score += 6
                pros.append(f"Proven 5Y CAGR track record (+{ret_5y:.2f}%) across market cycles")

            if sharpe_ratio >= 1.0:
                score += 8
                pros.append(f"Strong Sharpe Ratio ({sharpe_ratio:.2f}) — high return per unit of volatility")
            elif sharpe_ratio < 0.4 and age_years >= 2.0:
                score -= 8
                cons.append(f"Low Sharpe Ratio ({sharpe_ratio:.2f}) — volatility isn't adequately rewarded")

            if max_drawdown_pct >= 30.0:
                score -= 6
                cons.append(f"High crash drawdown risk: Previously fell -{max_drawdown_pct:.1f}% from peak")
            elif max_drawdown_pct <= 15.0 and age_years >= 2.5:
                score += 5
                pros.append(f"Controlled downside: Max peak-to-trough fall limited to -{max_drawdown_pct:.1f}%")

        if rolling_pos_pct is not None:
            if rolling_pos_pct >= 85.0:
                score += 6
                pros.append(f"High consistency: Positive in {rolling_pos_pct:.0f}% of rolling 1Y periods")
            elif rolling_pos_pct < 60.0:
                score -= 6
                cons.append(f"Volatile consistency: Positive in only {rolling_pos_pct:.0f}% of rolling 1Y periods")

        if age_years < 1.5:
            cons.append(f"Young fund ({age_years} yrs old) — limited multi-cycle track record yet")

        quality_score = int(max(15, min(98, round(score))))

        # 3. Situational Best/Avoid Lists
        if fund_type == "short_term":
            best_situations = [
                "Parking emergency fund or idle cash for 1 week to 12 months",
                "Zero-drama capital safety when you cannot afford market crashes",
                "Staging lumpsum money before STP into equity funds"
            ]
            avoid_situations = [
                "Long-term 5–10 year wealth building (returns roughly match inflation)",
                "Looking for 12%+ aggressive capital appreciation"
            ]
        elif fund_type == "medium_safe":
            best_situations = [
                "Goals 1–3 years away (wedding, car purchase, home downpayment)",
                "Lower-tax short-term parking (Arbitrage funds carry equity taxation benefits)"
            ]
            avoid_situations = [
                "Aggressive 5+ year wealth maximization"
            ]
        elif fund_type == "balanced":
            best_situations = [
                "First-time investors wanting smoother equity exposure (3–5+ yrs)",
                "Lumpsum investing when markets feel expensive (auto-rebalances debt & equity)"
            ]
            avoid_situations = [
                "Money needed strictly within 12 months"
            ]
        elif fund_type == "aggressive_equity":
            best_situations = [
                "Long-term monthly SIP (5–10+ years) for high compounding",
                "Investors comfortable holding calmly through 20%–35% temporary crashes"
            ]
            avoid_situations = [
                "Short-term goals under 3 years (high risk of capital loss during market dips)",
                "Lumpsum investment if you panic during sharp corrections"
            ]
        elif fund_type == "thematic":
            best_situations = [
                "Satellite allocation (max 10%–15% of portfolio) if you believe in that sector cycle",
                "5+ year horizon to ride out sector slowdowns"
            ]
            avoid_situations = [
                "Core / primary portfolio holding (sector concentration risk)",
                "Short-term trading or goals under 3 years"
            ]
        elif fund_type == "commodity":
            best_situations = [
                "Diversifying 5%–15% of portfolio as a hedge against inflation & market crashes",
                "3–5+ year holding without physical gold storage hassles"
            ]
            avoid_situations = [
                "Expecting steady linear annual growth or 100% portfolio allocation"
            ]
        else:  # core_equity
            best_situations = [
                "Core portfolio anchor via monthly SIP for 5+ years",
                "Tax saving under Sec 80C (for ELSS plans with 3-yr lock-in)" if "elss" in cat else "Balanced long-term equity compounding with lower churn"
            ]
            avoid_situations = [
                "Emergency money or short-term needs under 2–3 years",
                "Guaranteed fixed-return expectations"
            ]

        # 4. Final Verdict Determination
        if not is_direct:
            verdict = "SWITCH TO DIRECT"
            verdict_badge = "warning"
            summary = "Fund strategy may be good, but this Regular Plan loses ~1%/yr to commissions. Pick the Direct Growth version."
        elif quality_score >= 76:
            if fund_type in ("short_term", "medium_safe"):
                verdict = "PICK FOR SHORT TERM"
                summary = f"Reliable low-volatility fund ideal for {ideal_horizon.lower()} with strong capital safety."
            elif fund_type == "balanced":
                verdict = "PICK FOR MEDIUM TERM"
                summary = f"Well-balanced risk-adjusted returns (Sharpe {sharpe_ratio:.2f}) suited for 3–5 year goals."
            else:
                verdict = "PICK FOR LONG TERM"
                summary = f"High-conviction fund for {ideal_horizon.lower()} backed by strong CAGR and risk-adjusted metrics."
            verdict_badge = "success"
        elif quality_score >= 58:
            verdict = "PICK WITH CAUTION"
            verdict_badge = "warning"
            summary = f"Decent fit for {ideal_horizon.lower()}, though check flagged volatility/consistency notes before committing."
        else:
            verdict = "AVOID / WEAK METRICS"
            verdict_badge = "danger"
            summary = "Subdued risk-adjusted returns or excessive fee/drawdown drag — consider stronger Direct peers."

        return {
            "category_short": cat_short,
            "ideal_horizon": ideal_horizon,
            "risk_level": risk_level,
            "verdict": verdict,
            "verdict_badge": verdict_badge,
            "quality_score": quality_score,
            "summary": summary,
            "best_situations": best_situations,
            "avoid_situations": avoid_situations,
            "pros": pros,
            "cons": cons,
        }

    @classmethod
    def get_explore_collections(cls, collection: str = "all") -> Dict[str, Any]:
        """
        Fetches live/cached metrics across curated Indian Mutual Fund collections:
        - Popular Funds / High Return / Best SIP / Short-Term Safe / Large Cap / Mid Cap / Small Cap / ELSS / Gold
        """
        col_key = collection.lower().strip() or "all"
        if col_key in mf_explore_cache:
            return mf_explore_cache[col_key]

        target_funds = (
            CURATED_FUNDS if col_key == "all"
            else [f for f in CURATED_FUNDS if col_key in f.get("collection", [])]
        )
        if not target_funds:
            target_funds = CURATED_FUNDS

        enriched: List[Dict[str, Any]] = []
        with concurrent.futures.ThreadPoolExecutor(max_workers=16) as executor:
            future_to_meta = {
                executor.submit(cls.get_fund_analysis, f["code"], False): f
                for f in target_funds
            }
            done, _ = concurrent.futures.wait(future_to_meta.keys(), timeout=12.0)
            for fut in done:
                meta_cfg = future_to_meta[fut]
                try:
                    data = fut.result()
                    if data:
                        enriched.append({
                            "scheme_code": data["scheme_code"],
                            "scheme_name": meta_cfg["name"],
                            "fund_house": data["fund_house"],
                            "category_short": meta_cfg["category_short"],
                            "aum_label": meta_cfg["aum_label"],
                            "collections": meta_cfg["collection"],
                            "latest_nav": data["latest_nav"],
                            "ret_1y": data["returns"]["ret_1y"],
                            "ret_3y": data["returns"]["ret_3y"],
                            "ret_5y": data["returns"]["ret_5y"],
                            "fund_age_years": data["fund_age_years"],
                            "verdict": data["recommendation"]["verdict"],
                            "verdict_badge": data["recommendation"]["verdict_badge"],
                            "quality_score": data["recommendation"]["quality_score"],
                            "ideal_horizon": data["recommendation"]["ideal_horizon"],
                            "risk_level": data["risk_metrics"]["risk_level"],
                        })
                except Exception as e:
                    logger.debug(f"MF collection item skipped: {e}")

        # Sort highest 3Y return first (fallback 1Y)
        enriched.sort(key=lambda x: (x.get("ret_3y") if x.get("ret_3y") is not None else -999, x.get("ret_1y") or -999), reverse=True)

        collections_meta = [
            {"id": "high_return", "label": "High return", "subtitle": "Funds with strong returns over 3–5 years", "icon": "trending"},
            {"id": "best_sip", "label": "Best SIP funds", "subtitle": "Consistent long-term wealth builders for 5+ yr SIPs", "icon": "sip"},
            {"id": "short_term", "label": "Short-Term Safe", "subtitle": "Liquid, Arbitrage & Hybrid for 0–3 year goals", "icon": "shield"},
            {"id": "large_cap", "label": "Large Cap", "subtitle": "Steady bluechip market leaders", "icon": "building"},
            {"id": "mid_cap", "label": "Mid Cap", "subtitle": "High-growth emerging companies (5–7+ yrs)", "icon": "layers"},
            {"id": "small_cap", "label": "Small Cap", "subtitle": "Aggressive wealth creators (7+ yrs)", "icon": "flame"},
            {"id": "tax_saver", "label": "Tax Saver (ELSS)", "subtitle": "Save Sec 80C tax with 3-yr lock-in", "icon": "percent"},
            {"id": "gold_silver", "label": "Gold & Hedge", "subtitle": "Inflation & market crash protection", "icon": "coins"},
        ]

        payload = {
            "collection": col_key,
            "collections_meta": collections_meta,
            "count": len(enriched),
            "funds": enriched,
        }
        if len(enriched) >= 3:
            mf_explore_cache[col_key] = payload
        return payload
