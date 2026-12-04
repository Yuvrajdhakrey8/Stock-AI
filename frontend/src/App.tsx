import React, { useState, useEffect, useRef } from 'react';
import { Navbar } from './components/Navbar';
import { ExploreView } from './components/ExploreView';
import { SectorDetailView } from './components/SectorDetailView';
import { StockDetailView } from './components/StockDetailView';
import { ScreenerView } from './components/ScreenerView';
import { IPODashboard } from './components/IPODashboard';
import { MutualFundsView } from './components/MutualFundsView';
import { WatchlistView } from './components/WatchlistView';
import { BottomNav } from './components/BottomNav';
import type { NavTabType } from './components/BottomNav';
import { WatchlistDrawer } from './components/WatchlistDrawer';
import { DownloadAppModal } from './components/DownloadAppModal';
import { adService } from './services/adService';
import type { WatchlistEntry } from './components/WatchlistDrawer';
import type { StockAnalysisResponse, MarketIndex } from './types';
import { Loader2, SearchX, ArrowLeft, RefreshCw, WifiOff } from 'lucide-react';
import { API_BASE_URL } from './config';
import { mobileService } from './services/mobileService';
import { isIndianMarketOpen } from './utils/marketHours';
import { saveRecentSearch, removeRecentSearch } from './utils/recentSearches';
import { Capacitor } from '@capacitor/core';

const VALID_TABS: NavTabType[] = ['explore', 'screener', 'ipo', 'mutual-funds', 'watchlist'];

const buildRoutePath = (
  tab: NavTabType,
  symbol: string | null,
  sector: string | null,
  mfCode: string | null = null,
  mfCollection: string | null = null
): string => {
  if (mfCode) {
    return `/mutual-funds/${encodeURIComponent(mfCode.trim())}`;
  }
  if (mfCollection) {
    return `/mutual-funds/collection/${encodeURIComponent(mfCollection.trim())}`;
  }
  if (symbol) {
    const clean = symbol.trim().toUpperCase().replace(/\.NS$/i, '');
    return `/stocks/${encodeURIComponent(clean)}`;
  }
  if (sector) {
    return `/sector/${encodeURIComponent(sector)}`;
  }
  if (tab !== 'explore') {
    return `/${tab}`;
  }
  return '/';
};

const parseRouteFromLocation = (useSavedTabFallback: boolean = false): {
  activeTab: NavTabType;
  currentSymbol: string | null;
  selectedSector: string | null;
  selectedMfCode: string | null;
  selectedMfCollection: string | null;
} => {
  try {
    const path = window.location.pathname || '/';
    const params = new URLSearchParams(window.location.search);

    // 1. Clean Path: /stocks/<SYMBOL>
    const stockMatch = path.match(/^\/stocks\/([^/]+)\/?$/i);
    if (stockMatch && stockMatch[1]) {
      const raw = decodeURIComponent(stockMatch[1]).trim().toUpperCase();
      const sym = raw.endsWith('.NS') || raw.endsWith('.BO') ? raw : `${raw}.NS`;
      return {
        activeTab: 'explore',
        currentSymbol: sym,
        selectedSector: null,
        selectedMfCode: null,
        selectedMfCollection: null,
      };
    }

    // 2. Clean Path: /mutual-funds/collection/<COLLECTION_ID>
    const mfColMatch = path.match(/^\/mutual-funds\/collection\/([^/]+)\/?$/i);
    if (mfColMatch && mfColMatch[1]) {
      return {
        activeTab: 'mutual-funds',
        currentSymbol: null,
        selectedSector: null,
        selectedMfCode: null,
        selectedMfCollection: decodeURIComponent(mfColMatch[1]).trim(),
      };
    }

    // 3. Clean Path: /mutual-funds/<SCHEME_CODE>
    const mfMatch = path.match(/^\/mutual-funds\/([^/]+)\/?$/i);
    if (mfMatch && mfMatch[1]) {
      return {
        activeTab: 'mutual-funds',
        currentSymbol: null,
        selectedSector: null,
        selectedMfCode: decodeURIComponent(mfMatch[1]).trim(),
        selectedMfCollection: null,
      };
    }

    // 4. Clean Path: /sector/<SECTOR>
    const sectorMatch = path.match(/^\/sector\/([^/]+)\/?$/i);
    if (sectorMatch && sectorMatch[1]) {
      return {
        activeTab: 'explore',
        currentSymbol: null,
        selectedSector: decodeURIComponent(sectorMatch[1]),
        selectedMfCode: null,
        selectedMfCollection: null,
      };
    }

    // 5. Tab Path: /screener, /ipo, /mutual-funds, /watchlist, /explore
    const seg = path.replace(/^\/+|\/+$/g, '').toLowerCase() as NavTabType;
    if (VALID_TABS.includes(seg)) {
      return {
        activeTab: seg,
        currentSymbol: null,
        selectedSector: null,
        selectedMfCode: null,
        selectedMfCollection: null,
      };
    }

    // 6. Backward-compatible query params (?stock=...&tab=...)
    const urlTab = params.get('tab') as NavTabType | null;
    const urlStock = params.get('stock');
    if (urlStock && urlStock.trim()) {
      return {
        activeTab: 'explore',
        currentSymbol: urlStock.trim().toUpperCase(),
        selectedSector: null,
        selectedMfCode: null,
        selectedMfCollection: null,
      };
    }
    if (urlTab && VALID_TABS.includes(urlTab)) {
      return {
        activeTab: urlTab,
        currentSymbol: null,
        selectedSector: null,
        selectedMfCode: null,
        selectedMfCollection: null,
      };
    }

    // 7. Root path '/'
    if (useSavedTabFallback) {
      const savedTab = localStorage.getItem('dhakreystock_active_tab') as NavTabType | null;
      if (savedTab && VALID_TABS.includes(savedTab)) {
        return {
          activeTab: savedTab,
          currentSymbol: null,
          selectedSector: null,
          selectedMfCode: null,
          selectedMfCollection: null,
        };
      }
    }

    return {
      activeTab: 'explore',
      currentSymbol: null,
      selectedSector: null,
      selectedMfCode: null,
      selectedMfCollection: null,
    };
  } catch {
    return {
      activeTab: 'explore',
      currentSymbol: null,
      selectedSector: null,
      selectedMfCode: null,
      selectedMfCollection: null,
    };
  }
};

