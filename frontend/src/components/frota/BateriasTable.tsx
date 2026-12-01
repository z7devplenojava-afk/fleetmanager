import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import {
  Plus,
  BatteryCharging,
  Loader2,
  Trash2,
  Pencil,
  AlertTriangle,
  Calendar,
  DollarSign,
  RefreshCw,
  CheckCircle2,
  FileUp,
  ClipboardList,
  Package,
  Truck,
  Search,
} from 'lucide-react';
import { vehicleBatteryService, VehicleBattery } from '@/services/vehicleBatteryService';
import fleetService from '@/services/fleetService';
import { Vehicle } from '@/types/fleet';
import { StockNfeImportModal } from '@/components/stock/StockNfeImportModal';
import { StandaloneRequisitionModal } from '@/components/stock/StandaloneRequisitionModal';

interface BatteryFormData {
  vehicleId: string;
  batteryCode?: string;
  brand?: string;
  model?: string;
  voltage?: string;
  capacity?: string;
  installDate?: string;
  warrantyExpiryDate?: string;
  status: 'ACTIVE' | 'REPLACED' | 'SCRAPPED';
  cost?: number;
  notes?: string;
}

const EMPTY_FORM: BatteryFormData = {
  vehicleId: '',
  batteryCode: '',
  brand: '',
  model: '',
  voltage: '12V',
  capacity: '150Ah',
  installDate: '',
  warrantyExpiryDate: '',
  status: 'ACTIVE',
  cost: 0,
  notes: '',
};

const STATUS_LABELS: Record<VehicleBattery['status'], string> = {
  ACTIVE: 'Ativa',
  REPLACED: 'Trocada',
  SCRAPPED: 'Sucateada',
};

