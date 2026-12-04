import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Share2,
  Check,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import type { StockAnalysisResponse, DeepCheckResponse } from '../types';
import { CompanyLogo } from './CompanyLogo';
import { TechnicalChart } from './TechnicalChart';
import { FundamentalGrid } from './FundamentalGrid';
import { ValuationMeter } from './ValuationMeter';
import { DeepCheckPanel } from './DeepCheckPanel';
import { isIndianMarketOpen } from '../utils/marketHours';
import { API_BASE_URL } from '../config';

interface StockDetailViewProps {
  stock: StockAnalysisResponse;
  onBack: () => void;
  isWatchlisted: boolean;
  onToggleWatchlist: () => void;
}

export const StockDetailView: React.FC<StockDetailViewProps> = ({
  stock,
  onBack,
  isWatchlisted,
  onToggleWatchlist,
}) => {
  const [copied, setCopied] = useState<boolean>(false);
  const [showValuationInsights, setShowValuationInsights] = useState<boolean>(false);

  // Automatic background quality checks (merged into 1 clear Suggestion for the user)
  const [deepCheckData, setDeepCheckData] = useState<DeepCheckResponse | null>(null);
  const [deepCheckLoading, setDeepCheckLoading] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    setDeepCheckData(null);

    const runBackgroundChecks = async () => {
      setDeepCheckLoading(true);
      try {
        const params = new URLSearchParams({
          name: stock.name,
          base_verdict: stock.valuation.verdict,
          sector: stock.sector || '',
        });
        const res = await fetch(
          `${API_BASE_URL}/api/stock/${encodeURIComponent(stock.symbol)}/deep-check?${params.toString()}`
        );
        if (res.ok && !cancelled) {
          const json: DeepCheckResponse = await res.json();
          setDeepCheckData(json);
        }
      } catch {
        // Silent background fallback — baseline valuation suggestion remains intact
      } finally {
        if (!cancelled) {
          setDeepCheckLoading(false);
        }
      }
    };

    runBackgroundChecks();
    return () => {
      cancelled = true;
    };
  }, [stock.symbol, stock.name, stock.valuation.verdict, stock.sector]);

  const isPos = stock.change >= 0;
  const valuation = stock.valuation;
  const mos = valuation.margin_of_safety_percent;
  const isMoSPos = mos > 0;
  const low52 = stock.low_52 ?? stock.current_price * 0.8;
  const high52 = stock.high_52 ?? stock.current_price * 1.2;
  const rangeSpan = high52 - low52;
  const positionPercent = rangeSpan > 0
    ? Math.min(Math.max(((stock.current_price - low52) / rangeSpan) * 100, 0), 100)
    : 50;

  // Compute ONE unambiguous stock suggestion (never two conflicting verdicts or test scores)
  const finalSuggestion: {
    label: 'BUY' | 'HOLD / WAIT' | 'AVOID';
    badge: 'success' | 'warning' | 'danger';
    reason: string;
  } = (() => {
    if (deepCheckData) {
      const raw = (deepCheckData.adjusted_verdict || '').toUpperCase();
      let label: 'BUY' | 'HOLD / WAIT' | 'AVOID' = 'HOLD / WAIT';
      let badge: 'success' | 'warning' | 'danger' = 'warning';

      if (raw === 'BUY' || raw.includes('HIGH-CONVICTION')) {
        label = 'BUY';
        badge = 'success';
      } else if (raw.includes('AVOID') || raw.includes('HIGH RISK') || raw === 'CURRENTLY EXPENSIVE') {
        label = 'AVOID';
        badge = 'danger';
      } else if (deepCheckData.adjusted_badge === 'danger') {
        label = 'AVOID';
        badge = 'danger';
      } else if (deepCheckData.adjusted_badge === 'success' && valuation.verdict === 'BEST BUY') {
        label = 'BUY';
        badge = 'success';
      }

      return {
        label,
        badge,
        reason: deepCheckData.adjusted_reason,
      };
    }

    if (valuation.verdict === 'BEST BUY') {
      return {
        label: 'BUY',
        badge: 'success',
        reason: `Trading below fair value estimate (₹${valuation.fair_value.toFixed(1)}, ${isMoSPos ? '+' : ''}${mos.toFixed(1)}% margin).`,
      };
    }
    if (valuation.verdict === 'CURRENTLY EXPENSIVE') {
      return {
        label: 'AVOID',
        badge: 'danger',
        reason: `Trading above fair value estimate (₹${valuation.fair_value.toFixed(1)}) — wait for valuation comfort.`,
      };
    }
    return {
      label: 'HOLD / WAIT',
      badge: 'warning',
      reason: `Trading near fair value (₹${valuation.fair_value.toFixed(1)}) — hold existing shares or wait for a dip.`,
    };
  })();

  const handleShare = async () => {
    const verdict = valuation.verdict;
    const fairVal = valuation.dcf_intrinsic_value ?? valuation.graham_number ?? stock.current_price;
    const shareText = `📊 *${stock.name} (${stock.display_symbol})* on Stockly:\n` +
      `• CMP: ₹${stock.current_price.toFixed(2)}\n` +
      `• Fair Value: ₹${fairVal.toFixed(2)}\n` +
      `• Verdict: ${verdict} (${mos > 0 ? '+' : ''}${mos.toFixed(1)}%)\n\n` +
      `Explore DCF Fair Value & Live IPOs:`;
    const cleanSlug = stock.symbol.replace(/\.NS$/i, '');
    const shareUrl = `https://main.dtvi3uv6gm2u7.amplifyapp.com/stocks/${encodeURIComponent(cleanSlug)}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: `${stock.name} - Valuation`,
          text: shareText,
          url: shareUrl,
        });
      } catch {
        // User cancelled share
      }
    } else {
      try {
        await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      } catch {
        // Fallback
      }
    }
  };

  return (
    <div className="space-y-3.5 sm:space-y-4 animate-in fade-in duration-200">
      {/* Primary Full-Screen Stock Header (Groww Style) */}
      <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-3.5 sm:p-5">
        {/* Compact Top Strip: Back Breadcrumb + Share / Watchlist Icon Actions */}
        <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-800/60">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/70 border border-slate-800 hover:bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold transition-all cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={handleShare}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/70 border border-slate-800 hover:bg-slate-800 text-slate-300 hover:text-white text-xs font-medium transition-colors cursor-pointer"
              title="Share analysis"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-teal-400" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Share'}</span>
            </button>

            <button
              onClick={onToggleWatchlist}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                isWatchlisted
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
              title={isWatchlisted ? 'Remove from Watchlist' : 'Add to Watchlist'}
            >
              {isWatchlisted ? (
                <BookmarkCheck className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Bookmark className="w-3.5 h-3.5" />
              )}
              <span>{isWatchlisted ? 'Watchlisted' : 'Watchlist'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Left: Logo & Company Name */}
          <div className="flex items-start gap-3">
            <CompanyLogo
              name={stock.name}
              symbol={stock.symbol}
              size="lg"
              className="rounded-xl border border-slate-800 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-2xl font-bold text-white tracking-tight">
                  {stock.name}
                </h1>
                <span className="text-[11px] font-medium text-slate-400">
                  {stock.exchange} • {stock.display_symbol}
                </span>
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                <span>{stock.sector}</span>
              </div>
            </div>
          </div>

          {/* Right: Live Price & 1D Change */}
          <div className="text-left md:text-right pt-2 md:pt-0 border-t md:border-t-0 border-slate-800/60">
            <div className="flex items-center gap-2 md:justify-end">
              <span className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                ₹{stock.current_price.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
              {isIndianMarketOpen() ? (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-950/60 text-emerald-300 border border-emerald-800/60 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  LIVE
                </span>
              ) : (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-800/80 text-slate-400 shrink-0">
                  Market Closed
                </span>
              )}
            </div>
            <div className={`text-xs sm:text-sm font-semibold flex items-center gap-1.5 md:justify-end mt-0.5 ${
              isPos ? 'text-teal-400' : 'text-rose-400'
            }`}>
              <span>{isPos ? '+' : ''}₹{stock.change.toFixed(2)}</span>
              <span>({isPos ? '+' : ''}{stock.change_percent.toFixed(2)}%)</span>
              <span className="text-slate-500 text-[11px] font-normal">• 1D</span>
            </div>
          </div>
        </div>

        {/* Section 1 Unified Stock Suggestion */}
        <div className="mt-3.5 pt-3 border-t border-slate-800/80 space-y-2">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-xs text-slate-400 font-medium">Stock Suggestion:</span>
              <span
                className={`text-xs sm:text-sm font-bold px-3 py-0.5 rounded-lg border ${
                  finalSuggestion.badge === 'success'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : finalSuggestion.badge === 'danger'
                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                }`}
              >
                {finalSuggestion.label}
              </span>
              {deepCheckLoading && !deepCheckData && (
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                  <Loader2 className="w-3 h-3 animate-spin text-teal-400" />
                  <span>Verifying earnings & cash flow...</span>
                </span>
              )}
            </div>

            <div className="text-xs text-slate-300">
              Fair Value: <strong className="text-white">₹{valuation.fair_value.toFixed(1)}</strong>
              <span className="ml-1 text-slate-400">({isMoSPos ? '+' : ''}{mos.toFixed(1)}% Margin)</span>
            </div>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">{finalSuggestion.reason}</p>
        </div>

        {/* 52-Week Range (Numbers only on mobile/small screen; subtle bar on desktop) */}
        <div className="mt-4 pt-3.5 border-t border-slate-800/80">
          <div className="flex items-center justify-between text-[11px] text-slate-400 sm:mb-1.5">
            <span>52W Low: <strong className="text-slate-200 font-medium">₹{low52.toFixed(1)}</strong></span>
            <span className="text-slate-500 font-medium hidden sm:inline">52-Week Range</span>
            <span>52W High: <strong className="text-slate-200 font-medium">₹{high52.toFixed(1)}</strong></span>
          </div>
          <div className="hidden sm:block relative w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="absolute top-0 bottom-0 left-0 bg-slate-400 rounded-full"
              style={{ width: `${positionPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* 1. Primary Focus: Interactive Price & Technical Chart */}
      <TechnicalChart
        chartData={stock.chart}
        valuation={stock.valuation}
        currentPrice={stock.current_price}
      />

      {/* 2. Secondary Focus: Clean Fundamentals (Direct Groww Reference) */}
      <FundamentalGrid stock={stock} />

      {/* 3. Unified "Why This Suggestion?" Breakdown (Valuation + 4Q Earnings, Cash Flow, Promoter & News) */}
      <div className="bg-slate-900/40 border border-slate-800 rounded-2xl overflow-hidden transition-all">
        <button
          onClick={() => setShowValuationInsights(!showValuationInsights)}
          className="w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-left hover:bg-slate-850/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0" />
            <div className="min-w-0">
              <span className="text-xs sm:text-sm font-semibold text-white block truncate">
                Why This Suggestion? (Valuation & Fundamental Breakdown)
              </span>
              <span className="text-[11px] text-slate-400 block truncate">
                Fair Value: ₹{valuation.fair_value.toFixed(1)} ({isMoSPos ? '+' : ''}{mos.toFixed(1)}% margin) • 4Q Trend, Cash Flow, Promoter & News
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span
              className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                finalSuggestion.badge === 'success'
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                  : finalSuggestion.badge === 'danger'
                  ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                  : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
              }`}
            >
              {finalSuggestion.label}
            </span>
            <div className="p-1 rounded-md text-slate-400 hover:text-white bg-slate-800">
              {showValuationInsights ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </div>
          </div>
        </button>

        {/* Expanded View of Valuation Meter + 4 Fundamental Checks */}
        {showValuationInsights && (
          <div className="p-4 sm:p-6 border-t border-slate-800 space-y-6 animate-in fade-in duration-200">
            <ValuationMeter
              valuation={stock.valuation}
              currency={stock.currency}
            />
            <div className="pt-4 border-t border-slate-800/80">
              <DeepCheckPanel data={deepCheckData} loading={deepCheckLoading} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
