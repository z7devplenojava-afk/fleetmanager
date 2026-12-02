import React, { useState, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '@/components/Navbar';
import PortalFooter from '@/components/PortalFooter';
import SEO from '@/components/SEO';
import { Button } from '@/components/ui/button';
import { CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Bus,
  Users,
  Phone,
  ArrowRight,
  CheckCircle2,
  Building,
  ShoppingBag,
  Factory,
  Route,
  Luggage,
  Calendar,
  Shield,
  ShieldCheck,
  Check,
  X,
  PlayCircle,
  Wrench,
  Activity,
  Fuel
} from 'lucide-react';
import { useGSAP } from '@/hooks/use-gsap';
import { ensureAllContentVisible } from '@/utils/ensureVisibility';

import QuoteModal from '@/components/QuoteModal';
import WhatsAppChatbot from '@/components/WhatsAppChatbot';
import ContactModal from '@/components/ContactModal';
import SpecialistModal from '@/components/SpecialistModal';
import { useTheme } from '@/contexts/ThemeContext';
import { SpotlightCard, DotPattern } from '@/components/ui/reactbits';

type PreviewTab = 'operacional' | 'frota' | 'escalas';

const PortalHome = () => {
  useGSAP();
  const { isDark } = useTheme();

  useEffect(() => {
    ensureAllContentVisible();
  }, []);

  const [isQuoteModalOpen, setIsQuoteModalOpen] = useState(false);
  const [isContactModalOpen, setIsContactModalOpen] = useState(false);
  const [isSpecialistModalOpen, setIsSpecialistModalOpen] = useState(false);
  const [activePreviewTab, setActivePreviewTab] = useState<PreviewTab>('operacional');

  const previewData = useMemo(() => ({
    operacional: {
      url: 'fluxbus.app/painel-operacional',
      status: 'Operação em Tempo Real',
      kpis: [
        { label: 'Frota Ativa', value: '42', unit: 'veículos', meta: '100% monitorados', tone: 'emerald' as const },
        { label: 'Viagens do Dia', value: '128', unit: 'rotas', meta: '98,5% pontualidade', tone: 'cyan' as const },
        { label: 'Motoristas Escalados', value: '56', unit: 'ativos', meta: 'Zero conflitos', tone: 'slate' as const },
        { label: 'Economia Estimada', value: 'R$ 18.400', unit: '/mês', meta: 'Otimização de rotas', tone: 'emerald' as const },
      ],
      bars: [
        { label: 'Fretamento Contínuo', pct: 94, detail: '34/36 rotas no horário' },
        { label: 'Disponibilidade da Frota', pct: 96, detail: '42 ativos · 2 em preventiva' },
        { label: 'Conformidade Documental', pct: 100, detail: 'CNHs e CRLVs em dia' },
      ],
    },
    frota: {
      url: 'fluxbus.app/frota-manutencao',
      status: 'Controle Preventivo Ativo',
      kpis: [
        { label: 'OS Concluídas (Mês)', value: '64', unit: 'ordens', meta: 'MTTR médio 3h 20m', tone: 'emerald' as const },
        { label: 'Consumo Médio Frota', value: '3,42', unit: 'km/L', meta: '+11% vs trimestre ant.', tone: 'cyan' as const },
        { label: 'Preventivas no Prazo', value: '97,8%', unit: '', meta: 'Alertas por KM e data', tone: 'emerald' as const },
        { label: 'Itens em Estoque', value: '1.280', unit: 'peças', meta: 'Baixa integrada à OS', tone: 'slate' as const },
      ],
      bars: [
        { label: 'Plano de Manutenção Preventiva', pct: 98, detail: 'Trocas de óleo e filtros em dia' },
        { label: 'Controle de Pneus & Baterias', pct: 91, detail: 'Rastreio por série e sulco' },
        { label: 'Abastecimento Interno/Externo', pct: 95, detail: 'Auditoria automática por KM' },
      ],
    },
    escalas: {
      url: 'fluxbus.app/escalas-motoristas',
      status: 'Validação de Jornada OK',
      kpis: [
        { label: 'Turnos Alocados', value: '184', unit: 'semanais', meta: 'Interjornada validada', tone: 'emerald' as const },
        { label: 'Checklists Pré-Viagem', value: '126/128', unit: '', meta: '98,4% digitais via app', tone: 'cyan' as const },
        { label: 'CNHs Monitoradas', value: '89', unit: 'condutores', meta: 'Alertas 60/30/15 dias', tone: 'slate' as const },
        { label: 'Holerites & Ponto', value: '100%', unit: 'digital', meta: 'Conformidade LGPD', tone: 'emerald' as const },
      ],
      bars: [
        { label: 'Cobertura de Escalas', pct: 100, detail: 'Sem sobreposição de horários' },
        { label: 'Adesão ao Portal do Motorista', pct: 93, detail: 'Envio direto pelo celular' },
        { label: 'Documentação & Treinamentos NR', pct: 97, detail: 'Alertas automáticos ao RH' },
      ],
    },
  }), []);

  const currentPreview = previewData[activePreviewTab];

  const services = useMemo(() => [
    {
      icon: Bus,
      tag: 'Frota',
      title: 'Gestão de Frota',
      description: 'Controle completo de veículos: documentação, multas, abastecimentos, pneus, baterias e manutenções preventivas e corretivas.',
      features: ['Cadastro completo de veículos', 'Controle de multas e CRLV', 'Ordens de Serviço integradas', 'Relatórios de consumo por KM']
    },
    {
      icon: Users,
      tag: 'Equipe',
      title: 'Gestão de Motoristas',
      description: 'Cadastro, documentação, escala de trabalho, validade de CNH, controle de jornada e checklists digitais pré-viagem.',
      features: ['Prontuário digital completo', 'Alertas de vencimento de CNH', 'Escalas sem sobreposição', 'Portal dedicado ao condutor']
    },
    {
      icon: Route,
      tag: 'Operação',
      title: 'Rotas e Viagens',
      description: 'Planejamento de linhas e itinerários, gestão de viagens, controle de passageiros embarcados e monitoramento contínuo.',
      features: ['Itinerários e pontos de parada', 'Controle de passageiros', 'Acompanhamento de pontualidade', 'Indicadores por cliente/obra']
    },
    {
      icon: ShoppingBag,
      tag: 'Comercial',
      title: 'Fretamento & Contratos',
      description: 'Propostas comerciais, orçamentos rápidos, contratos digitais, medições e acompanhamento financeiro por contrato.',
      features: ['Orçamentos estruturados', 'Contratos e aditivos digitais', 'Medição operacional integrada', 'Faturamento e centro de custos']
    },
    {
      icon: Calendar,
      tag: 'Produtividade',
      title: 'Escalas e Disponibilidade',
      description: 'Alocação inteligente de motoristas e veículos em calendário com detecção automática de conflitos e substituições ágeis.',
      features: ['Visualização por turno/linha', 'Detecção automática de conflitos', 'Substituições em segundos', 'Histórico auditável de trocas']
    },
    {
      icon: Shield,
      tag: 'Compliance',
      title: 'RH, DP e Segurança (SST)',
      description: 'Holerites digitais, gestão de férias, ponto eletrônico, controle de EPIs, exames ASO e conformidade com NRs e LGPD.',
      features: ['Holerites e recibos digitais', 'Controle de férias e ponto', 'SST, ASO e treinamentos', 'Gestão de EPIs e almoxarifado']
    }
  ], []);

  const sectors = useMemo(() => [
    { icon: Bus, name: 'Fretamento Contínuo' },
    { icon: Luggage, name: 'Turismo & Viagens' },
    { icon: Users, name: 'Transporte Corporativo' },
    { icon: Factory, name: 'Indústrias & Mineração' },
    { icon: Building, name: 'Empresas & Órgãos' },
    { icon: Calendar, name: 'Eventos & Translados' }
  ], []);

  const impactStats = useMemo(() => [
    { value: '30%', label: 'Redução de Custos', desc: 'Menos gastos com manutenção corretiva e combustível' },
    { value: '50 mil+', label: 'Viagens Gerenciadas', desc: 'Rotas acompanhadas com rastreabilidade e pontualidade' },
    { value: '100%', label: 'Nuvem & Mobile', desc: 'Acesse do computador ou celular sem instalar nada' },
    { value: '< 15 min', label: 'Suporte Especializado', desc: 'Atendimento humano que entende operação de transporte' }
  ], []);

  const differentials = useMemo(() => [
    'Sistema 100% em nuvem com acesso seguro via navegador e celular',
    'Frota, oficina, almoxarifado, RH, financeiro e comercial totalmente integrados',
    'Atualizações contínuas de funcionalidades sem custos extras de servidor',
    'Implantação guiada com importação de dados e treinamento da equipe'
  ], []);

  const pageBg = isDark ? 'bg-[#080a0f] text-slate-100' : 'bg-[#f8fafc] text-slate-900';
  const sectionBorder = isDark ? 'border-white/[0.07]' : 'border-slate-200/80';
  const surfaceCard = isDark
    ? 'bg-slate-900/70 border border-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:border-white/[0.15]'
    : 'bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-slate-300 hover:shadow-[0_10px_28px_-12px_rgba(15,23,42,0.12)]';
  const subtleText = isDark ? 'text-slate-400' : 'text-slate-600';
  const bodyText = isDark ? 'text-slate-300' : 'text-slate-600';
  const headingText = isDark ? 'text-white' : 'text-slate-950';

  return (
    <>
      <SEO
        title="FluxBus - Sistema de Gestão para Transporte de Passageiros e Frota"
        description="O FluxBus é a plataforma completa de gestão para empresas de transporte de passageiros, fretamento, turismo e transporte corporativo. Controle de frota, rotas, motoristas e RH."
        keywords="sistema de gestão de transporte, gestão de frota, fretamento, software de transporte, gestão de motoristas, rotas, escalas, turismo, transporte de funcionários"
        type="website"
        url="https://fluxbus.com.br"
      />

      <div className={`min-h-[100svh] public-shell relative overflow-x-hidden selection:bg-red-500/30 ${pageBg}`}>
        {/* Eased multi-stop ambient hero light */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 h-[620px] ${
            isDark ? 'public-hero-glow-dark' : 'public-hero-glow-light'
          }`}
        />

        <Navbar />

        {/* Hero Section */}
        <section
          id="inicio"
          className={`relative pt-12 pb-20 sm:pt-16 sm:pb-24 px-4 overflow-hidden border-b ${sectionBorder}`}
        >
          <DotPattern
            width={26}
            height={26}
            cx={1}
            cy={1}
            cr={1}
            className={`${
              isDark ? 'text-slate-600/20' : 'text-slate-400/25'
            } [mask-image:radial-gradient(ellipse_at_center,black_25%,transparent_72%)]`}
          />

          <div className="container mx-auto max-w-6xl relative z-10">
            <div className="max-w-3xl mx-auto text-center">
              {/* Static informational eyebrow pill (no hover lift) */}
              <div
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium mb-7 border ${
                  isDark
                    ? 'bg-white/[0.04] border-white/[0.1] text-slate-200'
                    : 'bg-white border-slate-200 text-slate-700 shadow-xs'
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
                <span>Plataforma completa para gestão de transporte & frota</span>
              </div>

              {/* Optical-tracked Display Headline */}
              <h1
                className={`text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-[-0.03em] leading-[1.08] mb-6 ${headingText}`}
              >
                Gestão inteligente para sua{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-red-500 via-red-500 to-amber-500">
                  empresa de transporte
                </span>
              </h1>

              {/* Reading-measure capped subtitle (~60ch) */}
              <p className={`text-base sm:text-lg leading-relaxed max-w-[58ch] mx-auto mb-9 ${bodyText}`}>
                Centralize frota, manutenção preventiva, motoristas, escalas, fretamento e RH em uma única plataforma desenhada para a rotina real de garagem e operação.
              </p>

              {/* Primary & Secondary CTAs */}
              <div className="flex flex-col sm:flex-row gap-3 justify-center items-center mb-10">
                <Button
                  size="lg"
                  className="w-full sm:w-auto h-12 px-7 rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold text-base shadow-[0_8px_24px_-6px_rgba(220,38,38,0.5),inset_0_1px_0_rgba(255,255,255,0.2)] public-pressable"
                  onClick={() => setIsQuoteModalOpen(true)}
                >
                  <PlayCircle className="mr-2 h-4 w-4 shrink-0" />
                  Solicitar Demonstração Grátis
                  <ArrowRight className="ml-2 h-4 w-4 shrink-0" />
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className={`w-full sm:w-auto h-12 px-7 rounded-xl font-semibold text-base public-pressable ${
                    isDark
                      ? 'border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.08] text-slate-100'
                      : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-900'
                  }`}
                  onClick={() => setIsSpecialistModalOpen(true)}
                >
                  <Phone className="mr-2 h-4 w-4 text-red-500 shrink-0" />
                  Falar com Consultor
                </Button>
              </div>

              {/* Trust Strip */}
              <div className={`flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5 text-xs sm:text-sm ${subtleText}`}>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                  100% em nuvem, sem instalação
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                  Conformidade com NRs e LGPD
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                  Implantação assistida
                </span>
              </div>
            </div>

            {/* Interactive Live Product Preview */}
            <div className="mt-14 max-w-5xl mx-auto">
              <div
                className={`rounded-2xl p-1.5 border ${
                  isDark
                    ? 'bg-gradient-to-b from-white/[0.08] via-white/[0.03] to-transparent border-white/[0.09] shadow-[0_24px_70px_-20px_rgba(0,0,0,0.85)]'
                    : 'bg-white/80 border-slate-200/90 shadow-[0_24px_60px_-20px_rgba(15,23,42,0.16)]'
                }`}
              >
                <div
                  className={`rounded-xl p-4 sm:p-6 border ${
                    isDark
                      ? 'bg-[#0c1018] border-white/[0.06]'
                      : 'bg-slate-50/70 border-slate-200/80'
                  }`}
                >
                  {/* Window Top Bar + Interactive View Switcher */}
                  <div
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-5 border-b ${
                      isDark ? 'border-white/[0.07]' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="h-2.5 w-2.5 rounded-full bg-red-500/80 shrink-0" />
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80 shrink-0" />
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/80 shrink-0" />
                      <span
                        className={`text-xs font-mono ml-2 truncate ${
                          isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        {currentPreview.url}
                      </span>
                    </div>

                    {/* Interactive Preview Tabs */}
                    <div
                      role="tablist"
                      aria-label="Prévia dos painéis do FluxBus"
                      className={`inline-flex items-center p-1 rounded-lg border self-start sm:self-auto ${
                        isDark
                          ? 'bg-slate-950/80 border-white/[0.08]'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      {(
                        [
                          { id: 'operacional', label: 'Operacional', icon: Activity },
                          { id: 'frota', label: 'Frota & OS', icon: Wrench },
                          { id: 'escalas', label: 'Escalas & RH', icon: Fuel },
                        ] as const
                      ).map((tab) => {
                        const selected = activePreviewTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            onClick={() => setActivePreviewTab(tab.id)}
                            className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 public-pressable ${
                              selected
                                ? isDark
                                  ? 'bg-white/[0.12] text-white shadow-xs'
                                  : 'bg-slate-900 text-white shadow-xs'
                                : isDark
                                  ? 'text-slate-400 hover:text-slate-200'
                                  : 'text-slate-600 hover:text-slate-950'
                            }`}
                          >
                            <tab.icon className="h-3.5 w-3.5 shrink-0" />
                            <span>{tab.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* KPI Row with tabular-nums */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 text-left">
                    {currentPreview.kpis.map((kpi) => (
                      <div
                        key={kpi.label}
                        className={`p-3.5 sm:p-4 rounded-xl border transition-colors duration-150 ${
                          isDark
                            ? 'bg-slate-950/70 border-white/[0.07]'
                            : 'bg-white border-slate-200/90'
                        }`}
                      >
                        <p className={`text-xs font-medium ${subtleText}`}>{kpi.label}</p>
                        <p className={`text-xl sm:text-2xl font-bold tracking-[-0.02em] mt-1 tabular-nums-strict ${headingText}`}>
                          {kpi.value}
                          {kpi.unit && (
                            <span className={`text-xs sm:text-sm font-medium ml-1 ${subtleText}`}>
                              {kpi.unit}
                            </span>
                          )}
                        </p>
                        <span
                          className={`text-[11px] font-medium mt-1 inline-block ${
                            kpi.tone === 'emerald'
                              ? isDark ? 'text-emerald-400' : 'text-emerald-600'
                              : kpi.tone === 'cyan'
                                ? isDark ? 'text-sky-400' : 'text-sky-600'
                                : subtleText
                          }`}
                        >
                          {kpi.meta}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Operational Health Progress Strip */}
                  <div
                    className={`mt-4 pt-4 border-t grid grid-cols-1 md:grid-cols-3 gap-4 text-left ${
                      isDark ? 'border-white/[0.06]' : 'border-slate-200/80'
                    }`}
                  >
                    {currentPreview.bars.map((bar) => (
                      <div key={bar.label} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <span className={`font-medium truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                            {bar.label}
                          </span>
                          <span className={`font-semibold tabular-nums-strict ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
                            {bar.pct}%
                          </span>
                        </div>
                        <div className={`h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}>
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-red-500 to-emerald-500 transition-[width] duration-300"
                            style={{ width: `${bar.pct}%`, transitionTimingFunction: 'var(--ease-out)' }}
                          />
                        </div>
                        <p className={`text-[11px] ${subtleText}`}>{bar.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Impact Metrics Strip */}
        <section className={`py-12 px-4 border-b ${sectionBorder} ${isDark ? 'bg-white/[0.015]' : 'bg-white'}`}>
          <div className="container mx-auto max-w-6xl">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              {impactStats.map((stat) => (
                <div
                  key={stat.label}
                  className={`p-5 rounded-2xl public-surface-card ${surfaceCard}`}
                >
                  <div className="text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] tabular-nums-strict text-red-500 mb-1.5">
                    {stat.value}
                  </div>
                  <div className={`text-sm font-semibold mb-1 ${headingText}`}>{stat.label}</div>
                  <p className={`text-xs leading-relaxed ${subtleText}`}>{stat.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* About & Differentials Section */}
        <section id="quem-somos" className={`py-20 sm:py-24 px-4 border-b ${sectionBorder}`}>
          <div className="container mx-auto max-w-6xl">
            <div className="grid lg:grid-cols-12 gap-10 lg:gap-14 items-center">
              <div className="lg:col-span-6">
                <p className="text-xs font-semibold uppercase tracking-[0.1em] text-red-500 mb-3">
                  Conheça o FluxBus
                </p>
                <h2 className={`text-3xl sm:text-4xl font-bold tracking-[-0.025em] leading-[1.15] mb-5 ${headingText}`}>
                  Feito para a rotina real de garagem, oficina e operação
                </h2>
                <p className={`text-base leading-relaxed max-w-[60ch] mb-4 ${bodyText}`}>
                  Chega de planilhas desconectadas ou sistemas genéricos que ignoram as particularidades de fretamento, manutenção preventiva por KM, escalas de motoristas e obrigações de RH/SST.
                </p>
                <p className={`text-base leading-relaxed max-w-[60ch] mb-7 ${bodyText}`}>
                  O FluxBus conecta oficina, almoxarifado, tráfego, financeiro e diretoria em uma única fonte de verdade com indicadores instantâneos.
                </p>

                <div className="flex flex-wrap gap-3">
                  <Button
                    className="bg-red-600 hover:bg-red-500 text-white font-semibold px-5 h-10 rounded-lg public-pressable"
                    onClick={() => setIsQuoteModalOpen(true)}
                  >
                    Agendar Apresentação
                    <ArrowRight className="ml-2 h-4 w-4 shrink-0" />
                  </Button>
                  <Link
                    to="/quem-somos"
                    className={`inline-flex items-center gap-1.5 px-5 h-10 rounded-lg text-sm font-semibold border public-pressable ${
                      isDark
                        ? 'border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.08] text-slate-200'
                        : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    Sobre a plataforma
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className={`p-6 sm:p-8 rounded-2xl ${surfaceCard}`}>
                  <div className="flex items-center gap-3 mb-6">
                    <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 shrink-0">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className={`text-lg font-bold tracking-[-0.015em] ${headingText}`}>
                        Diferenciais Competitivos
                      </h3>
                      <p className={`text-xs ${subtleText}`}>Arquitetura moderna e suporte próximo</p>
                    </div>
                  </div>

                  <ul className="space-y-4">
                    {differentials.map((differential) => (
                      <li key={differential} className="flex items-start gap-3">
                        <span
                          className={`mt-0.5 p-1 rounded-full shrink-0 border ${
                            isDark
                              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400'
                              : 'bg-emerald-50 border-emerald-200 text-emerald-600'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </span>
                        <span className={`text-sm sm:text-[15px] leading-relaxed ${bodyText}`}>
                          {differential}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Modules Bento Section */}
        <section id="servicos" className={`py-20 sm:py-24 px-4 border-b ${sectionBorder}`}>
          <div className="container mx-auto max-w-6xl">
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-red-500 mb-3">
                Módulos Integrados
              </p>
              <h2 className={`text-3xl sm:text-4xl font-bold tracking-[-0.025em] leading-[1.15] mb-4 ${headingText}`}>
                Tudo o que sua operação precisa em um só lugar
              </h2>
              <p className={`text-base leading-relaxed max-w-[58ch] ${bodyText}`}>
                Ative os módulos ideais para o porte da sua frota e elimine retrabalho entre setores.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {services.map((service) => (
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
                        {service.tag}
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

            <div className="mt-10 flex flex-wrap items-center justify-between gap-4 pt-2">
              <p className={`text-sm ${subtleText}`}>
                Quer explorar todos os 9 módulos em detalhes?
              </p>
              <div className="flex flex-wrap gap-3">
                <Link
                  to="/servicos-publico"
                  className={`inline-flex items-center gap-1.5 px-5 h-10 rounded-lg text-sm font-semibold border public-pressable ${
                    isDark
                      ? 'border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.08] text-slate-100'
                      : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-900'
                  }`}
                >
                  Ver todos os módulos
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </Link>
                <Button
                  className="bg-red-600 hover:bg-red-500 text-white font-semibold px-5 h-10 rounded-lg public-pressable"
                  onClick={() => setIsQuoteModalOpen(true)}
                >
                  Solicitar Demonstração
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* Sectors Section */}
        <section className={`py-16 sm:py-20 px-4 border-b ${sectionBorder}`}>
          <div className="container mx-auto max-w-6xl">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <h2 className={`text-2xl sm:text-3xl font-bold tracking-[-0.02em] mb-3 ${headingText}`}>
                Segmentos Atendidos
              </h2>
              <p className={`text-sm sm:text-base ${bodyText}`}>
                Adaptável para diferentes modelos de transporte terrestre de passageiros e frotas corporativas.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5 sm:gap-4">
              {sectors.map((sector) => (
                <div
                  key={sector.name}
                  className={`p-5 rounded-2xl text-center flex flex-col items-center justify-center public-surface-card ${surfaceCard}`}
                >
                  <div
                    className={`p-3 rounded-xl border mb-3 shrink-0 ${
                      isDark
                        ? 'bg-white/[0.04] border-white/[0.08] text-red-400'
                        : 'bg-red-50 border-red-100 text-red-600'
                    }`}
                  >
                    <sector.icon className="h-5 w-5" />
                  </div>
                  <h3 className={`text-xs sm:text-sm font-semibold leading-snug ${headingText}`}>
                    {sector.name}
                  </h3>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Before vs After Comparison */}
        <section className={`py-20 sm:py-24 px-4 border-b ${sectionBorder}`}>
          <div className="container mx-auto max-w-5xl">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-red-500 mb-3">
                Comparativo Prático
              </p>
              <h2 className={`text-3xl sm:text-4xl font-bold tracking-[-0.025em] ${headingText}`}>
                Antes e depois do FluxBus na sua operação
              </h2>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              {/* Antes */}
              <div
                className={`p-6 sm:p-8 rounded-2xl border ${
                  isDark
                    ? 'bg-slate-950/80 border-white/[0.07]'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div className={`flex items-center gap-3 pb-4 mb-5 border-b ${isDark ? 'border-white/[0.07]' : 'border-slate-200'}`}>
                  <div className="p-2 rounded-lg bg-red-500/10 border border-red-500/20 text-red-500 shrink-0">
                    <X className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className={`text-lg font-bold ${headingText}`}>Operação Manual</h3>
                    <p className={`text-xs ${subtleText}`}>Planilhas soltas e retrabalho</p>
                  </div>
                </div>
                <ul className={`space-y-3.5 text-sm ${bodyText}`}>
                  {[
                    'Informações fragmentadas em planilhas, papéis e grupos de mensagem',
                    'Risco de multas, CNHs vencidas e revisões atrasadas sem alerta prévio',
                    'Conflitos frequentes nas escalas de veículos e motoristas',
                    'Dias perdidos para consolidar custos, abastecimentos e faturamento',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <X className="h-4 w-4 text-red-500 mt-0.5 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Depois */}
              <div
                className={`p-6 sm:p-8 rounded-2xl border ${
                  isDark
                    ? 'bg-gradient-to-b from-emerald-950/25 to-slate-900/90 border-emerald-500/30 shadow-[inset_0_1px_0_rgba(16,185,129,0.2)]'
                    : 'bg-emerald-50/40 border-emerald-200 shadow-sm'
                }`}
              >
                <div className={`flex items-center gap-3 pb-4 mb-5 border-b ${isDark ? 'border-emerald-500/20' : 'border-emerald-200/80'}`}>
                  <div className="p-2 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 shrink-0">
                    <Check className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className={`text-lg font-bold ${headingText}`}>Com o FluxBus Integrado</h3>
                    <p className={`text-xs ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>Controle total em tempo real</p>
                  </div>
                </div>
                <ul className={`space-y-3.5 text-sm ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                  {[
                    'Dados centralizados e acessíveis do computador ou celular em segundos',
                    'Alertas automáticos de CNH, CRLV, seguros e preventivas por KM',
                    'Validação automática de escalas sem sobreposição de jornadas',
                    'Relatórios gerenciais, OS, estoque e financeiro prontos em 1 clique',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <Check className="h-4 w-4 text-emerald-500 mt-0.5 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Final Contained CTA Card */}
        <section className="py-20 px-4">
          <div className="container mx-auto max-w-5xl">
            <div
              className={`relative overflow-hidden rounded-3xl p-8 sm:p-14 text-center border ${
                isDark
                  ? 'bg-slate-900/80 border-white/[0.1] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.08)]'
                  : 'bg-white border-slate-200 shadow-[0_20px_50px_-20px_rgba(15,23,42,0.12)]'
              }`}
            >
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 ${
                  isDark ? 'public-hero-glow-dark' : 'public-hero-glow-light'
                }`}
              />
              <div className="relative z-10 max-w-2xl mx-auto">
                <h2 className={`text-3xl sm:text-4xl font-extrabold tracking-[-0.025em] leading-[1.12] mb-4 ${headingText}`}>
                  Pronto para elevar o padrão da sua operação?
                </h2>
                <p className={`text-base leading-relaxed max-w-[54ch] mx-auto mb-8 ${bodyText}`}>
                  Agende uma demonstração gratuita e veja o FluxBus configurado para a realidade da sua frota.
                </p>
                <div className="flex flex-col sm:flex-row gap-3 justify-center items-center">
                  <Button
                    size="lg"
                    className="w-full sm:w-auto h-12 px-7 rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold text-base shadow-[0_8px_24px_-6px_rgba(220,38,38,0.5)] public-pressable"
                    onClick={() => setIsQuoteModalOpen(true)}
                  >
                    Solicitar Demonstração Grátis
                    <ArrowRight className="ml-2 h-4 w-4 shrink-0" />
                  </Button>
                  <Button
                    size="lg"
                    variant="outline"
                    className={`w-full sm:w-auto h-12 px-7 rounded-xl font-semibold text-base public-pressable ${
                      isDark
                        ? 'border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.08] text-slate-100'
                        : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-900'
                    }`}
                    onClick={() => setIsSpecialistModalOpen(true)}
                  >
                    Conversar com Especialista
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>

        <PortalFooter hasMobileBar />

        {/* Sticky Mobile Conversion Bar with Safe Area */}
        <div
          className={`fixed bottom-0 left-0 right-0 z-40 public-glass-nav border-t px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] md:hidden flex items-center justify-between gap-3 ${
            isDark
              ? 'bg-[#080a0f]/92 border-white/[0.09] shadow-[0_-8px_24px_rgba(0,0,0,0.45)]'
              : 'bg-white/92 border-slate-200 shadow-[0_-6px_20px_rgba(15,23,42,0.08)]'
          }`}
        >
          <div className="min-w-0">
            <span className={`text-xs font-bold block truncate ${headingText}`}>FluxBus SaaS</span>
            <span className={`text-[11px] block truncate ${subtleText}`}>Demonstração gratuita</span>
          </div>
          <Button
            size="sm"
            className="bg-red-600 hover:bg-red-500 text-white font-semibold text-xs px-4 h-9 rounded-lg shadow-sm shrink-0 public-pressable"
            onClick={() => setIsQuoteModalOpen(true)}
          >
            Solicitar Demo
            <ArrowRight className="ml-1.5 h-3.5 w-3.5 shrink-0" />
          </Button>
        </div>
      </div>

      <QuoteModal isOpen={isQuoteModalOpen} onClose={() => setIsQuoteModalOpen(false)} />
      <ContactModal isOpen={isContactModalOpen} onClose={() => setIsContactModalOpen(false)} />
      <SpecialistModal isOpen={isSpecialistModalOpen} onClose={() => setIsSpecialistModalOpen(false)} />
      <WhatsAppChatbot />
    </>
  );
};

export default PortalHome;
