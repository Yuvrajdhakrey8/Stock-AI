import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ShieldCheck,
  TrendingUp,
  Clock,
  Activity,
  Calculator,
  Sparkles,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import type { MutualFundDetail } from '../types';

interface MutualFundDetailViewProps {
  fund: MutualFundDetail;
  onBack: () => void;
}

export const MutualFundDetailView: React.FC<MutualFundDetailViewProps> = ({ fund, onBack }) => {
  const [timeframe, setTimeframe] = useState<'6M' | '1Y' | '3Y' | 'ALL'>('3Y');
  const [calcMode, setCalcMode] = useState<'sip' | 'lumpsum'>('sip');
  const [amount, setAmount] = useState<number>(5000);
  const [years, setYears] = useState<number>(5);

  const rec = fund.recommendation;
  const ret = fund.returns;
  const risk = fund.risk_metrics;
  const isDayPos = fund.day_change_percent >= 0;

  // Filter chart data by selected timeframe
  const filteredChart = useMemo(() => {
    if (!fund.chart || fund.chart.length === 0) return [];
    if (timeframe === 'ALL' || timeframe === '3Y') return fund.chart;
    const countMap = { '6M': 22, '1Y': 42 };
    const take = countMap[timeframe] || fund.chart.length;
    return fund.chart.slice(-Math.min(take, fund.chart.length));
  }, [fund.chart, timeframe]);

  // Expected annual return assumption derived from fund's 3Y/5Y/1Y CAGR (conservative cap)
  const expectedAnnualRate = useMemo(() => {
    const raw = ret.ret_3y ?? ret.ret_5y ?? ret.ret_1y ?? 12.0;
    return Math.min(Math.max(raw, 4.0), 24.0);
  }, [ret]);

  const sipProjection = useMemo(() => {
    const months = years * 12;
    const r = expectedAnnualRate / 100 / 12;
    if (calcMode === 'sip') {
      const invested = amount * months;
      const futureVal = r > 0 ? amount * ((Math.pow(1 + r, months) - 1) / r) * (1 + r) : invested;
      return {
        invested: Math.round(invested),
        estimatedValue: Math.round(futureVal),
        estGain: Math.round(futureVal - invested),
      };
    } else {
      const invested = amount * 12; // Reasonable lumpsum anchor or direct amount
      const baseLump = amount >= 10000 ? amount : amount * 10;
      const futureVal = baseLump * Math.pow(1 + expectedAnnualRate / 100, years);
      return {
        invested: Math.round(baseLump),
        estimatedValue: Math.round(futureVal),
        estGain: Math.round(futureVal - baseLump),
      };
    }
  }, [calcMode, amount, years, expectedAnnualRate]);

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* Main 2-Column Layout (Groww Mutual Fund Detail Pattern) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left 8 Columns: Header, Chart, Situation Guide, Returns & Risk */}
        <div className="lg:col-span-8 space-y-4">
          {/* Header Card */}
          <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/70">
              <button
                onClick={onBack}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/70 border border-slate-800 hover:bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold transition-all cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>

              <div className="flex items-center gap-2 text-[11px]">
                <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-medium">
                  {fund.category_short}
                </span>
                <span
                  className={`px-2 py-0.5 rounded font-semibold ${
                    fund.plan_type === 'Direct'
                      ? 'bg-teal-950/60 text-teal-300 border border-teal-800/40'
                      : 'bg-amber-950/60 text-amber-300 border border-amber-800/40'
                  }`}
                >
                  {fund.plan_type} • {fund.option_type}
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <h1 className="text-lg sm:text-xl font-bold text-white leading-snug">
                  {fund.scheme_name}
                </h1>
                <p className="text-xs text-slate-400">
                  {fund.fund_house} • Age: {fund.fund_age_years} Yrs
                </p>
              </div>

              <div className="text-left sm:text-right shrink-0">
                <div className="text-xs text-slate-400">NAV ({fund.latest_date})</div>
                <div className="text-2xl font-bold text-white">₹{fund.latest_nav.toFixed(2)}</div>
                <div className={`text-xs font-semibold ${isDayPos ? 'text-teal-400' : 'text-rose-400'}`}>
                  {isDayPos ? '+' : ''}{fund.day_change_percent.toFixed(2)}% (1D)
                </div>
              </div>
            </div>

            {/* Situation Verdict Strip */}
            <div className="pt-3 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-slate-400 font-medium">Pick Verdict:</span>
                <span
                  className={`text-xs font-bold px-2.5 py-0.5 rounded-md ${
                    rec.verdict_badge === 'success'
                      ? 'bg-teal-950/60 text-teal-300 border border-teal-800/50'
                      : rec.verdict_badge === 'danger'
                      ? 'bg-rose-950/60 text-rose-300 border border-rose-800/50'
                      : 'bg-amber-950/60 text-amber-300 border border-amber-800/50'
                  }`}
                >
                  {rec.verdict}
                </span>
                <span className="text-[11px] font-semibold bg-slate-800 text-slate-200 px-2 py-0.5 rounded">
                  Score: {rec.quality_score}/100
                </span>
              </div>

              <div className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                <Clock className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                <span>Ideal Horizon: <strong className="text-white">{rec.ideal_horizon}</strong></span>
              </div>
            </div>

            <p className="text-xs text-slate-300 bg-slate-950/60 border border-slate-800 rounded-xl p-3">
              {rec.summary}
            </p>
          </div>

          {/* Interactive NAV History Chart */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-teal-400" />
                  <span>NAV Performance Trend</span>
                </h3>
                <p className="text-[11px] text-slate-400">Historical Net Asset Value compounding curve</p>
              </div>

              <div className="bg-slate-950 p-1 rounded-xl border border-slate-800 flex gap-1 text-xs">
                {(['6M', '1Y', '3Y', 'ALL'] as const).map((tf) => (
                  <button
                    key={tf}
                    onClick={() => setTimeframe(tf)}
                    className={`px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                      timeframe === tf
                        ? 'bg-slate-800 text-white font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-60 sm:h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={filteredChart} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="mfNavGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#00d09c" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#00d09c" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                  <XAxis dataKey="label" stroke="#64748b" fontSize={11} tickLine={false} minTickGap={24} />
                  <YAxis
                    domain={['auto', 'auto']}
                    stroke="#64748b"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => `₹${v}`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '0.75rem',
                      fontSize: '12px',
                    }}
                    formatter={(val: any) => [`₹${Number(val).toFixed(2)}`, 'NAV']}
                  />
                  <Area
                    type="monotone"
                    dataKey="nav"
                    stroke="#00d09c"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#mfNavGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Returns & Crash Risk Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: '1Y Return', value: ret.ret_1y },
              { label: '3Y CAGR', value: ret.ret_3y },
              { label: '5Y CAGR', value: ret.ret_5y },
              { label: 'Max Crash Dip', value: -risk.max_drawdown_pct, isRisk: true },
            ].map((stat) => {
              const hasVal = stat.value !== null && stat.value !== undefined;
              const isPos = (stat.value ?? 0) >= 0;
              return (
                <div key={stat.label} className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5">
                  <div className="text-[11px] text-slate-400 font-medium">{stat.label}</div>
                  <div
                    className={`text-base sm:text-lg font-extrabold mt-1 ${
                      !hasVal
                        ? 'text-slate-500'
                        : stat.isRisk
                        ? 'text-amber-300'
                        : isPos
                        ? 'text-teal-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {hasVal ? `${isPos && !stat.isRisk ? '+' : ''}${stat.value?.toFixed(2)}%` : '—'}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Situational Recommendation: When To Pick vs When To Avoid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="bg-teal-950/15 border border-teal-800/40 rounded-2xl p-4 space-y-2.5">
              <h3 className="text-xs sm:text-sm font-bold text-teal-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>When You Should Pick This Fund</span>
              </h3>
              <ul className="space-y-1.5">
                {rec.best_situations.map((s, idx) => (
                  <li key={idx} className="text-xs text-slate-200 flex items-start gap-2">
                    <span className="text-teal-400 mt-0.5">•</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-rose-950/15 border border-rose-800/40 rounded-2xl p-4 space-y-2.5">
              <h3 className="text-xs sm:text-sm font-bold text-rose-300 flex items-center gap-2">
                <XCircle className="w-4 h-4 shrink-0" />
                <span>When You Should Avoid It</span>
              </h3>
              <ul className="space-y-1.5">
                {rec.avoid_situations.map((s, idx) => (
                  <li key={idx} className="text-xs text-slate-200 flex items-start gap-2">
                    <span className="text-rose-400 mt-0.5">•</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Risk & Pros/Cons Details */}
          <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-slate-300" />
                <span>Quantitative Quality & Risk Metrics</span>
              </h3>
              <div className="flex items-center gap-3 text-xs text-slate-300">
                <span>Sharpe: <strong className="text-white">{risk.sharpe_ratio}</strong></span>
                <span>Volatility: <strong className="text-white">{risk.volatility_pct}%</strong></span>
                {risk.rolling_1y_positive_pct !== null && risk.rolling_1y_positive_pct !== undefined && (
                  <span>1Y Consistency: <strong className="text-teal-300">{risk.rolling_1y_positive_pct}%</strong></span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800/80">
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-teal-400">Strengths</div>
                {rec.pros.length > 0 ? (
                  rec.pros.map((p, idx) => (
                    <div key={idx} className="text-xs text-slate-300 flex items-start gap-1.5">
                      <TrendingUp className="w-3.5 h-3.5 text-teal-400 shrink-0 mt-0.5" />
                      <span>{p}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-500">Standard category alignment</p>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-amber-400">Watchouts</div>
                {rec.cons.length > 0 ? (
                  rec.cons.map((c, idx) => (
                    <div key={idx} className="text-xs text-slate-300 flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                      <span>{c}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-teal-300/80">No major fee or risk-adjusted red flags detected.</p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right 4 Columns: Interactive SIP & Wealth Simulator (Groww Image 2 Right Panel) */}
        <div className="lg:col-span-4 bg-slate-900/70 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 lg:sticky lg:top-24">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Calculator className="w-4 h-4 text-teal-400" />
              <span>SIP Return Estimator</span>
            </h3>
            <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-semibold">
              Est. {expectedAnnualRate.toFixed(1)}% p.a.
            </span>
          </div>

          {/* SIP vs One-time Toggle */}
          <div className="grid grid-cols-2 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
            <button
              onClick={() => {
                setCalcMode('sip');
                setAmount(5000);
              }}
              className={`py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                calcMode === 'sip' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Monthly SIP
            </button>
            <button
              onClick={() => {
                setCalcMode('lumpsum');
                setAmount(50000);
              }}
              className={`py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                calcMode === 'lumpsum' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              One-time
            </button>
          </div>

          {/* Amount Input */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{calcMode === 'sip' ? 'Monthly Amount' : 'Investment Amount'}</span>
              <span className="font-mono font-bold text-white">₹{amount.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {(calcMode === 'sip' ? [2000, 5000, 10000, 25000] : [25000, 50000, 100000, 500000]).map((preset) => (
                <button
                  key={preset}
                  onClick={() => setAmount(preset)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                    amount === preset
                      ? 'bg-teal-500/20 border-teal-500/40 text-teal-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  ₹{preset >= 100000 ? `${preset / 100000}L` : `${preset / 1000}k`}
                </button>
              ))}
            </div>
          </div>

          {/* Horizon Selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Time Horizon</span>
              <span className="font-bold text-white">{years} {years === 1 ? 'Year' : 'Years'}</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {[1, 3, 5, 10].map((yr) => (
                <button
                  key={yr}
                  onClick={() => setYears(yr)}
                  className={`py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                    years === yr
                      ? 'bg-slate-800 border-slate-600 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {yr}Y
                </button>
              ))}
            </div>
          </div>

          {/* Output Summary */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Total Invested</span>
              <span className="font-semibold text-slate-200">
                ₹{sipProjection.invested.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Estimated Gain</span>
              <span className="font-semibold text-teal-400">
                +₹{sipProjection.estGain.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">Estimated Value</span>
              <span className="text-lg font-extrabold text-white">
                ₹{sipProjection.estimatedValue.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {/* Horizon Warning if user simulates 1Y on a high-risk equity fund */}
          {years < 3 && risk.risk_level.includes('High') && (
            <div className="text-[11px] text-amber-300 bg-amber-950/30 border border-amber-800/40 rounded-xl p-2.5 flex items-start gap-2">
              <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                Caution: This is a {risk.risk_level}-risk fund (Max crash -{risk.max_drawdown_pct}%). For {years}Y goals, consider Short-Term Liquid/Arbitrage funds instead.
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
