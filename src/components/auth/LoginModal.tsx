import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  Sparkles,
} from 'lucide-react';
import {
  isSupabaseConfigured,
  requireSupabaseClient,
  supabaseConfigError,
} from '../../lib/supabaseClient';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import './LoginModal.css';

export interface LoginModalProps {
  isOpen: boolean;
  initialError?: string | null;
  onClose: () => void;
  onAuthenticated?: () => void;
}

type AuthMode = 'magic-link' | 'password';

function isEmailRateLimitError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
      ? err
      : '';
  return /rate limit|over_email_send_rate_limit|too many/i.test(msg);
}

export function LoginModal({
  isOpen,
  initialError = null,
  onClose,
  onAuthenticated,
}: LoginModalProps) {
  const [authMode, setAuthMode] = useState<AuthMode>('magic-link');
  const [isSignUp, setIsSignUp] = useState(false);

  const [email, setEmail] = useState('');
  const [coupleName, setCoupleName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [magicLinkSent, setMagicLinkSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [cooldownSec, setCooldownSec] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRateLimited, setIsRateLimited] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    if (initialError) {
      setError(initialError);
    }
  }, [initialError]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  const resetFormState = () => {
    setError(null);
    setStatusNote(null);
    setIsRateLimited(false);
    setMagicLinkSent(false);
    setOtpCode('');
    setPassword('');
  };

  const handleClose = () => {
    setError(null);
    setStatusNote(null);
    setIsRateLimited(false);
    onClose();
  };

  const switchToPasswordSignIn = () => {
    setAuthMode('password');
    setIsSignUp(false);
    setMagicLinkSent(false);
    setIsRateLimited(false);
    setError(null);
    setStatusNote(null);
  };

  const handleSendMagicLink = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setStatusNote(null);
    setIsRateLimited(false);

    if (cooldownSec > 0) {
      setError(`Please wait ${cooldownSec}s before requesting another email.`);
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter your email address.');
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = requireSupabaseClient();
      const redirectTo = `${window.location.origin}${window.location.pathname}`;
      const cleanName = coupleName.trim();

      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: trimmedEmail,
        options: {
          emailRedirectTo: redirectTo,
          data: cleanName ? { couple_name: cleanName } : undefined,
        },
      });

      if (otpError) {
        throw otpError;
      }

      setCooldownSec(60);
      setMagicLinkSent(true);
      setStatusNote(
        `A private sign-in link has been sent to ${trimmedEmail}. Click the link in your email or paste the 6-digit code below.`
      );
    } catch (err) {
      if (isEmailRateLimitError(err)) {
        setIsRateLimited(true);
        setCooldownSec(60);
        setError(
          "Supabase's default email limit (only ~2–4 emails/hour) has been reached. Sign in with Email & Password below (no email required), or wait and configure Custom SMTP in your Supabase Dashboard."
        );
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to send magic link right now. Please try again.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const token = otpCode.trim();
    if (!token) {
      setError('Enter the verification code from your email.');
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = requireSupabaseClient();
      const { data, error: verifyError } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token,
        type: 'email',
      });

      if (verifyError) throw verifyError;
      if (data.session) {
        resetFormState();
        onAuthenticated?.();
        onClose();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Invalid or expired code. Request a fresh magic link.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePasswordSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setStatusNote(null);
    setIsRateLimited(false);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    if (isSignUp && cooldownSec > 0) {
      setError(`Please wait ${cooldownSec}s before creating another confirmation email.`);
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = requireSupabaseClient();
      const cleanName = coupleName.trim();

      if (isSignUp) {
        const redirectTo = `${window.location.origin}${window.location.pathname}`;
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo: redirectTo,
            data: cleanName ? { couple_name: cleanName } : undefined,
          },
        });
        if (signUpError) throw signUpError;

        if (data.session) {
          resetFormState();
          onAuthenticated?.();
          onClose();
        } else {
          setCooldownSec(60);
          setStatusNote(
            `Account created for ${trimmedEmail}. Please check your inbox to confirm your email before signing in.`
          );
        }
      } else {
        const { data, error: signInError } =
          await supabase.auth.signInWithPassword({
            email: trimmedEmail,
            password,
          });
        if (signInError) throw signInError;
        if (data.session) {
          resetFormState();
          onAuthenticated?.();
          onClose();
        }
      }
    } catch (err) {
      if (isEmailRateLimitError(err)) {
        setIsRateLimited(true);
        setCooldownSec(60);
        setError(
          "Supabase's built-in signup email rate limit (~2–4 emails/hour) was exceeded. If your account already exists, switch to Sign In; otherwise create/auto-confirm the user in Supabase Dashboard → Authentication → Users, or disable 'Confirm email' in Email provider settings."
        );
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Authentication failed. Please check your credentials.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Enter Our Little Universe"
      subtitle="Private Atelier Access"
      size="md"
    >
      {!isSupabaseConfigured ? (
        <div className="login-modal-form">
          <div className="login-modal-form__banner login-modal-form__banner--error" role="alert">
            <AlertCircle size={16} aria-hidden="true" />
            <span>{supabaseConfigError}</span>
          </div>
          <div className="login-modal-form__actions">
            <Button variant="secondary" onClick={handleClose}>
              Close
            </Button>
          </div>
        </div>
      ) : (
        <div className="login-modal-form">
          <p className="body-copy login-modal-form__intro">
            Sign in privately with your email to access your encrypted photo album and
            transform your memories into luminous ASCII art.
          </p>

          <div className="login-modal-form__tabs" role="tablist" aria-label="Authentication method">
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'magic-link'}
              className={`login-modal-form__tab ${
                authMode === 'magic-link' ? 'is-active' : ''
              }`}
              onClick={() => {
                setAuthMode('magic-link');
                setIsRateLimited(false);
                setError(null);
                setStatusNote(null);
              }}
            >
              Magic Link
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'password'}
              className={`login-modal-form__tab ${
                authMode === 'password' ? 'is-active' : ''
              }`}
              onClick={switchToPasswordSignIn}
            >
              Email &amp; Password
            </button>
          </div>

          {authMode === 'magic-link' ? (
            !magicLinkSent ? (
              <form className="login-modal-form__stack" onSubmit={handleSendMagicLink}>
                <div className="login-modal-form__field">
                  <label htmlFor="auth-email-input" className="tech-label">
                    Email Address
                  </label>
                  <div className="login-modal-form__key-wrap">
                    <Mail size={15} className="login-modal-form__key-icon" />
                    <input
                      id="auth-email-input"
                      type="email"
                      required
                      autoFocus
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (error) {
                          setError(null);
                          setIsRateLimited(false);
                        }
                      }}
                      placeholder="you@example.com"
                    />
                  </div>
                </div>

                <div className="login-modal-form__field">
                  <label htmlFor="couple-name-input" className="tech-label">
                    Couple Signature (Optional)
                  </label>
                  <input
                    id="couple-name-input"
                    type="text"
                    maxLength={48}
                    value={coupleName}
                    onChange={(e) => setCoupleName(e.target.value)}
                    placeholder="e.g., Yamuna & Ramesh"
                  />
                </div>

                {error && (
                  <div className="login-modal-form__banner login-modal-form__banner--error" role="alert">
                    <AlertCircle size={16} aria-hidden="true" />
                    <div className="login-modal-form__error-body">
                      <span>{error}</span>
                      {isRateLimited && (
                        <button
                          type="button"
                          className="login-modal-form__fallback-btn"
                          onClick={switchToPasswordSignIn}
                        >
                          Switch to Email &amp; Password Sign In →
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="login-modal-form__actions">
                  <Button
                    variant="ghost"
                    onClick={handleClose}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={isSubmitting || cooldownSec > 0}
                    icon={
                      isSubmitting ? (
                        <Loader2 size={15} className="login-spin" />
                      ) : (
                        <Sparkles size={15} />
                      )
                    }
                  >
                    {isSubmitting
                      ? 'Sending Link…'
                      : cooldownSec > 0
                      ? `Wait ${cooldownSec}s`
                      : 'Send Magic Link'}
                  </Button>
                </div>
              </form>
            ) : (
              <form className="login-modal-form__stack" onSubmit={handleVerifyOtp}>
                {statusNote && (
                  <div className="login-modal-form__banner login-modal-form__banner--success">
                    <CheckCircle2 size={16} aria-hidden="true" />
                    <span>{statusNote}</span>
                  </div>
                )}

                <div className="login-modal-form__field">
                  <label htmlFor="auth-otp-input" className="tech-label">
                    6-Digit Verification Code (Optional)
                  </label>
                  <div className="login-modal-form__key-wrap">
                    <KeyRound size={15} className="login-modal-form__key-icon" />
                    <input
                      id="auth-otp-input"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={12}
                      value={otpCode}
                      onChange={(e) => {
                        setOtpCode(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="Enter code if shown in email"
                    />
                  </div>
                </div>

                {error && (
                  <p className="login-modal-form__error" role="alert">
                    {error}
                  </p>
                )}

                <div className="login-modal-form__actions">
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setMagicLinkSent(false);
                      setStatusNote(null);
                      setError(null);
                    }}
                    disabled={isSubmitting}
                  >
                    Change Email
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={isSubmitting || !otpCode.trim()}
                    icon={
                      isSubmitting ? (
                        <Loader2 size={15} className="login-spin" />
                      ) : (
                        <Sparkles size={15} />
                      )
                    }
                  >
                    {isSubmitting ? 'Verifying…' : 'Verify Code'}
                  </Button>
                </div>
              </form>
            )
          ) : (
            <form className="login-modal-form__stack" onSubmit={handlePasswordSubmit}>
              <div className="login-modal-form__field">
                <label htmlFor="pw-email-input" className="tech-label">
                  Email Address
                </label>
                <div className="login-modal-form__key-wrap">
                  <Mail size={15} className="login-modal-form__key-icon" />
                  <input
                    id="pw-email-input"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) {
                        setError(null);
                        setIsRateLimited(false);
                      }
                    }}
                    placeholder="you@example.com"
                  />
                </div>
              </div>

              {isSignUp && (
                <div className="login-modal-form__field">
                  <label htmlFor="pw-couple-input" className="tech-label">
                    Couple Signature (Optional)
                  </label>
                  <input
                    id="pw-couple-input"
                    type="text"
                    maxLength={48}
                    value={coupleName}
                    onChange={(e) => setCoupleName(e.target.value)}
                    placeholder="e.g., Yamuna & Ramesh"
                  />
                </div>
              )}

              <div className="login-modal-form__field">
                <label htmlFor="passcode-input" className="tech-label">
                  Password
                </label>
                <div className="login-modal-form__key-wrap">
                  <KeyRound size={15} className="login-modal-form__key-icon" />
                  <input
                    id="passcode-input"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete={isSignUp ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Enter password"
                  />
                  <button
                    type="button"
                    className="login-modal-form__toggle"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              {statusNote && (
                <div className="login-modal-form__banner login-modal-form__banner--success">
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>{statusNote}</span>
                </div>
              )}

              {error && (
                <div className="login-modal-form__banner login-modal-form__banner--error" role="alert">
                  <AlertCircle size={16} aria-hidden="true" />
                  <div className="login-modal-form__error-body">
                    <span>{error}</span>
                    {isRateLimited && isSignUp && (
                      <button
                        type="button"
                        className="login-modal-form__fallback-btn"
                        onClick={() => {
                          setIsSignUp(false);
                          setIsRateLimited(false);
                          setError(null);
                        }}
                      >
                        Switch to Sign In (No email needed) →
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="login-modal-form__subrow">
                <button
                  type="button"
                  className="login-modal-form__mode-link"
                  onClick={() => {
                    setIsSignUp((prev) => !prev);
                    setIsRateLimited(false);
                    setError(null);
                    setStatusNote(null);
                  }}
                >
                  {isSignUp
                    ? 'Already have an account? Sign in'
                    : 'First time? Create private account'}
                </button>
              </div>

              <div className="login-modal-form__actions">
                <Button
                  variant="ghost"
                  onClick={handleClose}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={isSubmitting || (isSignUp && cooldownSec > 0)}
                  icon={
                    isSubmitting ? (
                      <Loader2 size={15} className="login-spin" />
                    ) : (
                      <Sparkles size={15} />
                    )
                  }
                >
                  {isSubmitting
                    ? 'Authenticating…'
                    : isSignUp
                    ? cooldownSec > 0
                      ? `Wait ${cooldownSec}s`
                      : 'Create Account'
                    : 'Sign In'}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}
    </Modal>
  );
}
