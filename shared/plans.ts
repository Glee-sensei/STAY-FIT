export type SubscriptionTier = 'free' | 'starter' | 'plus' | 'elite';
export type SupportedCurrency = 'USD' | 'GBP' | 'EUR' | 'NGN' | 'CAD' | 'ZAR';
export type BillingInterval = 'monthly' | 'annual';

export const TIER_RANK: Record<SubscriptionTier, number> = {
  free: 0,
  starter: 1,
  plus: 2,
  elite: 3,
};

export interface CurrencyConfig {
  code: SupportedCurrency;
  symbol: string;
  label: string;
}

export const SUPPORTED_CURRENCIES: CurrencyConfig[] = [
  { code: 'USD', symbol: '$', label: 'US Dollar (USD)' },
  { code: 'GBP', symbol: '£', label: 'British Pound (GBP)' },
  { code: 'EUR', symbol: '€', label: 'Euro (EUR)' },
  { code: 'NGN', symbol: '₦', label: 'Nigerian Naira (NGN)' },
  { code: 'CAD', symbol: 'CA$', label: 'Canadian Dollar (CAD)' },
  { code: 'ZAR', symbol: 'R', label: 'South African Rand (ZAR)' },
];

export interface PlanPrice {
  monthly: number;
  annual: number;
}

export interface PlanDefinition {
  id: SubscriptionTier;
  name: string;
  tagline: string;
  badge?: string;
  dailyCoachMessages: number;
  maxProgrammesLabel: string;
  features: string[];
  entitlements: {
    analytics: boolean;
    adaptivePlans: boolean;
    advancedReports: boolean;
    allProgrammes: boolean;
  };
  provisionalPricing: Record<SupportedCurrency, PlanPrice>;
}

/**
 * Provisional, configurable pricing across major currencies.
 * Final commercial pricing can be overridden on the server via STAYFIT_PLANS_JSON.
 */
export const DEFAULT_PLANS: PlanDefinition[] = [
  {
    id: 'free',
    name: 'Free',
    tagline: 'Start moving safely at home with zero equipment.',
    dailyCoachMessages: 8,
    maxProgrammesLabel: '3 core programmes',
    features: [
      'Full-body, core stability & active recovery programmes',
      'In-app animated demonstrations & muscle maps',
      'Basic progress tracking & workout timeline',
      'Up to 8 AI coach messages per day',
      'Weather-aware wellness reminders',
    ],
    entitlements: {
      analytics: false,
      adaptivePlans: false,
      advancedReports: false,
      allProgrammes: false,
    },
    provisionalPricing: {
      USD: { monthly: 0, annual: 0 },
      GBP: { monthly: 0, annual: 0 },
      EUR: { monthly: 0, annual: 0 },
      NGN: { monthly: 0, annual: 0 },
      CAD: { monthly: 0, annual: 0 },
      ZAR: { monthly: 0, annual: 0 },
    },
  },
  {
    id: 'starter',
    name: 'Starter',
    tagline: 'Build consistency with expanded routines and more coaching.',
    dailyCoachMessages: 30,
    maxProgrammesLabel: '5 programmes',
    features: [
      'Everything in Free',
      'Unlocks Fat Loss & Bodyweight Strength programmes',
      'Personalised level-adjusted routines & progressions',
      'Up to 30 AI coach messages per day',
      'Adaptive coaching tone & habit nudges',
    ],
    entitlements: {
      analytics: false,
      adaptivePlans: true,
      advancedReports: false,
      allProgrammes: false,
    },
    provisionalPricing: {
      USD: { monthly: 6, annual: 58 },
      GBP: { monthly: 5, annual: 48 },
      EUR: { monthly: 6, annual: 58 },
      NGN: { monthly: 4500, annual: 43200 },
      CAD: { monthly: 8, annual: 77 },
      ZAR: { monthly: 95, annual: 910 },
    },
  },
  {
    id: 'plus',
    name: 'Plus',
    tagline: 'Adaptive progression plans and deeper performance insight.',
    badge: 'Popular',
    dailyCoachMessages: 100,
    maxProgrammesLabel: '7 programmes',
    features: [
      'Everything in Starter',
      'Unlocks Muscle Development & Deep Mobility programmes',
      'Adaptive progression plans tuned to your history',
      'Detailed workout & consistency analytics',
      'Up to 100 AI coach messages per day',
    ],
    entitlements: {
      analytics: true,
      adaptivePlans: true,
      advancedReports: false,
      allProgrammes: false,
    },
    provisionalPricing: {
      USD: { monthly: 12, annual: 115 },
      GBP: { monthly: 10, annual: 96 },
      EUR: { monthly: 11, annual: 106 },
      NGN: { monthly: 9500, annual: 91200 },
      CAD: { monthly: 16, annual: 154 },
      ZAR: { monthly: 190, annual: 1820 },
    },
  },
  {
    id: 'elite',
    name: 'Elite',
    tagline: 'The complete Stay Fit home-training and coaching experience.',
    dailyCoachMessages: 300,
    maxProgrammesLabel: 'All 8 programmes',
    features: [
      'Everything in Plus',
      'Unlocks full Cardiovascular Endurance programme',
      'Advanced progress reporting & long-term trend breakdowns',
      'High-volume AI coaching (300 messages/day)',
      'Full personalised persona memory & priority features',
    ],
    entitlements: {
      analytics: true,
      adaptivePlans: true,
      advancedReports: true,
      allProgrammes: true,
    },
    provisionalPricing: {
      USD: { monthly: 20, annual: 192 },
      GBP: { monthly: 16, annual: 154 },
      EUR: { monthly: 18, annual: 173 },
      NGN: { monthly: 16000, annual: 153600 },
      CAD: { monthly: 27, annual: 259 },
      ZAR: { monthly: 320, annual: 3070 },
    },
  },
];

export function hasTierAccess(
  currentTier: SubscriptionTier,
  requiredTier: SubscriptionTier
): boolean {
  return TIER_RANK[currentTier] >= TIER_RANK[requiredTier];
}

export function isSupportedCurrency(value: string): value is SupportedCurrency {
  return SUPPORTED_CURRENCIES.some(c => c.code === value);
}

export function formatPlanPrice(
  amount: number,
  currency: SupportedCurrency
): string {
  if (amount <= 0) return 'Free';
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: amount >= 1000 ? 0 : 2,
    }).format(amount);
  } catch {
    const meta = SUPPORTED_CURRENCIES.find(c => c.code === currency);
    return `${meta?.symbol || ''}${amount.toLocaleString()}`;
  }
}

export function guessPreferredCurrency(): SupportedCurrency {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const lang = (navigator.language || '').toUpperCase();
    if (tz.includes('Lagos') || lang.endsWith('NG')) return 'NGN';
    if (tz.includes('London') || lang.endsWith('GB')) return 'GBP';
    if (tz.includes('Johannesburg') || lang.endsWith('ZA')) return 'ZAR';
    if (tz.includes('Toronto') || tz.includes('Vancouver') || lang.endsWith('CA'))
      return 'CAD';
    if (
      tz.startsWith('Europe/') ||
      ['DE', 'FR', 'ES', 'IT', 'NL', 'PT', 'IE'].some(cc => lang.endsWith(cc))
    ) {
      return 'EUR';
    }
  } catch {
    // Fall back to USD.
  }
  return 'USD';
}
