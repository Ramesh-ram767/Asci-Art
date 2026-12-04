import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Lightbulb,
  Loader2,
  MessageSquareHeart,
  Send,
  Star,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import {
  fetchSiteRatingSummary,
  submitCombinedFeedback,
  submitSiteRating,
  submitSuggestion,
} from '../services/feedbackService';
import type { SiteRatingSummary } from '../types/expansion';
import './FeedbackSection.css';

export type FeedbackTabId = 'all' | 'rate' | 'opinion' | 'suggestions' | 'combined';

export interface FeedbackSectionProps {
  initialFocus?: FeedbackTabId;
  onNotify?: (msg: string) => void;
}

const SUGGESTION_CATEGORIES = [
  'New feature requests',
  'Design improvements',
  'Animation ideas',
  'Art style suggestions',
  'General improvements',
];

const FEEDBACK_TYPES = [
  'General Feedback',
  'ASCII Studio Experience',
  'Art Painting Studio',
  'Memories Album',
  'Design & Atmosphere',
  'Feature Request',
];

export function FeedbackSection({
  initialFocus = 'all',
  onNotify,
}: FeedbackSectionProps) {
  // Rating state
  const [summary, setSummary] = useState<SiteRatingSummary>({
    totalRatings: 0,
    averageRating: null,
  });
  const [starHover, setStarHover] = useState(0);
  const [starRating, setStarRating] = useState(0);
  const [ratingComment, setRatingComment] = useState('');
  const [ratingBusy, setRatingBusy] = useState(false);
  const [ratingSuccess, setRatingSuccess] = useState(false);
  const [ratingError, setRatingError] = useState<string | null>(null);

  // "Your Opinion Matters" state
  const [likedMost, setLikedMost] = useState('');
  const [feltDifficult, setFeltDifficult] = useState('');
  const [makeBetter, setMakeBetter] = useState('');
  const [opinionAnon, setOpinionAnon] = useState(true);
  const [opinionBusy, setOpinionBusy] = useState(false);
  const [opinionSuccess, setOpinionSuccess] = useState(false);
  const [opinionError, setOpinionError] = useState<string | null>(null);

  // Suggestions state
  const [suggestionCategory, setSuggestionCategory] = useState(
    SUGGESTION_CATEGORIES[0]
  );
  const [suggestionText, setSuggestionText] = useState('');
  const [suggestionBusy, setSuggestionBusy] = useState(false);
  const [suggestionSuccess, setSuggestionSuccess] = useState(false);
  const [suggestionError, setSuggestionError] = useState<string | null>(null);

  // Combined Feedback Form state
  const [fbName, setFbName] = useState('');
  const [fbEmail, setFbEmail] = useState('');
  const [fbType, setFbType] = useState(FEEDBACK_TYPES[0]);
  const [fbRating, setFbRating] = useState(5);
  const [fbOpinion, setFbOpinion] = useState('');
  const [fbSuggestion, setFbSuggestion] = useState('');
  const [fbComments, setFbComments] = useState('');
  const [fbBusy, setFbBusy] = useState(false);
  const [fbSuccess, setFbSuccess] = useState(false);
  const [fbError, setFbError] = useState<string | null>(null);

  useEffect(() => {
    void fetchSiteRatingSummary().then(setSummary);
  }, []);

  useEffect(() => {
    if (initialFocus === 'all') return;
    const el = document.getElementById(`fb-block-${initialFocus}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [initialFocus]);

  const handleRatingSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (ratingSuccess) return;
    setRatingError(null);
    setRatingBusy(true);
    try {
      await submitSiteRating({ rating: starRating, comment: ratingComment });
      setRatingSuccess(true);
      onNotify?.('Thank you for rating Our Little Universe.');
      const nextSummary = await fetchSiteRatingSummary();
      setSummary(nextSummary);
    } catch (err) {
      setRatingError(
        err instanceof Error ? err.message : 'Unable to save rating.'
      );
    } finally {
      setRatingBusy(false);
    }
  };

  const handleOpinionSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setOpinionError(null);
    setOpinionSuccess(false);

    if (!likedMost.trim() && !feltDifficult.trim() && !makeBetter.trim()) {
      setOpinionError('Please answer at least one question before submitting.');
      return;
    }

    setOpinionBusy(true);
    try {
      const formattedOpinion = [
        likedMost.trim() ? `Liked most: ${likedMost.trim()}` : '',
        feltDifficult.trim() ? `Difficult to use: ${feltDifficult.trim()}` : '',
        makeBetter.trim() ? `Would make better: ${makeBetter.trim()}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      await submitCombinedFeedback({
        feedbackType: 'User Opinion',
        opinion: formattedOpinion,
        anonymous: opinionAnon,
      });
      setOpinionSuccess(true);
      setLikedMost('');
      setFeltDifficult('');
      setMakeBetter('');
      onNotify?.('Your opinion has been privately recorded.');
    } catch (err) {
      setOpinionError(
        err instanceof Error ? err.message : 'Unable to submit opinion.'
      );
    } finally {
      setOpinionBusy(false);
    }
  };

  const handleSuggestionSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSuggestionError(null);
    setSuggestionSuccess(false);
    setSuggestionBusy(true);
    try {
      await submitSuggestion({
        category: suggestionCategory,
        suggestion: suggestionText,
      });
      setSuggestionSuccess(true);
      setSuggestionText('');
      onNotify?.('Improvement suggestion saved.');
    } catch (err) {
      setSuggestionError(
        err instanceof Error ? err.message : 'Unable to save suggestion.'
      );
    } finally {
      setSuggestionBusy(false);
    }
  };

  const handleCombinedSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFbError(null);
    setFbSuccess(false);
    setFbBusy(true);
    try {
      await submitCombinedFeedback({
        name: fbName,
        email: fbEmail,
        feedbackType: fbType,
        rating: fbRating,
        opinion: fbOpinion,
        suggestion: fbSuggestion,
        comments: fbComments,
      });
      setFbSuccess(true);
      setFbOpinion('');
      setFbSuggestion('');
      setFbComments('');
      onNotify?.('Feedback submitted. Thank you!');
    } catch (err) {
      setFbError(
        err instanceof Error ? err.message : 'Unable to submit feedback.'
      );
    } finally {
      setFbBusy(false);
    }
  };

  return (
    <section className="section feedback-section">
      <div className="container">
        <header className="feedback-header">
          <div>
            <span className="eyebrow">COMMUNITY &amp; REFLECTIONS</span>
            <h2 className="section-heading feedback-header__title">
              Share your <em>thoughts</em>
            </h2>
          </div>
          <p className="body-copy feedback-header__sub">
            Private opinions, star ratings, and improvement ideas help shape Our Little
            Universe without ever exposing private couple photographs.
          </p>
        </header>

        <div className="feedback-grid">
          {/* PART 8: Rate the Site */}
          <Card id="fb-block-rate" padding="lg" className="feedback-card">
            <div className="feedback-card__head">
              <span className="eyebrow">01 · RATE THE SITE</span>
              {summary.totalRatings >= 3 && summary.averageRating !== null && (
                <span className="feedback-aggregate tech-label">
                  ★ {summary.averageRating.toFixed(1)} / 5 ({summary.totalRatings} ratings)
                </span>
              )}
            </div>
            <h3 className="card-title">How does the experience feel?</h3>

            <form className="feedback-form" onSubmit={handleRatingSubmit}>
              <div className="star-row" role="radiogroup" aria-label="Star rating">
                {[1, 2, 3, 4, 5].map((value) => {
                  const active = (starHover || starRating) >= value;
                  return (
                    <button
                      key={value}
                      type="button"
                      className={`star-btn ${active ? 'is-active' : ''}`}
                      aria-label={`Rate ${value} out of 5 stars`}
                      aria-checked={starRating === value}
                      role="radio"
                      disabled={ratingSuccess}
                      onMouseEnter={() => setStarHover(value)}
                      onMouseLeave={() => setStarHover(0)}
                      onClick={() => setStarRating(value)}
                    >
                      <Star
                        size={24}
                        fill={active ? 'currentColor' : 'none'}
                      />
                    </button>
                  );
                })}
              </div>

              <label className="feedback-field">
                <span className="tech-label">Optional Comment</span>
                <textarea
                  rows={2}
                  maxLength={1000}
                  disabled={ratingSuccess}
                  value={ratingComment}
                  onChange={(e) => setRatingComment(e.target.value)}
                  placeholder="What stood out to you?"
                />
              </label>

              {ratingError && (
                <p className="feedback-error" role="alert">
                  {ratingError}
                </p>
              )}
              {ratingSuccess && (
                <p className="feedback-success" role="status">
                  <CheckCircle2 size={15} /> Rating recorded. Thank you!
                </p>
              )}

              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={ratingBusy || ratingSuccess || starRating === 0}
                icon={
                  ratingBusy ? (
                    <Loader2 size={14} className="feedback-spin" />
                  ) : (
                    <Send size={14} />
                  )
                }
              >
                {ratingSuccess ? 'Submitted' : ratingBusy ? 'Saving…' : 'Submit Rating'}
              </Button>
            </form>
          </Card>

          {/* PART 9: Your Opinion Matters */}
          <Card id="fb-block-opinion" padding="lg" className="feedback-card">
            <span className="eyebrow">02 · YOUR OPINION MATTERS</span>
            <h3 className="card-title">Tell us honestly</h3>
            <p className="body-copy feedback-card__note">
              Opinions are stored privately for review and are never displayed publicly.
            </p>

            <form className="feedback-form" onSubmit={handleOpinionSubmit}>
              <label className="feedback-field">
                <span className="tech-label">
                  1. What do you like most about the website?
                </span>
                <textarea
                  rows={2}
                  maxLength={650}
                  value={likedMost}
                  onChange={(e) => setLikedMost(e.target.value)}
                  placeholder="Share what resonated…"
                />
              </label>

              <label className="feedback-field">
                <span className="tech-label">2. What feels difficult to use?</span>
                <textarea
                  rows={2}
                  maxLength={650}
                  value={feltDifficult}
                  onChange={(e) => setFeltDifficult(e.target.value)}
                  placeholder="Anything confusing or slow?"
                />
              </label>

              <label className="feedback-field">
                <span className="tech-label">
                  3. What would make the experience better?
                </span>
                <textarea
                  rows={2}
                  maxLength={650}
                  value={makeBetter}
                  onChange={(e) => setMakeBetter(e.target.value)}
                  placeholder="Your honest wish…"
                />
              </label>

              <label className="feedback-check">
                <input
                  type="checkbox"
                  checked={opinionAnon}
                  onChange={(e) => setOpinionAnon(e.target.checked)}
                />
                <span>Submit anonymously (omit account link)</span>
              </label>

              {opinionError && (
                <p className="feedback-error" role="alert">
                  {opinionError}
                </p>
              )}
              {opinionSuccess && (
                <p className="feedback-success" role="status">
                  <CheckCircle2 size={15} /> Thank you for sharing your opinion.
                </p>
              )}

              <Button
                type="submit"
                variant="secondary"
                size="sm"
                disabled={opinionBusy}
                icon={
                  opinionBusy ? (
                    <Loader2 size={14} className="feedback-spin" />
                  ) : (
                    <MessageSquareHeart size={14} />
                  )
                }
              >
                {opinionBusy ? 'Sending…' : 'Send Opinion'}
              </Button>
            </form>
          </Card>

          {/* PART 10: Improvement Suggestions */}
          <Card id="fb-block-suggestions" padding="lg" className="feedback-card">
            <span className="eyebrow">03 · IMPROVEMENT SUGGESTIONS</span>
            <h3 className="card-title">Ideas for what comes next</h3>

            <form className="feedback-form" onSubmit={handleSuggestionSubmit}>
              <label className="feedback-field">
                <span className="tech-label">Category</span>
                <select
                  value={suggestionCategory}
                  onChange={(e) => setSuggestionCategory(e.target.value)}
                >
                  {SUGGESTION_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>

              <label className="feedback-field">
                <span className="tech-label">Your Suggestion</span>
                <textarea
                  rows={4}
                  required
                  maxLength={2000}
                  value={suggestionText}
                  onChange={(e) => setSuggestionText(e.target.value)}
                  placeholder="New art styles, subtle animations, album organization ideas…"
                />
              </label>

              {suggestionError && (
                <p className="feedback-error" role="alert">
                  {suggestionError}
                </p>
              )}
              {suggestionSuccess && (
                <p className="feedback-success" role="status">
                  <CheckCircle2 size={15} /> Suggestion recorded in Supabase.
                </p>
              )}

              <Button
                type="submit"
                variant="secondary"
                size="sm"
                disabled={suggestionBusy}
                icon={
                  suggestionBusy ? (
                    <Loader2 size={14} className="feedback-spin" />
                  ) : (
                    <Lightbulb size={14} />
                  )
                }
              >
                {suggestionBusy ? 'Submitting…' : 'Submit Suggestion'}
              </Button>
            </form>
          </Card>

          {/* PART 11: Combined Feedback Form */}
          <Card id="fb-block-combined" padding="lg" className="feedback-card">
            <span className="eyebrow">04 · COMBINED FEEDBACK FORM</span>
            <h3 className="card-title">Complete feedback submission</h3>

            <form className="feedback-form" onSubmit={handleCombinedSubmit}>
              <div className="feedback-row">
                <label className="feedback-field">
                  <span className="tech-label">Name (Optional)</span>
                  <input
                    type="text"
                    maxLength={80}
                    value={fbName}
                    onChange={(e) => setFbName(e.target.value)}
                    placeholder="Optional"
                  />
                </label>
                <label className="feedback-field">
                  <span className="tech-label">Email (Optional)</span>
                  <input
                    type="email"
                    maxLength={120}
                    value={fbEmail}
                    onChange={(e) => setFbEmail(e.target.value)}
                    placeholder="Optional"
                  />
                </label>
              </div>

              <div className="feedback-row">
                <label className="feedback-field">
                  <span className="tech-label">Feedback Type</span>
                  <select
                    value={fbType}
                    onChange={(e) => setFbType(e.target.value)}
                  >
                    {FEEDBACK_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="feedback-field">
                  <span className="tech-label">Rating (1–5)</span>
                  <select
                    value={fbRating}
                    onChange={(e) => setFbRating(Number(e.target.value))}
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'Star' : 'Stars'}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="feedback-field">
                <span className="tech-label">Opinion</span>
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={fbOpinion}
                  onChange={(e) => setFbOpinion(e.target.value)}
                  placeholder="How does the platform feel to use?"
                />
              </label>

              <label className="feedback-field">
                <span className="tech-label">Suggestion</span>
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={fbSuggestion}
                  onChange={(e) => setFbSuggestion(e.target.value)}
                  placeholder="Any feature or polish ideas?"
                />
              </label>

              <label className="feedback-field">
                <span className="tech-label">Additional Comments</span>
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={fbComments}
                  onChange={(e) => setFbComments(e.target.value)}
                  placeholder="Anything else you'd like to share…"
                />
              </label>

              {fbError && (
                <p className="feedback-error" role="alert">
                  {fbError}
                </p>
              )}
              {fbSuccess && (
                <p className="feedback-success" role="status">
                  <CheckCircle2 size={15} /> Complete feedback saved safely.
                </p>
              )}

              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={fbBusy}
                icon={
                  fbBusy ? (
                    <Loader2 size={14} className="feedback-spin" />
                  ) : (
                    <Send size={14} />
                  )
                }
              >
                {fbBusy ? 'Submitting…' : 'Submit Feedback'}
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </section>
  );
}