export function App() {
  const [navState] = useState(() => parseRouteFromLocation(true));
  const [currentSymbol, setCurrentSymbol] = useState<string | null>(navState.currentSymbol);
  const [selectedSector, setSelectedSector] = useState<string | null>(navState.selectedSector);
  const [selectedMfCode, setSelectedMfCode] = useState<string | null>(navState.selectedMfCode);
  const [selectedMfCollection, setSelectedMfCollection] = useState<string | null>(navState.selectedMfCollection);
  const [stock, setStock] = useState<StockAnalysisResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<NavTabType>(navState.activeTab);
  const [previousTab, setPreviousTab] = useState<NavTabType | null>(null);
  const navigationDepthRef = useRef<number>(0);
  const [indices, setIndices] = useState<MarketIndex[]>([]);
  const [isWatchlistOpen, setIsWatchlistOpen] = useState<boolean>(false);
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState<boolean>(false);
  const [isOffline, setIsOffline] = useState<boolean>(() => typeof navigator !== 'undefined' && !navigator.onLine);
  const [openIpoCount, setOpenIpoCount] = useState<number>(0);

  // Fetch live Open IPO count for header badge
  useEffect(() => {
    fetch(`${API_BASE_URL}/api/ipo/summary?type=all`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.open_count === 'number') {
          setOpenIpoCount(data.open_count);
        }
      })
      .catch(() => {});
  }, []);

  // Initialize Native Mobile features (AdMob, Status Bar, Back Button)
  useEffect(() => {
    adService.initialize();
    mobileService.initialize();
  }, []);

  // Temporarily hide bottom banner during modals/drawers to avoid obstructing user actions
  useEffect(() => {
    if (isWatchlistOpen || isDownloadModalOpen) {
      adService.hideBanner();
    } else {
      adService.showBottomBanner();
    }
  }, [isWatchlistOpen, isDownloadModalOpen]);

  // Hardware Back Button integration for Android
  useEffect(() => {
    const unregister = mobileService.registerBackHandler(() => {
      if (isWatchlistOpen) {
        setIsWatchlistOpen(false);
        return true;
      }
      if (isDownloadModalOpen) {
        setIsDownloadModalOpen(false);
        return true;
      }
      // If viewing a stock, back button returns to Sector / Explore
      if (currentSymbol) {
        handleBackFromStock();
        return true;
      }
      // If viewing a Mutual Fund detail page, back button returns to Collection / Mutual Funds list
      if (selectedMfCode) {
        handleBackFromMf();
        return true;
      }
      // If viewing a Mutual Fund collection sub-page, back button returns to Mutual Funds home
      if (selectedMfCollection) {
        handleBackFromMfCollection();
        return true;
      }
      // If viewing a sector, back button returns to Explore home
      if (selectedSector) {
        handleBackFromSector();
        return true;
      }
      if (activeTab !== 'explore') {
        handleTabChange('explore');
        return true;
      }
      return false; // Let native app exit
    });

    return unregister;
  }, [isWatchlistOpen, isDownloadModalOpen, activeTab, previousTab, currentSymbol, selectedSector, selectedMfCode, selectedMfCollection]);

  const fetchIndices = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/indices`);
      if (res.ok) {
        const data = await res.json();
        setIndices(data.indices || []);
      }
    } catch (err) {
      console.error('Failed to load indices:', err);
    }
  };

  // Online / Offline network listeners
  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      fetchIndices();
      if (currentSymbol) {
        fetchStockAnalysis(currentSymbol);
      }
    };
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [currentSymbol]);

  // Persist active tab & symbol to localStorage
  useEffect(() => {
    try {
      if (currentSymbol) {
        localStorage.setItem('dhakreystock_current_symbol', currentSymbol);
      } else {
        localStorage.removeItem('dhakreystock_current_symbol');
      }
      localStorage.setItem('dhakreystock_active_tab', activeTab);
    } catch (e) {
      console.error('Failed to persist navigation state', e);
    }
  }, [currentSymbol, activeTab]);

  // Normalize initial history entry & handle browser Back/Forward smoothly inside the app
  useEffect(() => {
    try {
      const initialPath = buildRoutePath(activeTab, currentSymbol, selectedSector, selectedMfCode, selectedMfCollection);
      window.history.replaceState(
        {
          inApp: true,
          tab: activeTab,
          symbol: currentSymbol,
          sector: selectedSector,
          mfCode: selectedMfCode,
          mfCollection: selectedMfCollection,
        },
        '',
        initialPath
      );
    } catch {
      // Ignore
    }

    const handlePopState = () => {
      navigationDepthRef.current = Math.max(0, navigationDepthRef.current - 1);
      const parsed = parseRouteFromLocation(false);
      setActiveTab(parsed.activeTab);
      setCurrentSymbol(parsed.currentSymbol);
      setSelectedSector(parsed.selectedSector);
      setSelectedMfCode(parsed.selectedMfCode);
      setSelectedMfCollection(parsed.selectedMfCollection);
      if (!parsed.currentSymbol) {
        setStock(null);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Watchlist persisted in localStorage
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>(() => {
    try {
      const saved = localStorage.getItem('dhakreystock_watchlist') || localStorage.getItem('bharatstock_watchlist');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('dhakreystock_watchlist', JSON.stringify(watchlist));
    } catch (e) {
      console.error('Failed to save watchlist to localStorage', e);
    }
  }, [watchlist]);

  // Fetch benchmark indices
  useEffect(() => {
    fetchIndices();
  }, []);

  // Fetch stock data only when currentSymbol is explicitly selected
  useEffect(() => {
    if (currentSymbol) {
      fetchStockAnalysis(currentSymbol);
    } else {
      setStock(null);
      setLoading(false);
      setError(null);
    }
  }, [currentSymbol]);

  const fetchStockAnalysis = async (symbol: string, isSilent = false) => {
    if (!isSilent) {
      setLoading(true);
      setError(null);
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/stock/${encodeURIComponent(symbol)}`);
      if (!res.ok) {
        if (!isSilent) {
          removeRecentSearch(symbol);
          const errData = await res.json().catch(() => ({ detail: 'Not found' }));
          throw new Error(errData.detail || `Unable to load data for ${symbol}`);
        }
        return;
      }
      const data: StockAnalysisResponse = await res.json();
      setStock(data);
      saveRecentSearch({
        symbol: data.symbol,
        name: data.name,
        sector: data.sector,
        current_price: data.current_price,
        change_percent: data.change_percent,
      });
    } catch (err: any) {
      if (!isSilent) {
        setError(err.message || 'Error connecting to stock market data service.');
      }
    } finally {
      if (!isSilent) {
        setLoading(false);
      }
    }
  };

  // 30-Second Cost-Safe Live Refresh
  // Guarded by:
  // 1. isIndianMarketOpen() (Mon-Fri 9:08 AM - 3:35 PM IST)
  // 2. document.visibilityState === 'visible' (Pauses when app minimized/locked)
  // 3. !isOffline (Only when connected)
  useEffect(() => {
    const interval = setInterval(() => {
      // 1. Inactivity guard
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      // 2. Offline guard
      if (isOffline) {
        return;
      }
      // 3. Market hours guard
      if (!isIndianMarketOpen()) {
        return;
      }

      // Execute silent refresh of live indices
      fetchIndices();

      // If viewing a stock, silently refresh its price and technicals
      if (currentSymbol) {
        fetchStockAnalysis(currentSymbol, true);
      }
    }, 30000); // 30 seconds

    return () => clearInterval(interval);
  }, [currentSymbol, isOffline]);

  const pushAppRoute = (
    tab: NavTabType,
    symbol: string | null,
    sector: string | null,
    mfCode: string | null = null,
    mfCollection: string | null = null
  ) => {
    try {
      const targetPath = buildRoutePath(tab, symbol, sector, mfCode, mfCollection);
      if (window.location.pathname !== targetPath || window.location.search) {
        window.history.pushState({ inApp: true, tab, symbol, sector, mfCode, mfCollection }, '', targetPath);
        navigationDepthRef.current += 1;
      }
    } catch {
      // Fallback
    }
  };

  const handleSelectStock = (symbol: string) => {
    setPreviousTab(activeTab);
    setSelectedSector(null);
    setSelectedMfCode(null);
    setSelectedMfCollection(null);
    setCurrentSymbol(symbol);
    setActiveTab('explore');
    pushAppRoute('explore', symbol, null, null, null);
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      // Fallback
    }
  };

  const handleExploreSector = (sectorName: string) => {
    setPreviousTab(activeTab);
    setCurrentSymbol(null);
    setSelectedMfCode(null);
    setSelectedMfCollection(null);
    setSelectedSector(sectorName);
    setActiveTab('explore');
    pushAppRoute('explore', null, sectorName, null, null);
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      // Fallback
    }
  };

  const handleSelectMfCollection = (collectionId: string) => {
    setPreviousTab(activeTab);
    setCurrentSymbol(null);
    setSelectedSector(null);
    setSelectedMfCode(null);
    setSelectedMfCollection(collectionId);
    setActiveTab('mutual-funds');
    pushAppRoute('mutual-funds', null, null, null, collectionId);
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      // Fallback
    }
  };

  const handleSelectMf = (schemeCode: string) => {
    setPreviousTab(activeTab);
    setCurrentSymbol(null);
    setSelectedSector(null);
    setSelectedMfCode(schemeCode);
    setActiveTab('mutual-funds');
    pushAppRoute('mutual-funds', null, null, schemeCode, selectedMfCollection);
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      // Fallback
    }
  };

  const handleBackFromMf = () => {
    if (navigationDepthRef.current > 0) {
      window.history.back();
    } else {
      setSelectedMfCode(null);
      setActiveTab('mutual-funds');
      pushAppRoute('mutual-funds', null, null, null, selectedMfCollection);
    }
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      // Fallback
    }
  };

  const handleBackFromMfCollection = () => {
    if (navigationDepthRef.current > 0) {
      window.history.back();
    } else {
      setSelectedMfCollection(null);
      setSelectedMfCode(null);
      setActiveTab('mutual-funds');
      pushAppRoute('mutual-funds', null, null, null, null);
    }
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      // Fallback
    }
  };

  const handleBackFromStock = () => {
    if (navigationDepthRef.current > 0) {
      window.history.back();
    } else {
      const fallbackTab = previousTab && previousTab !== 'explore' ? previousTab : 'explore';
      setActiveTab(fallbackTab);
      setPreviousTab(null);
      setCurrentSymbol(null);
      setSelectedSector(null);
      setStock(null);
      pushAppRoute(fallbackTab, null, null);
    }
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      // Fallback
    }
  };

  const handleBackFromSector = () => {
    if (navigationDepthRef.current > 0) {
      window.history.back();
    } else {
      setSelectedSector(null);
      pushAppRoute('explore', null, null);
    }
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      // Fallback
    }
  };

  const handleTabChange = (tab: NavTabType) => {
    if (currentSymbol || selectedSector || selectedMfCode || selectedMfCollection) {
      setCurrentSymbol(null);
      setSelectedSector(null);
      setSelectedMfCode(null);
      setSelectedMfCollection(null);
      setStock(null);
      setPreviousTab(null);
    }
    setActiveTab(tab);
    pushAppRoute(tab, null, null, null, null);
  };

  const isCurrentWatchlisted = Boolean(
    stock && watchlist.some((item) => item.symbol === stock.symbol)
  );

  const handleToggleWatchlist = () => {
    if (!stock) return;
    if (isCurrentWatchlisted) {
      setWatchlist((prev) => prev.filter((item) => item.symbol !== stock.symbol));
    } else {
      const newEntry: WatchlistEntry = {
        symbol: stock.symbol,
        name: stock.name,
        exchange: stock.exchange,
        current_price: stock.current_price,
        verdict: stock.valuation.verdict,
      };
      setWatchlist((prev) => [newEntry, ...prev]);
    }
  };

  const handleRemoveFromWatchlist = (symbol: string) => {
    setWatchlist((prev) => prev.filter((item) => item.symbol !== symbol));
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-slate-700 selection:text-white">
      {/* Top Navigation with Integrated Groww-style Search */}
      <Navbar
        indices={indices}
        watchlistCount={watchlist.length}
        openIpoCount={openIpoCount}
        onOpenWatchlist={() => setIsWatchlistOpen(true)}
        onOpenDownloadApp={Capacitor.isNativePlatform() ? undefined : () => setIsDownloadModalOpen(true)}
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        onSelectStock={handleSelectStock}
        onSelectFund={handleSelectMf}
        currentSymbol={currentSymbol}
      />

      {/* Offline Alert Banner */}
      {isOffline && (
        <div className="bg-amber-500/95 text-slate-950 px-4 py-2 text-xs font-bold flex items-center justify-center gap-2 shadow-lg">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>No Internet Connection • Retrying live market data when connection restores...</span>
        </div>
      )}

      {/* Main Content Area */}
      <main className={`flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4 sm:space-y-6 pb-20 md:pb-6 ${
        Capacitor.isNativePlatform() ? 'pb-admob-buffer' : ''
      }`}>
        {/* Explore View (The 1st Tab - Default State: No stock selected by default) */}
        <div className={activeTab === 'explore' ? 'block' : 'hidden'}>
          {currentSymbol ? (
            /* Full-Screen Stock Detail View (Search bar lives in Top Navbar like Groww) */
            <div className="space-y-4">
              {/* Loading State */}
              {loading && (
                <div className="py-24 text-center space-y-4">
                  <div className="relative w-16 h-16 mx-auto">
                    <div className="w-16 h-16 rounded-full border-4 border-slate-800 border-t-slate-400 animate-spin" />
                    <Loader2 className="w-6 h-6 text-slate-400 absolute inset-0 m-auto animate-pulse" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-white">
                      Evaluating {currentSymbol}...
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Running DCF intrinsic cash flow, Graham multiples, RSI-14, and valuation algorithms
                    </p>
                  </div>
                </div>
              )}

              {/* Mild Empty / Not Found State (Never shows harsh red error banners) */}
              {!loading && error && (
                <div className="bg-slate-900/60 border border-slate-800 rounded-3xl p-8 sm:p-10 text-center space-y-4">
                  <div className="w-16 h-16 rounded-2xl bg-slate-800/80 border border-slate-700/60 flex items-center justify-center mx-auto text-slate-300 shadow-inner">
                    <SearchX className="w-8 h-8 text-slate-400" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-base sm:text-lg font-bold text-white">
                      No Stock Found for "{currentSymbol?.replace(/\.(NS|BO)$/i, '')}"
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
                      We couldn't match this symbol to an active NSE or BSE company. Try searching by full company name above (e.g., Reliance, TCS, Cupid, MRF).
                    </p>
                  </div>
                  <div className="pt-2 flex items-center justify-center gap-2.5">
                    <button
                      onClick={handleBackFromStock}
                      className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer border border-slate-700"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back to Explore</span>
                    </button>
                    <button
                      onClick={() => fetchStockAnalysis(currentSymbol)}
                      className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Retry</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Loaded Simplified Stock Content */}
              {!loading && !error && stock && (
                <StockDetailView
                  stock={stock}
                  onBack={handleBackFromStock}
                  isWatchlisted={isCurrentWatchlisted}
                  onToggleWatchlist={handleToggleWatchlist}
                />
              )}
            </div>
          ) : selectedSector ? (
            /* Sector Deep-Dive Page (When a sector is clicked from Explore) */
            <div className="space-y-5">
              <SectorDetailView
                sectorName={selectedSector}
                onBack={handleBackFromSector}
                onSelectStock={handleSelectStock}
              />
            </div>
          ) : (
            /* Explore Home Dashboard: Most Traded Stocks, Top Movers, Sectors Trending */
            <ExploreView
              onSelectStock={handleSelectStock}
              onExploreSector={handleExploreSector}
            />
          )}
        </div>

        {/* Screener View - Kept mounted to preserve filter state and exact scroll position */}
        <div className={activeTab === 'screener' ? 'block' : 'hidden'}>
          <ScreenerView onSelectStock={handleSelectStock} />
        </div>

        {/* IPO Dashboard - Kept mounted to preserve scroll position */}
        <div className={activeTab === 'ipo' ? 'block' : 'hidden'}>
          <IPODashboard />
        </div>

        {/* Mutual Funds View - Kept mounted to preserve explore filters & search */}
        <div className={activeTab === 'mutual-funds' ? 'block' : 'hidden'}>
          <MutualFundsView
            selectedSchemeCode={selectedMfCode}
            selectedCollection={selectedMfCollection}
            onSelectFund={handleSelectMf}
            onSelectCollection={handleSelectMfCollection}
            onBackFromFund={handleBackFromMf}
            onBackFromCollection={handleBackFromMfCollection}
          />
        </div>

        {/* Watchlist View - Full page dedicated view (Groww style, no popup) */}
        <div className={activeTab === 'watchlist' ? 'block' : 'hidden'}>
          <WatchlistView
            watchlist={watchlist}
            onSelectStock={handleSelectStock}
            onRemoveFromWatchlist={handleRemoveFromWatchlist}
          />
        </div>

        {/* Dedicated mobile bottom buffer to ensure all content scrolls safely above the AdMob banner */}
        {Capacitor.isNativePlatform() && (
          <div className="h-28 w-full shrink-0 pointer-events-none" aria-hidden="true" />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (Modern Groww / Upstox Style) */}
      <BottomNav
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        openIpoCount={openIpoCount}
        watchlistCount={watchlist.length}
        currentSymbol={currentSymbol}
        onBackFromStock={handleBackFromStock}
      />

      {/* Watchlist Side Drawer */}
      <WatchlistDrawer
        isOpen={isWatchlistOpen}
        onClose={() => setIsWatchlistOpen(false)}
        watchlist={watchlist}
        onSelectStock={handleSelectStock}
        onRemoveFromWatchlist={handleRemoveFromWatchlist}
      />

      {/* Download App Modal & Smart Banner (only for browser visitors) */}
      {!Capacitor.isNativePlatform() && (
        <DownloadAppModal
          forceOpen={isDownloadModalOpen}
          onClose={() => setIsDownloadModalOpen(false)}
        />
      )}

      {/* Footer */}
      <footer className={`border-t border-slate-800/80 py-6 text-center text-xs text-slate-500 ${
        Capacitor.isNativePlatform() ? 'pb-admob-buffer' : ''
      }`}>
        <p>
          Stockly • Quantitative Stock & IPO Valuation Engine (NSE & BSE)
        </p>
        <p className="text-[11px] text-slate-600 mt-1">
          Designed for educational, fundamental, and IPO analysis. Financial data powered by yfinance & public registries.
        </p>
        <div className="mt-3 flex items-center justify-center gap-4 text-[11px] text-slate-500">
          <a
            href="/privacy-policy.html"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-emerald-400 transition-colors underline"
          >
            Privacy Policy
          </a>
          {!Capacitor.isNativePlatform() && (
            <>
              <span>•</span>
              <button
                onClick={() => setIsDownloadModalOpen(true)}
                className="hover:text-emerald-400 transition-colors"
              >
                Download Mobile App
              </button>
            </>
          )}
        </div>
      </footer>
    </div>
  );
}

export default App;
