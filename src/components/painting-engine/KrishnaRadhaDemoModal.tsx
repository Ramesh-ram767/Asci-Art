import React, { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import './KrishnaRadhaDemoModal.css';

interface KrishnaRadhaDemoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTryOwnMemory: () => void;
}

const DEMO_STEPS = [
  { id: 1, label: 'Memory Story' },
  { id: 2, label: 'Reference Photos' },
  { id: 3, label: 'AI Scene Check' },
  { id: 4, label: 'Composition' },
  { id: 5, label: 'Sample Painting' },
  { id: 6, label: 'Variation Studio' },
  { id: 7, label: 'Romantic Story' },
] as const;

type DemoLighting = 'golden' | 'twilight';
type DemoMoodTone = 'warm' | 'dreamy';

export const KrishnaRadhaDemoModal: React.FC<KrishnaRadhaDemoModalProps> = ({
  isOpen,
  onClose,
  onTryOwnMemory,
}) => {
  const [step, setStep] = useState<number>(1);
  const [lighting, setLighting] = useState<DemoLighting>('golden');
  const [moodTone, setMoodTone] = useState<DemoMoodTone>('warm');

  const artworkSrc =
    lighting === 'golden'
      ? '/demo-temple-reunion.jpg'
      : '/demo-temple-twilight.jpg';

  const artworkCaption =
    lighting === 'golden'
      ? 'Golden-hour temple oil lamps, carved stone pillars, gentle smiles, warm amber glow.'
      : 'Twilight moonlight variation: rain-slicked temple stone, deep indigo sky, soft brass lamp reflections.';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="xl"
      title="Krishna & Radha — Temple Reunion Interactive Demo"
      subtitle="Walk through all 7 stages of the Painting Engine without signing in or using credits."
    >
      <div className="pe-demo">
        <div className="pe-demo__banner">
          <span>
            Interactive walkthrough using sample reference portraits and pre-rendered sample artwork.
            Your real workspace uses live AI interpretation and generation.
          </span>
          <span className="pe-demo__banner-badge">Zero Credits Used</span>
        </div>

        <div className="pe-demo__stepper" role="tablist" aria-label="Demo steps">
          {DEMO_STEPS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={step === item.id}
              className={`pe-demo__step-btn ${step === item.id ? 'is-active' : ''}`}
              onClick={() => setStep(item.id)}
            >
              <span className="pe-demo__step-num">STEP 0{item.id}</span>
              <span className="pe-demo__step-label">{item.label}</span>
            </button>
          ))}
        </div>

        <div className="pe-demo__stage">
          {step === 1 && (
            <div>
              <h3 className="pe-demo__stage-title">1. Describe the Uncaptured Moment</h3>
              <p className="pe-demo__stage-sub">
                Instead of typing a generic AI prompt, Krishna writes the real memory he wishes they had a photograph of:
              </p>
              <blockquote className="pe-demo__quote">
                &ldquo;We met unexpectedly on the ancient carved stone steps of the South Indian temple courtyard just after evening rain. Radha wore a deep crimson and gold half-saree with jasmine in her hair, and I wore a cream silk veshti and angavastram. Brass oil lamps flickered along the pillars while golden-hour light broke through the monsoon clouds. Neither of us brought out a phone—we just smiled in disbelief.&rdquo;
              </blockquote>
            </div>
          )}

          {step === 2 && (
            <div>
              <h3 className="pe-demo__stage-title">2. Upload Tagged Reference Photographs</h3>
              <p className="pe-demo__stage-sub">
                Each reference photo is labeled by role so the Painting Engine knows whose face, clothing, or setting belongs where.
              </p>
              <div className="pe-demo__refs-grid">
                <div className="pe-demo__ref-card">
                  <span className="pe-demo__tag">Sample Demo Reference</span>
                  <img src="/demo-krishna-ref.jpg" alt="Sample Demo Reference portrait for Krishna" />
                  <div className="pe-demo__ref-meta">
                    <strong>Person Reference — &ldquo;Krishna&rdquo;</strong>
                    <span>Cream silk veshti • Gentle warm expression • Foreground left</span>
                  </div>
                </div>
                <div className="pe-demo__ref-card">
                  <span className="pe-demo__tag">Sample Demo Reference</span>
                  <img src="/demo-radha-ref.jpg" alt="Sample Demo Reference portrait for Radha" />
                  <div className="pe-demo__ref-meta">
                    <strong>Person Reference — &ldquo;Radha&rdquo;</strong>
                    <span>Crimson-gold silk half-saree • Jasmine flowers • Foreground right</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div>
              <h3 className="pe-demo__stage-title">3. Memory Accuracy Mode — Scene Understanding</h3>
              <p className="pe-demo__stage-sub">
                Before painting, the AI extracts confirmed facts and flags unspecified details so you stay in control.
              </p>
              <div className="pe-demo__parse-grid">
                <div className="pe-demo__parse-box">
                  <h4>Confirmed Scene Facts</h4>
                  <ul>
                    <li><strong>People (2):</strong> Krishna (left, cream veshti) &amp; Radha (right, crimson-gold half-saree).</li>
                    <li><strong>Setting:</strong> Ancient carved South Indian temple steps, post-rain damp courtyard.</li>
                    <li><strong>Lighting:</strong> Warm brass oil lamps + post-rain golden-hour rays.</li>
                    <li><strong>Emotion:</strong> Quiet joy, eye contact, unspoken warmth.</li>
                  </ul>
                </div>
                <div className="pe-demo__parse-box is-warning">
                  <h4>Unspecified Details Detected</h4>
                  <ul>
                    <li>Camera framing distance (medium-wide vs. close two-shot).</li>
                    <li>Presence of background devotees (keep empty courtyard or faint silhouettes).</li>
                  </ul>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginTop: '0.65rem' }}>
                    <div
                      style={{
                        padding: '0.55rem 0.7rem',
                        borderRadius: '10px',
                        background: 'rgba(56, 189, 248, 0.12)',
                        border: '1px solid rgba(56, 189, 248, 0.28)',
                        fontSize: '0.8rem',
                        color: '#e0f2fe',
                      }}
                    >
                      <strong style={{ display: 'block', fontSize: '0.68rem', color: '#7dd3fc' }}>
                        PAINTING ENGINE AI
                      </strong>
                      Should the temple steps feel completely private with only the two of you, and do you prefer medium-wide framing?
                    </div>
                    <div
                      style={{
                        padding: '0.55rem 0.7rem',
                        borderRadius: '10px',
                        background: 'rgba(236, 72, 153, 0.14)',
                        border: '1px solid rgba(244, 114, 182, 0.34)',
                        fontSize: '0.8rem',
                        color: '#fdf2f8',
                        alignSelf: 'flex-end',
                      }}
                    >
                      <strong style={{ display: 'block', fontSize: '0.68rem', color: '#f9a8d4' }}>
                        KRISHNA (CONFIRMED)
                      </strong>
                      Yes — quiet private courtyard with medium-wide 35mm framing so the carved steps and lamps stay visible.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div>
              <h3 className="pe-demo__stage-title">4. Spatial &amp; Lighting Composition Blueprint</h3>
              <p className="pe-demo__stage-sub">
                Characters, light sources, depth of field, and wet-stone reflections are balanced before generating the artwork.
              </p>
              <div className="pe-demo__composition">
                <div className="pe-demo__blueprint">
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: '#7dd3fc' }}>
                    CAMERA: 35mm Medium-Wide • EYE-LEVEL • 16:9 CINEMATIC
                  </span>
                  <div className="pe-demo__blueprint-zones">
                    <div className="pe-demo__zone">
                      <strong>Left Foreground</strong>
                      Krishna turning toward Radha, warm rim light on silk shoulder cloth.
                    </div>
                    <div className="pe-demo__zone">
                      <strong>Center Axis</strong>
                      Wet granite temple steps reflecting flickering brass diyas.
                    </div>
                    <div className="pe-demo__zone">
                      <strong>Right Foreground</strong>
                      Radha holding flowers softly, smiling under temple arch.
                    </div>
                  </div>
                </div>
                <div className="pe-demo__parse-box">
                  <h4>Style Lock</h4>
                  <ul>
                    <li><strong>Style:</strong> Cinematic Realism</li>
                    <li><strong>Palette:</strong> Amber gold, temple sandstone, deep crimson, twilight slate</li>
                    <li><strong>Consistency:</strong> Preserves likeness cues from tagged Krishna &amp; Radha portraits</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {step === 5 && (
            <div>
              <h3 className="pe-demo__stage-title">5. Sample Reconstructed Memory Painting</h3>
              <p className="pe-demo__stage-sub">
                The finished painting preserves the temple lighting, attire, and serene atmosphere described in Step 1.
              </p>
              <div className="pe-demo__artwork-wrap">
                <span className="pe-demo__tag">Sample Demo Artwork</span>
                <img
                  src="/demo-temple-reunion.jpg"
                  alt="Sample Demo Artwork — Krishna and Radha golden hour temple reunion"
                />
              </div>
            </div>
          )}

          {step === 6 && (
            <div>
              <h3 className="pe-demo__stage-title">6. Interactive Variation &amp; Editing Preview</h3>
              <p className="pe-demo__stage-sub">
                Switch time of day or atmospheric tone without losing the underlying memory composition. Your original image always stays preserved in version history.
              </p>
              <div className="pe-demo__variation-controls">
                <button
                  type="button"
                  className={`pe-demo__pill ${lighting === 'golden' ? 'is-selected' : ''}`}
                  onClick={() => setLighting('golden')}
                >
                  Golden Hour Temple Lamps
                </button>
                <button
                  type="button"
                  className={`pe-demo__pill ${lighting === 'twilight' ? 'is-selected' : ''}`}
                  onClick={() => setLighting('twilight')}
                >
                  Moonlight Twilight Rain
                </button>
                <button
                  type="button"
                  className={`pe-demo__pill ${moodTone === 'warm' ? 'is-selected' : ''}`}
                  onClick={() => setMoodTone('warm')}
                >
                  Tone: Rich Sandstone Warmth
                </button>
                <button
                  type="button"
                  className={`pe-demo__pill ${moodTone === 'dreamy' ? 'is-selected' : ''}`}
                  onClick={() => setMoodTone('dreamy')}
                >
                  Tone: Soft Velvet Glow
                </button>
              </div>
              <div className="pe-demo__artwork-wrap">
                <span className="pe-demo__tag">
                  Sample Demo Artwork • {lighting === 'golden' ? 'V1 Golden Hour' : 'V2 Twilight'}
                </span>
                <img
                  src={artworkSrc}
                  alt="Sample Demo Artwork variation"
                  style={{
                    filter:
                      moodTone === 'dreamy'
                        ? 'contrast(0.96) saturate(1.12) brightness(1.04)'
                        : 'none',
                  }}
                />
              </div>
              <p style={{ marginTop: '0.65rem', fontSize: '0.84rem', color: 'rgba(248, 250, 252, 0.76)' }}>
                {artworkCaption}
              </p>
            </div>
          )}

          {step === 7 && (
            <div>
              <h3 className="pe-demo__stage-title">7. Companion Memory Story</h3>
              <p className="pe-demo__stage-sub">
                Turn any reconstructed painting into a keepsake story in 7 formats—then copy, edit, or export to TXT/PDF.
              </p>
              <div className="pe-demo__story-card">
                &ldquo;Rain still lingered on the carved stone steps like scattered stars when she turned under the temple arch. Between the scent of wet jasmine and the hush of brass lamps flickering to life, time folded softly around them—no camera raised, no proof needed, only the quiet certainty that some evenings are painted directly into memory.&rdquo;
              </div>
            </div>
          )}
        </div>

        <div className="pe-demo__footer">
          <div className="pe-demo__nav-btns">
            <Button
              variant="secondary"
              size="sm"
              disabled={step === 1}
              onClick={() => setStep((prev) => Math.max(1, prev - 1))}
            >
              Previous Step
            </Button>
            {step < 7 ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setStep((prev) => Math.min(7, prev + 1))}
              >
                Next Step →
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  onClose();
                  onTryOwnMemory();
                }}
              >
                Try With Your Own Memory ✨
              </Button>
            )}
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onClose();
              onTryOwnMemory();
            }}
          >
            Jump to Painting Studio
          </Button>
        </div>
      </div>
    </Modal>
  );
};
