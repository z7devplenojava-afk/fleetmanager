import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { ensureAllContentVisible } from '@/utils/ensureVisibility';
import Navbar from '@/components/Navbar';
import PortalFooter from '@/components/PortalFooter';
import QuoteModal from '@/components/QuoteModal';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/contexts/ThemeContext';
import {
  Users,
  Award,
  Target,
  Heart,
  CheckCircle2,
  Zap,
  BarChart3,
  TrendingDown,
  Settings,
  Smartphone,
  ArrowRight
} from 'lucide-react';
import { useGSAP } from '@/hooks/use-gsap';

const QuemSomos = () => {
  useGSAP();
  const { isDark } = useTheme();
  const [isQuoteModalOpen, setIsQuoteModalOpen] = useState(false);

  useEffect(() => {
    ensureAllContentVisible();
  }, []);

  const pageBg = isDark ? 'bg-[#080a0f] text-slate-100' : 'bg-[#f8fafc] text-slate-900';
  const sectionBorder = isDark ? 'border-white/[0.07]' : 'border-slate-200/80';
  const surfaceCard = isDark
    ? 'bg-slate-900/70 border border-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:border-white/[0.15]'
    : 'bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-slate-300';
  const headingText = isDark ? 'text-white' : 'text-slate-950';
  const bodyText = isDark ? 'text-slate-300' : 'text-slate-600';
  const subtleText = isDark ? 'text-slate-400' : 'text-slate-500';

  const highlights = [
    { icon: BarChart3, title: 'Visão 360°', desc: 'Controle completo da operação, oficina e administrativo em um único lugar.' },
    { icon: Zap, title: 'Agilidade Real', desc: 'Fluxos automatizados que eliminam planilhas paralelas e retrabalho diário.' },
    { icon: TrendingDown, title: 'Economia Mensurável', desc: 'Redução de custos operacionais em até 30% com manutenção e consumo auditados.' },
  ];

  const stats = [
    { value: '100%', label: 'Plataforma Web & Mobile' },
    { value: '9+', label: 'Módulos Integrados' },
    { value: '24/7', label: 'Disponibilidade em Nuvem' },
    { value: '30%', label: 'Economia Média Estimada' },
  ];

  const pillars = [
    {
      icon: Target,
      title: 'Missão',
      text: 'Democratizar tecnologia de gestão de alto nível para empresas de transporte de passageiros, impulsionando eficiência, segurança e crescimento sustentável.',
    },
    {
      icon: Smartphone,
      title: 'Visão',
      text: 'Ser a plataforma de referência para gestão de frotas e fretamento no Brasil, reconhecida pela clareza operacional, velocidade e confiabilidade dos dados.',
    },
    {
      icon: Heart,
      title: 'Valores',
      text: 'Simplicidade, engenharia bem-feita, transparência e proximidade com o cliente. Evoluímos continuamente ouvindo quem está no dia a dia da garagem.',
    },
  ];

  const reasons = [
    { icon: Settings, title: 'Gestão Integrada', desc: 'Frota, manutenção, estoque, RH, financeiro e operação conversando entre si.' },
    { icon: Users, title: 'Suporte Humanizado', desc: 'Time técnico especializado pronto para acompanhar sua equipe na prática.' },
    { icon: Zap, title: 'Evolução Contínua', desc: 'Novos recursos e melhorias entregues continuamente sem dor de cabeça.' },
    { icon: Award, title: 'Implantação Rápida', desc: 'Migração assistida e operação no ar em dias, não em meses.' },
  ];

  return (
    <>
      <Helmet>
        <title>Quem Somos - FluxBus Sistema de Gestão</title>
        <meta name="description" content="Conheça o FluxBus, o sistema completo de gestão para empresas de transporte de passageiros, fretamento, turismo e transporte de funcionários." />
        <meta name="keywords" content="fluxbus, sistema de gestão, transporte de passageiros, fretamento, gestão de frota, software para transporte" />
      </Helmet>

      <div className={`min-h-[100svh] public-shell relative overflow-x-hidden ${pageBg}`}>
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 h-[460px] ${
            isDark ? 'public-hero-glow-dark' : 'public-hero-glow-light'
          }`}
        />

        <Navbar />

        {/* Hero Header */}
        <section className={`relative pt-14 pb-16 sm:pt-20 sm:pb-20 px-4 border-b ${sectionBorder}`}>
          <div className="container mx-auto max-w-6xl relative z-10 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-red-500 mb-3">
              Sobre a Plataforma
            </p>
            <h1 className={`text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-[1.1] mb-5 ${headingText}`}>
              Sobre o FluxBus
            </h1>
            <p className={`text-base sm:text-lg leading-relaxed max-w-[60ch] mx-auto mb-12 ${bodyText}`}>
              Construído a partir da rotina real de empresas de fretamento, turismo e transporte corporativo para unir precisão operacional e simplicidade.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 max-w-4xl mx-auto text-left">
              {highlights.map((item) => (
                <div key={item.title} className={`p-6 rounded-2xl public-surface-card ${surfaceCard}`}>
                  <div className="w-11 h-11 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 flex items-center justify-center mb-4">
                    <item.icon className="h-5 w-5 shrink-0" />
                  </div>
                  <h3 className={`text-base font-bold mb-1.5 ${headingText}`}>{item.title}</h3>
                  <p className={`text-sm leading-relaxed ${subtleText}`}>{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Nossa História + KPIs */}
        <section className={`py-16 sm:py-24 px-4 border-b ${sectionBorder}`}>
          <div className="container mx-auto max-w-6xl">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
              <div className="lg:col-span-6">
                <h2 className={`text-3xl sm:text-4xl font-bold tracking-[-0.025em] leading-[1.15] mb-5 ${headingText}`}>
                  Nascido na prática do transporte de passageiros
                </h2>
                <p className={`text-base leading-relaxed max-w-[60ch] mb-4 ${bodyText}`}>
                  O FluxBus foi desenvolvido em conjunto com gestores de frota, encarregados de manutenção e equipes de tráfego para resolver os gargalos reais do setor: controle de KM, ordens de serviço, escalas, documentação e custos.
                </p>
                <p className={`text-base leading-relaxed max-w-[60ch] mb-6 ${bodyText}`}>
                  Unimos tecnologia web moderna com interface direta ao ponto, centralizando operacional, oficina, almoxarifado, RH e financeiro em um só ambiente.
                </p>
                <div className={`inline-flex items-center gap-2 text-sm font-medium ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span>Desenvolvido por especialistas em gestão de transporte</span>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className={`rounded-2xl p-6 sm:p-8 ${surfaceCard}`}>
                  <div className="grid grid-cols-2 gap-6">
                    {stats.map((s) => (
                      <div
                        key={s.label}
                        className={`p-4 rounded-xl border ${
                          isDark ? 'bg-slate-950/60 border-white/[0.06]' : 'bg-slate-50 border-slate-200/80'
                        }`}
                      >
                        <div className="text-3xl font-extrabold tracking-[-0.03em] tabular-nums-strict text-red-500 mb-1">
                          {s.value}
                        </div>
                        <div className={`text-xs sm:text-sm font-medium ${bodyText}`}>{s.label}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pilares */}
        <section className={`py-16 sm:py-24 px-4 border-b ${sectionBorder}`}>
          <div className="container mx-auto max-w-6xl">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-red-500 mb-2">
                Cultura & Direção
              </p>
              <h2 className={`text-3xl sm:text-4xl font-bold tracking-[-0.025em] mb-3 ${headingText}`}>
                Nossos Pilares
              </h2>
              <p className={`text-base ${bodyText}`}>
                Os princípios que guiam cada funcionalidade entregue no FluxBus.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {pillars.map((pillar) => (
                <div key={pillar.title} className={`p-7 rounded-2xl public-surface-card ${surfaceCard}`}>
                  <div className="w-12 h-12 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 flex items-center justify-center mb-5">
                    <pillar.icon className="h-5 w-5 shrink-0" />
                  </div>
                  <h3 className={`text-xl font-bold tracking-[-0.015em] mb-3 ${headingText}`}>
                    {pillar.title}
                  </h3>
                  <p className={`text-sm sm:text-[15px] leading-relaxed ${bodyText}`}>
                    {pillar.text}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Por que escolher */}
        <section className="py-16 sm:py-24 px-4">
          <div className="container mx-auto max-w-6xl">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <h2 className={`text-3xl sm:text-4xl font-bold tracking-[-0.025em] mb-3 ${headingText}`}>
                Por que escolher o FluxBus?
              </h2>
              <p className={`text-base ${bodyText}`}>
                Estrutura sólida para profissionalizar sua gestão desde o primeiro mês.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-12">
              {reasons.map((reason) => (
                <div key={reason.title} className={`p-6 rounded-2xl public-surface-card ${surfaceCard}`}>
                  <div className="w-11 h-11 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 flex items-center justify-center mb-4">
                    <reason.icon className="h-5 w-5 shrink-0" />
                  </div>
                  <h3 className={`text-base font-bold mb-1.5 ${headingText}`}>{reason.title}</h3>
                  <p className={`text-sm leading-relaxed ${subtleText}`}>{reason.desc}</p>
                </div>
              ))}
            </div>

            <div className="text-center">
              <Button
                size="lg"
                className="bg-red-600 hover:bg-red-500 text-white font-semibold px-7 h-12 rounded-xl shadow-[0_8px_24px_-6px_rgba(220,38,38,0.45)] public-pressable"
                onClick={() => setIsQuoteModalOpen(true)}
              >
                Solicitar Demonstração Grátis
                <ArrowRight className="ml-2 h-4 w-4 shrink-0" />
              </Button>
            </div>
          </div>
        </section>

        <PortalFooter />
      </div>

      <QuoteModal isOpen={isQuoteModalOpen} onClose={() => setIsQuoteModalOpen(false)} />
    </>
  );
};

export default QuemSomos;
