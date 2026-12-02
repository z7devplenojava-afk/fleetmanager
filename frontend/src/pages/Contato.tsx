import React, { useState, useEffect } from 'react';
import { Helmet } from 'react-helmet-async';
import { useGSAP } from '@/hooks/use-gsap';
import { ensureAllContentVisible } from '@/utils/ensureVisibility';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useTheme } from '@/contexts/ThemeContext';
import {
  Phone,
  Mail,
  MapPin,
  Clock,
  Building,
  MessageCircle,
  Send,
  Loader2,
  Facebook,
  Instagram
} from 'lucide-react';
import Navbar from '@/components/Navbar';
import PortalFooter from '@/components/PortalFooter';
import ContactModal from '@/components/ContactModal';
import SpecialistModal from '@/components/SpecialistModal';

const Contato = () => {
  useGSAP();
  const { toast } = useToast();
  const { isDark } = useTheme();

  useEffect(() => {
    ensureAllContentVisible();
  }, []);

  const [isContactModalOpen, setIsContactModalOpen] = useState(false);
  const [isSpecialistModalOpen, setIsSpecialistModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    subject: '',
    message: ''
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      await new Promise((resolve) => setTimeout(resolve, 1200));

      toast({
        title: 'Mensagem enviada com sucesso!',
        description: 'Nossa equipe entrará em contato em breve. Obrigado pelo interesse!',
      });

      setFormData({
        name: '',
        email: '',
        phone: '',
        subject: '',
        message: ''
      });
    } catch {
      toast({
        title: 'Erro ao enviar mensagem',
        description: 'Ocorreu um erro ao enviar sua mensagem. Tente novamente.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value
    }));
  };

  const pageBg = isDark ? 'bg-[#080a0f] text-slate-100' : 'bg-[#f8fafc] text-slate-900';
  const sectionBorder = isDark ? 'border-white/[0.07]' : 'border-slate-200/80';
  const surfaceCard = isDark
    ? 'bg-slate-900/70 border border-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]'
    : 'bg-white border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)]';
  const inputClass = isDark
    ? 'mt-1.5 h-11 bg-slate-950/80 border-white/[0.12] text-white placeholder:text-slate-500 focus-visible:ring-red-500/40'
    : 'mt-1.5 h-11 bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus-visible:ring-red-500/30';
  const headingText = isDark ? 'text-white' : 'text-slate-950';
  const bodyText = isDark ? 'text-slate-300' : 'text-slate-600';
  const subtleText = isDark ? 'text-slate-400' : 'text-slate-500';

  return (
    <>
      <Helmet>
        <title>Contato - FluxBus Sistema de Gestão para Transporte</title>
        <meta name="description" content="Entre em contato com o FluxBus. Solicite demonstração, tire dúvidas ou fale com nosso time comercial." />
        <meta name="keywords" content="fluxbus, contato, demonstração sistema, gestão de frota, sistema para transporte, comercial" />
      </Helmet>

      <div className={`min-h-[100svh] public-shell relative overflow-x-hidden ${pageBg}`}>
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 h-[440px] ${
            isDark ? 'public-hero-glow-dark' : 'public-hero-glow-light'
          }`}
        />

        <Navbar />

        {/* Header */}
        <section className={`relative pt-14 pb-16 sm:pt-20 sm:pb-20 px-4 border-b ${sectionBorder}`}>
          <div className="container mx-auto max-w-6xl relative z-10 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-red-500 mb-3">
              Fale Conosco
            </p>
            <h1 className={`text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-[1.1] mb-5 ${headingText}`}>
              Entre em Contato
            </h1>
            <p className={`text-base sm:text-lg leading-relaxed max-w-[58ch] mx-auto mb-12 ${bodyText}`}>
              Nossa equipe está pronta para apresentar o FluxBus adaptado à realidade da sua frota e operação.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 max-w-4xl mx-auto text-left">
              {[
                { icon: Phone, title: 'Atendimento Humanizado', desc: 'Time comercial e técnico disponível para entender sua demanda.' },
                { icon: Building, title: 'Demo Personalizada', desc: 'Apresentação prática focada nos módulos da sua empresa.' },
                { icon: MessageCircle, title: 'Retorno Ágil', desc: 'Resposta rápida pelos canais digitais e WhatsApp.' },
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

        {/* Canais + Formulário */}
        <section className="py-16 sm:py-24 px-4">
          <div className="container mx-auto max-w-6xl">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
              {/* Canais diretos */}
              <div className="lg:col-span-5 space-y-5">
                <div>
                  <h2 className={`text-2xl sm:text-3xl font-bold tracking-[-0.02em] mb-2 ${headingText}`}>
                    Canais de Atendimento
                  </h2>
                  <p className={`text-sm sm:text-base ${bodyText}`}>
                    Escolha o canal de sua preferência ou envie uma mensagem ao lado.
                  </p>
                </div>

                <div className={`rounded-2xl p-6 space-y-6 ${surfaceCard}`}>
                  <div className="flex items-start gap-3.5">
                    <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 shrink-0">
                      <Phone className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className={`text-sm font-semibold mb-1 ${headingText}`}>Telefone / WhatsApp</h3>
                      <a
                        href="tel:+5531971504213"
                        className={`text-sm tabular-nums-strict transition-colors ${
                          isDark ? 'text-slate-300 hover:text-white' : 'text-slate-700 hover:text-slate-950'
                        }`}
                      >
                        (31) 97150-4213
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5">
                    <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 shrink-0">
                      <Mail className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className={`text-sm font-semibold mb-1 ${headingText}`}>E-mail Comercial</h3>
                      <a
                        href="mailto:comercial@fluxbus.com.br"
                        className={`text-sm break-all transition-colors ${
                          isDark ? 'text-slate-300 hover:text-white' : 'text-slate-700 hover:text-slate-950'
                        }`}
                      >
                        comercial@fluxbus.com.br
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5">
                    <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 shrink-0">
                      <MapPin className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className={`text-sm font-semibold mb-1 ${headingText}`}>Sede – Betim / MG</h3>
                      <p className={`text-sm leading-relaxed ${subtleText}`}>
                        Rua Rio de Janeiro, Bairro Universal<br />
                        Betim – MG · CEP: 32678-026
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5">
                    <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 shrink-0">
                      <Clock className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className={`text-sm font-semibold mb-1 ${headingText}`}>Horário de Atendimento</h3>
                      <p className={`text-sm ${subtleText}`}>Segunda a Sexta, 09h às 18h</p>
                    </div>
                  </div>

                  <div className={`pt-4 border-t flex items-center gap-2.5 ${isDark ? 'border-white/[0.08]' : 'border-slate-200'}`}>
                    <a
                      href="https://www.instagram.com/fluxbus"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Instagram FluxBus"
                      className={`p-2.5 rounded-lg border public-pressable ${
                        isDark
                          ? 'border-white/[0.1] bg-white/[0.03] text-slate-300 hover:text-white hover:bg-white/[0.08]'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                      }`}
                    >
                      <Instagram className="h-4 w-4 shrink-0" />
                    </a>
                    <a
                      href="https://www.facebook.com/fluxbus"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Facebook FluxBus"
                      className={`p-2.5 rounded-lg border public-pressable ${
                        isDark
                          ? 'border-white/[0.1] bg-white/[0.03] text-slate-300 hover:text-white hover:bg-white/[0.08]'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                      }`}
                    >
                      <Facebook className="h-4 w-4 shrink-0" />
                    </a>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className={`ml-auto rounded-lg public-pressable ${
                        isDark
                          ? 'border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.08] text-slate-200'
                          : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
                      }`}
                      onClick={() => setIsSpecialistModalOpen(true)}
                    >
                      Falar com Especialista
                    </Button>
                  </div>
                </div>
              </div>

              {/* Formulário */}
              <div className="lg:col-span-7">
                <div className={`rounded-2xl p-6 sm:p-8 ${surfaceCard}`}>
                  <h2 className={`text-xl font-bold tracking-[-0.015em] mb-1 ${headingText}`}>
                    Envie sua Mensagem
                  </h2>
                  <p className={`text-sm mb-6 ${subtleText}`}>
                    Preencha os campos abaixo e retornaremos rapidamente.
                  </p>

                  <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor="name" className={`text-sm font-medium ${headingText}`}>
                          Nome Completo *
                        </Label>
                        <Input
                          id="name"
                          name="name"
                          autoComplete="name"
                          value={formData.name}
                          onChange={handleInputChange}
                          className={inputClass}
                          placeholder="Seu nome completo"
                          required
                        />
                      </div>
                      <div>
                        <Label htmlFor="email" className={`text-sm font-medium ${headingText}`}>
                          E-mail *
                        </Label>
                        <Input
                          id="email"
                          name="email"
                          type="email"
                          autoComplete="email"
                          autoCapitalize="none"
                          autoCorrect="off"
                          value={formData.email}
                          onChange={handleInputChange}
                          className={inputClass}
                          placeholder="seu@email.com"
                          required
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor="phone" className={`text-sm font-medium ${headingText}`}>
                          Telefone / WhatsApp *
                        </Label>
                        <Input
                          id="phone"
                          name="phone"
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel"
                          value={formData.phone}
                          onChange={handleInputChange}
                          className={inputClass}
                          placeholder="(31) 99999-9999"
                          required
                        />
                      </div>

                      <div>
                        <Label htmlFor="subject" className={`text-sm font-medium ${headingText}`}>
                          Assunto *
                        </Label>
                        <Select
                          value={formData.subject}
                          onValueChange={(value) => setFormData((prev) => ({ ...prev, subject: value }))}
                        >
                          <SelectTrigger
                            id="subject"
                            className={`mt-1.5 h-11 ${
                              isDark
                                ? 'bg-slate-950/80 border-white/[0.12] text-white'
                                : 'bg-white border-slate-300 text-slate-900'
                            }`}
                          >
                            <SelectValue placeholder="Selecione um assunto" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="demonstracao">Solicitar Demonstração</SelectItem>
                            <SelectItem value="informacoes">Informações sobre Módulos</SelectItem>
                            <SelectItem value="suporte">Suporte Técnico</SelectItem>
                            <SelectItem value="parceria">Parceria Comercial</SelectItem>
                            <SelectItem value="outros">Outros</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div>
                      <Label htmlFor="message" className={`text-sm font-medium ${headingText}`}>
                        Mensagem *
                      </Label>
                      <Textarea
                        id="message"
                        name="message"
                        enterKeyHint="send"
                        value={formData.message}
                        onChange={handleInputChange}
                        className={`mt-1.5 min-h-[130px] ${
                          isDark
                            ? 'bg-slate-950/80 border-white/[0.12] text-white placeholder:text-slate-500 focus-visible:ring-red-500/40'
                            : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus-visible:ring-red-500/30'
                        }`}
                        placeholder="Conte um pouco sobre sua frota, número de veículos ou dúvida..."
                        rows={5}
                        required
                      />
                    </div>

                    <Button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full h-12 bg-red-600 hover:bg-red-500 text-white font-semibold rounded-xl shadow-[0_8px_24px_-6px_rgba(220,38,38,0.45)] public-pressable"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin shrink-0" />
                          Enviando...
                        </>
                      ) : (
                        <>
                          <Send className="mr-2 h-4 w-4 shrink-0" />
                          Enviar Mensagem
                        </>
                      )}
                    </Button>
                  </form>
                </div>
              </div>
            </div>
          </div>
        </section>

        <PortalFooter />
      </div>

      <ContactModal isOpen={isContactModalOpen} onClose={() => setIsContactModalOpen(false)} />
      <SpecialistModal isOpen={isSpecialistModalOpen} onClose={() => setIsSpecialistModalOpen(false)} />
    </>
  );
};

export default Contato;
