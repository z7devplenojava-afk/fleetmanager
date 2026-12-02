import React from 'react';
import { Link } from 'react-router-dom';
import { Phone, Instagram, Facebook, MapPin, Mail, ArrowUpRight, ShieldCheck } from 'lucide-react';
import { useTheme } from '@/contexts/ThemeContext';
import { getFluxbusLogoSrc } from '@/lib/brandAssets';

interface PortalFooterProps {
  /** Adds extra bottom clearance on mobile when a sticky conversion bar is visible */
  hasMobileBar?: boolean;
}

const PortalFooter: React.FC<PortalFooterProps> = ({ hasMobileBar = false }) => {
  const { isDark } = useTheme();
  const logoSrc = getFluxbusLogoSrc(isDark);

  const linkClass = isDark
    ? 'text-slate-400 hover:text-white transition-colors duration-150 inline-flex items-center gap-1 py-0.5'
    : 'text-slate-600 hover:text-slate-950 transition-colors duration-150 inline-flex items-center gap-1 py-0.5';

  const socialBtnClass = isDark
    ? 'p-2.5 rounded-lg border border-white/[0.08] bg-white/[0.03] text-slate-400 hover:text-white hover:bg-white/[0.08] hover:border-white/[0.14] public-pressable'
    : 'p-2.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-950 hover:bg-slate-100 hover:border-slate-300 public-pressable';

  return (
    <footer
      className={`border-t px-4 pt-14 ${
        hasMobileBar ? 'pb-28 md:pb-12' : 'pb-12'
      } ${
        isDark
          ? 'bg-[#07090e] border-white/[0.08] text-slate-300'
          : 'bg-slate-50 border-slate-200 text-slate-700'
      }`}
    >
      <div className="container mx-auto max-w-6xl">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 pb-12">
          {/* Brand */}
          <div className="sm:col-span-2 lg:col-span-5">
            <Link to="/" className="inline-flex items-center mb-4 public-pressable">
              <img
                src={logoSrc}
                alt="FluxBus - Gestão de Fretamento e Turismo"
                className="h-12 w-auto object-contain"
              />
            </Link>
            <p
              className={`text-sm leading-relaxed max-w-[42ch] mb-5 ${
                isDark ? 'text-slate-400' : 'text-slate-600'
              }`}
            >
              Plataforma integrada para gestão de transporte de passageiros, fretamento, turismo, frota, manutenção e RH com conformidade LGPD.
            </p>
            <div className="flex items-center gap-2.5">
              <a
                href="tel:+5531971504213"
                className={socialBtnClass}
                title="Telefone / WhatsApp"
                aria-label="Telefone FluxBus"
              >
                <Phone className="h-4 w-4 shrink-0" />
              </a>
              <a
                href="mailto:comercial@fluxbus.com.br"
                className={socialBtnClass}
                title="E-mail Comercial"
                aria-label="E-mail Comercial"
              >
                <Mail className="h-4 w-4 shrink-0" />
              </a>
              <a
                href="https://www.instagram.com/fluxbus"
                target="_blank"
                rel="noopener noreferrer"
                className={socialBtnClass}
                title="Instagram"
                aria-label="Instagram FluxBus"
              >
                <Instagram className="h-4 w-4 shrink-0" />
              </a>
              <a
                href="https://www.facebook.com/fluxbus"
                target="_blank"
                rel="noopener noreferrer"
                className={socialBtnClass}
                title="Facebook"
                aria-label="Facebook FluxBus"
              >
                <Facebook className="h-4 w-4 shrink-0" />
              </a>
              <a
                href="https://maps.google.com/?q=Rua+Rio+de+Janeiro+Bairro+Universal+Betim+MG"
                target="_blank"
                rel="noopener noreferrer"
                className={socialBtnClass}
                title="Localização"
                aria-label="Localização FluxBus"
              >
                <MapPin className="h-4 w-4 shrink-0" />
              </a>
            </div>
          </div>

          {/* Módulos */}
          <div className="lg:col-span-2">
            <h3
              className={`text-xs font-semibold uppercase tracking-[0.08em] mb-4 ${
                isDark ? 'text-slate-200' : 'text-slate-900'
              }`}
            >
              Módulos
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/servicos-publico" className={linkClass}>
                  Gestão de Frota
                </Link>
              </li>
              <li>
                <Link to="/servicos-publico" className={linkClass}>
                  Motoristas & Escalas
                </Link>
              </li>
              <li>
                <Link to="/servicos-publico" className={linkClass}>
                  Rotas & Fretamento
                </Link>
              </li>
              <li>
                <Link to="/servicos-publico" className={linkClass}>
                  RH, DP & SST
                </Link>
              </li>
            </ul>
          </div>

          {/* Empresa */}
          <div className="lg:col-span-2">
            <h3
              className={`text-xs font-semibold uppercase tracking-[0.08em] mb-4 ${
                isDark ? 'text-slate-200' : 'text-slate-900'
              }`}
            >
              Empresa
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/quem-somos" className={linkClass}>
                  Quem Somos
                </Link>
              </li>
              <li>
                <Link to="/trabalhe-conosco" className={linkClass}>
                  Trabalhe Conosco
                </Link>
              </li>
              <li>
                <Link to="/contato" className={linkClass}>
                  Contato
                </Link>
              </li>
              <li className="pt-1.5">
                <Link
                  to="/login"
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg border public-pressable ${
                    isDark
                      ? 'text-slate-200 border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.08] hover:text-white'
                      : 'text-slate-800 border-slate-300 bg-white hover:bg-slate-100 hover:text-slate-950'
                  }`}
                >
                  Área Administrativa
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal & Atendimento */}
          <div className="lg:col-span-3">
            <h3
              className={`text-xs font-semibold uppercase tracking-[0.08em] mb-4 ${
                isDark ? 'text-slate-200' : 'text-slate-900'
              }`}
            >
              Legal & Contato
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/politicas-privacidade" className={linkClass}>
                  Política de Privacidade
                </Link>
              </li>
              <li>
                <Link to="/termos-condicoes" className={linkClass}>
                  Termos e Condições
                </Link>
              </li>
              <li
                className={`pt-1 text-xs leading-relaxed ${
                  isDark ? 'text-slate-400' : 'text-slate-600'
                }`}
              >
                Betim – MG · Seg a Sex, 09h às 18h
              </li>
              <li>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border ${
                    isDark
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  Conformidade LGPD
                </span>
              </li>
            </ul>
          </div>
        </div>

        <div
          className={`border-t pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs ${
            isDark
              ? 'border-white/[0.08] text-slate-500'
              : 'border-slate-200 text-slate-500'
          }`}
        >
          <p>
            &copy; {new Date().getFullYear()} FluxBus — Sistema de Gestão para Transporte de Passageiros. Todos os direitos reservados.
          </p>
          <p className="tabular-nums-strict">
            Atendimento Comercial:{' '}
            <a
              href="tel:+5531971504213"
              className={isDark ? 'text-slate-300 hover:text-white transition-colors' : 'text-slate-700 hover:text-slate-950 transition-colors'}
            >
              (31) 97150-4213
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
};

export default PortalFooter;
