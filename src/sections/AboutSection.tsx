import { useRevealOnScroll } from '../animations/motion';
import { Card } from '../components/ui/Card';
import './AboutSection.css';

const PILLARS = [
  {
    index: '01',
    title: 'Perceptual Luminance',
    detail:
      'Each pixel of your photograph is sampled on an offscreen canvas and weighted by human brightness perception before mapping onto optical-density character ramps.',
  },
  {
    index: '02',
    title: 'Nocturnal Chromatics',
    detail:
      'Choose between faithful truecolor hues or calibrated neon gradients across deep violet, electric purple, rose pink, and cool cyan highlights.',
  },
  {
    index: '03',
    title: 'Private by Architecture',
    detail:
      'Zero cloud uploads. Image decoding, ASCII synthesis, PNG export, and your shared memories album all live exclusively on your own device.',
  },
];

export function AboutSection() {
  const { ref, isVisible } = useRevealOnScroll<HTMLElement>(0.12);

  return (
    <section id="about" ref={ref} className="section about-section">
      <div className="container">
        <div className="about-layout">
          <div className={`about-intro reveal ${isVisible ? 'is-visible' : ''}`}>
            <span className="eyebrow">03 · About This Space</span>
            <h2 className="section-heading about-heading">
              Memories written in <em>light and code</em>
            </h2>
            <p className="body-lead about-lead">
              Our Little Universe treats shared photographs like quiet gallery editions—
              stripping away visual noise until only emotion, contour, and luminous
              typography remain.
            </p>

            {/* Pure SVG generative constellation diagram */}
            <div className="about-emblem" aria-hidden="true">
              <svg viewBox="0 0 280 90" fill="none" className="about-emblem__svg">
                <line
                  x1="12"
                  y1="45"
                  x2="268"
                  y2="45"
                  stroke="rgba(244,242,255,0.12)"
                  strokeDasharray="2 4"
                />
                <circle
                  cx="102"
                  cy="45"
                  r="28"
                  stroke="rgba(168,85,247,0.45)"
                  strokeWidth="1"
                />
                <circle
                  cx="178"
                  cy="45"
                  r="28"
                  stroke="rgba(66,232,255,0.4)"
                  strokeWidth="1"
                />
                <circle cx="140" cy="45" r="3" fill="#ff4fd8" />
                <text
                  x="102"
                  y="48"
                  textAnchor="middle"
                  fill="rgba(244,242,255,0.75)"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  SOUL A
                </text>
                <text
                  x="178"
                  y="48"
                  textAnchor="middle"
                  fill="rgba(244,242,255,0.75)"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  SOUL B
                </text>
              </svg>
            </div>
          </div>

          <div className="about-pillars">
            {PILLARS.map((pillar, idx) => (
              <Card
                key={pillar.index}
                padding="md"
                className={`about-pillar reveal reveal-delay-${idx + 1} ${
                  isVisible ? 'is-visible' : ''
                }`}
              >
                <span className="tech-label about-pillar__num">{pillar.index}</span>
                <h3 className="card-title about-pillar__title">{pillar.title}</h3>
                <p className="body-copy about-pillar__copy">{pillar.detail}</p>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
