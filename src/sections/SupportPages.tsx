import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Bug,
  Check,
  CheckCircle2,
  LifeBuoy,
  Loader2,
  Lock,
  Mail,
  Pencil,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { submitBugReport, submitSupportRequest } from '../services/feedbackService';
import type { EditablePrivacyPolicy } from '../types/expansion';
import './SupportPages.css';

const PRIVACY_STORAGE_KEY = 'our_little_universe_privacy_policy_v2';

const DEFAULT_PRIVACY_POLICY: EditablePrivacyPolicy = {
  lastUpdated: 'December 2, 2026',
  intro:
    'Our Little Universe is designed as a private creative space. This notice explains honestly how your photographs, Painting Engine reconstructions, stories, payment records, and feedback are stored and processed.',
  sections: [
    {
      heading: '1. Account & Authentication Information',
      body: 'Authentication is handled by Supabase Auth using email magic-link, OTP, or email-and-password sign-in. Supabase stores your email address, user UUID, and optional couple signature metadata to isolate your private workspace.',
    },
    {
      heading: '2. Uploaded Photographs, Reference Photos & Saved Memories',
      body: 'Uploaded couple photographs, Painting Engine reference photos, edited paintings, and reconstructed artworks are stored in the private Supabase Storage bucket (file_storage) inside folders prefixed by your user ID. Album metadata is stored in public.memories, Art Painting canvas edits in public.artworks, and Painting Engine creations in public.painting_artworks.',
    },
    {
      heading: '3. Client-Side Studio vs. Server-Side Painting Engine AI Processing',
      body: 'ASCII conversion and Art Painting Canvas filters run locally inside your browser. When you invoke Painting Engine features (scene analysis, prompt enhancement, AI painting generation, reference editing, or story generation), your prompts and reference photos are sent over HTTPS/TLS through our authenticated Supabase Edge Function to Google Gemini (text, vision, and prompt enhancement) and Cloudflare Workers AI (image generation and image-to-image editing). External AI providers handle requests under their respective API data-processing policies. All Supabase data sits behind Row Level Security (RLS) and short-lived signed URLs, though end-to-end client-side zero-knowledge encryption is not implemented.',
    },
    {
      heading: '4. Billing, Quota & PhonePe Verification',
      body: 'Free credits (2 paintings and 1 story per account) and active Weekly/Monthly passes are tracked in public.painting_usage and public.subscriptions. Payment orders are recorded in public.payment_orders and verified strictly server-side through PhonePe webhook SHA-256 signatures and PhonePe Status API checks.',
    },
    {
      heading: '5. Retention, Deletion & Support',
      body: 'Your photographs, artworks, and Painted Memories remain stored until you delete them. Deleting a memory or artwork removes both its Storage object and its database record. For account deletion or privacy questions, use the Contact & Support form.',
    },
  ],
};

function loadEditablePrivacy(): EditablePrivacyPolicy {
  try {
    const raw = localStorage.getItem(PRIVACY_STORAGE_KEY);
    if (!raw) return DEFAULT_PRIVACY_POLICY;
    const parsed = JSON.parse(raw) as EditablePrivacyPolicy;
    return parsed?.sections?.length ? parsed : DEFAULT_PRIVACY_POLICY;
  } catch {
    return DEFAULT_PRIVACY_POLICY;
  }
}

