import React, { useState, useEffect, useRef } from 'react';
import { Search, SearchX, ChevronRight, Sparkles, Loader2, X } from 'lucide-react';
import type { StockSearchResult } from '../types';
import { CompanyLogo } from './CompanyLogo';
import { API_BASE_URL } from '../config';

interface SearchHeaderProps {
  onSelectStock: (symbol: string) => void;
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

export const SearchHeader: React.FC<SearchHeaderProps> = ({
  onSelectStock,
  currentSymbol,
  compact = false,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<StockSearchResult[]>([]);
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

  // Debounced search with snappier 150ms timeout
  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      setSelectedIndex(-1);
      return;
    }

    setIsOpen(true);
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`${API_BASE_URL}/api/search?q=${encodeURIComponent(query.trim())}`);
        if (res.ok) {
          const data = await res.json();
          setResults(data.results || []);
          setSelectedIndex(-1);
        }
      } catch (err) {
        console.error('Search error:', err);
      } finally {
        setLoading(false);
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [query]);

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

  const handleSelect = (symbol: string) => {
    onSelectStock(symbol);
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

    if (!isOpen || results.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < results.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : results.length - 1));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (results.length > 0) {
      const chosen = selectedIndex >= 0 && selectedIndex < results.length ? results[selectedIndex] : results[0];
      handleSelect(chosen.symbol);
      return;
    }

    const cleanQ = query.trim();
    if (!cleanQ) return;

    // Query search API without ever fabricating fake tickers
    setLoading(true);
    setIsOpen(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/search?q=${encodeURIComponent(cleanQ)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.results && data.results.length > 0) {
          handleSelect(data.results[0].symbol);
          return;
        }
        setResults([]);
      }
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full relative" ref={dropdownRef}>
      {/* Search Input Box */}
      <form onSubmit={handleSubmit} className="relative">
        <div className={`absolute inset-y-0 left-0 ${compact ? 'pl-3' : 'pl-4'} flex items-center pointer-events-none text-slate-400`}>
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
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck="false"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => setIsOpen(true)}
          placeholder={compact ? 'Search Stockly...' : 'Search Indian stocks (e.g. Reliance, TCS, Cupid, MRF)...'}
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
              setResults([]);
              inputRef.current?.focus();
            }}
            className={`absolute inset-y-0 right-0 ${compact ? 'pr-2.5' : 'pr-3.5'} flex items-center text-slate-400 hover:text-slate-200 cursor-pointer`}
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

      {/* Autocomplete Dropdown (Shows Popular Picks when focused & empty, or live search results) */}
      {isOpen && (
        <div
          className={`absolute left-0 right-0 mt-2 bg-slate-900 border border-slate-700/90 rounded-2xl shadow-2xl z-[120] overflow-hidden divide-y divide-slate-800 max-h-80 sm:max-h-96 overflow-y-auto ${
            compact ? 'sm:min-w-[340px] lg:min-w-[400px] sm:right-0 sm:left-auto' : ''
          }`}
        >
          {!query.trim() ? (
            <>
              <div className="px-3.5 py-2 bg-slate-950/80 text-[10px] sm:text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3 h-3 text-amber-400" />
                <span>Popular Stocks</span>
              </div>
              {POPULAR_STOCKS.map((stock) => {
                const displayTicker = stock.symbol.replace(/\.(NS|BO)$/i, '');
                const isActive = currentSymbol === stock.symbol;
                return (
                  <div
                    key={stock.symbol}
                    onClick={() => handleSelect(stock.symbol)}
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
            </>
          ) : loading && results.length === 0 ? (
            <div className="p-5 text-center text-slate-400 text-xs sm:text-sm flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
              <span>Searching listed Indian stocks...</span>
            </div>
          ) : results.length > 0 ? (
            <>
              <div className="px-3.5 py-2 bg-slate-950/80 text-[10px] sm:text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex justify-between items-center">
                <span>Stocks & Equities</span>
                <span>{results.length} {results.length === 1 ? 'result' : 'results'}</span>
              </div>
              {results.map((item, idx) => {
                const displayTicker = item.symbol.replace(/\.(NS|BO)$/i, '');
                const isBseOnly = item.exchange === 'BSE' || item.symbol.endsWith('.BO');
                return (
                  <div
                    key={item.symbol}
                    onClick={() => handleSelect(item.symbol)}
                    className={`px-3.5 sm:px-4 py-2.5 sm:py-3 cursor-pointer flex items-center justify-between transition-colors group active:bg-slate-800 ${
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
                        <div className="text-[11px] sm:text-xs text-slate-400 flex items-center gap-1.5 mt-0.5 truncate">
                          <span>Stock</span>
                          <span>•</span>
                          <span className="font-mono text-slate-300 font-medium">{displayTicker}</span>
                          {isBseOnly && (
                            <span className="text-[9px] px-1 py-0.2 rounded bg-slate-800 text-slate-400 border border-slate-700/60">
                              BSE
                            </span>
                          )}
                          {item.sector && item.sector !== 'Indian Equity' && item.sector !== 'Indian Equities' && (
                            <>
                              <span className="hidden sm:inline">•</span>
                              <span className="hidden sm:inline truncate">{item.sector}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-slate-300 group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
                  </div>
                );
              })}
            </>
          ) : (
            <div className="py-7 px-5 text-center space-y-2.5 bg-slate-900/95">
              <div className="w-11 h-11 rounded-2xl bg-slate-800/90 border border-slate-700/60 flex items-center justify-center mx-auto text-slate-400">
                <SearchX className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs sm:text-sm font-semibold text-slate-200">
                  No stocks found for <span className="text-white">"{query}"</span>
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Try searching by company name or NSE/BSE symbol (e.g. Reliance, TCS, Cupid, MRF)
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
