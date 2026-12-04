import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Search, SearchX, ChevronRight, Sparkles, Loader2, X, PieChart } from 'lucide-react';
import type { MutualFundSearchItem, StockSearchResult } from '../types';
import { CompanyLogo } from './CompanyLogo';
import { API_BASE_URL } from '../config';

export type SearchScope = 'all' | 'stocks' | 'mutual-funds';

interface SearchHeaderProps {
  onSelectStock: (symbol: string) => void;
  onSelectFund?: (schemeCode: string) => void;
  currentSymbol?: string;
  compact?: boolean;
}

const POPULAR_STOCKS = [
  { symbol: 'RELIANCE.NS', name: 'Reliance Industries', sector: 'Energy' },
  { symbol: 'TCS.NS', name: 'TCS', sector: 'Information Technology' },
  { symbol: 'HDFCBANK.NS', name: 'HDFC Bank', sector: 'Financial Services' },
  { symbol: 'ETERNAL.NS', name: 'Zomato (Eternal)', sector: 'Consumer Services' },
  { symbol: 'INFY.NS', name: 'Infosys', sector: 'Information Technology' },
  { symbol: 'SBIN.NS', name: 'State Bank of India', sector: 'Banking' },
];

const POPULAR_MUTUAL_FUNDS = [
  { scheme_code: '122639', scheme_name: 'Parag Parikh Flexi Cap Direct Growth', category_short: 'Equity Flexi Cap' },
  { scheme_code: '118989', scheme_name: 'HDFC Mid Cap Fund Direct Growth', category_short: 'Equity Mid Cap' },
  { scheme_code: '118778', scheme_name: 'Nippon India Small Cap Direct Growth', category_short: 'Equity Small Cap' },
  { scheme_code: '151750', scheme_name: 'HDFC Defence Fund Direct Growth', category_short: 'Equity Thematic' },
  { scheme_code: '119766', scheme_name: 'Kotak Liquid Fund Direct Growth', category_short: 'Debt Liquid' },
  { scheme_code: '135781', scheme_name: 'Mirae Asset ELSS Tax Saver Direct Growth', category_short: 'Equity ELSS' },
];

