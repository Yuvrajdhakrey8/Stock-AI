import React, { useState, useEffect } from 'react';

interface CompanyLogoProps {
  name: string;
  symbol?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

// High-res curated overrides where default CDN icon is small or aliased
const SYMBOL_LOGO_OVERRIDES: Record<string, string> = {
  'M&M': 'https://assets-netstorage.groww.in/stock-assets/logos/GSTK500520.png',
  'ZOMATO': 'https://images.dhan.co/symbol/ETERNAL.png',
};

// Curated domain mapping for IPOs & backup resolution
const BRAND_DOMAINS: Record<string, string> = {
  // Top Stocks
  'RELIANCE': 'ril.com',
  'TCS': 'tcs.com',
  'HDFCBANK': 'hdfcbank.com',
  'INFY': 'infosys.com',
  'ICICIBANK': 'icicibank.com',
  'TATAMOTORS': 'tatamotors.com',
  'TATASTEEL': 'tatasteel.com',
  'SBIN': 'sbi.co.in',
  'BHARTIARTL': 'airtel.in',
  'ITC': 'itcportal.com',
  'KOTAKBANK': 'kotak.com',
  'LT': 'larsentoubro.com',
  'AXISBANK': 'axisbank.com',
  'HINDUNILVR': 'hul.co.in',
  'MARUTI': 'marutisuzuki.com',
  'BAJFINANCE': 'bajajfinserv.in',
  'ASIANPAINT': 'asianpaints.com',
  'MUTHOOTFIN': 'muthootfinance.com',
  'ETERNAL': 'zomato.com',
  'ZOMATO': 'zomato.com',
  'PAYTM': 'paytm.com',
  'NYKAA': 'nykaa.com',
  'HAL': 'hal-india.co.in',
  'TITAN': 'titancompany.in',
  'WIPRO': 'wipro.com',
  'ADANIENT': 'adanienterprises.com',
  'ADANIPORTS': 'adaniports.com',
  'SUNPHARMA': 'sunpharma.com',
  'POWERGRID': 'powergrid.in',
  'NTPC': 'ntpc.co.in',
  'ONGC': 'ongcindia.com',
  'COALINDIA': 'coalindia.in',
  'IRCTC': 'irctc.co.in',
  'BHEL': 'bhel.com',
  'BEL': 'bel-india.in',
  'TECHM': 'techmahindra.com',
  'ULTRACEMCO': 'ultratechcement.com',
  'HCLTECH': 'hcltech.com',
  'LTTS': 'ltts.com',
  'TRENT': 'mytrent.com',
  'PCJEWELLER': 'pcjeweller.com',
  'FRACTAL': 'fractal.ai',
  'SHOPERSTOP': 'shoppersstop.com',
  'IOC': 'iocl.com',
  'MRF': 'mrftyres.com',
  'M&M': 'mahindra.com',
  'CUPID': 'cupidlimited.com',
  'BPCL': 'bharatpetroleum.in',
  'INDIGO': 'goindigo.in',
  'DMART': 'dmartindia.com',

  // Prominent IPOs
  'JIO': 'jio.com',
  'PARAS': 'parashospitals.com',
  'ZETWERK': 'zetwerk.com',
  'TONBO': 'tonboimaging.com',
  'SAHAJANAND': 'smtpl.com',
  'SMT': 'smtpl.com',
  'SHELLZ': 'shellz.in',
  'BONFIGLIOLI': 'bonfiglioli.com',
  'RAVITA': 'ravitaengineering.com',
  'FUSION': 'fusioncx.com',
  'SWIGGY': 'swiggy.com',
  'HYUNDAI': 'hyundai.com',
  'OLAELEC': 'olaelectric.com',
  'BAJAJHFL': 'bajajhousingfinance.in',
  'PREMIEREN': 'premierenergies.com',
  'KRN': 'krnheat-exchanger.com',
  'WAREE': 'waaree.com',
  'AFFELE': 'affle.com',
  'ACME': 'acme.in',
  'SAGAR': 'sagardeep.org',
  'DIFFUSION': 'diffusionengineers.com',
  'MANBA': 'manbafinance.com',
  'ARKADE': 'arkade.in',
  'NORTHERN': 'northernarc.com',
  'WESTERN': 'westerncarriers.in',
  'TOLINS': 'tolinstyres.com',
  'KROSS': 'krosslimited.com',
  'GALA': 'galaprecision.com',
  'BAAZAR': 'baazarstyle.com',
  'ECOS': 'ecosmobility.com',
  'ORIENT': 'orienttech.com',
  'INTERARCH': 'interarchbuildings.com',
  'SARASWATI': 'ssilindia.com',
};

// Groww-style vibrant color palettes for fallback monogram badges
const VIBRANT_PALETTES = [
  { bg: 'bg-amber-500', text: 'text-slate-950', ring: 'ring-amber-400/30' },
  { bg: 'bg-blue-600', text: 'text-white', ring: 'ring-blue-400/30' },
  { bg: 'bg-emerald-600', text: 'text-white', ring: 'ring-emerald-400/30' },
  { bg: 'bg-purple-600', text: 'text-white', ring: 'ring-purple-400/30' },
  { bg: 'bg-rose-500', text: 'text-white', ring: 'ring-rose-400/30' },
  { bg: 'bg-indigo-600', text: 'text-white', ring: 'ring-indigo-400/30' },
  { bg: 'bg-teal-500', text: 'text-slate-950', ring: 'ring-teal-400/30' },
  { bg: 'bg-orange-500', text: 'text-white', ring: 'ring-orange-400/30' },
  { bg: 'bg-sky-500', text: 'text-slate-950', ring: 'ring-sky-400/30' },
  { bg: 'bg-pink-600', text: 'text-white', ring: 'ring-pink-400/30' },
];

function getInitials(name: string): string {
  if (!name) return 'ST';
  const clean = name
    .replace(/\b(Limited|Ltd|India|Corporation|Corp|Technologies|Tech|Industries|Services|Finance|Enterprises)\b|\.NS|\.BO/gi, '')
    .trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  if (words.length === 1 && words[0].length >= 2) {
    return words[0].slice(0, 3).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

function getPalette(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % VIBRANT_PALETTES.length;
  return VIBRANT_PALETTES[index];
}

function getDomain(name: string, symbol?: string): string | null {
  const cleanSym = (symbol || '').replace(/\.(NS|BO)$/i, '').toUpperCase();
  if (cleanSym && BRAND_DOMAINS[cleanSym]) {
    return BRAND_DOMAINS[cleanSym];
  }

  const cleanName = name.toUpperCase();
  const sortedKeys = Object.keys(BRAND_DOMAINS).sort((a, b) => b.length - a.length);

  for (const key of sortedKeys) {
    const wordPattern = new RegExp(`(?:^|[^A-Z0-9])${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:[^A-Z0-9]|$)`, 'i');
    if (wordPattern.test(cleanName)) {
      return BRAND_DOMAINS[key];
    }
  }
  return null;
}

function buildLogoCandidates(name: string, symbol?: string): string[] {
  const candidates: string[] = [];
  const cleanSym = (symbol || '').replace(/\.(NS|BO)$/i, '').trim().toUpperCase();

  // 1. Curated override
  if (cleanSym && SYMBOL_LOGO_OVERRIDES[cleanSym]) {
    candidates.push(SYMBOL_LOGO_OVERRIDES[cleanSym]);
  }

  // 2. BSE numeric scrip code -> Groww netstorage CDN
  if (cleanSym && /^\d{5,6}$/.test(cleanSym)) {
    candidates.push(`https://assets-netstorage.groww.in/stock-assets/logos/GSTK${cleanSym}.png`);
  } else if (cleanSym && /^[A-Z0-9&-]{2,20}$/.test(cleanSym)) {
    // 3. NSE/BSE ticker symbol -> Dhan stock logo CDN (covers 2000+ Indian stocks)
    candidates.push(`https://images.dhan.co/symbol/${encodeURIComponent(cleanSym)}.png`);
  }

  // 4. Domain favicon backup (primarily for upcoming IPOs without listed symbol)
  const domain = getDomain(name, symbol);
  if (domain) {
    candidates.push(
      `https://t2.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://${domain}&size=128`
    );
  }

  return Array.from(new Set(candidates));
}

const SIZE_CLASSES = {
  xs: 'w-6 h-6 text-[10px] rounded-lg',
  sm: 'w-8 h-8 text-xs rounded-xl',
  md: 'w-10 h-10 text-sm rounded-xl',
  lg: 'w-12 h-12 text-base rounded-2xl',
  xl: 'w-14 h-14 text-lg rounded-2xl',
};

export const CompanyLogo: React.FC<CompanyLogoProps> = ({
  name,
  symbol,
  size = 'md',
  className = '',
}) => {
  const [tier, setTier] = useState<number>(0);

  // Reset image fallback tier whenever stock symbol or name changes
  useEffect(() => {
    setTier(0);
  }, [name, symbol]);

  const candidates = buildLogoCandidates(name, symbol);
  const logoUrl = tier < candidates.length ? candidates[tier] : null;
  const initials = getInitials(name);
  const palette = getPalette(name);
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;

  if (logoUrl) {
    return (
      <div
        className={`relative shrink-0 flex items-center justify-center bg-white border border-slate-700/80 p-1 shadow-sm overflow-hidden ${sizeClass} ${className}`}
      >
        <img
          src={logoUrl}
          alt={name}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain"
          onError={() => setTier((prev) => prev + 1)}
        />
      </div>
    );
  }

  // Fallback to Groww-style vibrant initial avatar
  return (
    <div
      className={`shrink-0 flex items-center justify-center font-black tracking-tight select-none shadow-sm ring-1 ${palette.bg} ${palette.text} ${palette.ring} ${sizeClass} ${className}`}
      title={name}
    >
      <span>{initials}</span>
    </div>
  );
};
