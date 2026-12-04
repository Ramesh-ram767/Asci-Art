import { LogIn, Sparkles, Layers, Film, Archive } from 'lucide-react';
import { useRevealOnScroll } from '../animations/motion';
import { AbstractAsciiCanvas } from '../components/ui/AbstractAsciiCanvas';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import './LandingOverviewSection.css';

export interface LandingOverviewSectionProps {
  onOpenLogin: () => void;
}

const INSIDE_CHAPTERS = [
  {
    index: '01',
    icon: Layers,
    title: 'RGB ASCII Studio',
    summary:
      'Upload any portrait or shared snapshot and watch our canvas engine map true RGB skin tones, shadows, and highlights into calibrated ASCII character ramps.',
    accent: 'purple' as const,
  },
  {
    index: '02',
    icon: Film,
    title: '5-Step Light Transition',
    summary:
      'Experience a smooth 2–5 second sequence from soft photo reveal through gentle particle disintegration into luminous, rock-solid character art.',
    accent: 'pink' as const,
  },
  {
    index: '03',
    icon: Archive,
    title: 'Private Memories Gallery',
    summary:
      'Preserve your photographs in a private IndexedDB album with captions and optional dates, or export crisp PNG, SVG, and text editions.',
    accent: 'cyan' as const,
  },
];

export function LandingOverviewSection({
  onOpenLogin,
}: LandingOverviewSectionProps) {
  const { ref, isVisible } = useRevealOnScroll<HTMLElement>(0.1);

  return (
    <section
      id="inside"
      ref={ref}
      className="section section-divider landing-overview"
    >
      <div className="container">
        <header className={`landing-overview__header reveal ${isVisible ? 'is-visible' : ''}`}>
          <div>
            <span className="eyebrow">Inside the Experience</span>
            <h2 className="section-heading landing-overview__title">
              An intimate atelier built for <em>two</em>
            </h2>
          </div>
          <p className="body-copy landing-overview__lead">
            No personal photographs are ever shown here until you sign in and upload your
            own. Step inside to transform memories into living typographic light.
          </p>
        </header>

        <div className="landing-overview__grid">
          <div className="landing-overview__chapters">
            {INSIDE_CHAPTERS.map((chapter, idx) => {
              const Icon = chapter.icon;
              return (
                <Card
                  key={chapter.index}
                  accent={chapter.accent}
                  padding="md"
                  className={`landing-chapter reveal reveal-delay-${idx + 1} ${
                    isVisible ? 'is-visible' : ''
                  }`}
                >
                  <div className="landing-chapter__top">
                    <span className="tech-label landing-chapter__num">{chapter.index}</span>
                    <Icon size={16} className="landing-chapter__icon" aria-hidden="true" />
                  </div>
                  <h3 className="card-title landing-chapter__title">{chapter.title}</h3>
                  <p className="body-copy landing-chapter__copy">{chapter.summary}</p>
                </Card>
              );
            })}
          </div>

          <Card
            padding="md"
            accent="purple"
            className={`landing-demo-card reveal reveal-delay-2 ${
              isVisible ? 'is-visible' : ''
            }`}
          >
            <div className="landing-demo-card__head">
              <div>
                <span className="eyebrow">Live Generative Preview</span>
                <h3 className="card-title landing-demo-card__title">
                  Celestial Field Study
                </h3>
              </div>
              <span className="tech-label landing-demo-card__badge">PURE CANVAS</span>
            </div>

            <AbstractAsciiCanvas
              variant="constellation"
              label="PROCEDURAL ASCII CONSTELLATION · CLIENT-SIDE ENGINE"
            />

            <div className="landing-demo-card__footer">
              <p className="body-copy">
                Ready to turn your own photographs into luminous colored ASCII?
              </p>
              <Button
                variant="primary"
                icon={<LogIn size={15} />}
                onClick={onOpenLogin}
              >
                Login &amp; Enter Atelier
              </Button>
            </div>
          </Card>
        </div>

        <div className={`landing-ascii-banner reveal reveal-delay-3 ${isVisible ? 'is-visible' : ''}`}>
          <pre className="landing-ascii-banner__art" aria-hidden="true">
{`   ·  ✦     +   *     ·       ✧      ·    *     +    ✦  ·
  *   ╭───────────────────────────────────────────────╮   ·
   ·  │  01 · PHOTOGRAPH   ──▶   02 · LUMINANCE & RGB  │  *
  ✦   │  03 · PARTICLES    ──▶   04 · WRITTEN IN LIGHT │   ✧
   ·  ╰───────────────────────────────────────────────╯   ·`}
          </pre>
          <Button
            variant="secondary"
            icon={<Sparkles size={15} />}
            onClick={onOpenLogin}
          >
            Enter Our Little Universe
          </Button>
        </div>
      </div>
    </section>
  );
}
