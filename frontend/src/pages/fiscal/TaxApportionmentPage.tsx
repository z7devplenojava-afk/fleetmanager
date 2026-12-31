import React, { useState, useEffect } from 'react';
import { StandardLayout } from '@/components/StandardLayout';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Calculator,
  CheckCircle2,
  Building2,
  Plus,
  RefreshCw,
  Trash2,
  Sparkles,
  Server,
  Save,
  Landmark,
  FileSpreadsheet,
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';
import taxApportionmentService, {
  CompanyFiscalProfile,
  RtcSimulationInput,
  RtcSimulationResult,
  TaxEntry,
} from '@/services/taxApportionmentService';

const MG_MUNICIPALITY_PRESETS = [
  { ibge: '3142304', name: 'Moeda', uf: 'MG', provider: 'ADN_NACIONAL' },
  { ibge: '3106200', name: 'Belo Horizonte', uf: 'MG', provider: 'ADN_NACIONAL' },
  { ibge: '3118601', name: 'Contagem', uf: 'MG', provider: 'ADN_NACIONAL' },
  { ibge: '3106705', name: 'Betim', uf: 'MG', provider: 'ADN_NACIONAL' },
  { ibge: '3144805', name: 'Nova Lima', uf: 'MG', provider: 'ADN_NACIONAL' },
  { ibge: '3109006', name: 'Brumadinho', uf: 'MG', provider: 'ADN_NACIONAL' },
  { ibge: '3131901', name: 'Itabirito', uf: 'MG', provider: 'ADN_NACIONAL' },
];

const TAX_TYPES = ['ISS', 'ICMS', 'PIS', 'COFINS', 'IBS_UF', 'IBS_MUN', 'CBS', 'IS', 'SIMPLES_DAS', 'IRPJ', 'CSLL'];

