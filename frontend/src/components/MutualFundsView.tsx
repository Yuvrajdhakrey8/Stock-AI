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
  ChevronRight,
  Sparkles,
  Clock,
  AlertTriangle,
  RefreshCw,
  PieChart,
  CheckCircle2,
} from 'lucide-react';
import { API_BASE_URL } from '../config';
import type {
  MutualFundDetail,
  MutualFundExploreData,
  MutualFundSearchItem,
  MutualFundSummary,
} from '../types';
import { MutualFundDetailView } from './MutualFundDetailView';

interface MutualFundsViewProps {
  selectedSchemeCode: string | null;
  onSelectFund: (schemeCode: string) => void;
  onBackFromFund: () => void;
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

const SITUATIONAL_FILTERS: { id: string; label: string; hint: string }[] = [
  { id: 'all', label: 'All Top Funds', hint: 'Balanced mix across categories' },
  { id: 'best_sip', label: '5+ Yrs Wealth SIP', hint: 'Consistent rolling returns' },
  { id: 'high_return', label: 'High Growth 3-5Y', hint: 'Strong momentum & alpha' },
  { id: 'short_term', label: '0-12M Emergency / Safe', hint: 'Low drawdown stability' },
  { id: 'tax_saver', label: 'Tax Saver (80C)', hint: '3Y ELSS lock-in' },
];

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

const formatInr = (val: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val);

export const MutualFundsView: React.FC<MutualFundsViewProps> = ({
  selectedSchemeCode,
  onSelectFund,
  onBackFromFund,
}) => {
  // Explore + Collection list state
  const [activeCollection, setActiveCollection] = useState<string>('all');
  const [exploreData, setExploreData] = useState<MutualFundExploreData | null>(null);
  const [popularFunds, setPopularFunds] = useState<MutualFundSummary[]>([]);
  const [exploreLoading, setExploreLoading] = useState<boolean>(true);
  const [exploreError, setExploreError] = useState<string | null>(null);

  // Table sort & right-panel preview state
  const [sortKey, setSortKey] = useState<SortKey>('ret_3y');
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [previewFund, setPreviewFund] = useState<MutualFundSummary | null>(null);

  // Right-side SIP / One-time Calculator state
  const [calcMode, setCalcMode] = useState<'sip' | 'lumpsum'>('sip');
  const [calcAmount, setCalcAmount] = useState<number>(5000);
  const [calcYears, setCalcYears] = useState<number>(5);

  // Mutual Fund search state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<MutualFundSearchItem[]>([]);
  const [searchLoading, setSearchLoading] = useState<boolean>(false);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);

