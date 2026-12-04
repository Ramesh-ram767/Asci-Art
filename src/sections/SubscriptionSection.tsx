import React, { useCallback, useEffect, useState } from 'react';
import { Button } from '../components/ui/Button';
import {
  DEFAULT_SUBSCRIPTION_PLANS,
  type PaymentTransactionRecord,
  type SubscriptionPlanId,
  type SubscriptionPlanRecord,
  type UserSubscriptionSummary,
} from '../types/subscription';
import {
  cancelPhonePeSubscription,
  createPhonePeSubscriptionOrder,
  fetchMySubscriptionSummary,
  fetchPaymentTransactions,
  fetchSubscriptionPlans,
  SubscriptionApiError,
  verifyPhonePePayment,
} from '../services/subscriptionService';
import './SubscriptionSection.css';

interface SubscriptionSectionProps {
  isAuthenticated: boolean;
  onOpenLogin: () => void;
  onNavigateToStudio: () => void;
  onNotify: (msg: string) => void;
}

export const SubscriptionSection: React.FC<SubscriptionSectionProps> = ({
  isAuthenticated,
  onOpenLogin,
  onNavigateToStudio,
  onNotify,
}) => {
  const [plans, setPlans] = useState<SubscriptionPlanRecord[]>(
    DEFAULT_SUBSCRIPTION_PLANS
  );
  const [summary, setSummary] = useState<UserSubscriptionSummary | null>(null);
  const [transactions, setTransactions] = useState<PaymentTransactionRecord[]>([]);
  const [loadingDash, setLoadingDash] = useState(false);

  const [busyPlan, setBusyPlan] = useState<SubscriptionPlanId | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [banner, setBanner] = useState<{
    type: 'info' | 'warning' | 'error';
    message: string;
  } | null>(null);

  const loadSubscriptionData = useCallback(async () => {
    try {
      const loadedPlans = await fetchSubscriptionPlans();
      setPlans(loadedPlans);
    } catch {
      setPlans(DEFAULT_SUBSCRIPTION_PLANS);
    }

    if (!isAuthenticated) {
      setSummary(null);
      setTransactions([]);
      return;
    }

    setLoadingDash(true);
    try {
      const [sum, txs] = await Promise.all([
        fetchMySubscriptionSummary(),
        fetchPaymentTransactions(),
      ]);
      setSummary(sum);
      setTransactions(txs);
    } catch {
      // Graceful fallback before 20261204_subscriptions.sql is applied
      setSummary(null);
    } finally {
      setLoadingDash(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void loadSubscriptionData();
  }, [loadSubscriptionData]);

  const handleSelectPlan = async (plan: SubscriptionPlanRecord) => {
    if (plan.id === 'free') {
      onNavigateToStudio();
      return;
    }

    if (!isAuthenticated) {
      onOpenLogin();
      return;
    }

    setBusyPlan(plan.id);
    setBanner(null);

    try {
      const order = await createPhonePeSubscriptionOrder(plan.id, {
        mockMode: false,
      });

      if (order.checkoutUrl) {
        setBanner({
          type: 'info',
          message: `PhonePe AutoPay setup started (Order ${order.merchantOrderId}). Complete mandate authorization in PhonePe; access activates only after server verification.`,
        });
        window.open(order.checkoutUrl, '_blank', 'noopener,noreferrer');
      } else {
        setBanner({
          type: 'info',
          message:
            order.message ||
            `Order ${order.merchantOrderId} created. Awaiting PhonePe confirmation.`,
        });
      }
      await loadSubscriptionData();
    } catch (err) {
      if (err instanceof SubscriptionApiError) {
        const isOnboarding =
          err.code === 'MERCHANT_NOT_ONBOARDED' ||
          err.code === 'FUNCTION_NOT_DEPLOYED';
        setBanner({
          type: isOnboarding ? 'warning' : 'error',
          message: err.message,
        });
      } else {
        setBanner({
          type: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to initiate PhonePe subscription.',
        });
      }
    } finally {
      setBusyPlan(null);
    }
  };

  const handleDevMockTest = async (planId: SubscriptionPlanId) => {
    if (!import.meta.env.DEV) return;
    if (!isAuthenticated) {
      onOpenLogin();
      return;
    }
    setBusyPlan(planId);
    setBanner(null);
    try {
      const order = await createPhonePeSubscriptionOrder(planId, {
        mockMode: true,
      });
      const verify = await verifyPhonePePayment(order.merchantOrderId);
      setBanner({
        type: 'info',
        message: `Dev Mock Order ${order.merchantOrderId}: status="${verify.status}", activated=${String(
          verify.activated
        )}. (${verify.message || 'Paid plans never activate from mock transactions.'})`,
      });
      await loadSubscriptionData();
    } catch (err) {
      setBanner({
        type: 'warning',
        message:
          err instanceof Error
            ? err.message
            : 'Mock test requires Edge Function create-phonepe-order with ALLOW_DEV_MOCK_PAYMENTS=true.',
      });
    } finally {
      setBusyPlan(null);
    }
  };

  const handleCancelSubscription = async () => {
    if (!isAuthenticated) return;
    setCancelling(true);
    setBanner(null);
    try {
      const res = await cancelPhonePeSubscription();
      setBanner({
        type: 'info',
        message: res.accessValidUntil
          ? `AutoPay mandate cancelled. Existing access remains active until ${new Date(
              res.accessValidUntil
            ).toLocaleDateString()}.`
          : 'Subscription cancelled.',
      });
      onNotify('Subscription cancellation processed.');
      await loadSubscriptionData();
    } catch (err) {
      setBanner({
        type: 'warning',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to cancel subscription right now.',
      });
    } finally {
      setCancelling(false);
    }
  };

  const currentPlanId = summary?.planId ?? 'free';

  return (
    <section className="sub-page" aria-label="Choose Your Painting Experience">
      <header className="sub-header">
        <span className="sub-header__eyebrow">
          PAINTING ENGINE SUBSCRIPTIONS
        </span>
        <h1 className="sub-header__title">Choose Your Painting Experience</h1>
        <p className="sub-header__sub">
          Upgrade your monthly creative allowance with PhonePe AutoPay subscriptions. Free-tier AI provider availability and daily Neuron limits may affect generation speed and availability.
        </p>
      </header>

      <div className="sub-notice">
        <strong>PhonePe Merchant Onboarding Status:</strong> Live PhonePe AutoPay payments are currently disabled until merchant API onboarding credentials (<code>PHONEPE_MERCHANT_ID</code>, <code>PHONEPE_CLIENT_ID</code>, <code>PHONEPE_CLIENT_SECRET</code>) are configured on Supabase. All paid subscription upgrades require server-verified PhonePe confirmation.
      </div>

      {banner && (
        <div
          className={`sub-notice ${
            banner.type === 'error'
              ? 'is-error'
              : banner.type === 'info'
                ? 'is-info'
                : ''
          }`}
          role="status"
        >
          {banner.message}
        </div>
      )}

      {/* 4 Configurable Plan Cards */}
      <div className="sub-plans-grid">
        {plans.map((plan) => {
          const isCurrent = isAuthenticated && currentPlanId === plan.id;
          const isFeatured = plan.id === 'pro';
          return (
            <article
              key={plan.id}
              className={`sub-plan-card ${isFeatured ? 'is-featured' : ''} ${
                isCurrent ? 'is-current' : ''
              }`}
            >
              <span className="sub-plan-card__tag">
                {isCurrent
                  ? 'Current Plan'
                  : isFeatured
                    ? 'Most Popular'
                    : plan.id === 'free'
                      ? 'Free Tier'
                      : 'Monthly AutoPay'}
              </span>
              <h2 className="sub-plan-card__name">{plan.name}</h2>
              <div className="sub-plan-card__price">
                <strong>₹{plan.priceInr}</strong>
                <span>/ month</span>
              </div>
              <ul className="sub-plan-card__features">
                {plan.features.map((feat) => (
                  <li key={feat}>
                    <span className="sub-plan-card__dot" aria-hidden="true">
                      ✦
                    </span>
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
              <Button
                variant={isFeatured ? 'primary' : 'secondary'}
                fullWidth
                disabled={busyPlan === plan.id || isCurrent}
                onClick={() => void handleSelectPlan(plan)}
              >
                {isCurrent
                  ? 'Active Plan'
                  : busyPlan === plan.id
                    ? 'Connecting PhonePe...'
                    : plan.id === 'free'
                      ? 'Start on Free Plan'
                      : `Subscribe ₹${plan.priceInr}/mo`}
              </Button>
            </article>
          );
        })}
      </div>

      {/* Subscription Management Dashboard */}
      <section className="sub-dashboard" aria-label="Subscription Dashboard">
        <div className="sub-dash-head">
          <h2>Subscription &amp; Usage Dashboard</h2>
          {!isAuthenticated ? (
            <Button variant="primary" size="sm" onClick={onOpenLogin}>
              Sign In to Manage Subscription
            </Button>
          ) : (
            summary &&
            summary.planId !== 'free' &&
            summary.subscriptionStatus === 'active' && (
              <Button
                variant="danger"
                size="sm"
                disabled={cancelling}
                onClick={() => void handleCancelSubscription()}
              >
                {cancelling ? 'Cancelling...' : 'Cancel AutoPay Subscription'}
              </Button>
            )
          )}
        </div>

        {!isAuthenticated ? (
          <p style={{ margin: 0, color: 'rgba(248,250,252,0.72)', fontSize: '0.9rem' }}>
            Sign in to view your active plan, monthly generation usage, remaining credits, payment history, and cancellation status.
          </p>
        ) : loadingDash ? (
          <p style={{ margin: 0, color: 'rgba(248,250,252,0.72)' }}>
            Loading subscription status...
          </p>
        ) : (
          <>
            <div className="sub-dash-stats">
              <div className="sub-stat">
                <span>Current Plan</span>
                <strong>
                  {summary?.planName ?? 'FREE PLAN'} ({summary?.subscriptionStatus ?? 'active'})
                </strong>
              </div>
              <div className="sub-stat">
                <span>Monthly Usage ({summary?.periodYm || 'Current'})</span>
                <strong>
                  {summary?.imagesGenerated ?? 0} / {summary?.monthlyImageLimit ?? 3} images
                </strong>
              </div>
              <div className="sub-stat">
                <span>Remaining Generations</span>
                <strong>{summary?.imagesRemaining ?? 3} left</strong>
              </div>
              <div className="sub-stat">
                <span>Subscription Expiry</span>
                <strong>
                  {summary?.expiresAt
                    ? new Date(summary.expiresAt).toLocaleDateString()
                    : 'No expiry (Free Tier)'}
                </strong>
              </div>
            </div>

            <div className="sub-history">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Order Reference</th>
                    <th>Plan</th>
                    <th>Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.length === 0 ? (
                    <tr>
                      <td colSpan={5}>No PhonePe transactions recorded yet.</td>
                    </tr>
                  ) : (
                    transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td>{new Date(tx.createdAt).toLocaleDateString()}</td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem' }}>
                          {tx.merchantOrderId}
                          {tx.isMock ? ' (DEV MOCK)' : ''}
                        </td>
                        <td>{tx.planId.toUpperCase()}</td>
                        <td>₹{tx.amountInr}</td>
                        <td>{tx.status}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <p style={{ margin: 0, fontSize: '0.82rem', color: 'rgba(248,250,252,0.68)', lineHeight: 1.55 }}>
              <strong>Cancellation Information:</strong> Cancelling a PhonePe AutoPay mandate stops future monthly debits immediately while keeping your remaining monthly period active until the expiry date. Saved Painted Memories always remain accessible even after returning to the Free Plan.
            </p>
          </>
        )}
      </section>

      {/* Development-Only Mock Payment Flow */}
      {import.meta.env.DEV && (
        <div className="sub-dev-mock">
          <strong>Development-Only Mock Flow (Disabled in Production)</strong>
          <span>
            Test order creation &amp; server verification logging without PhonePe merchant credentials. Mock transactions set <code>is_mock = true</code> and are strictly blocked from activating paid subscriptions.
          </span>
          <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
            <Button
              variant="secondary"
              size="sm"
              disabled={busyPlan !== null}
              onClick={() => void handleDevMockTest('starter')}
            >
              Test Mock Starter Order (₹99)
            </Button>
          </div>
        </div>
      )}
    </section>
  );
};
