import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import QuoteModal from '@/components/QuoteModal';
import ThemeToggle from '@/components/ThemeToggle';
import { useTheme } from '@/contexts/ThemeContext';
import { getFluxbusLogoSrc } from '@/lib/brandAssets';

const NAV_ITEMS = [
  { to: '/', label: 'Início' },
  { to: '/quem-somos', label: 'Quem Somos' },
  { to: '/servicos-publico', label: 'Módulos' },
  { to: '/trabalhe-conosco', label: 'Trabalhe Conosco' },
  { to: '/contato', label: 'Contato' },
];

const Navbar: React.FC = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isQuoteModalOpen, setIsQuoteModalOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { isDark } = useTheme();
  const location = useLocation();

  // Fecha o menu mobile ao navegar entre rotas
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // Fecha o menu mobile com Escape
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  // Sombra e contraste contextuais ao rolar a página (Apple scroll-edge material)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const isActive = (path: string) => {
    if (path === '/') {
      return location.pathname === '/' || location.pathname === '/portal';
    }
    return location.pathname === path;
  };

  const logoSrc = getFluxbusLogoSrc(isDark);

  return (
    <>
      <header
        className={`sticky top-0 z-50 public-glass-nav border-b pt-[env(safe-area-inset-top,0px)] transition-[background-color,border-color,box-shadow] duration-200 ${
          isDark
            ? scrolled
              ? 'bg-[#080a0f]/88 border-white/[0.09] shadow-[0_8px_30px_rgba(0,0,0,0.45)]'
              : 'bg-[#080a0f]/72 border-white/[0.06]'
            : scrolled
              ? 'bg-white/88 border-slate-200/90 shadow-[0_6px_24px_rgba(15,23,42,0.07)]'
              : 'bg-white/75 border-slate-200/60'
        }`}
      >
        <div className="container mx-auto max-w-6xl px-4">
          <div className="flex h-16 sm:h-[72px] justify-between items-center gap-3">
            {/* Logo */}
            <Link
              to="/"
              className="flex items-center shrink-0 py-1 public-pressable rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/60"
            >
              <img
                src={logoSrc}
                alt="FluxBus - Gestão de Fretamento e Turismo"
                className="h-10 sm:h-12 w-auto object-contain"
              />
            </Link>

            {/* Navegação Desktop */}
            <nav className="hidden md:flex items-center gap-1" aria-label="Navegação principal">
              {NAV_ITEMS.map((item) => {
                const active = isActive(item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    className={`px-3.5 py-2 rounded-lg text-sm font-medium public-pressable ${
                      active
                        ? isDark
                          ? 'bg-white/[0.09] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                          : 'bg-slate-900/[0.06] text-slate-950'
                        : isDark
                          ? 'text-slate-300 hover:text-white hover:bg-white/[0.05]'
                          : 'text-slate-600 hover:text-slate-950 hover:bg-slate-900/[0.04]'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {/* Ações Desktop */}
            <div className="hidden md:flex items-center gap-2 shrink-0">
              <ThemeToggle />
              <Link
                to="/login"
                className={`text-sm font-medium px-3.5 py-2 rounded-lg border public-pressable ${
                  isDark
                    ? 'text-slate-200 hover:text-white border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.08]'
                    : 'text-slate-700 hover:text-slate-950 border-slate-300/90 bg-white hover:bg-slate-50'
                }`}
              >
                Entrar
              </Link>
              <Button
                className="bg-red-600 hover:bg-red-500 text-white font-semibold text-sm px-4 h-9 rounded-lg shadow-[0_1px_2px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.18)] public-pressable"
                onClick={() => setIsQuoteModalOpen(true)}
              >
                Solicitar Demo
                <ArrowRight className="ml-1.5 h-4 w-4 shrink-0" />
              </Button>
            </div>

            {/* Controles Mobile */}
            <div className="flex md:hidden items-center gap-1.5">
              <ThemeToggle />
              <button
                type="button"
                className={`p-2 rounded-lg public-pressable ${
                  isDark
                    ? 'text-slate-200 hover:bg-white/[0.08]'
                    : 'text-slate-800 hover:bg-slate-100'
                }`}
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
                aria-expanded={mobileMenuOpen}
              >
                {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
              </button>
            </div>
          </div>

          {/* Menu Mobile (origin-aware reveal, overscroll contain) */}
          {mobileMenuOpen && (
            <div
              className={`md:hidden pb-5 pt-3 border-t t-dropdown-reveal max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain ${
                isDark ? 'border-white/[0.08]' : 'border-slate-200'
              }`}
            >
              <nav className="flex flex-col gap-1" aria-label="Menu mobile">
                {NAV_ITEMS.map((item) => {
                  const active = isActive(item.to);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      aria-current={active ? 'page' : undefined}
                      className={`px-3.5 py-3 rounded-xl text-base font-medium public-pressable ${
                        active
                          ? isDark
                            ? 'bg-white/[0.1] text-white'
                            : 'bg-slate-900/[0.06] text-slate-950'
                          : isDark
                            ? 'text-slate-300 hover:text-white hover:bg-white/[0.05]'
                            : 'text-slate-700 hover:text-slate-950 hover:bg-slate-100'
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}

                <div
                  className={`flex flex-col gap-2.5 pt-4 mt-2 border-t ${
                    isDark ? 'border-white/[0.08]' : 'border-slate-200'
                  }`}
                >
                  <Link
                    to="/login"
                    className={`font-semibold text-sm px-4 py-3 rounded-xl text-center border public-pressable ${
                      isDark
                        ? 'text-slate-100 border-white/[0.12] bg-white/[0.04]'
                        : 'text-slate-900 border-slate-300 bg-slate-50'
                    }`}
                  >
                    Área Administrativa
                  </Link>
                  <Button
                    className="bg-red-600 hover:bg-red-500 text-white font-semibold w-full h-11 rounded-xl shadow-md public-pressable"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setIsQuoteModalOpen(true);
                    }}
                  >
                    Solicitar Demonstração
                    <ArrowRight className="ml-2 h-4 w-4 shrink-0" />
                  </Button>
                </div>
              </nav>
            </div>
          )}
        </div>
      </header>

      <QuoteModal
        isOpen={isQuoteModalOpen}
        onClose={() => setIsQuoteModalOpen(false)}
      />
    </>
  );
};

export default Navbar;
