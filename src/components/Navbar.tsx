import { useState, useRef, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Zap,
  Upload,
  Palette,
  Menu,
  X,
  Check,
  Home,
  Share2,
  FileText,
  PenTool,
  MonitorUp,
  Smartphone,
} from 'lucide-react';
import { THEMES, useThemeStore } from '../store/useThemeStore';
import {
  openConnectionSwitchConfirm,
  useConfirmModalStore,
} from '../store/useConfirmModalStore';

const NAV_ITEMS = [
  { label: 'Home', path: '/', icon: Home },
  { label: 'Share Files', path: '/share', icon: Share2 },
  { label: 'Live Notes', path: '/notes', icon: FileText },
  { label: 'Whiteboard', path: '/board', icon: PenTool },
  { label: 'Screen Share', path: '/screen', icon: MonitorUp },
  { label: 'Remote PC', path: '/remote', icon: Smartphone },

];

export const Navbar = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, setTheme } = useThemeStore();
  const activeConnection = useConfirmModalStore((s) => s.activeConnection);
  const [themeOpen, setThemeOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setThemeOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.hash]);

  const attemptNavigate = (targetPath: string, targetLabel: string, scrollTop = false) => {
    setMobileOpen(false);
    if (activeConnection && location.pathname !== targetPath) {
      openConnectionSwitchConfirm(activeConnection, targetLabel, () => {
        navigate(targetPath);
        if (scrollTop) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
      return;
    }

    if (location.pathname !== targetPath) {
      navigate(targetPath);
    }
    if (scrollTop) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleBrandClick = (e: React.MouseEvent) => {
    e.preventDefault();
    attemptNavigate('/', 'Home', true);
  };

  const handleNavClick = (path: string, label: string) => {
    if (path === '/#faqs') {
      const goToFaq = () => {
        if (location.pathname !== '/') {
          navigate('/');
          setTimeout(() => {
            document.getElementById('faqs')?.scrollIntoView({ behavior: 'smooth' });
          }, 120);
        } else {
          document.getElementById('faqs')?.scrollIntoView({ behavior: 'smooth' });
        }
        setMobileOpen(false);
      };
      if (activeConnection) {
        openConnectionSwitchConfirm(activeConnection, 'FAQs', goToFaq);
      } else {
        goToFaq();
      }
      return;
    }
    attemptNavigate(path, label);
  };

  const isNavActive = (path: string) => {
    if (path === '/') return location.pathname === '/' && location.hash !== '#faqs';
    if (path === '/#faqs') return location.pathname === '/' && location.hash === '#faqs';
    return location.pathname.startsWith(path);
  };

  const currentTheme = THEMES.find((t) => t.id === theme) || THEMES[0];

  return (
    <header className="fixed top-0 inset-x-0 z-[60] px-3 sm:px-6 pt-3 sm:pt-4">
      <div
        className="max-w-7xl mx-auto rounded-3xl px-4 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-3 border border-glass-border backdrop-blur-xl shadow-sm transition-colors duration-300 relative"
        style={{ backgroundColor: 'rgba(var(--bg-header-rgb), 0.82)' }}
      >
        {/* Brand Logo */}
        <Link
          to="/"
          onClick={handleBrandClick}
          className="flex items-center gap-2.5 group flex-shrink-0"
        >
          <div className="w-9 h-9 rounded-xl bg-brand-primary/15 border border-brand-primary/25 flex items-center justify-center text-brand-primary group-hover:scale-105 transition-transform">
            <Zap className="w-5 h-5 fill-current" />
          </div>
          <span className="font-display font-bold text-xl tracking-tight text-ink-primary">
            Drop<span className="text-brand-primary">Note</span>
          </span>
        </Link>

        {/* Centered Pill Navigation (Desktop) */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-1 p-1 rounded-full bg-surface-card/85 border border-glass-border shadow-sm"
        >
          {NAV_ITEMS.map((item) => {
            const active = isNavActive(item.path);
            const Icon = item.icon;
            return (
              <button
                key={item.path}
                onClick={() => handleNavClick(item.path, item.label)}
                className={`relative px-4 py-2 rounded-full text-sm font-medium transition-colors flex items-center gap-2 ${
                  active ? 'text-[var(--pill-active-text)]' : 'text-ink-muted hover:text-ink-primary'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="navbar-active-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full shadow-sm"
                    style={{ backgroundColor: 'rgb(var(--bg-pill-rgb))' }}
                  />
                )}
                <Icon className="w-3.5 h-3.5 relative z-10" />
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Actions: Theme Switcher + Quick Upload CTA + Mobile Menu */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* Theme Switcher */}
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setThemeOpen((prev) => !prev)}
              className="flex items-center gap-2 px-3 py-2 rounded-full bg-surface-card/90 border border-glass-border text-ink-primary hover:border-brand-primary/40 transition-all text-xs sm:text-sm font-medium shadow-sm"
              title="Switch Color Theme"
              aria-label="Switch Color Theme"
            >
              <Palette className="w-4 h-4 text-brand-primary" />
              <span className="hidden lg:inline">{currentTheme.name}</span>
              <span className="flex items-center -space-x-1">
                {currentTheme.swatches.slice(1).map((swatch, idx) => (
                  <span
                    key={idx}
                    className="w-2.5 h-2.5 rounded-full border border-white/70"
                    style={{ backgroundColor: swatch }}
                  />
                ))}
              </span>
            </button>

            <AnimatePresence>
              {themeOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  transition={{ duration: 0.16 }}
                  className="absolute right-0 mt-3 w-72 rounded-2xl border border-glass-border shadow-2xl p-2.5 z-[80]"
                  style={{
                    backgroundColor: 'rgb(var(--bg-card-rgb))',
                    boxShadow: '0 24px 55px -12px rgba(15, 23, 42, 0.28)',
                  }}
                >
                  <div className="px-2.5 py-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-ink-muted border-b border-glass-border/60 mb-1.5">
                    Choose Theme Tone
                  </div>
                  <div className="space-y-1">
                    {THEMES.map((item) => {
                      const selected = item.id === theme;
                      return (
                        <button
                          key={item.id}
                          onClick={() => {
                            setTheme(item.id);
                            setThemeOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-colors ${
                            selected
                              ? 'text-ink-primary'
                              : 'hover:bg-glass-white text-ink-secondary'
                          }`}
                          style={
                            selected
                              ? { backgroundColor: 'rgba(var(--brand-primary-rgb), 0.14)' }
                              : undefined
                          }
                        >
                          <div className="flex items-center gap-3">
                            <div className="flex items-center -space-x-1.5 flex-shrink-0">
                              {item.swatches.map((hex, idx) => (
                                <span
                                  key={idx}
                                  className="w-3.5 h-3.5 rounded-full border border-white/70 shadow-xs"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </div>
                            <div>
                              <div className="text-xs font-bold leading-tight text-ink-primary">
                                {item.name}
                              </div>
                              <div className="text-[11px] text-ink-muted mt-0.5">
                                {item.tagline}
                              </div>
                            </div>
                          </div>
                          {selected && <Check className="w-4 h-4 text-brand-primary flex-shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Primary Upload CTA (Unified theme-matched design) */}
          {/* <Link
            to="/share"
            className="hidden sm:inline-flex items-center gap-2 px-4 py-2 text-sm liquid-button"
          >
            <Upload className="w-4 h-4" />
            <span>Upload</span>
          </Link> */}

          {/* Mobile Hamburger */}
          <button
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden p-2 rounded-full bg-surface-card/90 border border-glass-border text-ink-primary"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.2 }}
            className="md:hidden max-w-7xl mx-auto mt-2 rounded-3xl border border-glass-border p-3 shadow-2xl space-y-1.5 z-[75]"
            style={{ backgroundColor: 'rgb(var(--bg-card-rgb))' }}
          >
            {NAV_ITEMS.map((item) => {
              const active = isNavActive(item.path);
              const Icon = item.icon;
              return (
                <button
                  key={item.path}
                  onClick={() => handleNavClick(item.path, item.label)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-semibold transition-colors ${
                    active
                      ? 'text-[var(--pill-active-text)]'
                      : 'text-ink-secondary hover:bg-glass-white'
                  }`}
                  style={active ? { backgroundColor: 'rgb(var(--bg-pill-rgb))' } : undefined}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => attemptNavigate('/share', 'Share Files')}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-sm font-semibold liquid-button mt-2"
            >
              <Upload className="w-4 h-4" />
              <span>Upload & Share File</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
