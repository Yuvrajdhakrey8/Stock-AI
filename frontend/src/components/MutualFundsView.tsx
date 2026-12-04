import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  SearchX,
  TrendingUp,
  CalendarCheck,
  ShieldCheck,
  Building2,
  Layers,
  Rocket,
  Receipt,
  Coins,
  ArrowUpDown,
  ArrowLeft,
  ChevronRight,
  Sparkles,
  Clock,
  AlertTriangle,
  RefreshCw,
  PieChart,
} from 'lucide-react';
import { API_BASE_URL } from '../config';
import type {
  MutualFundDetail,
  MutualFundExploreData,
  MutualFundSummary,
} from '../types';
import { MutualFundDetailView } from './MutualFundDetailView';

interface MutualFundsViewProps {
  selectedSchemeCode: string | null;
  selectedCollection: string | null;
  onSelectFund: (schemeCode: string) => void;
  onSelectCollection: (collectionId: string) => void;
  onBackFromFund: () => void;
  onBackFromCollection: () => void;
}

type SortKey = 'quality_score' | 'ret_1y' | 'ret_3y' | 'ret_5y';

const COLLECTION_ICONS: Record<string, React.ReactNode> = {
  high_return: <TrendingUp className="w-5 h-5 text-emerald-400" />,
  best_sip: <CalendarCheck className="w-5 h-5 text-sky-400" />,
  short_term: <ShieldCheck className="w-5 h-5 text-teal-400" />,
  large_cap: <Building2 className="w-5 h-5 text-indigo-400" />,
  mid_cap: <Layers className="w-5 h-5 text-violet-400" />,
  small_cap: <Rocket className="w-5 h-5 text-amber-400" />,
  tax_saver: <Receipt className="w-5 h-5 text-cyan-400" />,
  gold_silver: <Coins className="w-5 h-5 text-yellow-400" />,
};

const getVerdictClasses = (badge: 'success' | 'warning' | 'danger') => {
  if (badge === 'success') {
    return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
  }
  if (badge === 'danger') {
    return 'bg-rose-500/10 text-rose-400 border-rose-500/30';
  }
  return 'bg-amber-500/10 text-amber-400 border-amber-500/30';
};

const formatReturn = (val?: number | null) => {
  if (val === null || val === undefined || Number.isNaN(val)) return '--';
  return `${val > 0 ? '+' : ''}${val.toFixed(1)}%`;
};

