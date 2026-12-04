import type { EngineArtStyle } from '../../types/paintingEngine';
import './InspirationCarousel.css';

export interface InspirationItem {
  id: string;
  category: string;
  description: string;
  samplePrompt: string;
  style: EngineArtStyle;
  imageSrc: string;
}

const INSPIRATION_ITEMS: InspirationItem[] = [
  {
    id: 'temple',
    category: 'Temple Memories',
    description:
      'Two 10th-class classmates reunite years later beneath sunlit stone temple pillars.',
    samplePrompt:
      'Two former classmates reunite unexpectedly at an ancient South Indian temple courtyard at golden sunset. One stands quietly near a carved stone pillar in a sky-blue cotton shirt, while the other sits on a stone bench in a cream-and-crimson saree under leafy temple trees.',
    style: 'Oil Painting',
    imageSrc: '/demo-temple-reunion.jpg',
  },
  {
    id: 'romantic',
    category: 'Romantic Moments',
    description:
      'Lantern-lit twilight courtyard reflections when unspoken feelings linger in the air.',
    samplePrompt:
      'An intimate blue-violet twilight courtyard reunion illuminated by warm oil lamps along carved temple steps, quiet emotional eye contact and warm nostalgic atmosphere.',
    style: 'Romantic Illustration',
    imageSrc: '/demo-temple-twilight.jpg',
  },
  {
    id: 'childhood',
    category: 'Childhood Memories',
    description:
      'Warm evening rain on school benches, bicycles leaning against old courtyard walls.',
    samplePrompt:
      'Two school friends sharing a quiet laugh under a tiled veranda during gentle monsoon rain, old school satchels beside them and warm golden lamp glow inside.',
    style: 'Storybook Illustration',
    imageSrc: '/art-painting-hero.jpg',
  },
  {
    id: 'destinations',
    category: 'Dream Destinations',
    description:
      'A nocturnal coastal promenade bathed in violet mist and distant harbor lights.',
    samplePrompt:
      'A couple walking side by side along a misty night coastal boardwalk overlooking calm water reflecting neon violet and cyan harbor lanterns.',
    style: 'Cinematic Realism',
    imageSrc: '/painting-engine-hero.jpg',
  },
  {
    id: 'nature',
    category: 'Nature & Landscapes',
    description:
      'Golden-hour meadow mist drifting across quiet hilltops where we wished we had a camera.',
    samplePrompt:
      'Golden hour sunlight piercing through misty green hills while two travelers pause beside a quiet stone overlook surrounded by wildflowers.',
    style: 'Watercolor',
    imageSrc: '/demo-temple-reunion.jpg',
  },
  {
    id: 'fantasy',
    category: 'Fantasy Worlds',
    description:
      'Constellations spilling onto an open canvas in an observatory built for two.',
    samplePrompt:
      'A dreamy nocturnal observatory where starlight swirls softly onto a luminous canvas surrounded by floating rose and violet light particles.',
    style: 'Fantasy Art',
    imageSrc: '/art-painting-hero.jpg',
  },
  {
    id: 'family',
    category: 'Family Memories',
    description:
      'Festive courtyard evenings filled with diyas, warmth, and cherished ancestral corridors.',
    samplePrompt:
      'A warm festive courtyard evening with clay oil lamps glowing along stone steps, soft laughter, and rich golden-amber shadows.',
    style: 'Oil Painting',
    imageSrc: '/demo-temple-twilight.jpg',
  },
  {
    id: 'cinematic',
    category: 'Cinematic Moments',
    description:
      'Quiet train-station goodbyes framed by soft tungsten light and evening mist.',
    samplePrompt:
      'A cinematic evening platform scene with warm vintage station lamps, soft mist, and two people standing across the golden light beam.',
    style: 'Vintage Photography',
    imageSrc: '/painting-engine-hero.jpg',
  },
];

export interface InspirationCarouselProps {
  onSelectInspiration: (item: InspirationItem) => void;
}

export function InspirationCarousel({
  onSelectInspiration,
}: InspirationCarouselProps) {
  // Duplicate array for a seamless infinite left-to-right marquee loop
  const looped = [...INSPIRATION_ITEMS, ...INSPIRATION_ITEMS];

  return (
    <section
      className="inspiration-section"
      aria-label="Sample Inspiration Gallery"
    >
      <div className="container inspiration-header">
        <div>
          <span className="eyebrow">INSPIRATION GALLERY · CURATED SAMPLES</span>
          <h2 className="section-heading inspiration-heading">
            Moments waiting to be <em>reimagined</em>
          </h2>
        </div>
        <p className="body-copy inspiration-sub">
          Sample reconstructions shown for inspiration—hover to pause, or click any
          card to load its starter moment into the workspace.
        </p>
      </div>

      <div className="inspiration-marquee">
        <div className="inspiration-track">
          {looped.map((item, idx) => (
            <button
              key={`${item.id}-${idx}`}
              type="button"
              className="inspiration-card"
              onClick={() => onSelectInspiration(item)}
            >
              <div className="inspiration-card__media">
                <img src={item.imageSrc} alt={item.category} loading="lazy" />
                <span className="inspiration-card__badge">SAMPLE INSPIRATION</span>
              </div>
              <div className="inspiration-card__body">
                <span className="tech-label inspiration-card__cat">
                  {item.category}
                </span>
                <p className="inspiration-card__desc">{item.description}</p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
