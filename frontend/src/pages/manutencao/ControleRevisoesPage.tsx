import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { StandardLayout } from '@/components/StandardLayout';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import {
  Wrench,
  Clock,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Search,
  RefreshCw,
  Plus,
  FileSpreadsheet,
  Download,
  Filter,
  Truck,
  ExternalLink,
  Pencil,
  Trash2,
  Building2,
  MapPin,
  HelpCircle,
  FileCheck
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import fleetInspectionControlService, {
  FleetInspectionControl,
  InspectionSummary
} from '@/services/fleetInspectionControlService';

export default function ControleRevisoesPage() {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<'REVISAO_OLEO_FILTROS' | 'CRONOTACOGRAFO' | 'PREVENTIVA_MENSAL' | 'CRACHA_ACESSO' | 'ALERTAS'>('REVISAO_OLEO_FILTROS');
  const [selectedClient, setSelectedClient] = useState<string>('TODOS');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OK' | 'ATENCAO' | 'VENCIDO'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  
  const [records, setRecords] = useState<FleetInspectionControl[]>([]);
  const [clients, setClients] = useState<string[]>([]);
  const [summary, setSummary] = useState<InspectionSummary>({ total: 0, ok: 0, atencao: 0, vencidos: 0 });
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  // Modal de edição / criação
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Partial<FleetInspectionControl> | null>(null);

  const fetchSummary = useCallback(async () => {
    try {
      const cat = activeTab === 'ALERTAS' ? undefined : activeTab;
      const data = await fleetInspectionControlService.getSummary(cat);
      setSummary(data);
    } catch (e) {
      console.error('Erro ao carregar resumo:', e);
    }
  }, [activeTab]);

  const fetchClients = useCallback(async () => {
    try {
      const data = await fleetInspectionControlService.getClients();
      setClients(data);
    } catch (e) {
      console.error('Erro ao carregar clientes:', e);
    }
  }, []);

  const fetchRecords = useCallback(async () => {
    try {
      setLoading(true);
      const cat = activeTab === 'ALERTAS' ? undefined : activeTab;
      const cli = selectedClient === 'TODOS' ? undefined : selectedClient;
      const stat = activeTab === 'ALERTAS' ? 'VENCIDO' : (statusFilter === 'ALL' ? undefined : statusFilter);

      const res = await fleetInspectionControlService.list({
        category: cat,
        clientName: cli,
        overallStatus: stat,
        searchTerm: searchTerm || undefined,
        size: 500
      });
      setRecords(res.content || []);
    } catch (e) {
      console.error('Erro ao carregar registros de inspeção:', e);
      toast({
        title: 'Erro ao carregar dados',
        description: 'Não foi possível carregar a lista de controle de revisões.',
        variant: 'destructive'
      });
    } finally {
      setLoading(false);
    }
  }, [activeTab, selectedClient, statusFilter, searchTerm, toast]);

  useEffect(() => {
    fetchRecords();
    fetchSummary();
    fetchClients();
  }, [fetchRecords, fetchSummary, fetchClients]);

  const handleSyncMileage = async () => {
    try {
      setSyncing(true);
      const res = await fleetInspectionControlService.syncMileage();
      toast({
        title: 'Quilometragens Atualizadas!',
        description: `${res.updatedRecords} veículos tiveram o odômetro sincronizado e status recalculados.`,
      });
      fetchRecords();
      fetchSummary();
    } catch (e) {
      toast({
        title: 'Erro na sincronização',
        description: 'Não foi possível sincronizar os odômetros com a frota ativa.',
        variant: 'destructive'
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleOpenCreate = () => {
    setEditingItem({
      category: activeTab === 'ALERTAS' ? 'REVISAO_OLEO_FILTROS' : activeTab,
      isAggregated: false,
      aggregatedOwner: 'VSS',
      laborType: 'PROPRIA',
      intervalKm: activeTab === 'CRONOTACOGRAFO' ? 30000 : 20000,
      intervalDays: activeTab === 'PREVENTIVA_MENSAL' ? 30 : (activeTab === 'CRONOTACOGRAFO' ? 730 : 365),
      active: true
    });
    setModalOpen(true);
  };

  const handleOpenEdit = (item: FleetInspectionControl) => {
    setEditingItem({ ...item });
    setModalOpen(true);
  };

  const handleSaveModal = async () => {
    if (!editingItem?.plate) {
      toast({ title: 'Atenção', description: 'A placa do veículo é obrigatória.', variant: 'destructive' });
      return;
    }

    try {
      if (editingItem.id) {
        await fleetInspectionControlService.update(editingItem.id, editingItem);
        toast({ title: 'Sucesso', description: 'Registro de controle atualizado com sucesso!' });
      } else {
        await fleetInspectionControlService.create(editingItem);
        toast({ title: 'Sucesso', description: 'Novo controle de revisão cadastrado!' });
      }
      setModalOpen(false);
      setEditingItem(null);
      fetchRecords();
      fetchSummary();
      fetchClients();
    } catch (e) {
      toast({ title: 'Erro ao salvar', description: 'Ocorreu um erro ao gravar o registro.', variant: 'destructive' });
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Tem certeza que deseja excluir este controle de inspeção?')) return;
    try {
      await fleetInspectionControlService.delete(id);
      toast({ title: 'Registro excluído', description: 'Controle de inspeção removido com sucesso.' });
      fetchRecords();
      fetchSummary();
    } catch (e) {
      toast({ title: 'Erro ao excluir', description: 'Não foi possível remover o registro.', variant: 'destructive' });
    }
  };

  const handleExportCSV = () => {
    if (!records.length) {
      toast({ title: 'Aviso', description: 'Não há registros para exportar.' });
      return;
    }
    const headers = [
      'Categoria', 'Placa', 'Veiculo/Equipamento', 'Cliente', 'Cidade/Frente', 'Mao de Obra', 'Agregado',
      'Ultima Inspecao Data', 'Proxima Inspecao Data', 'Faltam Dias', 'Status Data',
      'Ultima Inspecao KM', 'KM Atual', 'Proxima Inspecao KM', 'Faltam KM', 'Status KM', 'Status Geral', 'Observacoes'
    ];
    const csvRows = [headers.join(';')];

    records.forEach(r => {
      const row = [
        r.category,
        r.plate,
        `"${(r.vehicleEquipment || '').replace(/"/g, '""')}"`,
        `"${(r.clientName || '').replace(/"/g, '""')}"`,
        `"${(r.locationCity || '').replace(/"/g, '""')}"`,
        r.laborType || '',
        r.isAggregated ? `Sim (${r.aggregatedOwner || ''})` : 'Não (VSS)',
        r.lastInspectionDate || '',
        r.nextInspectionDate || '',
        r.daysRemaining ?? '',
        r.dateStatus,
        r.lastInspectionKm ?? '',
        r.currentKm ?? '',
        r.nextInspectionKm ?? '',
        r.kmRemaining ?? '',
        r.kmStatus,
        r.overallStatus,
        `"${(r.situationNotes || '').replace(/"/g, '""')}"`
      ];
      csvRows.push(row.join(';'));
    });

    const blob = new Blob(['\uFEFF' + csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Controle_Revisoes_${activeTab}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const renderBadge = (status: string) => {
    switch (status) {
      case 'OK':
        return <Badge className="bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25">OK</Badge>;
      case 'ATENCAO':
        return <Badge className="bg-amber-500/15 text-amber-400 border border-amber-500/30 hover:bg-amber-500/25">ATENÇÃO</Badge>;
      case 'VENCIDO':
        return <Badge className="bg-rose-500/20 text-rose-400 border border-rose-500/40 hover:bg-rose-500/30 font-bold animate-pulse">VENCIDO</Badge>;
      default:
        return <Badge variant="outline" className="text-slate-400 border-slate-700">SEM INFO</Badge>;
    }
  };

  return (
    <StandardLayout
      title="Controle de Revisões e Preventivas"
      subtitle="Monitoramento em tempo real de ciclos de troca de óleo, tacógrafos e preventivas contratuais por empresa"
    >
      <div className="space-y-6">
        {/* CARDS DE RESUMO (KPIs) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="bg-slate-900/60 border-slate-800 shadow-lg">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Total Monitorado</p>
                <p className="text-3xl font-black text-white mt-1">{summary.total}</p>
                <span className="text-xs text-slate-400">veículos cadastrados</span>
              </div>
              <div className="h-12 w-12 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
                <Truck className="h-6 w-6" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900/60 border-slate-800 shadow-lg">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-emerald-400">Em Dia (OK)</p>
                <p className="text-3xl font-black text-emerald-400 mt-1">{summary.ok}</p>
                <span className="text-xs text-slate-400">inspeções em conformidade</span>
              </div>
              <div className="h-12 w-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                <CheckCircle2 className="h-6 w-6" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900/60 border-slate-800 shadow-lg">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-amber-400">Próximos (Atenção)</p>
                <p className="text-3xl font-black text-amber-400 mt-1">{summary.atencao}</p>
                <span className="text-xs text-slate-400">até 15 dias ou 1.000 km</span>
              </div>
              <div className="h-12 w-12 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
                <AlertTriangle className="h-6 w-6" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900/60 border-rose-900/40 shadow-lg">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-rose-400">Vencidos</p>
                <p className="text-3xl font-black text-rose-400 mt-1">{summary.vencidos}</p>
                <span className="text-xs text-rose-300">exigem abertura de O.S.</span>
              </div>
              <div className="h-12 w-12 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
                <XCircle className="h-6 w-6" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* TABS SUPERIORES (AS MESMAS ABAS DA PLANILHA) */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-3">
          <Tabs value={activeTab} onValueChange={(val: any) => { setActiveTab(val); setSelectedClient('TODOS'); }} className="w-full md:w-auto">
            <TabsList className="bg-slate-900 border border-slate-800 p-1 rounded-xl flex-wrap h-auto">
              <TabsTrigger value="REVISAO_OLEO_FILTROS" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white flex items-center gap-2 px-3 py-2 text-xs">
                <Wrench className="h-3.5 w-3.5" />
                <span>Troca de Óleo & Filtros</span>
              </TabsTrigger>
              <TabsTrigger value="CRONOTACOGRAFO" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white flex items-center gap-2 px-3 py-2 text-xs">
                <Clock className="h-3.5 w-3.5" />
                <span>Cronotacógrafos</span>
              </TabsTrigger>
              <TabsTrigger value="PREVENTIVA_MENSAL" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white flex items-center gap-2 px-3 py-2 text-xs">
                <Calendar className="h-3.5 w-3.5" />
                <span>Preventiva Mensal (Clientes)</span>
              </TabsTrigger>
              <TabsTrigger value="CRACHA_ACESSO" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white flex items-center gap-2 px-3 py-2 text-xs">
                <FileCheck className="h-3.5 w-3.5" />
                <span>Crachás & Conformidade</span>
              </TabsTrigger>
              <TabsTrigger value="ALERTAS" className="data-[state=active]:bg-rose-600 data-[state=active]:text-white flex items-center gap-2 px-3 py-2 text-xs font-bold text-rose-300">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Apenas Vencidos</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleSyncMileage}
              disabled={syncing}
              className="bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${syncing ? 'animate-spin text-blue-400' : ''}`} />
              Sincronizar KM
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportCSV}
              className="bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800 text-xs"
            >
              <Download className="h-3.5 w-3.5 mr-1.5" />
              Exportar CSV
            </Button>
            <Button
              size="sm"
              onClick={handleOpenCreate}
              className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs shadow-md shadow-blue-900/30"
            >
              <Plus className="h-3.5 w-3.5 mr-1.5" />
              Novo Registro
            </Button>
          </div>
        </div>

        {/* SUB-FILTROS DE CLIENTES (PARA A ABA DE PREVENTIVA MENSAL OU CRONOTACOGRAFOS) */}
        {activeTab === 'PREVENTIVA_MENSAL' && clients.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-thin">
            <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider mr-1 flex items-center gap-1">
              <Building2 className="h-3 w-3" /> Clientes:
            </span>
            <Button
              size="sm"
              variant={selectedClient === 'TODOS' ? 'default' : 'outline'}
              onClick={() => setSelectedClient('TODOS')}
              className={`h-7 px-2.5 text-xs rounded-full ${selectedClient === 'TODOS' ? 'bg-blue-600 text-white' : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'}`}
            >
              Todos ({records.length})
            </Button>
            {clients.map(cli => (
              <Button
                key={cli}
                size="sm"
                variant={selectedClient === cli ? 'default' : 'outline'}
                onClick={() => setSelectedClient(cli)}
                className={`h-7 px-2.5 text-xs rounded-full ${selectedClient === cli ? 'bg-blue-600 text-white' : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'}`}
              >
                {cli}
              </Button>
            ))}
          </div>
        )}

        {/* BARRA DE PESQUISA E FILTROS DE STATUS */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-900/50 p-3 rounded-xl border border-slate-800">
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <Input
              placeholder="Buscar por placa, modelo, cidade, cliente..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="pl-9 h-9 bg-slate-950 border-slate-700 text-white text-xs placeholder:text-slate-500"
            />
          </div>

          <div className="flex items-center gap-1.5 w-full sm:w-auto justify-end">
            <span className="text-xs text-slate-400 mr-1 flex items-center gap-1">
              <Filter className="h-3 w-3" /> Status:
            </span>
            <Button
              size="sm"
              variant={statusFilter === 'ALL' ? 'default' : 'outline'}
              onClick={() => setStatusFilter('ALL')}
              className={`h-7 px-2 text-xs ${statusFilter === 'ALL' ? 'bg-slate-700 text-white' : 'bg-slate-900 border-slate-700 text-slate-400'}`}
            >
              Todos
            </Button>
            <Button
              size="sm"
              variant={statusFilter === 'OK' ? 'default' : 'outline'}
              onClick={() => setStatusFilter('OK')}
              className={`h-7 px-2 text-xs ${statusFilter === 'OK' ? 'bg-emerald-600 text-white' : 'bg-slate-900 border-slate-700 text-emerald-400'}`}
            >
              Em Dia
            </Button>
            <Button
              size="sm"
              variant={statusFilter === 'ATENCAO' ? 'default' : 'outline'}
              onClick={() => setStatusFilter('ATENCAO')}
              className={`h-7 px-2 text-xs ${statusFilter === 'ATENCAO' ? 'bg-amber-600 text-white' : 'bg-slate-900 border-slate-700 text-amber-400'}`}
            >
              Atenção
            </Button>
            <Button
              size="sm"
              variant={statusFilter === 'VENCIDO' ? 'default' : 'outline'}
              onClick={() => setStatusFilter('VENCIDO')}
              className={`h-7 px-2 text-xs ${statusFilter === 'VENCIDO' ? 'bg-rose-600 text-white' : 'bg-slate-900 border-slate-700 text-rose-400'}`}
            >
              Vencidos
            </Button>
          </div>
        </div>

        {/* TABELA DE CONTROLE DE REVISÕES */}
        <div className="bg-slate-900/60 rounded-xl border border-slate-800 shadow-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-950/80 border-b border-slate-800 text-slate-400 uppercase tracking-wider font-semibold">
                  <th className="py-3 px-3">Veículo / Equipamento</th>
                  <th className="py-3 px-3">Placa</th>
                  <th className="py-3 px-3">Cliente / Cidade</th>
                  <th className="py-3 px-3 text-center">Condição</th>
                  <th className="py-3 px-3 text-center bg-slate-900/40 border-l border-slate-800">Última Data</th>
                  <th className="py-3 px-3 text-center bg-slate-900/40">Próxima Data</th>
                  <th className="py-3 px-3 text-center bg-slate-900/40">Faltam (Dias)</th>
                  <th className="py-3 px-3 text-center bg-slate-900/40 border-r border-slate-800">Status Data</th>
                  <th className="py-3 px-3 text-center bg-slate-900/70">Último KM</th>
                  <th className="py-3 px-3 text-center bg-slate-900/70">KM Atual</th>
                  <th className="py-3 px-3 text-center bg-slate-900/70">Próximo KM</th>
                  <th className="py-3 px-3 text-center bg-slate-900/70">Faltam (KM)</th>
                  <th className="py-3 px-3 text-center bg-slate-900/70">Status KM</th>
                  <th className="py-3 px-3">Observações / Situação</th>
                  <th className="py-3 px-3 text-center">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-200">
                {loading ? (
                  <tr>
                    <td colSpan={15} className="py-12 text-center text-slate-400">
                      <RefreshCw className="h-6 w-6 animate-spin mx-auto text-blue-500 mb-2" />
                      Carregando dados de controle de revisões...
                    </td>
                  </tr>
                ) : records.length === 0 ? (
                  <tr>
                    <td colSpan={15} className="py-12 text-center text-slate-500">
                      Nenhum registro encontrado para os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  records.map((item, index) => {
                    const isVencido = item.overallStatus === 'VENCIDO';
                    const isAtencao = item.overallStatus === 'ATENCAO';

                    return (
                      <tr
                        key={item.id}
                        className={`hover:bg-slate-800/40 transition-colors ${
                          isVencido ? 'bg-rose-950/15' : isAtencao ? 'bg-amber-950/10' : ''
                        }`}
                      >
                        <td className="py-2.5 px-3 font-medium text-white whitespace-nowrap">
                          {item.vehicleEquipment || 'Veículo'}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-blue-400 whitespace-nowrap">
                          {item.plate}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-200 truncate max-w-[160px]">{item.clientName || 'Disponível / Base'}</div>
                          {item.locationCity && (
                            <div className="text-[11px] text-slate-400 flex items-center gap-1">
                              <MapPin className="h-2.5 w-2.5" /> {item.locationCity}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {item.isAggregated ? (
                            <Badge variant="outline" className="text-amber-400 border-amber-500/30 text-[10px]">
                              Agregado ({item.aggregatedOwner || 'Terceiro'})
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-slate-400 border-slate-700 text-[10px]">
                              Próprio ({item.aggregatedOwner || 'VSS'})
                            </Badge>
                          )}
                        </td>

                        {/* COLUNAS DE TEMPO */}
                        <td className="py-2.5 px-3 text-center bg-slate-900/30 border-l border-slate-800 font-mono text-[11px] text-slate-300">
                          {item.lastInspectionDate ? new Date(item.lastInspectionDate + 'T12:00:00').toLocaleDateString('pt-BR') : '-'}
                        </td>
                        <td className="py-2.5 px-3 text-center bg-slate-900/30 font-mono text-[11px] text-slate-200">
                          {item.nextInspectionDate ? new Date(item.nextInspectionDate + 'T12:00:00').toLocaleDateString('pt-BR') : '-'}
                        </td>
                        <td className={`py-2.5 px-3 text-center bg-slate-900/30 font-mono font-bold ${
                          (item.daysRemaining ?? 0) < 0 ? 'text-rose-400' : (item.daysRemaining ?? 0) <= 15 ? 'text-amber-400' : 'text-slate-300'
                        }`}>
                          {item.daysRemaining != null ? item.daysRemaining : '-'}
                        </td>
                        <td className="py-2.5 px-3 text-center bg-slate-900/30 border-r border-slate-800">
                          {renderBadge(item.dateStatus)}
                        </td>

                        {/* COLUNAS DE QUILOMETRAGEM */}
                        <td className="py-2.5 px-3 text-center bg-slate-900/60 font-mono text-[11px] text-slate-300">
                          {item.lastInspectionKm != null ? item.lastInspectionKm.toLocaleString('pt-BR') : '-'}
                        </td>
                        <td className="py-2.5 px-3 text-center bg-slate-900/60 font-mono text-[11px] text-white font-semibold">
                          {item.currentKm != null ? item.currentKm.toLocaleString('pt-BR') : '-'}
                        </td>
                        <td className="py-2.5 px-3 text-center bg-slate-900/60 font-mono text-[11px] text-slate-300">
                          {item.nextInspectionKm != null ? item.nextInspectionKm.toLocaleString('pt-BR') : '-'}
                        </td>
                        <td className={`py-2.5 px-3 text-center bg-slate-900/60 font-mono font-bold ${
                          (item.kmRemaining ?? 0) < 0 ? 'text-rose-400' : (item.kmRemaining ?? 0) <= 1000 ? 'text-amber-400' : 'text-slate-300'
                        }`}>
                          {item.kmRemaining != null ? item.kmRemaining.toLocaleString('pt-BR') : '-'}
                        </td>
                        <td className="py-2.5 px-3 text-center bg-slate-900/60">
                          {renderBadge(item.kmStatus)}
                        </td>

                        {/* OBSERVAÇÕES */}
                        <td className="py-2.5 px-3 max-w-[200px] text-slate-300 text-[11px] truncate" title={item.situationNotes || ''}>
                          {item.situationNotes || '-'}
                        </td>

                        {/* AÇÕES */}
                        <td className="py-2.5 px-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-blue-400 hover:text-blue-300 hover:bg-blue-950/40 text-[11px] flex items-center gap-1"
                              title="Abrir Ordem de Serviço"
                              onClick={() => navigate(`/manutencao/v2?placa=${item.plate}&tipo=PREVENTIVA`)}
                            >
                              <Wrench className="h-3 w-3" />
                              <span>O.S.</span>
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 text-slate-400 hover:text-white"
                              title="Editar"
                              onClick={() => handleOpenEdit(item)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 text-rose-400 hover:text-rose-300"
                              title="Excluir"
                              onClick={() => handleDelete(item.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* MODAL DE CRIAÇÃO / EDIÇÃO */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-2xl bg-slate-900 border-slate-800 text-white">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-white flex items-center gap-2">
              <Wrench className="h-5 w-5 text-blue-400" />
              {editingItem?.id ? `Editar Controle: ${editingItem.plate}` : 'Novo Controle de Revisão / Inspeção'}
            </DialogTitle>
          </DialogHeader>

          {editingItem && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-3 text-xs">
              <div>
                <Label className="text-slate-300 text-xs">Placa do Veículo *</Label>
                <Input
                  value={editingItem.plate || ''}
                  onChange={e => setEditingItem({ ...editingItem, plate: e.target.value.toUpperCase() })}
                  placeholder="Ex: ABC-1234 ou ABC1D23"
                  className="mt-1 bg-slate-950 border-slate-700 text-white font-mono uppercase"
                />
              </div>

              <div>
                <Label className="text-slate-300 text-xs">Tipo de Veículo / Equipamento</Label>
                <Input
                  value={editingItem.vehicleEquipment || ''}
                  onChange={e => setEditingItem({ ...editingItem, vehicleEquipment: e.target.value })}
                  placeholder="Ex: ÔNIBUS RODOVIÁRIO, VAN, MICRO 4X4"
                  className="mt-1 bg-slate-950 border-slate-700 text-white"
                />
              </div>

              <div>
                <Label className="text-slate-300 text-xs">Categoria do Controle</Label>
                <select
                  value={editingItem.category || 'REVISAO_OLEO_FILTROS'}
                  onChange={e => setEditingItem({ ...editingItem, category: e.target.value })}
                  className="w-full mt-1 bg-slate-950 border border-slate-700 rounded-md h-9 px-3 text-white text-xs"
                >
                  <option value="REVISAO_OLEO_FILTROS">Troca de Óleo e Filtros</option>
                  <option value="CRONOTACOGRAFO">Cronotacógrafo (Aferição INMETRO)</option>
                  <option value="PREVENTIVA_MENSAL">Preventiva Mensal (Cliente/Contrato)</option>
                  <option value="CRACHA_ACESSO">Controle de Vencimento de Crachás</option>
                </select>
              </div>

              <div>
                <Label className="text-slate-300 text-xs">Cliente / Destino</Label>
                <Input
                  value={editingItem.clientName || ''}
                  onChange={e => setEditingItem({ ...editingItem, clientName: e.target.value })}
                  placeholder="Ex: BARBOSA MELO, ATERPA, U&M"
                  className="mt-1 bg-slate-950 border-slate-700 text-white"
                />
              </div>

              <div>
                <Label className="text-slate-300 text-xs">Cidade / Frente de Obra</Label>
                <Input
                  value={editingItem.locationCity || ''}
                  onChange={e => setEditingItem({ ...editingItem, locationCity: e.target.value })}
                  placeholder="Ex: ITABIRITO, BARÃO COCAIS, PARÁ"
                  className="mt-1 bg-slate-950 border-slate-700 text-white"
                />
              </div>

              <div>
                <Label className="text-slate-300 text-xs">Propriedade / Agregado</Label>
                <select
                  value={editingItem.isAggregated ? 'true' : 'false'}
                  onChange={e => setEditingItem({ ...editingItem, isAggregated: e.target.value === 'true' })}
                  className="w-full mt-1 bg-slate-950 border border-slate-700 rounded-md h-9 px-3 text-white text-xs"
                >
                  <option value="false">Próprio (VSS)</option>
                  <option value="true">Agregado / Locado</option>
                </select>
              </div>

              {/* CONTROLES POR TEMPO */}
              <div className="col-span-1 sm:col-span-2 pt-2 border-t border-slate-800">
                <p className="font-semibold text-blue-400 mb-2 flex items-center gap-1.5">
                  <Calendar className="h-4 w-4" /> Controle por Data (Intervalo de Dias)
                </p>
              </div>

              <div>
                <Label className="text-slate-300 text-xs">Data da Última Inspeção</Label>
                <Input
                  type="date"
                  value={editingItem.lastInspectionDate || ''}
                  onChange={e => setEditingItem({ ...editingItem, lastInspectionDate: e.target.value })}
                  className="mt-1 bg-slate-950 border-slate-700 text-white font-mono"
                />
              </div>

              <div>
                <Label className="text-slate-300 text-xs">Data da Próxima Inspeção</Label>
                <Input
                  type="date"
                  value={editingItem.nextInspectionDate || ''}
                  onChange={e => setEditingItem({ ...editingItem, nextInspectionDate: e.target.value })}
                  className="mt-1 bg-slate-950 border-slate-700 text-white font-mono"
                />
              </div>

              {/* CONTROLES POR QUILOMETRAGEM */}
              <div className="col-span-1 sm:col-span-2 pt-2 border-t border-slate-800">
                <p className="font-semibold text-emerald-400 mb-2 flex items-center gap-1.5">
                  <Clock className="h-4 w-4" /> Controle por Odômetro (KM)
                </p>
              </div>

              <div>
                <Label className="text-slate-300 text-xs">KM da Última Inspeção</Label>
                <Input
                  type="number"
                  value={editingItem.lastInspectionKm ?? ''}
                  onChange={e => setEditingItem({ ...editingItem, lastInspectionKm: e.target.value ? Number(e.target.value) : undefined })}
                  placeholder="Ex: 120000"
                  className="mt-1 bg-slate-950 border-slate-700 text-white font-mono"
                />
              </div>

              <div>
                <Label className="text-slate-300 text-xs">KM Atual do Veículo</Label>
                <Input
                  type="number"
                  value={editingItem.currentKm ?? ''}
                  onChange={e => setEditingItem({ ...editingItem, currentKm: e.target.value ? Number(e.target.value) : undefined })}
                  placeholder="Ex: 135000"
                  className="mt-1 bg-slate-950 border-slate-700 text-white font-mono"
                />
              </div>

              <div>
                <Label className="text-slate-300 text-xs">KM da Próxima Inspeção</Label>
                <Input
                  type="number"
                  value={editingItem.nextInspectionKm ?? ''}
                  onChange={e => setEditingItem({ ...editingItem, nextInspectionKm: e.target.value ? Number(e.target.value) : undefined })}
                  placeholder="Ex: 140000"
                  className="mt-1 bg-slate-950 border-slate-700 text-white font-mono"
                />
              </div>

              <div>
                <Label className="text-slate-300 text-xs">Intervalo de KM Padrão</Label>
                <Input
                  type="number"
                  value={editingItem.intervalKm ?? 20000}
                  onChange={e => setEditingItem({ ...editingItem, intervalKm: Number(e.target.value) })}
                  className="mt-1 bg-slate-950 border-slate-700 text-white font-mono"
                />
              </div>

              <div className="col-span-1 sm:col-span-2">
                <Label className="text-slate-300 text-xs">Observações / Situação Operacional</Label>
                <Textarea
                  value={editingItem.situationNotes || ''}
                  onChange={e => setEditingItem({ ...editingItem, situationNotes: e.target.value })}
                  placeholder="Ex: Aguardando NF Minas Máquinas, trocou lonas traseiras, módulo novo..."
                  className="mt-1 bg-slate-950 border-slate-700 text-white h-20 text-xs"
                />
              </div>
            </div>
          )}

          <DialogFooter className="border-t border-slate-800 pt-3">
            <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)} className="text-slate-400">
              Cancelar
            </Button>
            <Button size="sm" onClick={handleSaveModal} className="bg-blue-600 hover:bg-blue-700 text-white font-medium">
              Salvar Registro
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </StandardLayout>
  );
}