export const MutualFundsView: React.FC<MutualFundsViewProps> = ({
  selectedSchemeCode,
  selectedCollection,
  onSelectFund,
  onSelectCollection,
  onBackFromFund,
  onBackFromCollection,
}) => {
  // Explore + Collection list state
  const [exploreData, setExploreData] = useState<MutualFundExploreData | null>(null);
  const [popularFunds, setPopularFunds] = useState<MutualFundSummary[]>([]);
  const [exploreLoading, setExploreLoading] = useState<boolean>(true);
  const [exploreError, setExploreError] = useState<string | null>(null);

  // Table sort & local filter state
  const [sortKey, setSortKey] = useState<SortKey>('ret_3y');
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [collectionFilter, setCollectionFilter] = useState<string>('');

  // Selected Mutual Fund detail state
  const [fundDetail, setFundDetail] = useState<MutualFundDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const activeCollectionQuery = selectedCollection || 'all';

  const fetchExploreCollection = async (collectionId: string) => {
    setExploreLoading(true);
    setExploreError(null);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/mf/explore?collection=${encodeURIComponent(collectionId)}`
      );
      if (!res.ok) {
        throw new Error('Unable to load mutual fund collections right now.');
      }
      const data: MutualFundExploreData = await res.json();
      setExploreData(data);
      if (collectionId === 'all' && data.funds.length > 0) {
        setPopularFunds(data.funds.slice(0, 4));
      } else if (popularFunds.length === 0 && data.funds.length > 0) {
        setPopularFunds(data.funds.slice(0, 4));
      }
    } catch (err: any) {
      setExploreError(err?.message || 'Unable to connect to Mutual Fund data service.');
    } finally {
      setExploreLoading(false);
    }
  };

  useEffect(() => {
    setCollectionFilter('');
    fetchExploreCollection(activeCollectionQuery);
  }, [activeCollectionQuery]);

  // Fetch single fund detail when selectedSchemeCode changes
  const fetchFundDetail = async (code: string) => {
    setDetailLoading(true);
    setDetailError(null);
    setFundDetail(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/mf/${encodeURIComponent(code)}`);
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({ detail: 'Fund not found' }));
        throw new Error(errBody.detail || 'Mutual fund details could not be loaded.');
      }
      const data: MutualFundDetail = await res.json();
      setFundDetail(data);
    } catch (err: any) {
      setDetailError(err?.message || 'Mutual fund details could not be loaded.');
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    if (selectedSchemeCode) {
      fetchFundDetail(selectedSchemeCode);
    } else {
      setFundDetail(null);
      setDetailError(null);
      setDetailLoading(false);
    }
  }, [selectedSchemeCode]);

  // Sorted + locally filtered collection funds
  const sortedFunds = useMemo(() => {
    if (!exploreData?.funds) return [];
    const filterTerm = collectionFilter.trim().toLowerCase();
    const filtered = filterTerm
      ? exploreData.funds.filter(
          (f) =>
            f.scheme_name.toLowerCase().includes(filterTerm) ||
            f.category_short.toLowerCase().includes(filterTerm) ||
            f.fund_house.toLowerCase().includes(filterTerm)
        )
      : [...exploreData.funds];

    filtered.sort((a, b) => {
      const aRaw = a[sortKey];
      const bRaw = b[sortKey];
      const aVal = aRaw === null || aRaw === undefined ? -999 : aRaw;
      const bVal = bRaw === null || bRaw === undefined ? -999 : bRaw;
      return sortAsc ? aVal - bVal : bVal - aVal;
    });
    return filtered;
  }, [exploreData, sortKey, sortAsc, collectionFilter]);

  const handleSortClick = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const activeCollectionMeta = useMemo(() => {
    if (activeCollectionQuery === 'all') {
      return {
        label: 'All Indian Mutual Funds',
        subtitle: 'Analyzed live for long-term SIP, short-term safety, Sharpe ratio & crash drawdown',
      };
    }
    const found = exploreData?.collections_meta?.find((c) => c.id === activeCollectionQuery);
    return (
      found || {
        label: 'Mutual Fund Collection',
        subtitle: 'Live AMFI NAV metrics & situational suitability',
      }
    );
  }, [activeCollectionQuery, exploreData]);

  // Shared full-width Funds Table renderer
  const renderFundsTable = (title: string, subtitle: string) => (
    <div className="bg-slate-900/70 border border-slate-800/80 rounded-2xl overflow-hidden">
      <div className="px-4 sm:px-5 py-4 border-b border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-white">{title}</h2>
          <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {selectedCollection && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={collectionFilter}
                onChange={(e) => setCollectionFilter(e.target.value)}
                placeholder="Filter this list..."
                className="pl-8 pr-3 py-1.5 bg-slate-950 border border-slate-800 focus:border-emerald-500/50 rounded-xl text-xs text-white placeholder-slate-500 outline-none w-44 sm:w-52"
              />
            </div>
          )}
          {exploreData && (
            <span className="text-[11px] font-semibold text-slate-400 bg-slate-950 border border-slate-800 px-2.5 py-1 rounded-lg">
              {sortedFunds.length} Direct Funds
            </span>
          )}
        </div>
      </div>

      {exploreLoading ? (
        <div className="p-6 space-y-3">
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div
              key={idx}
              className="h-14 rounded-xl bg-slate-800/40 animate-pulse border border-slate-800/50"
            />
          ))}
        </div>
      ) : exploreError ? (
        <div className="p-10 text-center space-y-3">
          <AlertTriangle className="w-7 h-7 text-amber-400 mx-auto" />
          <p className="text-sm font-medium text-white">{exploreError}</p>
          <button
            type="button"
            onClick={() => fetchExploreCollection(activeCollectionQuery)}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : sortedFunds.length === 0 ? (
        <div className="p-10 text-center space-y-2">
          <SearchX className="w-7 h-7 text-slate-500 mx-auto" />
          <p className="text-sm font-medium text-slate-300">No matching funds found in this collection.</p>
          {collectionFilter && (
            <button
              type="button"
              onClick={() => setCollectionFilter('')}
              className="text-xs text-emerald-400 hover:underline cursor-pointer"
            >
              Clear filter
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800/80 text-[11px] uppercase tracking-wider text-slate-400 bg-slate-950/40">
                <th className="py-3 px-4 font-semibold">Fund Name & Situation</th>
                <th className="py-3 px-3 text-right font-semibold">
                  <button
                    type="button"
                    onClick={() => handleSortClick('ret_1y')}
                    className={`inline-flex items-center gap-1 cursor-pointer hover:text-white ${
                      sortKey === 'ret_1y' ? 'text-emerald-400' : ''
                    }`}
                  >
                    <span>1Y</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right font-semibold">
                  <button
                    type="button"
                    onClick={() => handleSortClick('ret_3y')}
                    className={`inline-flex items-center gap-1 cursor-pointer hover:text-white ${
                      sortKey === 'ret_3y' ? 'text-emerald-400' : ''
                    }`}
                  >
                    <span>3Y</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right font-semibold hidden sm:table-cell">
                  <button
                    type="button"
                    onClick={() => handleSortClick('ret_5y')}
                    className={`inline-flex items-center gap-1 cursor-pointer hover:text-white ${
                      sortKey === 'ret_5y' ? 'text-emerald-400' : ''
                    }`}
                  >
                    <span>5Y</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 pr-4 pl-2 text-right font-semibold hidden md:table-cell">
                  <button
                    type="button"
                    onClick={() => handleSortClick('quality_score')}
                    className={`inline-flex items-center gap-1 cursor-pointer hover:text-white ${
                      sortKey === 'quality_score' ? 'text-emerald-400' : ''
                    }`}
                  >
                    <span>Verdict</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {sortedFunds.map((fund) => (
                <tr
                  key={fund.scheme_code}
                  onClick={() => onSelectFund(fund.scheme_code)}
                  className="hover:bg-slate-800/45 transition-colors cursor-pointer group"
                >
                  <td className="py-3.5 px-4">
                    <div className="space-y-1">
                      <div className="text-xs sm:text-sm font-semibold text-white group-hover:text-emerald-300 transition-colors leading-snug">
                        {fund.scheme_name}
                      </div>
                      <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-400">
                        <span>{fund.category_short}</span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1 text-slate-300">
                          <Clock className="w-3 h-3 text-slate-500" />
                          {fund.ideal_horizon}
                        </span>
                        <span
                          className={`md:hidden text-[10px] font-bold px-1.5 py-0.5 rounded border ${getVerdictClasses(
                            fund.verdict_badge
                          )}`}
                        >
                          {fund.verdict}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td
                    className={`py-3.5 px-3 text-right text-xs sm:text-sm font-semibold tabular-nums ${
                      fund.ret_1y === null || fund.ret_1y === undefined
                        ? 'text-slate-500'
                        : fund.ret_1y >= 0
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {formatReturn(fund.ret_1y)}
                  </td>
                  <td
                    className={`py-3.5 px-3 text-right text-xs sm:text-sm font-semibold tabular-nums ${
                      fund.ret_3y === null || fund.ret_3y === undefined
                        ? 'text-slate-500'
                        : fund.ret_3y >= 0
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {formatReturn(fund.ret_3y)}
                  </td>
                  <td
                    className={`py-3.5 px-3 text-right text-xs sm:text-sm font-semibold tabular-nums hidden sm:table-cell ${
                      fund.ret_5y === null || fund.ret_5y === undefined
                        ? 'text-slate-500'
                        : fund.ret_5y >= 0
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {formatReturn(fund.ret_5y)}
                  </td>
                  <td className="py-3.5 pr-4 pl-2 text-right hidden md:table-cell">
                    <span
                      className={`inline-block text-[10px] font-bold px-2 py-1 rounded-lg border whitespace-nowrap ${getVerdictClasses(
                        fund.verdict_badge
                      )}`}
                    >
                      {fund.verdict}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  // 1. Fund Detail Sub-Page (/mutual-funds/<schemeCode>)
  if (selectedSchemeCode) {
    if (detailLoading) {
      return (
        <div className="py-24 flex flex-col items-center justify-center gap-4 text-center">
          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
            <PieChart className="w-8 h-8 text-emerald-400 animate-pulse" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-white">Analyzing Mutual Fund NAV History</h3>
            <p className="text-xs text-slate-400">
              Checking rolling returns, max crash drawdown, Sharpe ratio & goal suitability...
            </p>
          </div>
        </div>
      );
    }

    if (detailError || !fundDetail) {
      return (
        <div className="py-20 text-center bg-slate-900/50 border border-slate-800 rounded-2xl max-w-xl mx-auto p-6 space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-slate-800/80 border border-slate-700/70 flex items-center justify-center mx-auto">
            <SearchX className="w-6 h-6 text-slate-400" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-white">Mutual Fund Not Found</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              We couldn&apos;t load live NAV details for this scheme right now. Please pick a fund from the
              Explore list or search by scheme name.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2.5 pt-1">
            <button
              onClick={onBackFromFund}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer border border-slate-700 transition-colors"
            >
              Back to Mutual Funds
            </button>
            <button
              onClick={() => fetchFundDetail(selectedSchemeCode)}
              className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        </div>
      );
    }

    return <MutualFundDetailView fund={fundDetail} onBack={onBackFromFund} />;
  }

  // 2. Collection Dedicated Sub-Page (/mutual-funds/collection/<collectionId>)
  if (selectedCollection) {
    return (
      <div className="space-y-5 animate-in fade-in duration-200">
        {/* Top Back Navigation & Collection Banner */}
        <div className="bg-slate-900/70 border border-slate-800/80 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={onBackFromCollection}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold transition-all cursor-pointer shrink-0 mt-0.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>

            <div className="flex items-center gap-3 min-w-0">
              {selectedCollection !== 'all' && (
                <div className="w-10 h-10 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center shrink-0">
                  {COLLECTION_ICONS[selectedCollection] || (
                    <PieChart className="w-5 h-5 text-emerald-400" />
                  )}
                </div>
              )}
              <div className="min-w-0">
                <h1 className="text-lg sm:text-2xl font-bold text-white truncate">
                  {activeCollectionMeta.label}
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">{activeCollectionMeta.subtitle}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width All Funds Table for Selected Collection */}
        {renderFundsTable(activeCollectionMeta.label, activeCollectionMeta.subtitle)}
      </div>
    );
  }

  // 3. Mutual Funds Explore Dashboard (/mutual-funds)
  return (
    <div className="space-y-5">
      {/* Compact Icon-First Header (Zero Duplicate Search Bar, Clean Mobile Layout) */}
      <div className="bg-slate-900/65 border border-slate-800/80 rounded-2xl px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center shrink-0">
            <PieChart className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg sm:text-xl font-bold text-white leading-tight">Mutual Funds</h1>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                AMFI Direct
              </span>
            </div>
          </div>
        </div>

        {/* Visual Icon Highlights (Replaces Wordy Paragraph on Mobile) */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-300 bg-slate-950/80 border border-slate-800 px-2.5 py-1 rounded-lg">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
            <span>Long-Term SIP</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-300 bg-slate-950/80 border border-slate-800 px-2.5 py-1 rounded-lg">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-400" />
            <span>Short-Term Safe</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-300 bg-slate-950/80 border border-slate-800 px-2.5 py-1 rounded-lg">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Goal Verdict</span>
          </span>
        </div>
      </div>

      {/* Popular Funds Row (Groww Image 1 Style) */}
      {popularFunds.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-bold text-white">Popular Funds</h2>
            <button
              type="button"
              onClick={() => onSelectCollection('all')}
              className="text-xs font-medium text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer"
            >
              <span>All Mutual Funds</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {popularFunds.map((fund) => (
              <button
                key={fund.scheme_code}
                type="button"
                onClick={() => onSelectFund(fund.scheme_code)}
                className="text-left bg-slate-900/70 hover:bg-slate-900 border border-slate-800/80 hover:border-slate-700 rounded-2xl p-4 transition-all cursor-pointer flex flex-col justify-between gap-3 group"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 bg-slate-950 border border-slate-800 px-2 py-0.5 rounded">
                      {fund.category_short}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getVerdictClasses(
                        fund.verdict_badge
                      )}`}
                    >
                      {fund.quality_score}/100
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-white group-hover:text-emerald-300 transition-colors line-clamp-2 leading-snug">
                    {fund.scheme_name}
                  </h3>
                </div>

                <div className="flex items-end justify-between pt-2 border-t border-slate-800/70">
                  <div>
                    <div className="text-[10px] text-slate-500">Ideal For</div>
                    <div className="text-[11px] font-medium text-slate-300">{fund.ideal_horizon}</div>
                  </div>
                  <div className="text-right">
                    <div
                      className={`text-sm font-bold ${
                        (fund.ret_3y ?? fund.ret_1y ?? 0) >= 0
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                      }`}
                    >
                      {formatReturn(fund.ret_3y ?? fund.ret_1y)}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {fund.ret_3y !== null && fund.ret_3y !== undefined ? '3Y CAGR' : '1Y Return'}
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Collections Icon Grid (Each opens a dedicated Collection Sub-Page) */}
      {exploreData?.collections_meta && exploreData.collections_meta.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-bold text-white">Collections</h2>
            <span className="text-[11px] text-slate-400">Tap any category to explore all funds</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
            {exploreData.collections_meta.map((col) => (
              <button
                key={col.id}
                type="button"
                onClick={() => onSelectCollection(col.id)}
                className="rounded-2xl p-3 border bg-slate-900/60 border-slate-800/80 hover:bg-slate-900 hover:border-emerald-500/40 text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-2 group"
              >
                <div className="w-10 h-10 rounded-xl bg-slate-950 border border-slate-800 group-hover:border-emerald-500/40 flex items-center justify-center transition-colors">
                  {COLLECTION_ICONS[col.id] || <PieChart className="w-5 h-5 text-emerald-400" />}
                </div>
                <span className="text-xs font-medium text-slate-200 group-hover:text-white leading-tight">
                  {col.label}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Full-Width Top Mutual Funds Table (No external SIP calculator) */}
      {renderFundsTable(
        'Top Rated Indian Mutual Funds',
        'Live returns, situational verdicts & ideal holding periods across all categories'
      )}
    </div>
  );
};