const formatBRL = (v?: number) =>
  (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const currentYearMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

const TaxApportionmentPage: React.FC = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<'apuracao' | 'simulador' | 'perfil'>('apuracao');
  const [competence, setCompetence] = useState<string>(currentYearMonth());
  const [isAutoRunning, setIsAutoRunning] = useState(false);

  // Modal de lançamento manual
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualForm, setManualForm] = useState<Partial<TaxEntry>>({
    entryType: 'DEBITO',
    taxType: 'ISS',
    sourceDocumentType: 'MANUAL',
    sourceDocumentNumber: '',
    calculationBase: 0,
    rate: 2,
    taxAmount: 0,
    status: 'LANCADO',
    dueDate: '',
    notes: '',
  });

  // Simulador RTC
  const [simInput, setSimInput] = useState<RtcSimulationInput>({
    documentType: 'NFSE',
    municipalityIbge: '3142304',
    stateUf: 'MG',
    nbsOrNcm: '104011100',
    cst: '000',
    cClassTrib: '000001',
    baseValue: 10000,
    issRate: 2,
    icmsRate: 12,
    pisRate: 0.65,
    cofinsRate: 3,
    ibsUfRate: 0.05,
    ibsMunRate: 0.05,
    cbsRate: 0.9,
  });
  const [simDocNumber, setSimDocNumber] = useState('');
  const [simDueDate, setSimDueDate] = useState('');
  const [simResult, setSimResult] = useState<RtcSimulationResult | null>(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [isLaunchingSim, setIsLaunchingSim] = useState(false);

  // Perfil fiscal editável
  const [profileForm, setProfileForm] = useState<CompanyFiscalProfile | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const { data: rtcHealth, refetch: refetchHealth } = useQuery({
    queryKey: ['fiscal-rtc-health'],
    queryFn: () => taxApportionmentService.getRtcHealth(),
    staleTime: 30_000,
  });

  const { data: profile } = useQuery({
    queryKey: ['fiscal-company-profile'],
    queryFn: () => taxApportionmentService.getProfile(),
  });

  const { data: summary, isLoading: loadingSummary } = useQuery({
    queryKey: ['fiscal-tax-summary', competence],
    queryFn: () => taxApportionmentService.getSummary(competence),
  });

  const { data: entries = [], isLoading: loadingEntries } = useQuery({
    queryKey: ['fiscal-tax-entries', competence],
    queryFn: () => taxApportionmentService.listEntries(competence),
  });

  useEffect(() => {
    if (profile) {
      setProfileForm(profile);
      setSimInput((prev) => ({
        ...prev,
        taxRegime: profile.taxRegime,
        municipalityIbge: profile.municipalityIbge || prev.municipalityIbge,
        stateUf: profile.stateUf || prev.stateUf,
        nbsOrNcm: profile.defaultNbsCode || prev.nbsOrNcm,
        cst: profile.defaultIbscbsCst || prev.cst,
        cClassTrib: profile.defaultCClassTrib || prev.cClassTrib,
        issRate: profile.defaultIssRate ?? prev.issRate,
        icmsRate: profile.defaultIcmsRate ?? prev.icmsRate,
        pisRate: profile.defaultPisRate ?? prev.pisRate,
        cofinsRate: profile.defaultCofinsRate ?? prev.cofinsRate,
        ibsUfRate: profile.defaultIbsUfRate ?? prev.ibsUfRate,
        ibsMunRate: profile.defaultIbsMunRate ?? prev.ibsMunRate,
        cbsRate: profile.defaultCbsRate ?? prev.cbsRate,
      }));
    }
  }, [profile]);

  const invalidateTaxQueries = () => {
    queryClient.invalidateQueries({ queryKey: ['fiscal-tax-summary', competence] });
    queryClient.invalidateQueries({ queryKey: ['fiscal-tax-entries', competence] });
  };

  const handleAutoApportion = async () => {
    setIsAutoRunning(true);
    try {
      const res = await taxApportionmentService.autoApportion(competence);
      toast({
        title: 'Apuração automática concluída',
        description: `${res.processedDocuments} documento(s) analisado(s) e ${res.createdEntries} lançamento(s) tributário(s) gerado(s).`,
      });
      invalidateTaxQueries();
    } catch (err: any) {
      toast({
        title: 'Erro na apuração automática',
        description: err?.response?.data?.message || 'Não foi possível apurar os documentos.',
        variant: 'destructive',
      });
    } finally {
      setIsAutoRunning(false);
    }
  };

  const handleSimulate = async () => {
    setIsSimulating(true);
    try {
      const res = await taxApportionmentService.simulate(simInput);
      setSimResult(res);
    } catch (err: any) {
      toast({
        title: 'Erro na simulação RTC',
        description: err?.response?.data?.message || 'Falha ao simular tributos.',
        variant: 'destructive',
      });
    } finally {
      setIsSimulating(false);
    }
  };

  const handleLaunchSimulation = async () => {
    setIsLaunchingSim(true);
    try {
      const created = await taxApportionmentService.launchSimulation({
        competence,
        sourceDocumentNumber: simDocNumber || undefined,
        dueDate: simDueDate || undefined,
        simulation: simInput,
      });
      toast({
        title: 'Tributos lançados na apuração',
        description: `${created.length} lançamento(s) incluído(s) na competência ${competence}.`,
      });
      invalidateTaxQueries();
      setActiveTab('apuracao');
    } catch (err: any) {
      toast({
        title: 'Erro ao lançar tributos',
        description: err?.response?.data?.message || 'Falha ao salvar lançamentos.',
        variant: 'destructive',
      });
    } finally {
      setIsLaunchingSim(false);
    }
  };

  const handleCreateManualEntry = async () => {
    try {
      await taxApportionmentService.createManualEntry({
        ...manualForm,
        competence,
      });
      toast({ title: 'Lançamento registrado', description: `Tributo ${manualForm.taxType} salvo na competência ${competence}.` });
      setIsManualModalOpen(false);
      invalidateTaxQueries();
    } catch (err: any) {
      toast({
        title: 'Erro ao salvar lançamento',
        description: err?.response?.data?.message || 'Verifique os campos informados.',
        variant: 'destructive',
      });
    }
  };

  const handleMarkPaid = async (entry: TaxEntry) => {
    if (!entry.id) return;
    try {
      const nextStatus = entry.status === 'PAGO' ? 'APURADO' : 'PAGO';
      await taxApportionmentService.updateStatus(entry.id, nextStatus);
      toast({ title: 'Status atualizado', description: `Lançamento marcado como ${nextStatus}.` });
      invalidateTaxQueries();
    } catch {
      toast({ title: 'Erro ao atualizar status', variant: 'destructive' });
    }
  };

  const handleDeleteEntry = async (id?: string) => {
    if (!id) return;
    try {
      await taxApportionmentService.deleteEntry(id);
      toast({ title: 'Lançamento excluído' });
      invalidateTaxQueries();
    } catch {
      toast({ title: 'Erro ao excluir lançamento', variant: 'destructive' });
    }
  };

  const handleSaveProfile = async () => {
    if (!profileForm) return;
    setIsSavingProfile(true);
    try {
      const saved = await taxApportionmentService.saveProfile(profileForm);
      setProfileForm(saved);
      queryClient.invalidateQueries({ queryKey: ['fiscal-company-profile'] });
      toast({ title: 'Perfil fiscal salvo', description: `Município ${saved.municipalityName}/${saved.stateUf} (IBGE ${saved.municipalityIbge}) configurado.` });
    } catch (err: any) {
      toast({
        title: 'Erro ao salvar perfil fiscal',
        description: err?.response?.data?.message || 'Falha ao salvar.',
        variant: 'destructive',
      });
    } finally {
      setIsSavingProfile(false);
    }
  };

  return (
    <StandardLayout
      title="Apuração e Lançamento de Impostos (Reforma Tributária)"
      subtitle="Integração com a Calculadora Oficial da Receita Federal (RTC — LC 214/2025), ISS, ICMS, PIS/COFINS, IBS e CBS"
    >
      <div className="space-y-5">
        {/* Status dos motores oficiais da RFB + Navegação */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={activeTab === 'apuracao' ? 'default' : 'outline'}
              onClick={() => setActiveTab('apuracao')}
              className="rounded-xl"
            >
              <FileSpreadsheet className="h-4 w-4 mr-1.5" />
              Apuração & Lançamentos
            </Button>
            <Button
              size="sm"
              variant={activeTab === 'simulador' ? 'default' : 'outline'}
              onClick={() => setActiveTab('simulador')}
              className="rounded-xl"
            >
              <Calculator className="h-4 w-4 mr-1.5" />
              Simulador RTC (IBS/CBS)
            </Button>
            <Button
              size="sm"
              variant={activeTab === 'perfil' ? 'default' : 'outline'}
              onClick={() => setActiveTab('perfil')}
              className="rounded-xl"
            >
              <Building2 className="h-4 w-4 mr-1.5" />
              Domicílio Fiscal & Município
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className={
                rtcHealth?.regularOnline
                  ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-300'
                  : 'border-amber-500/50 bg-amber-950/40 text-amber-300'
              }
            >
              <Server className="h-3 w-3 mr-1" />
              RFB Regular: {rtcHealth?.regularOnline ? 'Online' : 'Fallback Local LC 214'}
            </Badge>
            <Badge
              variant="outline"
              className={
                rtcHealth?.simplesOnline
                  ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-300'
                  : 'border-amber-500/50 bg-amber-950/40 text-amber-300'
              }
            >
              <Server className="h-3 w-3 mr-1" />
              RFB Simples: {rtcHealth?.simplesOnline ? 'Online' : 'Fallback Local'}
            </Badge>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => refetchHealth()}
              className="h-7 px-2 text-xs text-gray-400 hover:text-white"
              title="Verificar conexão com containers da Receita Federal"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* ABA 1: APURAÇÃO E LANÇAMENTOS */}
        {activeTab === 'apuracao' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-seguranca-graphite border border-gray-700 rounded-xl p-4">
              <div className="flex items-center gap-3">
                <div>
                  <Label className="text-xs text-gray-400 uppercase">Competência</Label>
                  <Input
                    type="month"
                    value={competence}
                    onChange={(e) => setCompetence(e.target.value)}
                    className="w-44 h-9 bg-seguranca-black border-gray-700 text-white mt-1"
                  />
                </div>
                {profile && (
                  <div className="hidden md:block pl-3 border-l border-gray-700">
                    <div className="text-xs text-gray-400">Domicílio Fiscal Ativo</div>
                    <div className="text-sm font-semibold text-white">
                      {profile.municipalityName}/{profile.stateUf} (IBGE {profile.municipalityIbge}) • {profile.taxRegime.replace('_', ' ')}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleAutoApportion}
                  disabled={isAutoRunning}
                  className="border-amber-500/60 text-amber-300 hover:bg-amber-950/40 rounded-xl"
                >
                  <Sparkles className="h-4 w-4 mr-1.5" />
                  {isAutoRunning ? 'Apurando...' : 'Apurar NFS-e / CT-e do Mês'}
                </Button>
                <Button
                  size="sm"
                  onClick={() => setIsManualModalOpen(true)}
                  className="bg-seguranca-red hover:bg-seguranca-darkred text-white rounded-xl"
                >
                  <Plus className="h-4 w-4 mr-1.5" />
                  Novo Lançamento
                </Button>
              </div>
            </div>

            {/* Cards KPI */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card className="bg-seguranca-graphite border-l-4 border-l-blue-500">
                <CardHeader className="pb-1 p-4">
                  <CardTitle className="text-xs text-blue-400 uppercase">Tributos Atuais (ISS/ICMS/PIS/COFINS)</CardTitle>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                  <div className="text-xl font-bold text-white">{formatBRL(summary?.totalLegacyTaxes)}</div>
                </CardContent>
              </Card>
              <Card className="bg-seguranca-graphite border-l-4 border-l-emerald-500">
                <CardHeader className="pb-1 p-4">
                  <CardTitle className="text-xs text-emerald-400 uppercase">Reforma Tributária (IBS + CBS)</CardTitle>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                  <div className="text-xl font-bold text-emerald-300">{formatBRL(summary?.totalRtcTaxes)}</div>
                </CardContent>
              </Card>
              <Card className="bg-seguranca-graphite border-l-4 border-l-purple-500">
                <CardHeader className="pb-1 p-4">
                  <CardTitle className="text-xs text-purple-400 uppercase">Créditos & Retenções</CardTitle>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                  <div className="text-xl font-bold text-purple-300">
                    {formatBRL((summary?.totalCredits || 0) + (summary?.totalRetentions || 0))}
                  </div>
                </CardContent>
              </Card>
              <Card className="bg-seguranca-graphite border-l-4 border-l-yellow-500">
                <CardHeader className="pb-1 p-4">
                  <CardTitle className="text-xs text-yellow-400 uppercase">Líquido a Recolher</CardTitle>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                  <div className="text-xl font-bold text-yellow-300">{formatBRL(summary?.netPayable)}</div>
                  <div className="text-[11px] text-gray-400 mt-0.5">
                    Pago: {formatBRL(summary?.totalPaid)} • Pendente: {formatBRL(summary?.totalPending)}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Resumo por Tributo */}
            {summary && Object.keys(summary.byTaxType || {}).length > 0 && (
              <Card className="bg-seguranca-graphite border-gray-700">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-white flex items-center gap-2">
                    <Landmark className="h-4 w-4 text-seguranca-yellow" />
                    Consolidação por Tributo — {competence}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                    {Object.entries(summary.byTaxType).map(([tax, vals]) => (
                      <div key={tax} className="p-3 rounded-lg bg-seguranca-black/60 border border-gray-700/80">
                        <div className="text-xs font-bold text-seguranca-yellow">{tax}</div>
                        <div className="text-base font-mono font-bold text-white mt-1">{formatBRL(vals.net)}</div>
                        <div className="text-[10px] text-gray-400 mt-0.5">
                          Déb: {formatBRL(vals.debits)} | Créd/Ret: {formatBRL((vals.credits || 0) + (vals.retentions || 0))}
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Tabela de Lançamentos */}
            <Card className="bg-seguranca-graphite border-gray-700 overflow-hidden">
              <CardHeader className="border-b border-gray-700/60 pb-3">
                <CardTitle className="text-base text-white flex items-center justify-between">
                  <span>Lançamentos Fiscais da Competência {competence}</span>
                  <Badge variant="outline" className="text-xs text-gray-300 border-gray-600">
                    {entries.length} registro(s)
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-seguranca-black/60 text-gray-400 uppercase">
                    <tr>
                      <th className="p-3">Tributo</th>
                      <th className="p-3">Tipo</th>
                      <th className="p-3">Origem / Documento</th>
                      <th className="p-3">Município</th>
                      <th className="p-3 text-right">Base Cálculo</th>
                      <th className="p-3 text-right">Alíquota</th>
                      <th className="p-3 text-right">Valor</th>
                      <th className="p-3">Motor</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-center">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-700/80">
                    {!loadingEntries && !loadingSummary && entries.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="p-8 text-center text-gray-400">
                          Nenhum lançamento tributário na competência {competence}. Clique em <strong>Apurar NFS-e / CT-e do Mês</strong>, use o <strong>Simulador RTC</strong> ou crie um <strong>Novo Lançamento</strong>.
                        </td>
                      </tr>
                    ) : (
                      entries.map((entry) => (
                        <tr key={entry.id} className="hover:bg-seguranca-black/30">
                          <td className="p-3 font-bold text-white">{entry.taxType}</td>
                          <td className="p-3">
                            <Badge variant="outline" className="text-[10px] border-gray-600 text-gray-300">
                              {entry.entryType}
                            </Badge>
                          </td>
                          <td className="p-3 text-gray-200">
                            {entry.sourceDocumentNumber || entry.sourceDocumentType || 'MANUAL'}
                          </td>
                          <td className="p-3 text-gray-300">
                            {entry.municipalityName ? `${entry.municipalityName}/${entry.stateUf || ''}` : entry.municipalityIbge || '—'}
                          </td>
                          <td className="p-3 text-right font-mono text-gray-300">{formatBRL(entry.calculationBase)}</td>
                          <td className="p-3 text-right font-mono text-gray-300">{Number(entry.rate || 0).toFixed(2)}%</td>
                          <td className="p-3 text-right font-mono font-bold text-emerald-400">{formatBRL(entry.taxAmount)}</td>
                          <td className="p-3">
                            <span className="text-[10px] font-mono text-gray-400">{entry.calculationEngine || 'LOCAL'}</span>
                          </td>
                          <td className="p-3">
                            <Badge
                              className={
                                entry.status === 'PAGO'
                                  ? 'bg-emerald-600 text-white'
                                  : entry.status === 'LANCADO'
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-amber-600 text-white'
                              }
                            >
                              {entry.status}
                            </Badge>
                          </td>
                          <td className="p-3">
                            <div className="flex items-center justify-center gap-1">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleMarkPaid(entry)}
                                className="h-7 px-2 text-[11px] border-emerald-600/50 text-emerald-300 hover:bg-emerald-950/40"
                                title={entry.status === 'PAGO' ? 'Reabrir como Apurado' : 'Marcar como Pago'}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                                {entry.status === 'PAGO' ? 'Reabrir' : 'Pagar'}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleDeleteEntry(entry.id)}
                                className="h-7 w-7 p-0 text-red-400 hover:text-red-300 hover:bg-red-950/40"
                                title="Excluir lançamento"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>
        )}

        {/* ABA 2: SIMULADOR OFICIAL RTC */}
        {activeTab === 'simulador' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-7 bg-seguranca-graphite border-gray-700">
              <CardHeader>
                <CardTitle className="text-base text-white">Simulador Tributário (LC 214/2025 — Motor RFB RTC)</CardTitle>
                <CardDescription className="text-xs text-gray-400">
                  Calcula simultaneamente tributos atuais (ISS/ICMS/PIS/COFINS) e os novos tributos da Reforma Tributária (IBS UF, IBS Municipal e CBS).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <Label className="text-xs text-gray-300">Documento</Label>
                    <Select
                      value={simInput.documentType}
                      onValueChange={(v) => setSimInput((p) => ({ ...p, documentType: v }))}
                    >
                      <SelectTrigger className="bg-seguranca-black border-gray-700 text-white mt-1">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-seguranca-graphite border-gray-700 text-white">
                        <SelectItem value="NFSE">NFS-e (Serviço)</SelectItem>
                        <SelectItem value="CTE_OS">CT-e OS (Passageiros / Fretamento)</SelectItem>
                        <SelectItem value="CTE">CT-e (Cargas)</SelectItem>
                        <SelectItem value="NFE">NF-e (Mercadoria)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs text-gray-300">Município (MG)</Label>
                    <Select
                      value={simInput.municipalityIbge || '3142304'}
                      onValueChange={(ibge) => setSimInput((p) => ({ ...p, municipalityIbge: ibge, stateUf: 'MG' }))}
                    >
                      <SelectTrigger className="bg-seguranca-black border-gray-700 text-white mt-1">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-seguranca-graphite border-gray-700 text-white">
                        {MG_MUNICIPALITY_PRESETS.map((m) => (
                          <SelectItem key={m.ibge} value={m.ibge}>
                            {m.name} ({m.ibge})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs text-gray-300">Valor da Operação (R$)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={simInput.baseValue}
                      onChange={(e) => setSimInput((p) => ({ ...p, baseValue: Number(e.target.value) || 0 }))}
                      className="bg-seguranca-black border-gray-700 text-white mt-1"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <Label className="text-xs text-gray-300">NBS / NCM</Label>
                    <Input
                      value={simInput.nbsOrNcm || ''}
                      onChange={(e) => setSimInput((p) => ({ ...p, nbsOrNcm: e.target.value }))}
                      className="bg-seguranca-black border-gray-700 text-white mt-1"
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-gray-300">CST IBS/CBS</Label>
                    <Input
                      value={simInput.cst || ''}
                      onChange={(e) => setSimInput((p) => ({ ...p, cst: e.target.value }))}
                      className="bg-seguranca-black border-gray-700 text-white mt-1"
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-gray-300">cClassTrib</Label>
                    <Input
                      value={simInput.cClassTrib || ''}
                      onChange={(e) => setSimInput((p) => ({ ...p, cClassTrib: e.target.value }))}
                      className="bg-seguranca-black border-gray-700 text-white mt-1"
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-gray-300">Regime</Label>
                    <Select
                      value={simInput.taxRegime || 'SIMPLES_NACIONAL'}
                      onValueChange={(v) => setSimInput((p) => ({ ...p, taxRegime: v }))}
                    >
                      <SelectTrigger className="bg-seguranca-black border-gray-700 text-white mt-1">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-seguranca-graphite border-gray-700 text-white">
                        <SelectItem value="SIMPLES_NACIONAL">Simples Nacional</SelectItem>
                        <SelectItem value="LUCRO_PRESUMIDO">Lucro Presumido</SelectItem>
                        <SelectItem value="LUCRO_REAL">Lucro Real</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <div>
                    <Label className="text-xs text-gray-300">ISS (%)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={simInput.issRate ?? 2}
                      onChange={(e) => setSimInput((p) => ({ ...p, issRate: Number(e.target.value) || 0 }))}
                      className="bg-seguranca-black border-gray-700 text-white mt-1"
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-gray-300">ICMS (%)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={simInput.icmsRate ?? 12}
                      onChange={(e) => setSimInput((p) => ({ ...p, icmsRate: Number(e.target.value) || 0 }))}
                      className="bg-seguranca-black border-gray-700 text-white mt-1"
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-gray-300">IBS UF (%)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={simInput.ibsUfRate ?? 0.05}
                      onChange={(e) => setSimInput((p) => ({ ...p, ibsUfRate: Number(e.target.value) || 0 }))}
                      className="bg-seguranca-black border-gray-700 text-white mt-1"
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-gray-300">IBS Mun (%)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={simInput.ibsMunRate ?? 0.05}
                      onChange={(e) => setSimInput((p) => ({ ...p, ibsMunRate: Number(e.target.value) || 0 }))}
                      className="bg-seguranca-black border-gray-700 text-white mt-1"
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-gray-300">CBS (%)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={simInput.cbsRate ?? 0.9}
                      onChange={(e) => setSimInput((p) => ({ ...p, cbsRate: Number(e.target.value) || 0 }))}
                      className="bg-seguranca-black border-gray-700 text-white mt-1"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <Button
                    onClick={handleSimulate}
                    disabled={isSimulating}
                    className="bg-seguranca-red hover:bg-seguranca-darkred text-white rounded-xl"
                  >
                    <Calculator className="h-4 w-4 mr-1.5" />
                    {isSimulating ? 'Calculando...' : 'Calcular Tributos (RTC)'}
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-5 bg-seguranca-graphite border-gray-700">
              <CardHeader>
                <CardTitle className="text-base text-white">Memória de Cálculo</CardTitle>
                <CardDescription className="text-xs text-gray-400">
                  Resultado auditável pronto para lançamento na apuração da competência {competence}.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {!simResult ? (
                  <div className="p-6 text-center text-xs text-gray-400 border border-dashed border-gray-700 rounded-xl">
                    Preencha os dados ao lado e clique em <strong>Calcular Tributos (RTC)</strong>.
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-gray-400">Motor utilizado:</span>
                      <Badge className={simResult.usedOfficialRfbApi ? 'bg-emerald-600 text-white' : 'bg-amber-600 text-white'}>
                        {simResult.engine}
                      </Badge>
                    </div>
                    <div className="space-y-1.5 text-xs bg-seguranca-black/60 p-3 rounded-xl border border-gray-700">
                      <div className="flex justify-between"><span className="text-gray-400">ISS:</span><span className="font-mono text-white">{formatBRL(simResult.issAmount)}</span></div>
                      <div className="flex justify-between"><span className="text-gray-400">ICMS:</span><span className="font-mono text-white">{formatBRL(simResult.icmsAmount)}</span></div>
                      <div className="flex justify-between"><span className="text-gray-400">PIS / COFINS:</span><span className="font-mono text-white">{formatBRL((simResult.pisAmount || 0) + (simResult.cofinsAmount || 0))}</span></div>
                      <div className="border-t border-gray-700 my-1.5" />
                      <div className="flex justify-between"><span className="text-emerald-400">IBS Estadual (UF):</span><span className="font-mono text-emerald-300">{formatBRL(simResult.ibsUfAmount)}</span></div>
                      <div className="flex justify-between"><span className="text-emerald-400">IBS Municipal:</span><span className="font-mono text-emerald-300">{formatBRL(simResult.ibsMunAmount)}</span></div>
                      <div className="flex justify-between"><span className="text-emerald-400">CBS (Federal):</span><span className="font-mono text-emerald-300">{formatBRL(simResult.cbsAmount)}</span></div>
                      <div className="border-t border-gray-700 my-1.5" />
                      <div className="flex justify-between font-bold text-sm">
                        <span className="text-seguranca-yellow">Total Geral Tributos:</span>
                        <span className="font-mono text-seguranca-yellow">{formatBRL(simResult.totalCombinedTaxes)}</span>
                      </div>
                    </div>
                    <p className="text-[11px] text-gray-400">{simResult.note}</p>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <Input
                        placeholder="Nº Documento (ex: NFS-e 12)"
                        value={simDocNumber}
                        onChange={(e) => setSimDocNumber(e.target.value)}
                        className="h-8 text-xs bg-seguranca-black border-gray-700 text-white"
                      />
                      <Input
                        type="date"
                        value={simDueDate}
                        onChange={(e) => setSimDueDate(e.target.value)}
                        className="h-8 text-xs bg-seguranca-black border-gray-700 text-white"
                      />
                    </div>
                    <Button
                      size="sm"
                      onClick={handleLaunchSimulation}
                      disabled={isLaunchingSim}
                      className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl"
                    >
                      <Plus className="h-4 w-4 mr-1.5" />
                      {isLaunchingSim ? 'Lançando...' : `Lançar na Apuração (${competence})`}
                    </Button>
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* ABA 3: DOMICÍLIO FISCAL E PERFIL */}
        {activeTab === 'perfil' && profileForm && (
          <Card className="bg-seguranca-graphite border-gray-700">
            <CardHeader>
              <CardTitle className="text-base text-white">Perfil Tributário e Domicílio Fiscal da Empresa</CardTitle>
              <CardDescription className="text-xs text-gray-400">
                Define automaticamente as regras municipais de emissão de NFS-e, CT-e/CT-e OS e alíquotas padrão da Reforma Tributária.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {MG_MUNICIPALITY_PRESETS.map((m) => (
                  <Button
                    key={m.ibge}
                    type="button"
                    size="sm"
                    variant={profileForm.municipalityIbge === m.ibge ? 'default' : 'outline'}
                    onClick={() =>
                      setProfileForm((p) =>
                        p ? { ...p, municipalityIbge: m.ibge, municipalityName: m.name, stateUf: m.uf, nfseProvider: m.provider } : p
                      )
                    }
                    className="h-8 text-xs rounded-lg"
                  >
                    {m.name} ({m.ibge})
                  </Button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <Label className="text-xs text-gray-300">Município</Label>
                  <Input
                    value={profileForm.municipalityName || ''}
                    onChange={(e) => setProfileForm((p) => (p ? { ...p, municipalityName: e.target.value } : p))}
                    className="bg-seguranca-black border-gray-700 text-white mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs text-gray-300">Código IBGE (7 dígitos)</Label>
                  <Input
                    value={profileForm.municipalityIbge || ''}
                    onChange={(e) => setProfileForm((p) => (p ? { ...p, municipalityIbge: e.target.value } : p))}
                    className="bg-seguranca-black border-gray-700 text-white mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs text-gray-300">UF</Label>
                  <Input
                    maxLength={2}
                    value={profileForm.stateUf || 'MG'}
                    onChange={(e) => setProfileForm((p) => (p ? { ...p, stateUf: e.target.value.toUpperCase() } : p))}
                    className="bg-seguranca-black border-gray-700 text-white mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs text-gray-300">Regime Tributário</Label>
                  <Select
                    value={profileForm.taxRegime}
                    onValueChange={(v) => setProfileForm((p) => (p ? { ...p, taxRegime: v } : p))}
                  >
                    <SelectTrigger className="bg-seguranca-black border-gray-700 text-white mt-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-seguranca-graphite border-gray-700 text-white">
                      <SelectItem value="SIMPLES_NACIONAL">Simples Nacional</SelectItem>
                      <SelectItem value="LUCRO_PRESUMIDO">Lucro Presumido</SelectItem>
                      <SelectItem value="LUCRO_REAL">Lucro Real</SelectItem>
                      <SelectItem value="MEI">MEI</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <Label className="text-xs text-gray-300">Inscrição Municipal</Label>
                  <Input
                    value={profileForm.municipalRegistration || ''}
                    onChange={(e) => setProfileForm((p) => (p ? { ...p, municipalRegistration: e.target.value } : p))}
                    className="bg-seguranca-black border-gray-700 text-white mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs text-gray-300">Inscrição Estadual</Label>
                  <Input
                    value={profileForm.stateRegistration || ''}
                    onChange={(e) => setProfileForm((p) => (p ? { ...p, stateRegistration: e.target.value } : p))}
                    className="bg-seguranca-black border-gray-700 text-white mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs text-gray-300">Provedor NFS-e</Label>
                  <Select
                    value={profileForm.nfseProvider}
                    onValueChange={(v) => setProfileForm((p) => (p ? { ...p, nfseProvider: v } : p))}
                  >
                    <SelectTrigger className="bg-seguranca-black border-gray-700 text-white mt-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-seguranca-graphite border-gray-700 text-white">
                      <SelectItem value="ADN_NACIONAL">Padrão Nacional (ADN / SEFIN)</SelectItem>
                      <SelectItem value="ABRASF_204">ABRASF 2.04 (Prefeitura Local)</SelectItem>
                      <SelectItem value="MUNICIPAL_PROPRIO">Provedor Municipal Próprio</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs text-gray-300">Ambiente Fiscal</Label>
                  <Select
                    value={profileForm.fiscalEnvironment}
                    onValueChange={(v) => setProfileForm((p) => (p ? { ...p, fiscalEnvironment: v } : p))}
                  >
                    <SelectTrigger className="bg-seguranca-black border-gray-700 text-white mt-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-seguranca-graphite border-gray-700 text-white">
                      <SelectItem value="HOMOLOGACAO">Homologação (Testes)</SelectItem>
                      <SelectItem value="PRODUCAO">Produção (Validade Jurídica)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <Button
                  onClick={handleSaveProfile}
                  disabled={isSavingProfile}
                  className="bg-seguranca-red hover:bg-seguranca-darkred text-white rounded-xl"
                >
                  <Save className="h-4 w-4 mr-1.5" />
                  {isSavingProfile ? 'Salvando...' : 'Salvar Perfil Fiscal'}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Modal Lançamento Manual */}
      <Dialog open={isManualModalOpen} onOpenChange={setIsManualModalOpen}>
        <DialogContent className="max-w-md bg-[#0d0e12] border-gray-800 text-gray-100 rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-white">Novo Lançamento de Imposto</DialogTitle>
            <DialogDescription className="text-xs text-gray-400">
              Competência {competence} — Registre débitos, créditos, retenções ou ajustes manuais.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-gray-300">Tributo</Label>
                <Select
                  value={manualForm.taxType}
                  onValueChange={(v) => setManualForm((p) => ({ ...p, taxType: v }))}
                >
                  <SelectTrigger className="bg-seguranca-black border-gray-700 text-white mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-seguranca-graphite border-gray-700 text-white">
                    {TAX_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-gray-300">Natureza</Label>
                <Select
                  value={manualForm.entryType}
                  onValueChange={(v) => setManualForm((p) => ({ ...p, entryType: v }))}
                >
                  <SelectTrigger className="bg-seguranca-black border-gray-700 text-white mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-seguranca-graphite border-gray-700 text-white">
                    <SelectItem value="DEBITO">Débito (A Recolher)</SelectItem>
                    <SelectItem value="CREDITO">Crédito Fiscal</SelectItem>
                    <SelectItem value="RETENCAO">Retenção na Fonte</SelectItem>
                    <SelectItem value="AJUSTE">Ajuste</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <Label className="text-xs text-gray-300">Base (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={manualForm.calculationBase ?? 0}
                  onChange={(e) => {
                    const base = Number(e.target.value) || 0;
                    const rate = Number(manualForm.rate) || 0;
                    setManualForm((p) => ({ ...p, calculationBase: base, taxAmount: Number(((base * rate) / 100).toFixed(2)) }));
                  }}
                  className="bg-seguranca-black border-gray-700 text-white mt-1"
                />
              </div>
              <div>
                <Label className="text-xs text-gray-300">Alíquota (%)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={manualForm.rate ?? 0}
                  onChange={(e) => {
                    const rate = Number(e.target.value) || 0;
                    const base = Number(manualForm.calculationBase) || 0;
                    setManualForm((p) => ({ ...p, rate, taxAmount: Number(((base * rate) / 100).toFixed(2)) }));
                  }}
                  className="bg-seguranca-black border-gray-700 text-white mt-1"
                />
              </div>
              <div>
                <Label className="text-xs text-gray-300">Valor (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={manualForm.taxAmount ?? 0}
                  onChange={(e) => setManualForm((p) => ({ ...p, taxAmount: Number(e.target.value) || 0 }))}
                  className="bg-seguranca-black border-gray-700 text-white mt-1"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-gray-300">Documento / Guia</Label>
                <Input
                  placeholder="Ex: DAS 12/2026 ou NFS-e 45"
                  value={manualForm.sourceDocumentNumber || ''}
                  onChange={(e) => setManualForm((p) => ({ ...p, sourceDocumentNumber: e.target.value }))}
                  className="bg-seguranca-black border-gray-700 text-white mt-1"
                />
              </div>
              <div>
                <Label className="text-xs text-gray-300">Vencimento</Label>
                <Input
                  type="date"
                  value={manualForm.dueDate || ''}
                  onChange={(e) => setManualForm((p) => ({ ...p, dueDate: e.target.value }))}
                  className="bg-seguranca-black border-gray-700 text-white mt-1"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-gray-800">
            <Button variant="outline" size="sm" onClick={() => setIsManualModalOpen(false)} className="border-gray-700 text-gray-300">
              Cancelar
            </Button>
            <Button size="sm" onClick={handleCreateManualEntry} className="bg-seguranca-red hover:bg-seguranca-darkred text-white">
              Salvar Lançamento
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </StandardLayout>
  );
};

export default TaxApportionmentPage;