export const SearchHeader: React.FC<SearchHeaderProps> = ({
  onSelectStock,
  onSelectFund,
  currentSymbol,
  compact = false,
}) => {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');
  const [stockResults, setStockResults] = useState<StockSearchResult[]>([]);
  const [mfResults, setMfResults] = useState<MutualFundSearchItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Global Ctrl+K / Cmd+K shortcut to focus navbar search (like Groww)
  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setIsOpen(true);
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  // Unified debounced search across Stocks and/or Mutual Funds
  useEffect(() => {
    const cleanQ = query.trim();
    if (!cleanQ) {
      setStockResults([]);
      setMfResults([]);
      setSelectedIndex(-1);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setIsOpen(true);

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const shouldFetchStocks = scope === 'all' || scope === 'stocks';
        const shouldFetchMf = (scope === 'all' || scope === 'mutual-funds') && cleanQ.length >= 2 && Boolean(onSelectFund);

        const [stocksRes, mfRes] = await Promise.all([
          shouldFetchStocks
            ? fetch(`${API_BASE_URL}/api/search?q=${encodeURIComponent(cleanQ)}`)
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null)
            : Promise.resolve(null),
          shouldFetchMf
            ? fetch(`${API_BASE_URL}/api/mf/search?q=${encodeURIComponent(cleanQ)}`)
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null)
            : Promise.resolve(null),
        ]);

        if (!cancelled) {
          setStockResults(stocksRes?.results ? stocksRes.results : []);
          setMfResults(mfRes?.results ? mfRes.results : []);
          setSelectedIndex(-1);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, scope, onSelectFund]);

  // Click outside listener
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const visibleStocks = scope === 'mutual-funds' ? [] : stockResults.slice(0, scope === 'all' ? 5 : 10);
  const visibleMfs = scope === 'stocks' || !onSelectFund ? [] : mfResults.slice(0, scope === 'all' ? 5 : 10);

  const flatNavItems = useMemo(() => {
    const items: Array<{ kind: 'stock'; symbol: string } | { kind: 'mf'; schemeCode: string }> = [];
    visibleStocks.forEach((s) => items.push({ kind: 'stock', symbol: s.symbol }));
    visibleMfs.forEach((m) => items.push({ kind: 'mf', schemeCode: m.scheme_code }));
    return items;
  }, [visibleStocks, visibleMfs]);

  const handleSelectStockItem = (symbol: string) => {
    onSelectStock(symbol);
    setIsOpen(false);
    setQuery('');
    setSelectedIndex(-1);
    inputRef.current?.blur();
  };

  const handleSelectMfItem = (schemeCode: string) => {
    if (!onSelectFund) return;
    onSelectFund(schemeCode);
    setIsOpen(false);
    setQuery('');
    setSelectedIndex(-1);
    inputRef.current?.blur();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
      inputRef.current?.blur();
      return;
    }

    if (!isOpen || flatNavItems.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < flatNavItems.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : flatNavItems.length - 1));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (flatNavItems.length > 0) {
      const chosen =
        selectedIndex >= 0 && selectedIndex < flatNavItems.length ? flatNavItems[selectedIndex] : flatNavItems[0];
      if (chosen.kind === 'stock') {
        handleSelectStockItem(chosen.symbol);
      } else {
        handleSelectMfItem(chosen.schemeCode);
      }
      return;
    }

    const cleanQ = query.trim();
    if (!cleanQ) return;

    setLoading(true);
    setIsOpen(true);
    try {
      if (scope === 'mutual-funds' && onSelectFund) {
        const res = await fetch(`${API_BASE_URL}/api/mf/search?q=${encodeURIComponent(cleanQ)}`);
        const data = res.ok ? await res.json() : null;
        if (data?.results?.length > 0) {
          handleSelectMfItem(data.results[0].scheme_code);
          return;
        }
      } else {
        const res = await fetch(`${API_BASE_URL}/api/search?q=${encodeURIComponent(cleanQ)}`);
        const data = res.ok ? await res.json() : null;
        if (data?.results?.length > 0) {
          handleSelectStockItem(data.results[0].symbol);
          return;
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const scopePlaceholder =
    scope === 'stocks'
      ? compact
        ? 'Search stocks...'
        : 'Search Indian stocks (e.g. Reliance, TCS, MRF)...'
      : scope === 'mutual-funds'
      ? compact
        ? 'Search mutual funds...'
        : 'Search Mutual Funds (e.g. Parag Parikh, HDFC Mid Cap)...'
      : compact
      ? 'Search stocks & funds...'
      : 'Search Stocks or Mutual Funds (e.g. Reliance, Parag Parikh)...';

  const hasLiveResults = visibleStocks.length > 0 || visibleMfs.length > 0;

  return (
    <div className="w-full relative" ref={dropdownRef}>
      {/* Unified Single Search Input Box */}
      <form onSubmit={handleSubmit} className="relative">
        <div
          className={`absolute inset-y-0 left-0 ${
            compact ? 'pl-3' : 'pl-4'
          } flex items-center pointer-events-none text-slate-400`}
        >
          {loading ? (
            <Loader2 className={`${compact ? 'w-4 h-4' : 'w-5 h-5'} animate-spin text-slate-400`} />
          ) : (
            <Search className={`${compact ? 'w-4 h-4' : 'w-5 h-5'}`} />
          )}
        </div>
        <input
          ref={inputRef}
          type="text"
          enterKeyHint="search"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck="false"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => setIsOpen(true)}
          placeholder={scopePlaceholder}
          className={
            compact
              ? 'w-full pl-9 pr-14 py-2 bg-slate-950/90 border border-slate-700/80 rounded-xl text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-600 focus:border-slate-500 transition-all text-xs sm:text-sm'
              : 'w-full pl-11 pr-10 py-3 sm:py-3.5 bg-slate-900/90 border border-slate-750 rounded-2xl text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-700 focus:border-slate-600 transition-all text-xs sm:text-sm shadow-inner shadow-black/20'
          }
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setStockResults([]);
              setMfResults([]);
              inputRef.current?.focus();
            }}
            className={`absolute inset-y-0 right-0 ${
              compact ? 'pr-2.5' : 'pr-3.5'
            } flex items-center text-slate-400 hover:text-slate-200 cursor-pointer`}
          >
            <X className="w-4 h-4" />
          </button>
        ) : compact ? (
          <div className="hidden lg:flex absolute inset-y-0 right-2.5 items-center pointer-events-none">
            <kbd className="text-[10px] font-medium text-slate-400 bg-slate-800/80 border border-slate-700/70 px-1.5 py-0.5 rounded">
              Ctrl+K
            </kbd>
          </div>
        ) : null}
      </form>

      {/* Unified Dropdown with Groww-Style All / Stocks / Mutual Funds Filter Chips */}
      {isOpen && (
        <div
          className={`absolute left-0 right-0 mt-2 bg-slate-900 border border-slate-700/90 rounded-2xl shadow-2xl z-[120] overflow-hidden max-h-[26rem] flex flex-col ${
            compact ? 'sm:min-w-[380px] lg:min-w-[440px] sm:right-0 sm:left-auto' : ''
          }`}
        >
          {/* Sticky Filter Chips inside Dropdown (Image 2 Pattern) */}
          {onSelectFund && (
            <div
              className="px-3.5 py-2.5 border-b border-slate-800/90 bg-slate-950/90 flex items-center gap-2 overflow-x-auto shrink-0"
              onMouseDown={(e) => e.preventDefault()}
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'stocks', label: 'Stocks' },
                  { id: 'mutual-funds', label: 'Mutual Funds' },
                ] as { id: SearchScope; label: string }[]
              ).map((tab) => {
                const active = scope === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setScope(tab.id)}
                    className={`px-3 py-1 rounded-full text-xs font-medium border transition-all cursor-pointer shrink-0 ${
                      active
                        ? 'bg-slate-800 text-white border-slate-500 shadow-sm'
                        : 'bg-transparent text-slate-400 border-slate-700/70 hover:text-white hover:border-slate-600'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Scrollable Results List */}
          <div className="divide-y divide-slate-800/80 overflow-y-auto">
            {!query.trim() ? (
              <>
                <div className="px-3.5 py-2 bg-slate-950/60 text-[10px] sm:text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-amber-400" />
                  <span>
                    {scope === 'stocks'
                      ? 'Popular Stocks'
                      : scope === 'mutual-funds'
                      ? 'Popular Mutual Funds'
                      : 'Trending Searches'}
                  </span>
                </div>

                {/* Popular Stocks */}
                {scope !== 'mutual-funds' &&
                  (scope === 'all' ? POPULAR_STOCKS.slice(0, 3) : POPULAR_STOCKS).map((stock) => {
                    const displayTicker = stock.symbol.replace(/\.(NS|BO)$/i, '');
                    const isActive = currentSymbol === stock.symbol;
                    return (
                      <div
                        key={stock.symbol}
                        onClick={() => handleSelectStockItem(stock.symbol)}
                        className={`px-3.5 py-2.5 cursor-pointer flex items-center justify-between transition-colors group ${
                          isActive ? 'bg-slate-800/80' : 'hover:bg-slate-800/70'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <CompanyLogo
                            name={stock.name}
                            symbol={stock.symbol}
                            size="sm"
                            className="rounded-lg shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-100 group-hover:text-white text-xs sm:text-sm truncate">
                              {stock.name}
                            </div>
                            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                              <span>Stock</span>
                              <span>•</span>
                              <span className="font-mono text-slate-300 font-medium">{displayTicker}</span>
                              <span>•</span>
                              <span className="truncate">{stock.sector}</span>
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-slate-300 shrink-0 ml-2" />
                      </div>
                    );
                  })}

                {/* Popular Mutual Funds */}
                {onSelectFund &&
                  scope !== 'stocks' &&
                  (scope === 'all' ? POPULAR_MUTUAL_FUNDS.slice(0, 3) : POPULAR_MUTUAL_FUNDS).map((mf) => (
                    <div
                      key={mf.scheme_code}
                      onClick={() => handleSelectMfItem(mf.scheme_code)}
                      className="px-3.5 py-2.5 cursor-pointer flex items-center justify-between transition-colors group hover:bg-slate-800/70"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center shrink-0">
                          <PieChart className="w-4 h-4 text-emerald-400" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-100 group-hover:text-white text-xs sm:text-sm truncate">
                            {mf.scheme_name}
                          </div>
                          <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                            <span className="text-emerald-400 font-medium">Mutual Fund</span>
                            <span>•</span>
                            <span className="truncate">{mf.category_short}</span>
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-slate-300 shrink-0 ml-2" />
                    </div>
                  ))}
              </>
            ) : loading && !hasLiveResults ? (
              <div className="p-5 text-center text-slate-400 text-xs sm:text-sm flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
                <span>
                  Searching{' '}
                  {scope === 'stocks'
                    ? 'stocks'
                    : scope === 'mutual-funds'
                    ? 'mutual funds'
                    : 'stocks & mutual funds'}
                  ...
                </span>
              </div>
            ) : hasLiveResults ? (
              <>
                {/* Matched Stocks Section */}
                {visibleStocks.length > 0 && (
                  <>
                    <div className="px-3.5 py-2 bg-slate-950/70 text-[10px] sm:text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex justify-between items-center">
                      <span>Stocks</span>
                      <span>
                        {visibleStocks.length} {visibleStocks.length === 1 ? 'result' : 'results'}
                      </span>
                    </div>
                    {visibleStocks.map((item, idx) => {
                      const displayTicker = item.symbol.replace(/\.(NS|BO)$/i, '');
                      const isBseOnly = item.exchange === 'BSE' || item.symbol.endsWith('.BO');
                      return (
                        <div
                          key={item.symbol}
                          onClick={() => handleSelectStockItem(item.symbol)}
                          className={`px-3.5 py-2.5 cursor-pointer flex items-center justify-between transition-colors group active:bg-slate-800 ${
                            selectedIndex === idx ? 'bg-slate-800' : 'hover:bg-slate-800/80'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <CompanyLogo
                              name={item.name}
                              symbol={item.symbol}
                              size="sm"
                              className="rounded-lg shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-100 group-hover:text-white transition-colors text-xs sm:text-sm truncate">
                                {item.name}
                              </div>
                              <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5 truncate">
                                <span>Stock</span>
                                <span>•</span>
                                <span className="font-mono text-slate-300 font-medium">{displayTicker}</span>
                                {isBseOnly && (
                                  <span className="text-[9px] px-1 py-0.2 rounded bg-slate-800 text-slate-400 border border-slate-700/60">
                                    BSE
                                  </span>
                                )}
                                {item.sector &&
                                  item.sector !== 'Indian Equity' &&
                                  item.sector !== 'Indian Equities' && (
                                    <>
                                      <span className="hidden sm:inline">•</span>
                                      <span className="hidden sm:inline truncate">{item.sector}</span>
                                    </>
                                  )}
                              </div>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-slate-300 shrink-0 ml-2" />
                        </div>
                      );
                    })}
                  </>
                )}

                {/* Matched Mutual Funds Section */}
                {visibleMfs.length > 0 && (
                  <>
                    <div className="px-3.5 py-2 bg-slate-950/70 text-[10px] sm:text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex justify-between items-center">
                      <span>Mutual Funds</span>
                      <span>
                        {visibleMfs.length} {visibleMfs.length === 1 ? 'result' : 'results'}
                      </span>
                    </div>
                    {visibleMfs.map((mf, mfIdx) => {
                      const flatIdx = visibleStocks.length + mfIdx;
                      return (
                        <div
                          key={mf.scheme_code}
                          onClick={() => handleSelectMfItem(mf.scheme_code)}
                          className={`px-3.5 py-2.5 cursor-pointer flex items-center justify-between transition-colors group active:bg-slate-800 ${
                            selectedIndex === flatIdx ? 'bg-slate-800' : 'hover:bg-slate-800/80'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center shrink-0">
                              <PieChart className="w-4 h-4 text-emerald-400" />
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-100 group-hover:text-white transition-colors text-xs sm:text-sm truncate">
                                {mf.scheme_name}
                              </div>
                              <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5 flex-wrap">
                                <span
                                  className={`text-[10px] font-semibold px-1.5 py-0.2 rounded border ${
                                    mf.plan_type === 'Direct'
                                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                                      : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                                  }`}
                                >
                                  {mf.plan_type}
                                </span>
                                {mf.option_type && (
                                  <span className="text-[10px] text-slate-400 bg-slate-800 px-1.5 py-0.2 rounded">
                                    {mf.option_type}
                                  </span>
                                )}
                                <span className="text-[10px] text-slate-400">Mutual Fund</span>
                              </div>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-slate-300 shrink-0 ml-2" />
                        </div>
                      );
                    })}
                  </>
                )}
              </>
            ) : (
              <div className="py-7 px-5 text-center space-y-2.5 bg-slate-900/95">
                <div className="w-11 h-11 rounded-2xl bg-slate-800/90 border border-slate-700/60 flex items-center justify-center mx-auto text-slate-400">
                  <SearchX className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-slate-200">
                    No results found for <span className="text-white">&ldquo;{query.trim()}&rdquo;</span>
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {scope === 'mutual-funds' && query.trim().length < 2
                      ? 'Type at least 2 letters to search AMFI Mutual Funds'
                      : 'Try company name, NSE/BSE symbol, or scheme name (e.g. Reliance, Parag Parikh)'}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