  // Selected Mutual Fund detail state
  const [fundDetail, setFundDetail] = useState<MutualFundDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);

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
      if (data.funds.length > 0) {
        setPreviewFund(data.funds[0]);
      } else {
        setPreviewFund(null);
      }
    } catch (err: any) {
      setExploreError(err?.message || 'Unable to connect to Mutual Fund data service.');
    } finally {
      setExploreLoading(false);
    }
  };

  useEffect(() => {
    fetchExploreCollection(activeCollection);
  }, [activeCollection]);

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

  // Debounced live search against /api/mf/search
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }

    let cancelled = false;
    setSearchLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/mf/search?q=${encodeURIComponent(trimmed)}`);
        if (!res.ok) {
          if (!cancelled) setSearchResults([]);
          return;
        }
        const data = await res.json();
        if (!cancelled) {
          setSearchResults(Array.isArray(data.results) ? data.results : []);
        }
      } catch {
        if (!cancelled) setSearchResults([]);
      } finally {
        if (!cancelled) setSearchLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  // Sorted collection funds
  const sortedFunds = useMemo(() => {
    if (!exploreData?.funds) return [];
    const copy = [...exploreData.funds];
    copy.sort((a, b) => {
      const aRaw = a[sortKey];
      const bRaw = b[sortKey];
      const aVal = aRaw === null || aRaw === undefined ? -999 : aRaw;
      const bVal = bRaw === null || bRaw === undefined ? -999 : bRaw;
      return sortAsc ? aVal - bVal : bVal - aVal;
    });
    return copy;
  }, [exploreData, sortKey, sortAsc]);

  const handleSortClick = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  // Right-panel preview estimator math
  const estimator = useMemo(() => {
    const rawRate = previewFund?.ret_3y ?? previewFund?.ret_1y ?? 12;
    const ratePct = Math.min(30, Math.max(4, rawRate));
    const safeAmount = Math.max(500, calcAmount || 0);

    if (calcMode === 'sip') {
      const monthlyRate = ratePct / 100 / 12;
      const months = calcYears * 12;
      const invested = safeAmount * months;
      const futureValue =
        monthlyRate > 0
          ? safeAmount * ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate) * (1 + monthlyRate)
          : invested;
      return {
        ratePct,
        invested,
        futureValue,
        gain: Math.max(0, futureValue - invested),
      };
    }

    const invested = safeAmount;
    const futureValue = invested * Math.pow(1 + ratePct / 100, calcYears);
    return {
      ratePct,
      invested,
      futureValue,
      gain: Math.max(0, futureValue - invested),
    };
  }, [previewFund, calcMode, calcAmount, calcYears]);

  const activeCollectionMeta = useMemo(() => {
    if (activeCollection === 'all') {
      return {
        label: 'Top Rated Indian Mutual Funds',
        subtitle: 'Analyzed live for long-term SIP, short-term safety, Sharpe ratio & crash drawdown',
      };
    }
    const found = exploreData?.collections_meta?.find((c) => c.id === activeCollection);
    return (
      found || {
        label: 'Mutual Fund Collection',
        subtitle: 'Live AMFI NAV metrics & situational suitability',
      }
    );
  }, [activeCollection, exploreData]);

  // 1. Detail View Mode (/mutual-funds/<schemeCode>)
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

  // 2. Mutual Funds Explore & Collections Dashboard
  return (
    <div className="space-y-6">
      {/* Header & Mutual Fund Search */}
      <div className="bg-slate-900/70 border border-slate-800/80 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <Sparkles className="w-3 h-3" /> Situational MF Advisor
              </span>
              <span className="text-[11px] text-slate-500">Live AMFI Direct Growth NAV</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-white mt-1.5">
              Mutual Funds — Pick the Right Fund for Your Goal
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Know <span className="text-slate-200 font-medium">whether to invest</span> and{' '}
              <span className="text-emerald-400 font-medium">which exact situation</span> (Long-Term SIP,
              Emergency Short-Term, Tax Saving, or Avoid) fits every scheme.
            </p>
          </div>
        </div>

        {/* MF Search Input + Live Dropdown */}
        <div className="relative">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setIsSearchOpen(true)}
              onBlur={() => setTimeout(() => setIsSearchOpen(false), 180)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsSearchOpen(true);
              }}
              placeholder="Search any Indian Mutual Fund (e.g. Parag Parikh Flexi, HDFC Mid Cap, Kotak Liquid, SBI Gold)..."
              className="w-full pl-10 pr-20 py-2.5 bg-slate-950/90 border border-slate-800 focus:border-emerald-500/60 rounded-xl text-sm text-white placeholder-slate-500 outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                }}
                className="absolute right-3 text-[11px] font-medium text-slate-400 hover:text-white cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {isSearchOpen && searchQuery.trim().length >= 2 && (
            <div className="absolute z-40 left-0 right-0 mt-2 bg-slate-900 border border-slate-700/80 rounded-xl shadow-2xl overflow-hidden max-h-80 overflow-y-auto">
              {searchLoading ? (
                <div className="px-4 py-4 text-xs text-slate-400 flex items-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                  <span>Searching AMFI Mutual Funds...</span>
                </div>
              ) : searchResults.length === 0 ? (
                <div className="px-4 py-5 text-center space-y-1">
                  <SearchX className="w-5 h-5 text-slate-500 mx-auto" />
                  <p className="text-xs font-medium text-slate-300">
                    No matching mutual funds found for &ldquo;{searchQuery.trim()}&rdquo;
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Try fund house or scheme names like HDFC, Parag Parikh, SBI, Motilal, or Liquid.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-800/70">
                  {searchResults.map((item) => (
                    <button
                      key={item.scheme_code}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setIsSearchOpen(false);
                        setSearchQuery('');
                        onSelectFund(item.scheme_code);
                      }}
                      className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-800/70 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-medium text-white truncate">
                          {item.scheme_name}
                        </div>
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                              item.plan_type === 'Direct'
                                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                                : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                            }`}
                          >
                            {item.plan_type}
                          </span>
                          {item.option_type && (
                            <span className="text-[10px] text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded">
                              {item.option_type}
                            </span>
                          )}
                          {item.plan_type === 'Regular' && (
                            <span className="text-[10px] text-amber-400/90">
                              Higher commission — check Direct plan inside
                            </span>
                          )}
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Situational Goal Quick Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {SITUATIONAL_FILTERS.map((f) => {
            const active = activeCollection === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setActiveCollection(f.id)}
                className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 shadow-sm'
                    : 'bg-slate-950/70 text-slate-400 border-slate-800 hover:text-white hover:border-slate-700'
                }`}
              >
                <CheckCircle2
                  className={`w-3.5 h-3.5 ${active ? 'text-emerald-400' : 'text-slate-600'}`}
                />
                <span>{f.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Popular Funds Row (Groww Image 1 Style) */}
      {popularFunds.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-bold text-white">Popular Funds</h2>
            <button
              type="button"
              onClick={() => setActiveCollection('all')}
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

      {/* Groww-Style Collections Icon Strip */}
      {exploreData?.collections_meta && exploreData.collections_meta.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-bold text-white">Collections</h2>
            {activeCollection !== 'all' && (
              <button
                type="button"
                onClick={() => setActiveCollection('all')}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Show All Funds
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
            {exploreData.collections_meta.map((col) => {
              const isSelected = activeCollection === col.id;
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => setActiveCollection(isSelected ? 'all' : col.id)}
                  className={`rounded-2xl p-3 border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-2 ${
                    isSelected
                      ? 'bg-emerald-500/10 border-emerald-500/50 shadow-sm'
                      : 'bg-slate-900/60 border-slate-800/80 hover:bg-slate-900 hover:border-slate-700'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center">
                    {COLLECTION_ICONS[col.id] || <PieChart className="w-5 h-5 text-emerald-400" />}
                  </div>
                  <span className="text-xs font-medium text-slate-200 leading-tight">{col.label}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Groww Image 2 Layout: Left Sortable Collection Table + Right Live SIP / Verdict Preview */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Collection Funds Table */}
        <div className="lg:col-span-8 bg-slate-900/70 border border-slate-800/80 rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">{activeCollectionMeta.label}</h2>
              <p className="text-xs text-slate-400 mt-0.5">{activeCollectionMeta.subtitle}</p>
            </div>
            {exploreData && (
              <span className="text-[11px] font-semibold text-slate-400 bg-slate-950 border border-slate-800 px-2.5 py-1 rounded-lg self-start sm:self-auto">
                {sortedFunds.length} Direct Funds
              </span>
            )}
          </div>

          {exploreLoading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3, 4, 5].map((idx) => (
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
                onClick={() => fetchExploreCollection(activeCollection)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          ) : sortedFunds.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <SearchX className="w-7 h-7 text-slate-500 mx-auto" />
              <p className="text-sm font-medium text-slate-300">No funds matched this collection.</p>
              <button
                type="button"
                onClick={() => setActiveCollection('all')}
                className="text-xs text-emerald-400 hover:underline cursor-pointer"
              >
                Reset filter to All Funds
              </button>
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
                  {sortedFunds.map((fund) => {
                    const isPreview = previewFund?.scheme_code === fund.scheme_code;
                    return (
                      <tr
                        key={fund.scheme_code}
                        onMouseEnter={() => setPreviewFund(fund)}
                        onClick={() => onSelectFund(fund.scheme_code)}
                        className={`transition-colors cursor-pointer group ${
                          isPreview ? 'bg-slate-800/50' : 'hover:bg-slate-800/35'
                        }`}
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
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right: Groww-Style SIP / One-Time Estimator Card */}
        <div className="lg:col-span-4 bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4 lg:sticky lg:top-20">
          {previewFund ? (
            <>
              <div className="space-y-2 border-b border-slate-800/80 pb-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getVerdictClasses(
                      previewFund.verdict_badge
                    )}`}
                  >
                    {previewFund.verdict}
                  </span>
                  <span className="text-xs font-bold text-slate-300">
                    Score {previewFund.quality_score}/100
                  </span>
                </div>
                <h3 className="text-sm font-bold text-white leading-snug">
                  {previewFund.scheme_name}
                </h3>
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>{previewFund.category_short}</span>
                  <span>Ideal: {previewFund.ideal_horizon}</span>
                </div>
              </div>

              {/* SIP / One-Time Toggle */}
              <div className="grid grid-cols-2 bg-slate-950 p-1 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => setCalcMode('sip')}
                  className={`py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    calcMode === 'sip' ? 'bg-slate-800 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Monthly SIP
                </button>
                <button
                  type="button"
                  onClick={() => setCalcMode('lumpsum')}
                  className={`py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    calcMode === 'lumpsum'
                      ? 'bg-slate-800 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  One-time
                </button>
              </div>

              {/* Amount Input & Quick Presets */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs text-slate-400">
                    {calcMode === 'sip' ? 'SIP Amount (₹ / month)' : 'One-time Amount (₹)'}
                  </label>
                  <div className="flex items-center bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1">
                    <span className="text-xs text-slate-400 mr-1">₹</span>
                    <input
                      type="number"
                      min={500}
                      step={500}
                      value={calcAmount}
                      onChange={(e) => setCalcAmount(Math.max(0, Number(e.target.value)))}
                      className="w-20 bg-transparent text-right text-sm font-bold text-white outline-none"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {[1000, 2000, 5000, 10000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setCalcAmount(amt)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                        calcAmount === amt
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                          : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                      }`}
                    >
                      ₹{amt.toLocaleString('en-IN')}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tenure Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Investment Duration</span>
                  <span className="font-bold text-emerald-400">
                    {calcYears} {calcYears === 1 ? 'Year' : 'Years'}
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={15}
                  value={calcYears}
                  onChange={(e) => setCalcYears(Number(e.target.value))}
                  className="w-full accent-emerald-500 cursor-pointer"
                />
              </div>

              {/* Situational Horizon Mismatch Alert */}
              {previewFund.ideal_horizon.includes('5+') && calcYears < 3 && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-2 text-[11px] text-amber-300">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                  <span>
                    Equity funds carry short-term crash risk under 3 years. Use{' '}
                    <strong>Short-Term Safe</strong> funds for goals under 12 months.
                  </span>
                </div>
              )}

              {/* Estimated Future Value Breakdown */}
              <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-400">
                  <span>Total Invested</span>
                  <span className="font-semibold text-slate-200">{formatInr(estimator.invested)}</span>
                </div>
                <div className="flex items-center justify-between text-slate-400">
                  <span>Est. Gain (@ {estimator.ratePct.toFixed(1)}% p.a.)</span>
                  <span className="font-semibold text-emerald-400">+{formatInr(estimator.gain)}</span>
                </div>
                <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
                  <span className="font-semibold text-slate-300">Expected Value</span>
                  <span className="text-base font-bold text-white">{formatInr(estimator.futureValue)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectFund(previewFund.scheme_code)}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Open Full Situational Analysis</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          ) : (
            <div className="py-8 text-center text-xs text-slate-400">
              Hover or select any fund to preview SIP & situational returns.
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
