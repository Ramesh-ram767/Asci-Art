import { ArrowDownRight, LogIn } from 'lucide-react';
import { Button } from '../components/ui/Button';
import './HeroSection.css';

export interface HeroSectionProps {
  onLoginClick: () => void;
  onExploreInside: () => void;
}

export function HeroSection({
  onLoginClick,
  onExploreInside,
}: HeroSectionProps) {
  return (
    <section id="hero" className="hero-cinema">
      {/* Pure SVG + CSS Generative Orbital Art Backdrop (no stock imagery) */}
      <div className="hero-cinema__cosmos" aria-hidden="true">
        <svg
          className="hero-cinema__rings"
          viewBox="0 0 800 800"
          fill="none"
        >
          <defs>
            <linearGradient id="orbitGradA" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="rgba(168, 85, 247, 0.34)" />
              <stop offset="50%" stopColor="rgba(255, 79, 216, 0.18)" />
              <stop offset="100%" stopColor="rgba(66, 232, 255, 0.28)" />
            </linearGradient>
            <linearGradient id="orbitGradB" x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="rgba(66, 232, 255, 0.22)" />
              <stop offset="100%" stopColor="rgba(109, 40, 217, 0.28)" />
            </linearGradient>
          </defs>

          <g className="hero-cinema__orbit-slow">
            <circle
              cx="400"
              cy="400"
              r="310"
              stroke="url(#orbitGradA)"
              strokeWidth="0.75"
              strokeDasharray="2 7"
            />
            <circle cx="400" cy="90" r="2.5" fill="#42e8ff" opacity="0.75" />
            <circle cx="400" cy="710" r="2" fill="#ff4fd8" opacity="0.65" />
          </g>

          <g className="hero-cinema__orbit-reverse">
            <ellipse
              cx="400"
              cy="400"
              rx="240"
              ry="215"
              transform="rotate(-18 400 400)"
              stroke="url(#orbitGradB)"
              strokeWidth="0.75"
            />
            <circle cx="174" cy="326" r="2.2" fill="#a855f7" opacity="0.8" />
          </g>

          <circle
            cx="372"
            cy="400"
            r="138"
            stroke="rgba(168, 85, 247, 0.2)"
            strokeWidth="0.75"
          />
          <circle
            cx="428"
            cy="400"
            r="138"
            stroke="rgba(66, 232, 255, 0.18)"
            strokeWidth="0.75"
          />

          <text
            x="400"
            y="148"
            textAnchor="middle"
            fill="rgba(244, 242, 255, 0.22)"
            fontSize="10"
            fontFamily="JetBrains Mono, monospace"
            letterSpacing="4"
          >
            + · ✦ · : · ✧ · +
          </text>
          <text
            x="400"
            y="662"
            textAnchor="middle"
            fill="rgba(244, 242, 255, 0.2)"
            fontSize="10"
            fontFamily="JetBrains Mono, monospace"
            letterSpacing="4"
          >
            01 : ∞ : 02
          </text>
        </svg>
      </div>

      <div className="container hero-cinema__content">
        <div className="hero-cinema__eyebrow">
          <span className="hero-cinema__dot" aria-hidden="true" />
          <span className="eyebrow">OUR LITTLE UNIVERSE · PRIVATE ATELIER</span>
        </div>

        <h1 className="hero-cinema__headline">
          Two souls.
          <br />
          <em>One universe.</em>
        </h1>

        <p className="hero-cinema__subcopy">
          Every pixel holds a memory.
          <br />
          Every character tells our story.
        </p>

        <div className="hero-cinema__actions">
          <Button
            variant="primary"
            size="lg"
            icon={<LogIn size={16} />}
            onClick={onLoginClick}
          >
            Login &amp; Create Our Art
          </Button>

          <Button
            variant="secondary"
            size="lg"
            icon={<ArrowDownRight size={16} />}
            onClick={onExploreInside}
          >
            Explore What&apos;s Inside
          </Button>
        </div>
      </div>

      <a
        href="#inside"
        className="hero-cinema__scroll-cue"
        onClick={(e) => {
          e.preventDefault();
          onExploreInside();
        }}
        aria-label="Scroll to see what is inside"
      >
        <span className="hero-cinema__scroll-line" aria-hidden="true" />
        <span className="tech-label">EXPLORE ATELIER</span>
      </a>
    </section>
  );
}