export function PrivacyPolicyPage({
  isOwner,
  onNavigate,
  onNotify,
}: {
  isOwner: boolean;
  onNavigate: (view: 'contact') => void;
  onNotify?: (msg: string) => void;
}) {
  const [policy, setPolicy] = useState<EditablePrivacyPolicy>(() =>
    loadEditablePrivacy()
  );
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<EditablePrivacyPolicy>(policy);

  const handleSavePolicy = (e: FormEvent) => {
    e.preventDefault();
    const updated: EditablePrivacyPolicy = {
      ...draft,
      lastUpdated: new Date().toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }),
    };
    setPolicy(updated);
    try {
      localStorage.setItem(PRIVACY_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage error
    }
    setEditing(false);
    onNotify?.('Privacy Policy updated.');
  };

  return (
    <section className="section support-page">
      <div className="container support-container">
        <header className="support-header">
          <div>
            <span className="eyebrow">
              <Lock size={11} aria-hidden="true" /> PRIVACY POLICY
            </span>
            <h1 className="section-heading">
              How your <em>memories</em> are handled
            </h1>
            <p className="tech-label support-updated">
              Last Updated: {policy.lastUpdated}
            </p>
          </div>

          {isOwner && !editing && (
            <Button
              variant="secondary"
              size="sm"
              icon={<Pencil size={13} />}
              onClick={() => {
                setDraft(policy);
                setEditing(true);
              }}
            >
              Edit Policy
            </Button>
          )}
        </header>

        {!editing ? (
          <Card padding="lg" className="support-doc-card">
            <p className="body-lead support-intro">{policy.intro}</p>
            <div className="support-doc-list">
              {policy.sections.map((sec) => (
                <article key={sec.heading} className="support-doc-item">
                  <h2 className="card-title">{sec.heading}</h2>
                  <p className="body-copy">{sec.body}</p>
                </article>
              ))}
            </div>
            <div className="support-doc-footer">
              <Button
                variant="secondary"
                size="sm"
                icon={<Mail size={14} />}
                onClick={() => onNavigate('contact')}
              >
                Contact Support About Privacy
              </Button>
            </div>
          </Card>
        ) : (
          <Card padding="lg" className="support-doc-card">
            <form className="support-form" onSubmit={handleSavePolicy}>
              <label className="support-field">
                <span className="tech-label">Introduction</span>
                <textarea
                  rows={3}
                  value={draft.intro}
                  onChange={(e) => setDraft({ ...draft, intro: e.target.value })}
                />
              </label>

              {draft.sections.map((sec, idx) => (
                <div key={idx} className="support-edit-block">
                  <label className="support-field">
                    <span className="tech-label">Section Heading</span>
                    <input
                      type="text"
                      value={sec.heading}
                      onChange={(e) => {
                        const next = [...draft.sections];
                        next[idx] = { ...sec, heading: e.target.value };
                        setDraft({ ...draft, sections: next });
                      }}
                    />
                  </label>
                  <label className="support-field">
                    <span className="tech-label">Policy Text</span>
                    <textarea
                      rows={3}
                      value={sec.body}
                      onChange={(e) => {
                        const next = [...draft.sections];
                        next[idx] = { ...sec, body: e.target.value };
                        setDraft({ ...draft, sections: next });
                      }}
                    />
                  </label>
                </div>
              ))}

              <div className="support-actions">
                <Button variant="ghost" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" icon={<Check size={14} />}>
                  Save Policy
                </Button>
              </div>
            </form>
          </Card>
        )}
      </div>
    </section>
  );
}

const SECURITY_ITEMS = [
  {
    title: 'Authentication Requirements',
    detail:
      'Access to the ASCII Studio, Memories Album, and Art Painting gallery requires an active Supabase Auth session (Magic Link, 6-digit OTP, or Email & Password). Unauthenticated visitors only see the public landing overview, feedback, and policy pages.',
  },
  {
    title: 'Private Storage & Signed URLs',
    detail:
      'Photographs and edited artworks are stored in a private Supabase Storage bucket (file_storage, public = false). Files are served exclusively through short-lived signed URLs (1-hour expiry) and authenticated downloads.',
  },
  {
    title: 'Row Level Security & User-Scoped Paths',
    detail:
      'PostgreSQL RLS policies on public.memories and public.artworks restrict SELECT, INSERT, UPDATE, and DELETE to rows where auth.uid() = user_id. Storage policies restrict access to folders starting with the authenticated user UUID.',
  },
  {
    title: 'Safe API Key Handling',
    detail:
      'The frontend uses only the public Supabase publishable key via VITE_SUPABASE_PUBLISHABLE_KEY and explicitly rejects any service_role or secret keys at startup.',
  },
  {
    title: 'Upload Validation & Size Restrictions',
    detail:
      'Uploads are validated client-side and enforced at the bucket level to allow only JPG, JPEG, PNG, and WEBP images up to 25 MB, with unique UUID-prefixed filenames so existing files are never overwritten.',
  },
  {
    title: 'Error Handling & Orphan Rollback',
    detail:
      'If Storage upload succeeds but PostgreSQL metadata insertion fails, the app rolls back the uploaded Storage file and reports any failure cleanly rather than showing false success.',
  },
];

