import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Share2,
  Check,
  ChevronDown,
  ChevronUp,
  Sparkles,
  ShieldCheck,
  ShieldAlert,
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

  // Background Deep Quality Check state (Default mode remains Standard Valuation)
  const [deepCheckMode, setDeepCheckMode] = useState<boolean>(false);
  const [deepCheckData, setDeepCheckData] = useState<DeepCheckResponse | null>(null);
  const [deepCheckLoading, setDeepCheckLoading] = useState<boolean>(false);
  const [showDeepCheckDetails, setShowDeepCheckDetails] = useState<boolean>(false);

  const loadDeepCheck = async () => {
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
      if (res.ok) {
        const json: DeepCheckResponse = await res.json();
        setDeepCheckData(json);
      }
    } catch {
      // Silent background fallback
    } finally {
      setDeepCheckLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setDeepCheckData(null);
    setDeepCheckMode(false);
    setShowDeepCheckDetails(false);

    const runBackground = async () => {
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
        // Silent background fallback
      } finally {
        if (!cancelled) {
          setDeepCheckLoading(false);
        }
      }
    };

    runBackground();
    return () => {
      cancelled = true;
    };
  }, [stock.symbol]);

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

        {/* Section 1 Valuation Verdict: Standard by Default + Optional Deep Quality Check */}
        <div className="mt-3.5 pt-3 border-t border-slate-800/80 space-y-2.5">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-slate-400 font-medium">
                {deepCheckMode && deepCheckData ? 'Deep-Checked Verdict:' : 'Valuation Verdict:'}
              </span>
              {deepCheckMode && deepCheckData ? (
                <span className={`text-xs font-bold px-2.5 py-0.5 rounded-md ${
                  deepCheckData.adjusted_badge === 'success'
                    ? 'bg-teal-950/60 text-teal-300 border border-teal-800/50'
                    : deepCheckData.adjusted_badge === 'danger'
                    ? 'bg-rose-950/60 text-rose-300 border border-rose-800/50'
                    : 'bg-amber-950/60 text-amber-300 border border-amber-800/50'
                }`}>
                  {deepCheckData.adjusted_verdict}
                </span>
              ) : (
                <span className={`text-xs font-bold px-2.5 py-0.5 rounded-md ${
                  valuation.verdict === 'BEST BUY'
                    ? 'bg-teal-950/40 text-teal-300 border border-teal-800/40'
                    : valuation.verdict === 'CURRENTLY EXPENSIVE'
                    ? 'bg-rose-950/40 text-rose-300 border border-rose-800/40'
                    : 'bg-amber-950/40 text-amber-300 border border-amber-800/40'
                }`}>
                  {valuation.verdict}
                </span>
              )}

              {/* Prominent Toggle for Deep Test (4Q + Cash Flow + Promoter + News) */}
              <button
                type="button"
                onClick={() => {
                  const nextMode = !deepCheckMode;
                  setDeepCheckMode(nextMode);
                  if (nextMode) {
                    setShowDeepCheckDetails(true);
                    if (!deepCheckData && !deepCheckLoading) {
                      loadDeepCheck();
                    }
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border text-xs font-bold transition-all cursor-pointer shadow-sm ${
                  deepCheckMode
                    ? 'bg-teal-500/20 border-teal-400/60 text-teal-200 ring-1 ring-teal-400/30'
                    : 'bg-amber-500/10 border-amber-500/40 text-amber-300 hover:bg-amber-500/20 hover:border-amber-400/60'
                }`}
                title="Toggle strict suggestion using 4Q trend, Operating Cash Flow vs Profit, Promoter holding & recent news"
              >
                {deepCheckLoading && !deepCheckData ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-300" />
                ) : (
                  <Sparkles className={`w-3.5 h-3.5 ${deepCheckMode ? 'text-teal-300' : 'text-amber-300'}`} />
                )}
                <span>
                  {deepCheckMode
                    ? `Deep Test: ON (${deepCheckData?.deep_quality_score ?? '--'}/100)`
                    : deepCheckLoading && !deepCheckData
                    ? 'Running Deep Test...'
                    : deepCheckData
                    ? `Deep Test (${deepCheckData.deep_quality_score}/100)`
                    : 'Run Deep Test'}
                </span>
              </button>
            </div>

            <div className="text-xs text-slate-300">
              Fair Value: <strong className="text-white">₹{valuation.fair_value.toFixed(1)}</strong>
              <span className="ml-1 text-slate-400">({isMoSPos ? '+' : ''}{mos.toFixed(1)}% Margin)</span>
            </div>
          </div>

          {deepCheckMode && deepCheckData && (
            <div className="text-[11px] text-slate-300 bg-slate-950/60 border border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between gap-2 flex-wrap">
              <span>
                <strong className="text-white">{deepCheckData.adjusted_action}:</strong> {deepCheckData.adjusted_reason}
              </span>
              <span className="text-slate-400 shrink-0">
                Standard Verdict: <strong className="text-slate-200">{valuation.verdict}</strong>
              </span>
            </div>
          )}
        </div>

        {/* 52-Week Range Slider (Subtle & Quiet) */}
        <div className="mt-4 pt-3.5 border-t border-slate-800/80">
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
            <span>52W Low: <strong className="text-slate-200 font-medium">₹{low52.toFixed(1)}</strong></span>
            <span className="text-slate-500 font-medium">52-Week Range</span>
            <span>52W High: <strong className="text-slate-200 font-medium">₹{high52.toFixed(1)}</strong></span>
          </div>
          <div className="relative w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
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

      {/* 3. OPTIONAL Valuation Insights & Recommendations (Collapsed by Default) */}
      <div className="bg-slate-900/40 border border-slate-800 rounded-2xl overflow-hidden transition-all">
        <button
          onClick={() => setShowValuationInsights(!showValuationInsights)}
          className="w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-left hover:bg-slate-850/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0" />
            <div className="min-w-0">
              <span className="text-xs sm:text-sm font-semibold text-white block truncate">
                Valuation Analysis & DCF Insights
              </span>
              <span className="text-[11px] text-slate-400 block truncate">
                Intrinsic value estimate: ₹{valuation.fair_value.toFixed(1)} ({isMoSPos ? '+' : ''}{mos.toFixed(1)}% margin)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
              valuation.verdict === 'BEST BUY'
                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                : valuation.verdict === 'CURRENTLY EXPENSIVE'
                ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
            }`}>
              {valuation.verdict}
            </span>
            <div className="p-1 rounded-md text-slate-400 hover:text-white bg-slate-800">
              {showValuationInsights ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </div>
          </div>
        </button>

        {/* Expanded View of Valuation Meter */}
        {showValuationInsights && (
          <div className="p-4 sm:p-6 border-t border-slate-800 animate-in fade-in duration-200">
            <ValuationMeter
              valuation={stock.valuation}
              currency={stock.currency}
            />
          </div>
        )}
      </div>

      {/* 4. Deep Quality Matrix (4Q Trend, Cash Flow Trap, Promoter & News) */}
      <div className="bg-slate-900/40 border border-slate-800 rounded-2xl overflow-hidden transition-all">
        <button
          onClick={() => setShowDeepCheckDetails(!showDeepCheckDetails)}
          className="w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-left hover:bg-slate-850/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {deepCheckData && deepCheckData.summary_counts.red_flags > 0 ? (
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <Sparkles className="w-4 h-4 text-teal-400 shrink-0" />
            )}
            <div className="min-w-0">
              <span className="text-xs sm:text-sm font-semibold text-white block truncate">
                Deep Quality Check (4Q Trend • Cash Flow • Promoter • News)
              </span>
              <span className="text-[11px] text-slate-400 block truncate">
                {deepCheckLoading && !deepCheckData
                  ? 'Running background check on quarterly profits, cash flow & latest headlines...'
                  : deepCheckData
                  ? `${deepCheckData.summary_counts.passed} Passed • ${deepCheckData.summary_counts.warnings} Caution • ${deepCheckData.summary_counts.red_flags} Red Flags`
                  : 'Inspect 4-quarter earnings, real cash conversion, promoter holding & recent news'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {deepCheckData && (
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                  deepCheckData.adjusted_badge === 'success'
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    : deepCheckData.adjusted_badge === 'danger'
                    ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                    : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                }`}
              >
                {deepCheckData.adjusted_verdict}
              </span>
            )}
            <div className="p-1 rounded-md text-slate-400 hover:text-white bg-slate-800">
              {showDeepCheckDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </div>
          </div>
        </button>

        {showDeepCheckDetails && (
          <div className="p-4 sm:p-6 border-t border-slate-800 animate-in fade-in duration-200">
            <DeepCheckPanel data={deepCheckData} loading={deepCheckLoading} />
          </div>
        )}
      </div>
    </div>
  );
};
