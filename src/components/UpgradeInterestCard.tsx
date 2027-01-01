import { useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import { guessPreferredCurrency } from '../../shared/plans';
import { trackEvent } from '../lib/analytics-client';

const PRICE_OPTIONS = [
  'Only free',
  'Up to $5/mo',
  '$6–$10/mo',
  '$11–$20/mo',
  '$20+/mo',
  'Unsure yet',
];

export default function UpgradeInterestCard({
  userId,
  compact = false,
}: {
  userId: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [preferredTier, setPreferredTier] = useState<
    'starter' | 'plus' | 'elite' | 'unsure'
  >('plus');
  const [willingnessToPay, setWillingnessToPay] = useState('$6–$10/mo');
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  function handleOpen() {
    setError('');
    setSubmitted(false);
    setOpen(true);
    trackEvent(userId, 'upgrade_interest_clicked');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/analytics/upgrade-interest', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-stayfit-user': userId,
        },
        body: JSON.stringify({
          preferredTier,
          willingnessToPay,
          currency: guessPreferredCurrency(),
          email: email.trim(),
          note: note.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not save your feedback.');
      }
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send right now.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <section className={compact ? 'free-year-card compact' : 'free-year-card'}>
        <div className="free-year-copy">
          <span className="free-year-badge">
            <Sparkles size={12} /> FREE ACCESS YEAR
          </span>
          <h3>Everything in Stay Fit is free right now.</h3>
          <p>
            Enjoy all 8 zero-equipment programmes, live location weather
            coaching, full analytics, and daily AI coaching at no cost. Help us
            shape future optional Pro coaching after this free year.
          </p>
        </div>
        <button type="button" className="outline" onClick={handleOpen}>
          Share upgrade interest →
        </button>
      </section>

      {open && (
        <div
          className="pwa-guide-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="interest-modal-title"
          onClick={() => setOpen(false)}
        >
          <div
            className="pwa-guide-modal interest-modal"
            onClick={e => e.stopPropagation()}
          >
            <div className="pwa-guide-head">
              <div>
                <small>OPTIONAL FEEDBACK · NO PAYMENT</small>
                <h3 id="interest-modal-title">
                  Would you pay for Stay Fit later?
                </h3>
              </div>
              <button
                type="button"
                className="pwa-guide-close"
                aria-label="Close modal"
                onClick={() => setOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            {submitted ? (
              <div className="interest-success">
                <span className="interest-check">
                  <Check size={20} />
                </span>
                <b>Thank you for sharing!</b>
                <p>
                  No charge has been made — Stay Fit remains 100% free during
                  this access year.
                </p>
                <button
                  type="button"
                  className="primary full"
                  onClick={() => setOpen(false)}
                >
                  Back to Stay Fit
                </button>
              </div>
            ) : (
              <form className="interest-form" onSubmit={e => void handleSubmit(e)}>
                <p className="pwa-guide-intro">
                  This is only an interest check so we know what features matter
                  most. Stay Fit is completely free today.
                </p>

                <label className="field">
                  <span>Which future option interests you most?</span>
                  <select
                    value={preferredTier}
                    onChange={e =>
                      setPreferredTier(
                        e.target.value as 'starter' | 'plus' | 'elite' | 'unsure'
                      )
                    }
                  >
                    <option value="starter">Starter — extra guided plans</option>
                    <option value="plus">Plus — adaptive AI coaching &amp; analytics</option>
                    <option value="elite">Elite — full coaching &amp; reports</option>
                    <option value="unsure">Not sure yet</option>
                  </select>
                </label>

                <label className="field">
                  <span>Fair monthly price range (optional)</span>
                  <select
                    value={willingnessToPay}
                    onChange={e => setWillingnessToPay(e.target.value)}
                  >
                    {PRICE_OPTIONS.map(opt => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  <span>Email for early notice (optional)</span>
                  <input
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    maxLength={120}
                  />
                </label>

                <label className="field">
                  <span>What feature would be worth paying for? (optional)</span>
                  <textarea
                    rows={2}
                    placeholder="e.g., deeper progress reports, custom meal ideas…"
                    value={note}
                    onChange={e => setNote(e.target.value)}
                    maxLength={300}
                  />
                </label>

                {error && <p className="interest-error">{error}</p>}

                <div className="interest-actions">
                  <button
                    type="button"
                    className="outline"
                    onClick={() => setOpen(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="primary"
                    disabled={submitting}
                  >
                    {submitting ? 'Saving…' : 'Submit interest'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
