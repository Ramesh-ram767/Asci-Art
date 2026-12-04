import type { MainViewId } from '../components/navigation/Navbar';
import type { FeedbackTabId } from './FeedbackSection';
import './FooterSection.css';

export interface FooterSectionProps {
  onNavigate: (view: MainViewId, feedbackFocus?: FeedbackTabId) => void;
}

export function FooterSection({ onNavigate }: FooterSectionProps) {
  return (
    <footer className="site-footer section-divider">
      <div className="container site-footer__inner">
        <div className="site-footer__brand">
          <span className="site-footer__wordmark">OUR LITTLE UNIVERSE</span>
          <span className="body-copy site-footer__tagline">
            Two souls. One universe. Every pixel preserved privately for the two of you.
          </span>
        </div>

        <nav className="site-footer__links" aria-label="Support and policy links">
          <button
            type="button"
            className="site-footer__link"
            onClick={() => onNavigate('painting-engine')}
          >
            Painting Engine
          </button>
          <button
            type="button"
            className="site-footer__link"
            onClick={() => onNavigate('subscriptions')}
          >
            Plans &amp; Pricing
          </button>
          <button
            type="button"
            className="site-footer__link"
            onClick={() => onNavigate('privacy')}
          >
            Privacy Policy
          </button>
          <button
            type="button"
            className="site-footer__link"
            onClick={() => onNavigate('terms')}
          >
            Terms of Service
          </button>
          <button
            type="button"
            className="site-footer__link"
            onClick={() => onNavigate('security')}
          >
            Security Policy
          </button>
          <button
            type="button"
            className="site-footer__link"
            onClick={() => onNavigate('contact')}
          >
            Contact &amp; Support
          </button>
          <button
            type="button"
            className="site-footer__link"
            onClick={() => onNavigate('bug-report')}
          >
            Report a Bug
          </button>
          <button
            type="button"
            className="site-footer__link"
            onClick={() => onNavigate('feedback', 'rate')}
          >
            Rate the Site
          </button>
          <button
            type="button"
            className="site-footer__link"
            onClick={() => onNavigate('feedback', 'suggestions')}
          >
            Suggestions
          </button>
          <button
            type="button"
            className="site-footer__link"
            onClick={() => onNavigate('feedback', 'combined')}
          >
            Feedback
          </button>
          <button
            type="button"
            className="site-footer__link"
            onClick={() => onNavigate('about')}
          >
            About
          </button>
        </nav>

        <div className="site-footer__colophon">
          <span className="tech-label">
            CLIENT-SIDE ASCII &amp; CANVAS · PRIVATE SUPABASE VAULT
          </span>
        </div>
      </div>
    </footer>
  );
}
