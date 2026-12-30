import { useEffect, useState } from 'react';
import {
  Check,
  Crown,
  Info,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  formatPlanPrice,
  guessPreferredCurrency,
  type BillingInterval,
  type CurrencyConfig,
  type SupportedCurrency,
  type SubscriptionTier,
} from '../../shared/plans';

interface ApiPlan {
  id: SubscriptionTier;
  name: string;
  tagline: string;
  badge?: string;
  dailyCoachMessages: number;
  maxProgrammesLabel: string;
  features: string[];
  price: { monthly: number; annual: number };
  currency: SupportedCurrency;
}

export interface EntitlementSnapshot {
  tier: SubscriptionTier;
  planName: string;
  entitlements: {
    analytics: boolean;
    adaptivePlans: boolean;
    advancedReports: boolean;
    allProgrammes: boolean;
  };
  coachQuota: {
    tier: SubscriptionTier;
    used: number;
    limit: number;
    remaining: number;
  };
  unlockedProgrammeIds: string[];
  billingConfigured: boolean;
}

export default function MembershipView({
  userId,
  entitlements,
  onRefreshEntitlements,
}: {
  userId: string;
  entitlements: EntitlementSnapshot | null;
  onRefreshEntitlements: () => void;
}) {
  const [currency, setCurrency] = useState<SupportedCurrency>(
    guessPreferredCurrency
  );
  const [interval, setInterval] = useState<BillingInterval>('monthly');
  const [currencies, setCurrencies] = useState<CurrencyConfig[]>([]);
  const [plans, setPlans] = useState<ApiPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [checkoutNotice, setCheckoutNotice] = useState('');
  const [busyTier, setBusyTier] = useState<SubscriptionTier | null>(null);

  useEffect(() => {
    let live = true;
    setLoading(true);
    fetch(`/api/plans?currency=${encodeURIComponent(currency)}`, {
      headers: { 'x-stayfit-user': userId },
    })
      .then(async res => {
        if (!res.ok) throw new Error('Unable to load membership plans.');
        const data = (await res.json()) as {
          supportedCurrencies: CurrencyConfig[];
          plans: ApiPlan[];
        };
        if (!live) return;
        setCurrencies(data.supportedCurrencies || []);
        setPlans(data.plans || []);
      })
      .catch(() => {
        if (live) setCheckoutNotice('Membership pricing could not be loaded.');
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [currency, userId]);

  useEffect(() => {
    onRefreshEntitlements();
  }, []);

  async function requestUpgrade(tier: SubscriptionTier) {
    setCheckoutNotice('');
    setBusyTier(tier);
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-stayfit-user': userId,
        },
        body: JSON.stringify({ tier, currency, interval }),
      });
      const data = await res.json();
      setCheckoutNotice(
        data.error ||
          'Live billing is not configured yet. No payment has been taken.'
      );
    } catch {
      setCheckoutNotice(
        'Could not reach billing service. No payment has been taken.'
      );
    } finally {
      setBusyTier(null);
    }
  }

  const currentTier = entitlements?.tier || 'free';
  const quota = entitlements?.coachQuota;

  return (
    <>
      <div className="intro">
        <small>MEMBERSHIP & CONFIGURABLE PRICING</small>
        <h1>Choose the level that fits your journey.</h1>
        <p>
          Every tier keeps workouts 100% home-friendly with zero equipment.
          Upgrade when you want expanded libraries, analytics, and higher AI
          coaching volume.
        </p>
      </div>

      {quota && (
        <section className="panel membership-status-bar">
          <div>
            <small>YOUR CURRENT SERVER-VERIFIED PLAN</small>
            <div className="status-plan-line">
              <b>{entitlements?.planName || 'Free'}</b>
              <span className={`tier-badge tier-${currentTier}`}>
                {currentTier}
              </span>
            </div>
          </div>
          <div className="status-quota">
            <div className="style-row-head">
              <small>TODAY&apos;S AI COACH MESSAGES</small>
              <strong>
                {quota.used} / {quota.limit} used
              </strong>
            </div>
            <div className="progress-track">
              <span
                style={{
                  width:
                    Math.min(
                      100,
                      quota.limit > 0 ? (quota.used / quota.limit) * 100 : 0
                    ) + '%',
                }}
              />
            </div>
          </div>
        </section>
      )}

      <div className="library-toolbar membership-toolbar">
        <div className="filter-pills">
          <button
            type="button"
            className={
              interval === 'monthly' ? 'filter-pill active' : 'filter-pill'
            }
            onClick={() => setInterval('monthly')}
          >
            Monthly
          </button>
          <button
            type="button"
            className={
              interval === 'annual' ? 'filter-pill active' : 'filter-pill'
            }
            onClick={() => setInterval('annual')}
          >
            Annual (provisional savings)
          </button>
        </div>

        <label className="currency-picker">
          <span>Currency</span>
          <select
            value={currency}
            onChange={e => setCurrency(e.target.value as SupportedCurrency)}
          >
            {(currencies.length > 0
              ? currencies
              : [{ code: 'USD' as const, symbol: '$', label: 'US Dollar (USD)' }]
            ).map(c => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="provisional-note">
        <Info size={16} />
        <span>
          Prices shown in <strong>{currency}</strong> are provisional and
          configurable by market — final billing is not enabled yet and no
          payments are processed here.
        </span>
      </div>

      {checkoutNotice && (
        <div className="notice billing-notice" role="status">
          <ShieldCheck size={16} />
          <span>{checkoutNotice}</span>
          <button onClick={() => setCheckoutNotice('')}>×</button>
        </div>
      )}

      {loading ? (
        <div className="panel">
          <p className="muted">Loading provisional membership plans…</p>
        </div>
      ) : (
        <div className="plans-grid">
          {plans.map(plan => {
            const isCurrent = plan.id === currentTier;
            const amount =
              interval === 'annual' ? plan.price.annual : plan.price.monthly;
            return (
              <article
                key={plan.id}
                className={`plan-card ${plan.badge ? 'is-featured' : ''} ${isCurrent ? 'is-current' : ''}`}
              >
                <div className="plan-card-top">
                  <span className={`tier-badge tier-${plan.id}`}>
                    {plan.id === 'elite' && <Crown size={10} />}
                    {plan.name}
                  </span>
                  {plan.badge && (
                    <span className="plan-featured-tag">
                      <Sparkles size={10} /> {plan.badge}
                    </span>
                  )}
                </div>
                <div className="plan-price">
                  <strong>{formatPlanPrice(amount, currency)}</strong>
                  {amount > 0 && (
                    <span>
                      / {interval === 'annual' ? 'year' : 'month'} · provisional
                    </span>
                  )}
                </div>
                <p className="plan-tagline">{plan.tagline}</p>
                <div className="plan-highlights">
                  <span>{plan.maxProgrammesLabel}</span>
                  <span>{plan.dailyCoachMessages} coach msgs/day</span>
                </div>
                <ul className="plan-features">
                  {plan.features.map(feature => (
                    <li key={feature}>
                      <Check size={14} />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className={
                    isCurrent
                      ? 'outline full'
                      : plan.badge
                        ? 'primary full'
                        : 'outline full'
                  }
                  disabled={isCurrent || busyTier === plan.id}
                  onClick={() => requestUpgrade(plan.id)}
                >
                  {isCurrent
                    ? 'Current plan'
                    : busyTier === plan.id
                      ? 'Checking billing status…'
                      : `Select ${plan.name}`}
                </button>
              </article>
            );
          })}
        </div>
      )}

      <p className="safety membership-foot-note">
        Access to higher-tier programmes, analytics, and daily AI coaching
        quotas is verified on the server — never just hidden in the interface.
        When you connect Stripe, Paystack, or another provider, verified
        webhooks should update each user&apos;s stored membership tier.
      </p>
    </>
  );
}