export function SecurityPolicyPage({
  onNavigate,
}: {
  onNavigate: (view: 'bug-report' | 'contact') => void;
}) {
  return (
    <section className="section support-page">
      <div className="container support-container">
        <header className="support-header">
          <div>
            <span className="eyebrow">
              <ShieldCheck size={11} aria-hidden="true" /> SECURITY POLICY
            </span>
            <h1 className="section-heading">
              Architecture &amp; <em>protections</em>
            </h1>
          </div>
          <Button
            variant="secondary"
            size="sm"
            icon={<Bug size={14} />}
            onClick={() => onNavigate('bug-report')}
          >
            Report a Security Issue
          </Button>
        </header>

        <div className="support-grid">
          {SECURITY_ITEMS.map((item) => (
            <Card key={item.title} padding="md" className="support-sec-card">
              <h2 className="card-title">{item.title}</h2>
              <p className="body-copy">{item.detail}</p>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}

const SUPPORT_CATEGORIES = [
  'General Help',
  'Account & Sign-In',
  'Privacy & Data Deletion',
  'Memories Sync',
  'Art Painting & Exports',
];

export function ContactSupportPage({
  onNotify,
}: {
  onNotify?: (msg: string) => void;
}) {
  const configuredEmail = import.meta.env.VITE_SUPPORT_EMAIL?.trim() || '';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState(SUPPORT_CATEGORIES[0]);
  const [message, setMessage] = useState('');
  const [attachmentNote, setAttachmentNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleAttachmentPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      setAttachmentNote(`${file.name} (${Math.round(file.size / 1024)} KB)`);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    setBusy(true);
    try {
      await submitSupportRequest({
        name,
        email,
        category,
        message,
        attachmentNote,
      });
      setSuccess(true);
      setMessage('');
      setAttachmentNote('');
      onNotify?.('Support request submitted.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to send support request.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="section support-page">
      <div className="container support-container">
        <header className="support-header">
          <div>
            <span className="eyebrow">
              <LifeBuoy size={11} aria-hidden="true" /> CONTACT &amp; SUPPORT
            </span>
            <h1 className="section-heading">
              Need a <em>helping hand</em>?
            </h1>
          </div>
          {configuredEmail ? (
            <a href={`mailto:${configuredEmail}`} className="support-email-pill">
              <Mail size={14} /> {configuredEmail}
            </a>
          ) : (
            <span className="tech-label support-config-note">
              Direct contact via form below
            </span>
          )}
        </header>

        <Card padding="lg" className="support-doc-card">
          <form className="support-form" onSubmit={handleSubmit}>
            <div className="support-row">
              <label className="support-field">
                <span className="tech-label">Name (Optional)</span>
                <input
                  type="text"
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Optional"
                />
              </label>
              <label className="support-field">
                <span className="tech-label">Reply Email (Optional)</span>
                <input
                  type="email"
                  maxLength={120}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Optional"
                />
              </label>
            </div>

            <label className="support-field">
              <span className="tech-label">Issue Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {SUPPORT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="support-field">
              <span className="tech-label">Message</span>
              <textarea
                rows={4}
                required
                maxLength={3000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="How can we help?"
              />
            </label>

            <label className="support-field">
              <span className="tech-label">Optional Reference / Attachment Note</span>
              <div className="support-attach-row">
                <input
                  type="text"
                  maxLength={500}
                  value={attachmentNote}
                  onChange={(e) => setAttachmentNote(e.target.value)}
                  placeholder="Optional filename or note (private photos are never auto-uploaded)"
                />
                <label className="support-attach-btn">
                  Attach File Name
                  <input type="file" onChange={handleAttachmentPick} hidden />
                </label>
              </div>
            </label>

            {error && (
              <p className="support-error" role="alert">
                {error}
              </p>
            )}
            {success && (
              <p className="support-success" role="status">
                <CheckCircle2 size={15} /> Your support request has been recorded.
              </p>
            )}

            <div className="support-actions">
              <Button
                type="submit"
                variant="primary"
                disabled={busy}
                icon={
                  busy ? (
                    <Loader2 size={14} className="support-spin" />
                  ) : (
                    <Send size={14} />
                  )
                }
              >
                {busy ? 'Sending…' : 'Send Support Request'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </section>
  );
}

const BUG_CATEGORIES = [
  'Login problem',
  'Photo upload issue',
  'ASCII rendering issue',
  'Animation issue',
  'Album issue',
  'Art Painting issue',
  'Performance issue',
  'Other',
];

export function BugReportPage({
  onNotify,
}: {
  onNotify?: (msg: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(BUG_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [steps, setSteps] = useState('');
  const [expected, setExpected] = useState('');
  const [actual, setActual] = useState('');
  const [includeDeviceInfo, setIncludeDeviceInfo] = useState(true);
  const [attachmentNote, setAttachmentNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    setBusy(true);

    const deviceInfo = includeDeviceInfo
      ? `${navigator.userAgent} | ${window.innerWidth}x${window.innerHeight}`
      : undefined;

    try {
      await submitBugReport({
        title,
        category,
        description,
        stepsToReproduce: steps,
        expectedBehavior: expected,
        actualBehavior: actual,
        deviceInfo,
        attachmentNote,
      });
      setSuccess(true);
      setTitle('');
      setDescription('');
      setSteps('');
      setExpected('');
      setActual('');
      setAttachmentNote('');
      onNotify?.('Bug report submitted to Supabase.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to submit bug report.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="section support-page">
      <div className="container support-container">
        <header className="support-header">
          <div>
            <span className="eyebrow">
              <Bug size={11} aria-hidden="true" /> REPORT A BUG
            </span>
            <h1 className="section-heading">
              Help us keep it <em>seamless</em>
            </h1>
          </div>
          <span className="tech-label support-config-note">
            Private couple photos are never attached automatically
          </span>
        </header>

        <Card padding="lg" className="support-doc-card">
          <form className="support-form" onSubmit={handleSubmit}>
            <div className="support-row">
              <label className="support-field">
                <span className="tech-label">Issue Title</span>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Short summary of what happened"
                />
              </label>

              <label className="support-field">
                <span className="tech-label">Category</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {BUG_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="support-field">
              <span className="tech-label">Description</span>
              <textarea
                rows={3}
                required
                maxLength={3000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the issue clearly…"
              />
            </label>

            <label className="support-field">
              <span className="tech-label">Steps to Reproduce (Optional)</span>
              <textarea
                rows={2}
                maxLength={3000}
                value={steps}
                onChange={(e) => setSteps(e.target.value)}
                placeholder="1. Open... 2. Click... 3. Observe..."
              />
            </label>

            <div className="support-row">
              <label className="support-field">
                <span className="tech-label">Expected Behavior (Optional)</span>
                <textarea
                  rows={2}
                  maxLength={1500}
                  value={expected}
                  onChange={(e) => setExpected(e.target.value)}
                  placeholder="What should happen?"
                />
              </label>
              <label className="support-field">
                <span className="tech-label">Actual Behavior (Optional)</span>
                <textarea
                  rows={2}
                  maxLength={1500}
                  value={actual}
                  onChange={(e) => setActual(e.target.value)}
                  placeholder="What happened instead?"
                />
              </label>
            </div>

            <label className="support-field">
              <span className="tech-label">Screenshot Note (Optional)</span>
              <input
                type="text"
                maxLength={500}
                value={attachmentNote}
                onChange={(e) => setAttachmentNote(e.target.value)}
                placeholder="Optional note about visual symptoms (no private photos uploaded)"
              />
            </label>

            <label className="support-check">
              <input
                type="checkbox"
                checked={includeDeviceInfo}
                onChange={(e) => setIncludeDeviceInfo(e.target.checked)}
              />
              <span>Include browser &amp; viewport info to help diagnose layout issues</span>
            </label>

            {error && (
              <p className="support-error" role="alert">
                {error}
              </p>
            )}
            {success && (
              <p className="support-success" role="status">
                <CheckCircle2 size={15} /> Bug report submitted. Thank you for reporting!
              </p>
            )}

            <div className="support-actions">
              <Button
                type="submit"
                variant="primary"
                disabled={busy}
                icon={
                  busy ? (
                    <Loader2 size={14} className="support-spin" />
                  ) : (
                    <Bug size={14} />
                  )
                }
              >
                {busy ? 'Submitting…' : 'Submit Bug Report'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </section>
  );
}

export function TermsOfServicePage({
  onNavigate,
}: {
  onNavigate: (view: 'privacy' | 'contact') => void;
}) {
  return (
    <section className="section support-page">
      <div className="container support-container">
        <header className="support-header">
          <div>
            <span className="eyebrow">
              <ShieldCheck size={11} aria-hidden="true" /> TERMS OF SERVICE
            </span>
            <h1 className="section-heading">
              Fair Use &amp; <em>Studio Terms</em>
            </h1>
            <p className="body-copy">
              Clear terms governing free credits, prepaid PhonePe passes, and Painting Engine usage on Our Little Universe.
            </p>
          </div>
        </header>

        <Card padding="lg" className="support-card">
          <div className="support-sections">
            <article className="support-section-item">
              <h3>1. Free Account Allowance</h3>
              <p className="body-copy">
                Every newly authenticated user receives a lifetime trial allowance of 2 free AI memory paintings and 1 free companion story linked to their Supabase Auth user ID.
              </p>
            </article>
            <article className="support-section-item">
              <h3>2. Prepaid Weekly &amp; Monthly Passes</h3>
              <p className="body-copy">
                Prepaid plans (₹20 for 7 days, ₹100 for 30 days) unlock continuous Painting Engine access for personal romantic and creative use without recurring auto-debits. Passes are subject to reasonable fair-use rate limits to prevent automated abuse or account sharing.
              </p>
            </article>
            <article className="support-section-item">
              <h3>3. Verified PhonePe Billing Only</h3>
              <p className="body-copy">
                Paid access activates only after PhonePe Payment Gateway confirms completion via signed server webhook callbacks or server-side PhonePe Status verification. Static QR visual previews never activate access automatically.
              </p>
            </article>
            <article className="support-section-item">
              <h3>4. Ownership &amp; Acceptable Content</h3>
              <p className="body-copy">
                You retain rights to the photographs and descriptions you provide, and you are responsible for ensuring you have consent for any portraits uploaded as reference images. Harassment, unlawful, or non-consensual imagery is strictly prohibited.
              </p>
            </article>
            <article className="support-section-item">
              <h3>5. Subscription &amp; Refund Policy</h3>
              <p className="body-copy">
                Weekly (₹20 / 7 days) and Monthly (₹100 / 30 days) plans are prepaid access periods with no automatic recurring renewals. Failed generations never consume credits, and duplicate or unsuccessful PhonePe payments are resolved strictly via verified PhonePe Status records. For verified duplicate charges or billing issues, contact support with your gateway order reference.
              </p>
            </article>
            <article className="support-section-item">
              <h3>6. Data &amp; Account Deletion Requests</h3>
              <p className="body-copy">
                You can delete individual photographs, Painted Memories, reference images, or saved Art Painting canvases directly from your private gallery at any time (removing both the Supabase Storage object and PostgreSQL record). To request full account deletion, use the Contact &amp; Support page with your registered email address.
              </p>
            </article>
          </div>

          <div className="support-footer-note">
            <Button variant="secondary" size="sm" onClick={() => onNavigate('privacy')}>
              Read Privacy Policy
            </Button>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('contact')}>
              Contact Support
            </Button>
          </div>
        </Card>
      </div>
    </section>
  );
}