export const BateriasTable: React.FC = () => {
  const { toast } = useToast();
  const [batteries, setBatteries] = useState<VehicleBattery[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<VehicleBattery | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<BatteryFormData>(EMPTY_FORM);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Filtros
  const [searchTerm, setSearchTerm] = useState('');
  const [locationFilter, setLocationFilter] = useState<'ALL' | 'IN_STOCK' | 'INSTALLED' | 'SCRAPPED'>('ALL');

  // Modais de NF-e e Requisição Avulsa
  const [nfeModalOpen, setNfeModalOpen] = useState(false);
  const [reqModalOpen, setReqModalOpen] = useState(false);
  const [selectedBatteryForReq, setSelectedBatteryForReq] = useState<VehicleBattery | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await vehicleBatteryService.list();
      setBatteries(Array.isArray(data) ? data : []);
    } catch (error: any) {
      toast({
        title: 'Erro',
        description: error?.response?.data?.message || 'Não foi possível carregar as baterias',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
    fleetService.getVehicles().then(setVehicles).catch(() => {});

    const onStockChanged = () => load();
    window.addEventListener('stock-data-changed', onStockChanged);
    return () => window.removeEventListener('stock-data-changed', onStockChanged);
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (battery: VehicleBattery) => {
    setEditing(battery);
    setForm({
      vehicleId: battery.vehicleId || '',
      batteryCode: battery.batteryCode || '',
      brand: battery.brand || '',
      model: battery.model || '',
      voltage: battery.voltage || '',
      capacity: battery.capacity || '',
      installDate: battery.installDate || '',
      warrantyExpiryDate: battery.warrantyExpiryDate || '',
      status: battery.status,
      cost: battery.cost || 0,
      notes: battery.notes || '',
    });
    setModalOpen(true);
  };

  const openRequisitionForBattery = (battery: VehicleBattery | null) => {
    setSelectedBatteryForReq(battery);
    setReqModalOpen(true);
  };

  const handleSubmit = async () => {
    setSaving(true);
    try {
      const payload: any = {
        ...form,
        vehicleId: form.vehicleId && form.vehicleId !== '__STOCK__' ? form.vehicleId : undefined,
      };
      if (editing) {
        await vehicleBatteryService.update(editing.id, payload);
        toast({ title: 'Sucesso', description: 'Bateria atualizada' });
      } else {
        await vehicleBatteryService.create(payload);
        toast({ title: 'Sucesso', description: 'Bateria registrada' });
      }
      setModalOpen(false);
      load();
    } catch (error: any) {
      toast({
        title: 'Erro',
        description: error?.response?.data?.message || 'Erro ao salvar bateria',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await vehicleBatteryService.delete(id);
      toast({ title: 'Sucesso', description: 'Bateria excluída' });
      load();
    } catch (error: any) {
      toast({
        title: 'Erro',
        description: error?.response?.data?.message || 'Erro ao excluir bateria',
        variant: 'destructive',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const formatCurrency = (v?: number) =>
    (v ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  const formatDate = (iso?: string) => {
    if (!iso) return '-';
    try {
      return new Date(iso).toLocaleDateString('pt-BR');
    } catch {
      return iso;
    }
  };

  const isWarrantyExpired = (b: VehicleBattery) =>
    b.status === 'ACTIVE' && b.warrantyExpiryDate && new Date(b.warrantyExpiryDate) < new Date();

  const inStockCount = batteries.filter(b => !b.vehicleId && b.status === 'ACTIVE').length;
  const installedCount = batteries.filter(b => !!b.vehicleId && b.status === 'ACTIVE').length;
  const expiringSoon = batteries.filter(b => {
    if (b.status !== 'ACTIVE' || !b.warrantyExpiryDate) return false;
    const diff = (new Date(b.warrantyExpiryDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24);
    return diff >= 0 && diff <= 60;
  }).length;

  const filteredBatteries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return batteries.filter(b => {
      if (locationFilter === 'IN_STOCK' && (b.vehicleId || b.status !== 'ACTIVE')) return false;
      if (locationFilter === 'INSTALLED' && (!b.vehicleId || b.status !== 'ACTIVE')) return false;
      if (locationFilter === 'SCRAPPED' && b.status === 'ACTIVE') return false;
      if (q) {
        const hay = [b.batteryCode, b.serialNumber, b.brand, b.model, b.vehiclePlate, b.vehicleModel, b.notes]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [batteries, locationFilter, searchTerm]);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:justify-between lg:items-center gap-3 bg-seguranca-graphite border border-gray-600 rounded-lg p-4">
        <div>
          <h3 className="text-seguranca-lightgray font-semibold flex items-center gap-2">
            <BatteryCharging className="h-5 w-5 text-seguranca-yellow" />
            Controle de Baterias (Estoque & Frota)
          </h3>
          <p className="text-xs text-gray-400 mt-0.5">
            Importe NF-e de baterias para atualizar o estoque automaticamente e gere requisições avulsas para o almoxarifado.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setNfeModalOpen(true)}
            className="border-amber-500/60 text-amber-300 hover:bg-amber-500/15"
          >
            <FileUp className="h-4 w-4 mr-1.5" />
            Importar NF-e
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => openRequisitionForBattery(null)}
            className="border-emerald-500/60 text-emerald-300 hover:bg-emerald-500/15"
          >
            <ClipboardList className="h-4 w-4 mr-1.5" />
            Requisição Avulsa
          </Button>
          <Button variant="outline" size="sm" onClick={load} className="border-gray-600 text-gray-300 hover:bg-gray-700">
            <RefreshCw className={`h-4 w-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
          <Button size="sm" onClick={openCreate} className="bg-seguranca-red hover:bg-seguranca-darkred">
            <Plus size={16} className="mr-1.5" />
            Nova Bateria
          </Button>
        </div>
      </div>

      {/* Estatísticas rápidas */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div
          onClick={() => setLocationFilter(locationFilter === 'IN_STOCK' ? 'ALL' : 'IN_STOCK')}
          className={`cursor-pointer bg-seguranca-graphite border rounded-lg p-3 transition-colors ${
            locationFilter === 'IN_STOCK' ? 'border-emerald-500 ring-1 ring-emerald-500/40' : 'border-gray-600 hover:border-emerald-500/50'
          }`}
        >
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-emerald-400" />
            <span className="text-sm text-gray-400">Disponíveis em Estoque</span>
          </div>
          <div className="text-2xl font-bold text-emerald-400 mt-1">{inStockCount}</div>
        </div>
        <div
          onClick={() => setLocationFilter(locationFilter === 'INSTALLED' ? 'ALL' : 'INSTALLED')}
          className={`cursor-pointer bg-seguranca-graphite border rounded-lg p-3 transition-colors ${
            locationFilter === 'INSTALLED' ? 'border-seguranca-yellow ring-1 ring-seguranca-yellow/40' : 'border-gray-600 hover:border-seguranca-yellow/50'
          }`}
        >
          <div className="flex items-center gap-2">
            <Truck className="h-4 w-4 text-seguranca-yellow" />
            <span className="text-sm text-gray-400">Instaladas na Frota</span>
          </div>
          <div className="text-2xl font-bold text-seguranca-lightgray mt-1">{installedCount}</div>
        </div>
        <div className="bg-seguranca-graphite border border-gray-600 rounded-lg p-3">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-blue-400" />
            <span className="text-sm text-gray-400">Garantia a vencer (60d)</span>
          </div>
          <div className="text-2xl font-bold text-seguranca-lightgray mt-1">{expiringSoon}</div>
        </div>
        <div
          onClick={() => setLocationFilter('ALL')}
          className="cursor-pointer bg-seguranca-graphite border border-gray-600 hover:border-gray-500 rounded-lg p-3"
        >
          <div className="flex items-center gap-2">
            <DollarSign className="h-4 w-4 text-green-400" />
            <span className="text-sm text-gray-400">Total</span>
          </div>
          <div className="text-2xl font-bold text-seguranca-lightgray mt-1">{batteries.length}</div>
        </div>
      </div>

      {/* Barra de busca e filtro */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por código, serial, marca, modelo, NF ou placa..."
            className="pl-9 bg-seguranca-black border-gray-600 text-seguranca-lightgray text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {([
            ['ALL', 'Todas'],
            ['IN_STOCK', `Em Estoque (${inStockCount})`],
            ['INSTALLED', `Instaladas (${installedCount})`],
            ['SCRAPPED', 'Trocadas / Sucata'],
          ] as const).map(([key, label]) => (
            <Button
              key={key}
              type="button"
              size="sm"
              variant={locationFilter === key ? 'default' : 'outline'}
              onClick={() => setLocationFilter(key)}
              className={
                locationFilter === key
                  ? 'bg-seguranca-yellow text-black hover:bg-yellow-500 font-semibold text-xs'
                  : 'border-gray-600 text-gray-300 hover:bg-seguranca-graphite text-xs'
              }
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center p-8 bg-seguranca-black border border-gray-600 rounded-lg">
          <Loader2 className="h-8 w-8 animate-spin text-seguranca-yellow" />
          <span className="ml-2 text-seguranca-lightgray">Carregando baterias...</span>
        </div>
      ) : filteredBatteries.length === 0 ? (
        <div className="text-center py-12 bg-seguranca-black border border-gray-600 rounded-lg text-gray-400 space-y-3">
          <BatteryCharging className="mx-auto" size={32} />
          <p>Nenhuma bateria encontrada</p>
          <div className="flex justify-center gap-2">
            <Button size="sm" variant="outline" onClick={() => setNfeModalOpen(true)} className="border-amber-500/60 text-amber-300">
              <FileUp className="h-4 w-4 mr-1.5" />
              Importar NF-e de Baterias
            </Button>
          </div>
        </div>
      ) : (
        <div className="bg-seguranca-black border border-gray-600 rounded-lg overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-600 bg-seguranca-graphite">
                <th className="text-left p-3 text-seguranca-lightgray font-medium">Localização / Veículo</th>
                <th className="text-left p-3 text-seguranca-lightgray font-medium">Código / Serial</th>
                <th className="text-left p-3 text-seguranca-lightgray font-medium">Marca/Modelo</th>
                <th className="text-left p-3 text-seguranca-lightgray font-medium">Instalação</th>
                <th className="text-left p-3 text-seguranca-lightgray font-medium">Garantia</th>
                <th className="text-left p-3 text-seguranca-lightgray font-medium">Status</th>
                <th className="text-right p-3 text-seguranca-lightgray font-medium">Custo</th>
                <th className="text-right p-3 text-seguranca-lightgray font-medium">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filteredBatteries.map((b) => {
                const isAvailableInStock = !b.vehicleId && b.status === 'ACTIVE';
                return (
                  <tr key={b.id} className="border-b border-gray-700/50 hover:bg-seguranca-graphite/40 transition-colors">
                    <td className="p-3">
                      {b.vehicleId ? (
                        <>
                          <p className="text-white font-medium flex items-center gap-1.5">
                            <Truck className="h-3.5 w-3.5 text-blue-400" />
                            {b.vehiclePlate || 'Veículo'}
                          </p>
                          <p className="text-xs text-gray-500">{b.vehicleModel}</p>
                        </>
                      ) : (
                        <Badge className="bg-emerald-500/15 text-emerald-400 border border-emerald-500/40 font-medium">
                          <Package className="h-3 w-3 mr-1" />
                          Disponível no Almoxarifado
                        </Badge>
                      )}
                    </td>
                    <td className="p-3 font-mono text-xs text-seguranca-lightgray">{b.batteryCode || b.serialNumber || '-'}</td>
                    <td className="p-3 text-seguranca-lightgray">
                      <div>
                        {b.brand || '-'}{b.model ? ` ${b.model}` : ''}
                      </div>
                      {(b.voltage || b.capacity) && (
                        <span className="text-xs text-gray-400">
                          {[b.voltage, b.capacity, b.ccaRating ? `CCA ${b.ccaRating}A` : ''].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-seguranca-lightgray">{formatDate(b.installDate)}</td>
                    <td className="p-3">
                      <span className={isWarrantyExpired(b) ? 'text-red-500' : 'text-seguranca-lightgray'}>
                        {formatDate(b.warrantyExpiryDate)}
                      </span>
                      {isWarrantyExpired(b) && (
                        <AlertTriangle className="inline-block ml-1 h-3.5 w-3.5 text-red-500" />
                      )}
                    </td>
                    <td className="p-3">
                      <Badge className={
                        b.status === 'ACTIVE'
                          ? (isAvailableInStock
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                              : 'bg-green-500/20 text-green-400 border-green-500/30')
                          : b.status === 'REPLACED'
                          ? 'bg-blue-500/20 text-blue-400 border-blue-500/30'
                          : 'bg-gray-500/20 text-gray-400 border-gray-500/30'
                      }>
                        {isAvailableInStock ? 'Em Estoque' : STATUS_LABELS[b.status]}
                      </Badge>
                    </td>
                    <td className="p-3 text-right text-seguranca-lightgray">{formatCurrency(b.cost)}</td>
                    <td className="p-3">
                      <div className="flex justify-end items-center gap-1">
                        {isAvailableInStock && (
                          <Button
                            size="sm"
                            onClick={() => openRequisitionForBattery(b)}
                            className="h-7 px-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                            title="Gerar requisição avulsa desta bateria para o almoxarifado"
                          >
                            <ClipboardList className="h-3.5 w-3.5 mr-1" />
                            Requisitar
                          </Button>
                        )}
                        <button onClick={() => openEdit(b)} className="p-1.5 rounded hover:bg-seguranca-graphite text-seguranca-yellow" title="Editar">
                          <Pencil size={15} />
                        </button>
                        <button
                          onClick={() => handleDelete(b.id)}
                          disabled={deletingId === b.id}
                          className="p-1.5 rounded hover:bg-seguranca-graphite text-red-500"
                          title="Excluir"
                        >
                          {deletingId === b.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 size={15} />}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal: Nova / Editar Bateria */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="bg-seguranca-graphite border-gray-600 text-white max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-seguranca-lightgray">
              <BatteryCharging className="h-5 w-5 text-seguranca-yellow" />
              {editing ? 'Editar Bateria' : 'Nova Bateria'}
            </DialogTitle>
            <DialogDescription className="text-gray-400">
              Registre uma bateria no estoque do almoxarifado ou já instalada em um veículo da frota.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <Label className="text-seguranca-lightgray">Veículo (ou deixe em Estoque no Almoxarifado)</Label>
                <Select
                  value={form.vehicleId || '__STOCK__'}
                  onValueChange={(v) => setForm({ ...form, vehicleId: v === '__STOCK__' ? '' : v })}
                >
                  <SelectTrigger className="bg-seguranca-black border-gray-600 text-seguranca-lightgray">
                    <SelectValue placeholder="Selecione o veículo ou deixe em estoque" />
                  </SelectTrigger>
                  <SelectContent className="bg-seguranca-graphite border-gray-600">
                    <SelectItem value="__STOCK__">📦 Em Estoque (Almoxarifado)</SelectItem>
                    {vehicles.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.plate} - {v.brand} {v.model}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-seguranca-lightgray">Código da Bateria</Label>
                <Input value={form.batteryCode} onChange={(e) => setForm({ ...form, batteryCode: e.target.value })}
                  className="bg-seguranca-black border-gray-600 text-seguranca-lightgray" placeholder="Ex: BAT-001" />
              </div>
              <div>
                <Label className="text-seguranca-lightgray">Marca</Label>
                <Input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  className="bg-seguranca-black border-gray-600 text-seguranca-lightgray" placeholder="Ex: Moura, Heliar..." />
              </div>
              <div>
                <Label className="text-seguranca-lightgray">Modelo</Label>
                <Input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })}
                  className="bg-seguranca-black border-gray-600 text-seguranca-lightgray" placeholder="Ex: 150Ah Pesada" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-seguranca-lightgray">Voltagem</Label>
                  <Input value={form.voltage} onChange={(e) => setForm({ ...form, voltage: e.target.value })}
                    className="bg-seguranca-black border-gray-600 text-seguranca-lightgray" placeholder="Ex: 12V" />
                </div>
                <div>
                  <Label className="text-seguranca-lightgray">Amperagem</Label>
                  <Input value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                    className="bg-seguranca-black border-gray-600 text-seguranca-lightgray" placeholder="Ex: 150Ah" />
                </div>
              </div>
              <div>
                <Label className="text-seguranca-lightgray">Data de Instalação</Label>
                <Input type="date" value={form.installDate} onChange={(e) => setForm({ ...form, installDate: e.target.value })}
                  className="bg-seguranca-black border-gray-600 text-seguranca-lightgray" />
              </div>
              <div>
                <Label className="text-seguranca-lightgray">Validade da Garantia</Label>
                <Input type="date" value={form.warrantyExpiryDate} onChange={(e) => setForm({ ...form, warrantyExpiryDate: e.target.value })}
                  className="bg-seguranca-black border-gray-600 text-seguranca-lightgray" />
              </div>
              <div>
                <Label className="text-seguranca-lightgray">Status</Label>
                <Select value={form.status} onValueChange={(v: any) => setForm({ ...form, status: v })}>
                  <SelectTrigger className="bg-seguranca-black border-gray-600 text-seguranca-lightgray">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-seguranca-graphite border-gray-600">
                    <SelectItem value="ACTIVE">Ativa / Disponível</SelectItem>
                    <SelectItem value="REPLACED">Trocada</SelectItem>
                    <SelectItem value="SCRAPPED">Sucateada</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-seguranca-lightgray">Custo (R$)</Label>
                <Input type="number" step="0.01" min="0" value={form.cost}
                  onChange={(e) => setForm({ ...form, cost: parseFloat(e.target.value) || 0 })}
                  className="bg-seguranca-black border-gray-600 text-seguranca-lightgray" />
              </div>
              <div className="md:col-span-2">
                <Label className="text-seguranca-lightgray">Observações</Label>
                <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="bg-seguranca-black border-gray-600 text-seguranca-lightgray" rows={3} />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-gray-700">
            <Button variant="outline" onClick={() => setModalOpen(false)} disabled={saving}
              className="border-gray-600 text-seguranca-lightgray hover:bg-seguranca-black">
              Cancelar
            </Button>
            <Button onClick={handleSubmit} disabled={saving} className="bg-seguranca-red hover:bg-seguranca-darkred">
              {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <CheckCircle2 className="h-4 w-4 mr-2" />}
              {editing ? 'Atualizar' : 'Registrar'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal: Importação de NF-e de Baterias */}
      <StockNfeImportModal
        open={nfeModalOpen}
        onOpenChange={setNfeModalOpen}
        onSuccess={load}
      />

      {/* Modal: Requisição Avulsa (Bateria ou qualquer item) */}
      <StandaloneRequisitionModal
        open={reqModalOpen}
        onOpenChange={setReqModalOpen}
        initialBattery={selectedBatteryForReq}
        onSuccess={load}
      />
    </div>
  );
};

export default BateriasTable;
