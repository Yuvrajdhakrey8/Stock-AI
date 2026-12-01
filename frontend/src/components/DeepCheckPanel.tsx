import React from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  BarChart3,
  Banknote,
  Users,
  Newspaper,
  ExternalLink,
  Loader2,
} from 'lucide-react';
import type { DeepCheckResponse, DeepCheckStatus } from '../types';

interface DeepCheckPanelProps {
  data: DeepCheckResponse | null;
  loading: boolean;
}

const StatusIcon: React.FC<{ status: DeepCheckStatus }> = ({ status }) => {
  if (status === 'pass') {
    return <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />;
  }
  if (status === 'warning') {
    return <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />;
  }
  return <XCircle className="w-4 h-4 text-rose-400 shrink-0" />;
};

const statusBorderClass = (status: DeepCheckStatus) => {
  if (status === 'pass') return 'border-teal-800/40 bg-teal-950/15';
  if (status === 'warning') return 'border-amber-800/40 bg-amber-950/15';
  return 'border-rose-800/40 bg-rose-950/15';
};

export const DeepCheckPanel: React.FC<DeepCheckPanelProps> = ({ data, loading }) => {
  if (loading && !data) {
    return (
      <div className="p-6 text-center text-slate-400 text-xs sm:text-sm flex items-center justify-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-teal-400" />
        <span>Analyzing 4-quarter results, operating cash flow, promoter trend & latest news...</span>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-4 text-center text-slate-400 text-xs">
        Deep quality data is currently unavailable for this stock.
      </div>
    );
  }

  const { quarterly_trend: q, cash_flow_quality: cf, promoter_health: prom, news_sentiment: news } = data;

  return (
    <div className="space-y-4">
      {/* Top Deep-Check Verdict Summary */}
      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-slate-400 font-medium">Deep-Check Suggestion:</span>
            <span
              className={`text-xs font-bold px-2.5 py-0.5 rounded-md ${
                data.adjusted_badge === 'success'
                  ? 'bg-teal-950/60 text-teal-300 border border-teal-800/50'
                  : data.adjusted_badge === 'danger'
                  ? 'bg-rose-950/60 text-rose-300 border border-rose-800/50'
                  : 'bg-amber-950/60 text-amber-300 border border-amber-800/50'
              }`}
            >
              {data.adjusted_verdict}
            </span>
            <span className="text-[11px] font-semibold text-slate-300 bg-slate-800 px-2 py-0.5 rounded">
              Quality Score: {data.deep_quality_score}/100
            </span>
          </div>
          <p className="text-xs text-slate-300">{data.adjusted_reason}</p>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-semibold shrink-0">
          <span className="px-2 py-1 rounded-lg bg-teal-950/40 text-teal-300 border border-teal-800/40">
            {data.summary_counts.passed} Passed
          </span>
          {data.summary_counts.warnings > 0 && (
            <span className="px-2 py-1 rounded-lg bg-amber-950/40 text-amber-300 border border-amber-800/40">
              {data.summary_counts.warnings} Caution
            </span>
          )}
          {data.summary_counts.red_flags > 0 && (
            <span className="px-2 py-1 rounded-lg bg-rose-950/40 text-rose-300 border border-rose-800/40">
              {data.summary_counts.red_flags} Red Flag
            </span>
          )}
        </div>
      </div>

      {/* 4-Matrix Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {/* 1. Last 4 Quarters Revenue & Profit + One-Time Gain */}
        <div className={`rounded-xl border p-3.5 sm:p-4 space-y-3 ${statusBorderClass(q.status)}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-slate-300 shrink-0" />
              <h4 className="text-xs sm:text-sm font-bold text-white">
                1. 4-Quarter Revenue & Profit Trend
              </h4>
            </div>
            <StatusIcon status={q.status} />
          </div>

          <p className="text-xs text-slate-300">{q.headline}</p>

          {q.quarters && q.quarters.length > 0 && (
            <div className="bg-slate-950/60 border border-slate-800/80 rounded-lg overflow-hidden">
              <div className="grid grid-cols-4 px-2.5 py-1.5 text-[10px] font-semibold text-slate-400 border-b border-slate-800/80">
                <span>Quarter</span>
                <span className="text-right">Revenue (Cr)</span>
                <span className="text-right">Op. Profit</span>
                <span className="text-right">Net Profit</span>
              </div>
              <div className="divide-y divide-slate-800/50">
                {q.quarters.map((item) => (
                  <div key={item.period} className="grid grid-cols-4 px-2.5 py-1.5 text-[11px] text-slate-200">
                    <span className="font-medium text-slate-300">{item.period}</span>
                    <span className="text-right font-mono">
                      {item.revenue_cr !== null && item.revenue_cr !== undefined
                        ? `₹${item.revenue_cr.toLocaleString('en-IN')}`
                        : '—'}
                    </span>
                    <span className="text-right font-mono text-slate-300">
                      {item.operating_profit_cr !== null && item.operating_profit_cr !== undefined
                        ? `₹${item.operating_profit_cr.toLocaleString('en-IN')}`
                        : '—'}
                    </span>
                    <span
                      className={`text-right font-mono font-semibold ${
                        (item.net_profit_cr ?? 0) >= 0 ? 'text-teal-300' : 'text-rose-400'
                      }`}
                    >
                      {item.net_profit_cr !== null && item.net_profit_cr !== undefined
                        ? `₹${item.net_profit_cr.toLocaleString('en-IN')}`
                        : '—'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <span className="font-semibold text-slate-300">One-Time Gain Check:</span>
            <span className={q.one_time_gain_suspected ? 'text-amber-300' : 'text-teal-300'}>
              {q.one_time_note}
            </span>
          </div>
        </div>

        {/* 2. Paper Profit vs Real Cash (Cash Flow Trap) */}
        <div className={`rounded-xl border p-3.5 sm:p-4 space-y-3 ${statusBorderClass(cf.status)}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <Banknote className="w-4 h-4 text-slate-300 shrink-0" />
              <h4 className="text-xs sm:text-sm font-bold text-white">
                2. Cash Flow Quality (Real Cash vs Profit)
              </h4>
            </div>
            <StatusIcon status={cf.status} />
          </div>

          <p className="text-xs text-slate-300">{cf.headline}</p>

          {cf.is_applicable && cf.ocf_cr !== null && cf.net_profit_cr !== null ? (
            <div className="bg-slate-950/60 border border-slate-800/80 rounded-lg p-3 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Operating Cash Flow (OCF)</span>
                <span className={`font-mono font-bold ${(cf.ocf_cr ?? 0) >= 0 ? 'text-teal-300' : 'text-rose-400'}`}>
                  ₹{cf.ocf_cr?.toLocaleString('en-IN')} Cr
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Reported Net Profit (TTM)</span>
                <span className="font-mono font-bold text-white">
                  ₹{cf.net_profit_cr?.toLocaleString('en-IN')} Cr
                </span>
              </div>
              {cf.ocf_to_pat_ratio !== null && cf.ocf_to_pat_ratio !== undefined && (
                <div className="pt-2 border-t border-slate-800/70 space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">Cash Conversion Ratio</span>
                    <span
                      className={`font-bold ${
                        cf.status === 'pass'
                          ? 'text-teal-300'
                          : cf.status === 'warning'
                          ? 'text-amber-300'
                          : 'text-rose-400'
                      }`}
                    >
                      {cf.label}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        cf.status === 'pass'
                          ? 'bg-teal-400'
                          : cf.status === 'warning'
                          ? 'bg-amber-400'
                          : 'bg-rose-400'
                      }`}
                      style={{ width: `${Math.min(Math.max((cf.ocf_to_pat_ratio || 0) * 100, 5), 100)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-slate-950/60 border border-slate-800/80 rounded-lg p-3 text-xs text-slate-400">
              {cf.label} — Industrial OCF/PAT ratio does not apply directly to lending/banking balance sheets.
            </div>
          )}

          <p className="text-[11px] text-slate-400">
            Detects whether accounting profits are backed by actual cash collection or stuck in receivables.
          </p>
        </div>

        {/* 3. Promoter & Institutional Shareholding */}
        <div className={`rounded-xl border p-3.5 sm:p-4 space-y-3 ${statusBorderClass(prom.status)}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-slate-300 shrink-0" />
              <h4 className="text-xs sm:text-sm font-bold text-white">
                3. Promoter Holding & Pledge Watch
              </h4>
            </div>
            <StatusIcon status={prom.status} />
          </div>

          <p className="text-xs text-slate-300">{prom.headline}</p>

          <div className="grid grid-cols-3 gap-2">
            <div className="bg-slate-950/60 border border-slate-800/80 rounded-lg p-2 text-center">
              <div className="text-[10px] text-slate-400">Promoters</div>
              <div className="text-xs sm:text-sm font-bold text-white mt-0.5">
                {prom.promoter_pct !== null && prom.promoter_pct !== undefined ? `${prom.promoter_pct.toFixed(1)}%` : '—'}
              </div>
              {prom.promoter_change_pct !== 0 && (
                <div className={`text-[10px] font-semibold ${prom.promoter_change_pct > 0 ? 'text-teal-400' : 'text-rose-400'}`}>
                  {prom.promoter_change_pct > 0 ? '+' : ''}{prom.promoter_change_pct.toFixed(2)}%
                </div>
              )}
            </div>
            <div className="bg-slate-950/60 border border-slate-800/80 rounded-lg p-2 text-center">
              <div className="text-[10px] text-slate-400">FIIs</div>
              <div className="text-xs sm:text-sm font-bold text-white mt-0.5">
                {prom.fii_pct !== null && prom.fii_pct !== undefined ? `${prom.fii_pct.toFixed(1)}%` : '—'}
              </div>
            </div>
            <div className="bg-slate-950/60 border border-slate-800/80 rounded-lg p-2 text-center">
              <div className="text-[10px] text-slate-400">DIIs</div>
              <div className="text-xs sm:text-sm font-bold text-white mt-0.5">
                {prom.dii_pct !== null && prom.dii_pct !== undefined ? `${prom.dii_pct.toFixed(1)}%` : '—'}
              </div>
            </div>
          </div>

          <div className="text-[11px] text-slate-400">
            <span className="font-semibold text-slate-300">Pledge Watch: </span>
            <span>{prom.pledge_warning}</span>
          </div>
        </div>

        {/* 4. Recent News & Catalysts */}
        <div className={`rounded-xl border p-3.5 sm:p-4 space-y-3 ${statusBorderClass(news.status)}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <Newspaper className="w-4 h-4 text-slate-300 shrink-0" />
              <h4 className="text-xs sm:text-sm font-bold text-white">
                4. Recent News & Catalysts
              </h4>
            </div>
            <StatusIcon status={news.status} />
          </div>

          <p className="text-xs text-slate-300">{news.headline}</p>

          {news.headlines && news.headlines.length > 0 ? (
            <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
              {news.headlines.map((item, idx) => (
                <a
                  key={idx}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block bg-slate-950/60 hover:bg-slate-900 border border-slate-800/80 rounded-lg p-2 transition-colors group"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] text-slate-200 group-hover:text-white line-clamp-2 leading-snug">
                      {item.title}
                    </span>
                    <ExternalLink className="w-3 h-3 text-slate-500 group-hover:text-slate-300 shrink-0 mt-0.5" />
                  </div>
                  <div className="flex items-center justify-between mt-1 text-[10px] text-slate-400">
                    <span>{item.source} • {item.published}</span>
                    {item.sentiment !== 'neutral' && (
                      <span
                        className={`px-1.5 py-0.2 rounded font-semibold ${
                          item.sentiment === 'positive'
                            ? 'bg-teal-950/60 text-teal-300'
                            : 'bg-rose-950/60 text-rose-300'
                        }`}
                      >
                        {item.sentiment === 'positive' ? 'Positive' : 'Caution'}
                      </span>
                    )}
                  </div>
                </a>
              ))}
            </div>
          ) : (
            <div className="text-xs text-slate-400">No recent news headlines retrieved.</div>
          )}
        </div>
      </div>
    </div>
  );
};
