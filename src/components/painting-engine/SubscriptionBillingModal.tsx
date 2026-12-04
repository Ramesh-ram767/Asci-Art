import React, { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import type { PaintingQuotaStatus, PaymentOrderRecord } from '../../types/paintingEngine';
import {
  fetchPaymentHistory,
  initiatePhonePeCheckout,
  PaintingEngineApiError,
  verifyPhonePeOrderStatus,
} from '../../services/paintingEngineService';
import './SubscriptionBillingModal.css';

interface SubscriptionBillingModalProps {
  isOpen: boolean;
  initialTab?: 'plans' | 'dashboard';
  isAuthenticated: boolean;
  quota: PaintingQuotaStatus | null;
  onClose: () => void;
  onOpenLogin: () => void;
  onQuotaUpdated: () => Promise<void> | void;
}

export const SubscriptionBillingModal: React.FC<SubscriptionBillingModalProps> = ({
  isOpen,
  initialTab = 'plans',
  isAuthenticated,
  quota,
  onClose,
  onOpenLogin,
  onQuotaUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<'plans' | 'dashboard'>(initialTab);
  const [selectedPlan, setSelectedPlan] = useState<'weekly' | 'monthly'>('monthly');
  const [orders, setOrders] = useState<PaymentOrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [paymentState, setPaymentState] = useState<
    'idle' | 'waiting' | 'unlocked' | 'error'
  >('idle');
  const [statusMessage, setStatusMessage] = useState<string>('');

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, isOpen]);

  useEffect(() => {
    if (!isOpen || !isAuthenticated) return;
    let active = true;
    setLoadingOrders(true);
    fetchPaymentHistory()
      .then((rows) => {
        if (active) setOrders(rows);
      })
      .catch(() => {
        if (active) setOrders([]);
      })
      .finally(() => {
        if (active) setLoadingOrders(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, isAuthenticated, paymentState]);

  useEffect(() => {
    if (!isOpen || paymentState !== 'waiting' || !pendingOrderId) return;
    const timer = window.setInterval(async () => {
      try {
        const res = await verifyPhonePeOrderStatus(pendingOrderId);
        const normalized = res.status.toLowerCase();
        if (normalized === 'paid' || normalized === 'completed' || normalized === 'success') {
          setPaymentState('unlocked');
          setStatusMessage('Your Creative Studio is Unlocked!');
          await onQuotaUpdated();
        } else if (normalized === 'failed' || normalized === 'cancelled') {
          setPaymentState('error');
          setStatusMessage(
            res.message || 'PhonePe reported that this payment attempt did not complete.'
          );
        }
      } catch {
        // Keep waiting until timeout or manual check
      }
    }, 4500);
    return () => window.clearInterval(timer);
  }, [isOpen, paymentState, pendingOrderId, onQuotaUpdated]);

  const handleStartCheckout = async () => {
    if (!isAuthenticated) {
      onClose();
      onOpenLogin();
      return;
    }

    setCheckoutBusy(true);
    setPaymentState('idle');
    setStatusMessage('');

    try {
      const result = await initiatePhonePeCheckout(selectedPlan);
      setPendingOrderId(result.orderId);
      setCheckoutUrl(result.checkoutUrl);
      setPaymentState('waiting');
      setStatusMessage(
        `Order ${result.orderId} created (₹${result.amountInr}). Waiting for payment confirmation...`
      );
      if (result.checkoutUrl) {
        window.open(result.checkoutUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setPaymentState('error');
      if (err instanceof PaintingEngineApiError) {
        setStatusMessage(err.message);
      } else {
        setStatusMessage(
          err instanceof Error ? err.message : 'Unable to start PhonePe checkout.'
        );
      }
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleManualVerify = async () => {
    if (!pendingOrderId) return;
    setCheckoutBusy(true);
    try {
      const res = await verifyPhonePeOrderStatus(pendingOrderId);
      const normalized = res.status.toLowerCase();
      if (normalized === 'paid' || normalized === 'completed' || normalized === 'success') {
        setPaymentState('unlocked');
        setStatusMessage('Your Creative Studio is Unlocked!');
        await onQuotaUpdated();
      } else if (normalized === 'failed' || normalized === 'cancelled') {
        setPaymentState('error');
        setStatusMessage(res.message || 'Payment verification returned failed.');
      } else {
        setPaymentState('waiting');
        setStatusMessage(
          `Waiting for payment confirmation... Current server status: ${res.status}`
        );
      }
    } catch (err) {
      setPaymentState('error');
      setStatusMessage(
        err instanceof Error ? err.message : 'Could not verify order status yet.'
      );
    } finally {
      setCheckoutBusy(false);
    }
  };

  const paintingsRemaining = quota
    ? Math.max(0, quota.freePaintingsLimit - quota.freePaintingsUsed)
    : 2;
  const storiesRemaining = quota
    ? Math.max(0, quota.freeStoriesLimit - quota.freeStoriesUsed)
    : 1;

  const hasActivePass =
    Boolean(quota?.activePlanType) &&
    Boolean(quota?.subscriptionExpiresAt) &&
    new Date(quota!.subscriptionExpiresAt!).getTime() > Date.now();

  const planLabel = hasActivePass
    ? quota?.activePlanType === 'monthly'
      ? 'Monthly Pass (₹100)'
      : 'Weekly Pass (₹20)'
    : 'Free Account Trial';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="xl"
      title="Unlock Your Creative Freedom"
      subtitle="Start with 2 free memory paintings & 1 free romantic story, or unlock continuous creative access with fair-use anti-abuse protection."
    >
      <div className="pe-billing">
        <div className="pe-billing__tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'plans'}
            className={`pe-billing__tab ${activeTab === 'plans' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('plans')}
          >
            Plans &amp; PhonePe Checkout
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'dashboard'}
            className={`pe-billing__tab ${activeTab === 'dashboard' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            Subscription Dashboard
          </button>
        </div>

        {activeTab === 'plans' ? (
          <>
            <div className="pe-billing__plans">
              <button
                type="button"
                className={`pe-billing__plan ${selectedPlan === 'weekly' ? 'is-selected' : ''}`}
                onClick={() => setSelectedPlan('weekly')}
              >
                <span className="pe-billing__plan-badge">Weekly Access</span>
                <div className="pe-billing__price">
                  <strong>₹20</strong>
                  <span>/ 7 Days</span>
                </div>
                <ul className="pe-billing__perks">
                  <li>Continuous Painting Engine generation (fair-use protected)</li>
                  <li>Full Artwork Editing Studio &amp; Version History</li>
                  <li>Companion Stories in all 7 romantic formats</li>
                </ul>
              </button>

              <button
                type="button"
                className={`pe-billing__plan ${selectedPlan === 'monthly' ? 'is-selected' : ''}`}
                onClick={() => setSelectedPlan('monthly')}
              >
                <span className="pe-billing__plan-badge">Best Value • Monthly</span>
                <div className="pe-billing__price">
                  <strong>₹100</strong>
                  <span>/ 30 Days</span>
                </div>
                <ul className="pe-billing__perks">
                  <li>30 days of creative freedom across devices</li>
                  <li>Save unlimited Painted Memories to your private vault</li>
                  <li>Prepaid pass — no surprise auto-charges</li>
                </ul>
              </button>
            </div>

            <div className="pe-billing__action-row">
              <div className="pe-billing__checkout-box">
                <h4 style={{ margin: '0 0 0.4rem', color: '#fff', fontSize: '1.05rem' }}>
                  {isAuthenticated
                    ? `Pay via PhonePe Gateway — ${selectedPlan === 'weekly' ? '₹20 / 7 Days' : '₹100 / 30 Days'}`
                    : 'Sign in first to link subscription to your account'}
                </h4>
                <p style={{ margin: '0 0 0.9rem', fontSize: '0.84rem', color: 'rgba(248,250,252,0.72)' }}>
                  Only verified PhonePe Payment Gateway callbacks and server-side PhonePe Status checks activate paid access.
                </p>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
                  <Button
                    variant="primary"
                    onClick={handleStartCheckout}
                    disabled={checkoutBusy}
                  >
                    {checkoutBusy
                      ? 'Connecting PhonePe...'
                      : isAuthenticated
                        ? `Pay ₹${selectedPlan === 'weekly' ? '20' : '100'} with PhonePe`
                        : 'Sign In to Subscribe'}
                  </Button>

                  {pendingOrderId && paymentState === 'waiting' && (
                    <Button
                      variant="secondary"
                      onClick={handleManualVerify}
                      disabled={checkoutBusy}
                    >
                      Check Verification Status
                    </Button>
                  )}

                  {checkoutUrl && paymentState === 'waiting' && (
                    <Button
                      variant="ghost"
                      onClick={() => window.open(checkoutUrl, '_blank', 'noopener,noreferrer')}
                    >
                      Reopen PhonePe Checkout
                    </Button>
                  )}
                </div>

                {paymentState !== 'idle' && statusMessage && (
                  <div
                    className={`pe-billing__status-card ${
                      paymentState === 'unlocked'
                        ? 'is-success'
                        : paymentState === 'error'
                          ? 'is-error'
                          : ''
                    }`}
                  >
                    <strong>
                      {paymentState === 'waiting'
                        ? 'Waiting for payment confirmation...'
                        : paymentState === 'unlocked'
                          ? 'Your Creative Studio is Unlocked!'
                          : 'Checkout Notice'}
                    </strong>
                    <div style={{ marginTop: '0.35rem' }}>{statusMessage}</div>
                  </div>
                )}

                <div className="pe-billing__privacy">
                  <strong>Your privacy matters</strong>
                  Payments never unlock from client-side URLs, static QR scans, uploaded screenshots, or manual transaction IDs. Every order is recorded in <code>payment_orders</code> and unlocked strictly after PhonePe webhook SHA-256 verification and server Status API confirmation.
                </div>
              </div>

              <div className="pe-billing__qr-ref-box">
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.68rem',
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    color: '#c084fc',
                  }}
                >
                  Static Merchant QR Reference
                </span>
                <img
                  src="/phonepe-qr-reference.jpg"
                  alt="Merchant PhonePe QR Visual Reference"
                  className="pe-billing__qr-img"
                />
                <p className="pe-billing__qr-note">
                  <strong>Visual Reference Only:</strong> Scanning a static QR code alone cannot verify your account order automatically and will <strong>not</strong> auto-activate a subscription. Always use the PhonePe Checkout button on the left.
                </p>
              </div>
            </div>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {!isAuthenticated ? (
              <div className="pe-billing__checkout-box">
                <p style={{ margin: '0 0 0.75rem', color: 'rgba(248,250,252,0.85)' }}>
                  Sign in to view your account credits, subscription expiration, and verified PhonePe payment history.
                </p>
                <Button variant="primary" onClick={() => { onClose(); onOpenLogin(); }}>
                  Sign In to View Dashboard
                </Button>
              </div>
            ) : (
              <>
                <div className="pe-billing__dash-grid">
                  <div className="pe-billing__stat">
                    <span>Current Plan</span>
                    <strong>{planLabel}</strong>
                  </div>
                  <div className="pe-billing__stat">
                    <span>Free Credits Left</span>
                    <strong>
                      {hasActivePass
                        ? 'Active Pass'
                        : `${paintingsRemaining}/2 Paintings • ${storiesRemaining}/1 Story`}
                    </strong>
                  </div>
                  <div className="pe-billing__stat">
                    <span>Pass Start</span>
                    <strong>
                      {quota?.subscriptionStartsAt
                        ? new Date(quota.subscriptionStartsAt).toLocaleDateString()
                        : '—'}
                    </strong>
                  </div>
                  <div className="pe-billing__stat">
                    <span>Pass Expiry</span>
                    <strong>
                      {quota?.subscriptionExpiresAt
                        ? new Date(quota.subscriptionExpiresAt).toLocaleDateString()
                        : '—'}
                    </strong>
                  </div>
                </div>

                <div className="pe-billing__history">
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Order ID</th>
                        <th>Plan</th>
                        <th>Amount</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loadingOrders ? (
                        <tr>
                          <td colSpan={5}>Loading payment history...</td>
                        </tr>
                      ) : orders.length === 0 ? (
                        <tr>
                          <td colSpan={5}>No PhonePe payment orders recorded yet.</td>
                        </tr>
                      ) : (
                        orders.map((ord) => (
                          <tr key={ord.id}>
                            <td>{new Date(ord.createdAt).toLocaleDateString()}</td>
                            <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem' }}>
                              {ord.gatewayOrderId}
                            </td>
                            <td>{ord.planType === 'monthly' ? '30 Days' : '7 Days'}</td>
                            <td>₹{ord.amount}</td>
                            <td>
                              <span
                                className={`pe-billing__pill ${
                                  ['paid', 'completed'].includes(ord.status.toLowerCase())
                                    ? 'is-paid'
                                    : ['failed', 'cancelled'].includes(ord.status.toLowerCase())
                                      ? 'is-failed'
                                      : ''
                                }`}
                              >
                                {ord.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <Button variant="primary" size="sm" onClick={() => setActiveTab('plans')}>
                    {hasActivePass ? 'Extend / Renew Pass' : 'Upgrade with PhonePe'}
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};
