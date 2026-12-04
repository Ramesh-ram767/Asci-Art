import { useEffect, useState } from 'react';
import { LogIn, LogOut, Menu, X } from 'lucide-react';
import type { RomanticAtmosphereSettings } from '../../types/ascii';
import { AmbientMusicPlayer } from '../romantic/AmbientMusicPlayer';
import { AtmosphereMenu } from '../romantic/AtmosphereMenu';
import { Button } from '../ui/Button';
import './Navbar.css';

export type MainViewId =
  | 'home'
  | 'studio'
  | 'gallery'
  | 'painting'
  | 'painting-engine'
  | 'subscriptions'
  | 'feedback'
  | 'privacy'
  | 'security'
  | 'terms'
  | 'contact'
  | 'bug-report'
  | 'about';

export interface NavbarProps {
  isAuthenticated: boolean;
  coupleName?: string;
  activeView: MainViewId;
  memoryCount: number;
  atmosphere: RomanticAtmosphereSettings;
  onAtmosphereChange: (next: RomanticAtmosphereSettings) => void;
  onSelectView: (view: MainViewId) => void;
  onOpenLogin: () => void;
  onLogout: () => void;
}

const PRIMARY_NAV_ITEMS: Array<{
  id: MainViewId;
  label: string;
  requiresAuth: boolean;
}> = [
  { id: 'home', label: 'Home', requiresAuth: false },
  { id: 'studio', label: 'ASCII Studio', requiresAuth: true },
  { id: 'gallery', label: 'Memories', requiresAuth: true },
  { id: 'painting', label: 'Art Painting', requiresAuth: true },
  { id: 'painting-engine', label: 'Painting Engine', requiresAuth: false },
  { id: 'subscriptions', label: 'Plans', requiresAuth: false },
  { id: 'feedback', label: 'Feedback', requiresAuth: false },
];

export function Navbar({
  isAuthenticated,
  coupleName,
  activeView,
  memoryCount,
  atmosphere,
  onAtmosphereChange,
  onSelectView,
  onOpenLogin,
  onLogout,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const handleNavClick = (item: { id: MainViewId; requiresAuth: boolean }) => {
    setMobileOpen(false);
    if (item.requiresAuth && !isAuthenticated) {
      onOpenLogin();
      return;
    }
    onSelectView(item.id);
  };

  return (
    <header
      className={`site-nav ${isScrolled || activeView !== 'home' ? 'is-scrolled' : ''} ${
        mobileOpen ? 'is-menu-open' : ''
      }`}
    >
      <div className="container site-nav__inner">
        <a
          href="#top"
          className="site-nav__brand"
          aria-label="OUR LITTLE UNIVERSE Home"
          onClick={(e) => {
            e.preventDefault();
            setMobileOpen(false);
            onSelectView('home');
          }}
        >
          <span className="site-nav__monogram" aria-hidden="true">
            ✦
          </span>
          <span className="site-nav__wordmark">OUR UNIVERSE</span>
        </a>

        <nav className="site-nav__links" aria-label="Primary navigation">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`site-nav__link site-nav__link-btn ${
                  active ? 'is-active' : ''
                }`}
                aria-current={active ? 'page' : undefined}
                onClick={() => handleNavClick(item)}
              >
                <span>{item.label}</span>
                {isAuthenticated && item.id === 'gallery' && memoryCount > 0 && (
                  <span className="site-nav__count">
                    {String(memoryCount).padStart(2, '0')}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="site-nav__actions">
          {isAuthenticated && (
            <div className="site-nav__tools">
              <AmbientMusicPlayer />
              <AtmosphereMenu
                atmosphere={atmosphere}
                onChange={onAtmosphereChange}
              />
            </div>
          )}

          {!isAuthenticated ? (
            <Button
              variant="primary"
              size="sm"
              icon={<LogIn size={14} />}
              onClick={onOpenLogin}
            >
              Login
            </Button>
          ) : (
            <div className="site-nav__session">
              {coupleName && (
                <span className="tech-label site-nav__couple">{coupleName}</span>
              )}
              <Button
                variant="ghost"
                size="sm"
                icon={<LogOut size={14} />}
                onClick={onLogout}
                title="Sign out of private atelier"
              >
                Sign Out
              </Button>
            </div>
          )}

          <button
            type="button"
            className="site-nav__mobile-toggle"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="site-nav__drawer">
          <nav className="container site-nav__drawer-inner" aria-label="Mobile navigation">
            {PRIMARY_NAV_ITEMS.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`site-nav__drawer-link site-nav__drawer-btn ${
                    active ? 'is-active' : ''
                  }`}
                  onClick={() => handleNavClick(item)}
                >
                  <span>{item.label}</span>
                  {isAuthenticated && item.id === 'gallery' && memoryCount > 0 && (
                    <span className="site-nav__count">
                      {String(memoryCount).padStart(2, '0')}
                    </span>
                  )}
                </button>
              );
            })}

            {!isAuthenticated ? (
              <div className="site-nav__drawer-cta">
                <Button
                  variant="primary"
                  fullWidth
                  icon={<LogIn size={15} />}
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenLogin();
                  }}
                >
                  Login to Enter
                </Button>
              </div>
            ) : (
              <div className="site-nav__drawer-cta">
                <Button
                  variant="secondary"
                  fullWidth
                  icon={<LogOut size={15} />}
                  onClick={() => {
                    setMobileOpen(false);
                    onLogout();
                  }}
                >
                  Sign Out
                </Button>
              </div>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
