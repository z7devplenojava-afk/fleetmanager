import React, { useState, useEffect, useMemo } from 'react';
import { Helmet } from 'react-helmet-async';
import { ensureAllContentVisible } from '@/utils/ensureVisibility';
import Navbar from '@/components/Navbar';
import PortalFooter from '@/components/PortalFooter';
import { Button } from '@/components/ui/button';
import { CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import QuoteModal from '@/components/QuoteModal';
import SpecialistModal from '@/components/SpecialistModal';
import { useTheme } from '@/contexts/ThemeContext';
import { SpotlightCard } from '@/components/ui/reactbits';
import {
  Bus,
  Users,
  Clock,
  Award,
  ArrowRight,
  CheckCircle2,
  Building,
  Factory,
  Heart,
  Calendar,
  ShoppingBag,
  Zap,
  TrendingDown,
  BarChart3,
  Route,
  Shield,
  DollarSign,
  FileText
} from 'lucide-react';
import { useGSAP } from '@/hooks/use-gsap';

type CategoryFilter = 'Todos' | 'Operação' | 'Gestão' | 'Compliance';

const Servicos = () => {
  useGSAP();
  const { isDark } = useTheme();

  useEffect(() => {
    ensureAllContentVisible();
  }, []);

  const [isQuoteModalOpen, setIsQuoteModalOpen] = useState(false);
  const [isSpecialistModalOpen, setIsSpecialistModalOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('Todos');

  const services = useMemo(() => [
    {
      icon: Bus,
      title: 'Gestão de Frota',
      category: 'Operação' as const,
      description: 'Controle completo de veículos: documentação, multas, abastecimentos, pneus, baterias e manutenções preventivas e corretivas.',
      features: ['Cadastro detalhado de veículos', 'Controle de multas e CRLV', 'Ordens de Serviço e preventivas', 'Relatórios de consumo por KM'],
      badge: 'Essencial'
    },
    {
      icon: Users,
      title: 'Gestão de Motoristas',
      category: 'Operação' as const,
      description: 'Prontuário completo, controle de validade de CNH, controle de jornada, escala de trabalho e portal do motorista.',
      features: ['Prontuário e documentos', 'Alertas automáticos de CNH', 'Escalas e plantões', 'Avaliação e checklist digital'],
      badge: 'Core'
    },
    {
      icon: Route,
      title: 'Rotas e Viagens',
      category: 'Operação' as const,
      description: 'Planejamento de itinerários, controle de viagens, embarque de passageiros, checkpoints e rastreabilidade em tempo real.',
      features: ['Criação e gestão de rotas', 'Controle de passageiros', 'Check-in de embarque', 'Indicadores de pontualidade'],
      badge: 'Operação'
    },
    {
      icon: ShoppingBag,
      title: 'Gestão de Fretamento',
      category: 'Gestão' as const,
      description: 'Orçamentos, propostas comerciais, contratos digitais, medições operacionais e acompanhamento de fretamentos.',
      features: ['Orçamentos estruturados', 'Propostas comerciais', 'Contratos digitais', 'Acompanhamento de medições'],
      badge: 'Comercial'
    },
    {
      icon: Calendar,
      title: 'Escalas e Disponibilidade',
      category: 'Operação' as const,
      description: 'Criação de escalas de motoristas e veículos em calendário com detecção automática de conflitos e substituições ágeis.',
      features: ['Escalas por cliente/turno', 'Visualização em calendário', 'Alertas de conflitos', 'Substituições rápidas'],
      badge: 'Produtividade'
    },
    {
      icon: Shield,
      title: 'RH e Segurança do Trabalho',
      category: 'Compliance' as const,
      description: 'Holerites digitais, férias, ponto eletrônico, SST, EPIs, exames ASO, treinamentos e conformidade com NRs.',
      features: ['Holerites digitais', 'Gestão de férias e ponto', 'SST / NRs / ASO', 'Controle de EPIs'],
      badge: 'Compliance'
    },
    {
      icon: DollarSign,
      title: 'Financeiro e Custos',
      category: 'Gestão' as const,
      description: 'Receitas e despesas, contas a pagar e receber, conciliação bancária e apuração de custos por viagem e por veículo.',
      features: ['Contas a pagar e receber', 'Custos por veículo/OS', 'Conciliação bancária', 'Fluxo de caixa'],
      badge: 'Financeiro'
    },
    {
      icon: BarChart3,
      title: 'Relatórios e BI',
      category: 'Gestão' as const,
      description: 'Dashboards gerenciais em tempo real, indicadores operacionais (MTBF/MTTR/custo por KM) e exportação em PDF e Excel.',
      features: ['Dashboards interativos', 'KPIs operacionais', 'Relatórios automatizados', 'Exportação PDF/Excel'],
      badge: 'Decisão'
    },
    {
      icon: FileText,
      title: 'Documentos e Auditoria',
      category: 'Compliance' as const,
      description: 'Gestão digital de documentos da frota e da equipe, alertas de vencimento, checklists pré-viagem e trilha de auditoria.',
      features: ['Alertas de vencimento', 'Checklist pré-viagem', 'Armazenamento seguro em nuvem', 'Auditoria e LGPD'],
      badge: 'Segurança'
    }
  ], []);

  const filteredServices = useMemo(() => {
    if (selectedCategory === 'Todos') return services;
    return services.filter((s) => s.category === selectedCategory);
  }, [services, selectedCategory]);

  const segments = useMemo(() => [
    { icon: Bus, name: 'Fretamento', description: 'Viagens e contratos contínuos' },
    { icon: Calendar, name: 'Turismo', description: 'Excursões e turismo rodoviário' },
    { icon: Users, name: 'Corporativo', description: 'Transporte de colaboradores' },
    { icon: Factory, name: 'Indústrias', description: 'Turnos e operação pesada' },
    { icon: Building, name: 'Empresas', description: 'Frotas executivas e de apoio' },
    { icon: Heart, name: 'Eventos', description: 'Logística de translados' }
  ], []);

  const advantages = useMemo(() => [
    { icon: Clock, title: '100% Web & Mobile', desc: 'Acesse do escritório, garagem ou celular sem instalação.' },
    { icon: Users, title: 'Multi-empresa', desc: 'Gerencie filiais e empresas do grupo com isolamento total.' },
    { icon: Shield, title: 'Segurança LGPD', desc: 'Controle de permissões por perfil e trilha auditável.' },
    { icon: Award, title: 'Suporte Dedicado', desc: 'Equipe especialista em transporte acompanhando sua operação.' },
  ], []);

  const pageBg = isDark ? 'bg-[#080a0f] text-slate-100' : 'bg-[#f8fafc] text-slate-900';
  const sectionBorder = isDark ? 'border-white/[0.07]' : 'border-slate-200/80';
  const surfaceCard = isDark
    ? 'bg-slate-900/70 border border-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:border-white/[0.15]'
    : 'bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-slate-300';
  const headingText = isDark ? 'text-white' : 'text-slate-950';
  const bodyText = isDark ? 'text-slate-300' : 'text-slate-600';
  const subtleText = isDark ? 'text-slate-400' : 'text-slate-500';

  return (
    <>
      <Helmet>
        <title>Módulos - FluxBus Sistema de Gestão para Transporte</title>
        <meta name="description" content="Conheça todos os módulos do FluxBus: gestão de frota, motoristas, rotas, fretamento, escalas, RH/SST, financeiro e BI." />
        <meta name="keywords" content="gestão de frota, gestão de motoristas, fretamento, rotas, RH transporte, sistema de gestão, fluxbus" />
      </Helmet>

      <div className={`min-h-[100svh] public-shell relative overflow-x-hidden ${pageBg}`}>
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 h-[460px] ${
            isDark ? 'public-hero-glow-dark' : 'public-hero-glow-light'
          }`}
        />

        <Navbar />

        {/* Header Section */}
        <section className={`relative pt-14 pb-16 sm:pt-20 sm:pb-20 px-4 border-b ${sectionBorder}`}>
          <div className="container mx-auto max-w-6xl relative z-10 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-red-500 mb-3">
              Ecossistema Completo
            </p>
            <h1 className={`text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-[1.1] mb-5 ${headingText}`}>
              Módulos do FluxBus
            </h1>
            <p className={`text-base sm:text-lg leading-relaxed max-w-[60ch] mx-auto mb-12 ${bodyText}`}>
              Nove módulos integrados para conectar garagem, oficina, almoxarifado, tráfego, RH e financeiro em uma única plataforma.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 max-w-4xl mx-auto text-left">
              {[
                { icon: TrendingDown, title: 'Redução de Custos', desc: 'Menos desperdícios em peças, combustível e manutenção corretiva.' },
                { icon: Zap, title: 'Produtividade', desc: 'Automação de OS, escalas, alertas de documentos e relatórios.' },
                { icon: BarChart3, title: 'Decisão por Dados', desc: 'Indicadores confiáveis em tempo real por veículo e contrato.' },
              ].map((item) => (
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

        {/* Módulos com Filtro por Área */}
        <section className={`py-16 sm:py-24 px-4 border-b ${sectionBorder}`}>
          <div className="container mx-auto max-w-6xl">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
              <div>
                <h2 className={`text-3xl sm:text-4xl font-bold tracking-[-0.025em] mb-2 ${headingText}`}>
                  Todos os Módulos
                </h2>
                <p className={`text-base ${bodyText}`}>
                  Filtre por área operacional e veja os recursos incluídos.
                </p>
              </div>

              <div
                role="tablist"
                aria-label="Filtrar módulos por categoria"
                className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-xl border self-start md:self-auto ${
                  isDark ? 'bg-slate-900/90 border-white/[0.08]' : 'bg-white border-slate-200'
                }`}
              >
                {(['Todos', 'Operação', 'Gestão', 'Compliance'] as const).map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium public-pressable ${
                        active
                          ? 'bg-red-600 text-white shadow-xs'
                          : isDark
                            ? 'text-slate-300 hover:text-white hover:bg-white/[0.05]'
                            : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredServices.map((service) => (
                <SpotlightCard
                  key={service.title}
                  spotlightColor={isDark ? 'rgba(239, 68, 68, 0.11)' : 'rgba(239, 68, 68, 0.06)'}
                  className={`rounded-2xl flex flex-col h-full public-surface-card ${surfaceCard}`}
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between gap-3 mb-3">
                      <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 shrink-0">
                        <service.icon className="h-5 w-5" />
                      </div>
                      <span
                        className={`text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full border ${
                          isDark
                            ? 'bg-white/[0.04] border-white/[0.08] text-slate-300'
                            : 'bg-slate-100 border-slate-200 text-slate-600'
                        }`}
                      >
                        {service.badge}
                      </span>
                    </div>
                    <CardTitle className={`text-lg font-bold tracking-[-0.015em] ${headingText}`}>
                      {service.title}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4 flex-1 flex flex-col justify-between">
                    <p className={`text-sm leading-relaxed ${bodyText}`}>{service.description}</p>
                    <ul
                      className={`pt-4 border-t space-y-2 ${
                        isDark ? 'border-white/[0.07]' : 'border-slate-200/80'
                      }`}
                    >
                      {service.features.map((feature) => (
                        <li key={feature} className={`flex items-center gap-2 text-xs sm:text-sm ${subtleText}`}>
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </SpotlightCard>
              ))}
            </div>
          </div>
        </section>

        {/* Segmentos */}
        <section className={`py-16 sm:py-20 px-4 border-b ${sectionBorder}`}>
          <div className="container mx-auto max-w-6xl">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <h2 className={`text-2xl sm:text-3xl font-bold tracking-[-0.02em] mb-3 ${headingText}`}>
                Segmentos Atendidos
              </h2>
              <p className={`text-sm sm:text-base ${bodyText}`}>
                Projetado para operações de fretamento, turismo e mobilidade corporativa.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
              {segments.map((segment) => (
                <div
                  key={segment.name}
                  className={`p-5 rounded-2xl text-center flex flex-col items-center public-surface-card ${surfaceCard}`}
                >
                  <div
                    className={`p-3 rounded-xl border mb-3 shrink-0 ${
                      isDark
                        ? 'bg-white/[0.04] border-white/[0.08] text-red-400'
                        : 'bg-red-50 border-red-100 text-red-600'
                    }`}
                  >
                    <segment.icon className="h-5 w-5" />
                  </div>
                  <h3 className={`text-sm font-semibold mb-1 ${headingText}`}>{segment.name}</h3>
                  <p className={`text-xs leading-snug ${subtleText}`}>{segment.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Vantagens + CTA */}
        <section className="py-16 sm:py-24 px-4">
          <div className="container mx-auto max-w-6xl">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-14">
              {advantages.map((adv) => (
                <div key={adv.title} className={`p-6 rounded-2xl public-surface-card ${surfaceCard}`}>
                  <div className="w-11 h-11 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 flex items-center justify-center mb-4">
                    <adv.icon className="h-5 w-5 shrink-0" />
                  </div>
                  <h3 className={`text-base font-bold mb-1.5 ${headingText}`}>{adv.title}</h3>
                  <p className={`text-sm leading-relaxed ${subtleText}`}>{adv.desc}</p>
                </div>
              ))}
            </div>

            <div
              className={`rounded-3xl p-8 sm:p-12 text-center border ${
                isDark
                  ? 'bg-slate-900/80 border-white/[0.09]'
                  : 'bg-white border-slate-200 shadow-sm'
              }`}
            >
              <h2 className={`text-2xl sm:text-3xl font-extrabold tracking-[-0.02em] mb-3 ${headingText}`}>
                Pronto para modernizar sua gestão?
              </h2>
              <p className={`text-base max-w-[54ch] mx-auto mb-7 ${bodyText}`}>
                Solicite uma apresentação guiada dos módulos que fazem sentido para a sua operação.
              </p>
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <Button
                  size="lg"
                  className="bg-red-600 hover:bg-red-500 text-white font-semibold h-12 px-7 rounded-xl public-pressable"
                  onClick={() => setIsQuoteModalOpen(true)}
                >
                  Solicitar Demonstração
                  <ArrowRight className="ml-2 h-4 w-4 shrink-0" />
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className={`h-12 px-7 rounded-xl font-semibold public-pressable ${
                    isDark
                      ? 'border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.08] text-slate-100'
                      : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-900'
                  }`}
                  onClick={() => setIsSpecialistModalOpen(true)}
                >
                  Falar com Especialista
                </Button>
              </div>
            </div>
          </div>
        </section>

        <PortalFooter />
      </div>

      <QuoteModal isOpen={isQuoteModalOpen} onClose={() => setIsQuoteModalOpen(false)} />
      <SpecialistModal isOpen={isSpecialistModalOpen} onClose={() => setIsSpecialistModalOpen(false)} />
    </>
  );
};

export default Servicos;
