import React, { useEffect, useMemo, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import {
  materialRequisitionService,
  CreateRequisitionPayload,
  RequisitionUrgency,
} from '@/services/materialRequisitionService';
import { stockService } from '@/services/stockService';
import fleetService from '@/services/fleetService';
import fleetWorkOrderService, { FleetWorkOrder } from '@/services/fleetWorkOrderService';
import { StockItem } from '@/types/stock';
import { VehicleBattery } from '@/services/vehicleBatteryService';
import {
  AlertTriangle,
  BatteryCharging,
  Building2,
  CheckCircle2,
  ClipboardList,
  Loader2,
  Package,
  Search,
  Truck,
} from 'lucide-react';

export interface StandaloneRequisitionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  /** Bateria específica selecionada na aba Baterias (pré-preenche o modal) */
  initialBattery?: VehicleBattery | null;
  /** Item de estoque pré-selecionado (opcional) */
  initialStockItemId?: string;
  /** Permite vincular opcionalmente a uma OS */
  allowWorkOrderLink?: boolean;
}

export const StandaloneRequisitionModal: React.FC<StandaloneRequisitionModalProps> = ({
  open,
  onOpenChange,
  onSuccess,
  initialBattery = null,
  initialStockItemId,
  allowWorkOrderLink = true,
}) => {
  const { toast } = useToast();
  const { user } = useAuth();

  const [loadingRefs, setLoadingRefs] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [workOrders, setWorkOrders] = useState<FleetWorkOrder[]>([]);

  const [itemSearch, setItemSearch] = useState('');
  const [selectedStockItemId, setSelectedStockItemId] = useState<string>('');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [selectedWorkOrderId, setSelectedWorkOrderId] = useState<string>('');
  const [itemName, setItemName] = useState('');
  const [itemCode, setItemCode] = useState('');
  const [quantity, setQuantity] = useState<number>(1);
  const [unit, setUnit] = useState<string>('UN');
  const [urgency, setUrgency] = useState<RequisitionUrgency>('NORMAL');
  const [originDepartment, setOriginDepartment] = useState<string>('OPERATIONAL');
  const [justification, setJustification] = useState('');
  const [deductImmediately, setDeductImmediately] = useState<boolean>(true);
  const [receivedByName, setReceivedByName] = useState<string>('');
  const [deliveryNotes, setDeliveryNotes] = useState<string>('');

  // Carregar listas de estoque, veículos e OSs quando abrir
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoadingRefs(true);

    Promise.all([
      stockService.getAllItems().catch(() => []),
      fleetService.getVehicles().catch(() => []),
      allowWorkOrderLink ? fleetWorkOrderService.findAll().catch(() => []) : Promise.resolve([]),
    ])
      .then(([items, vehs, wos]) => {
        if (cancelled) return;
        const safeItems = Array.isArray(items) ? items : [];
        setStockItems(safeItems);
        setVehicles(Array.isArray(vehs) ? vehs : []);
        setWorkOrders(Array.isArray(wos) ? wos : []);

        // Se abriu a partir de uma bateria específica, tentar vincular automaticamente o StockItem correspondente
        if (initialBattery) {
          let matchedItem: StockItem | undefined;
          const notes = initialBattery.notes || '';
          const idMatch = notes.match(/\[STOCK_ITEM:([0-9a-fA-F-]+)\]/);
          if (idMatch) {
            matchedItem = safeItems.find((i) => i.id === idMatch[1]);
          }
          if (!matchedItem) {
            const codeMatch = notes.match(/Item:\s*([^\s[]+)/);
            if (codeMatch) {
              matchedItem = safeItems.find((i) => i.code?.toLowerCase() === codeMatch[1].toLowerCase());
            }
          }
          if (!matchedItem && initialBattery.model) {
            const mLower = initialBattery.model.toLowerCase();
            matchedItem = safeItems.find((i) => (i.name || '').toLowerCase().includes(mLower));
          }
          if (matchedItem) {
            setSelectedStockItemId(matchedItem.id);
          }
        } else if (initialStockItemId) {
          const found = safeItems.find((i) => i.id === initialStockItemId);
          if (found) {
            setSelectedStockItemId(found.id);
            setItemName(found.name || '');
            setItemCode(found.code || '');
            setUnit(found.unit || 'UN');
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingRefs(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, initialBattery, initialStockItemId, allowWorkOrderLink]);

  // Reset / Pré-preenchimento ao abrir o modal
  useEffect(() => {
    if (!open) return;
    setItemSearch('');
    setSelectedWorkOrderId('');
    setSelectedVehicleId(initialBattery?.vehicleId || '');
    setUrgency('NORMAL');
    setOriginDepartment('OPERATIONAL');
    setReceivedByName((user as any)?.name || (user as any)?.username || '');
    setDeliveryNotes('');
    setDeductImmediately(true);

    if (initialBattery) {
      const label = [
        'Bateria',
        initialBattery.brand,
        initialBattery.model,
        initialBattery.voltage,
        initialBattery.capacity,
      ]
        .filter(Boolean)
        .join(' ');
      setSelectedStockItemId('');
      setItemName(label || `Bateria ${initialBattery.batteryCode || ''}`.trim());
      setItemCode(initialBattery.batteryCode || initialBattery.serialNumber || '');
      setQuantity(1);
      setUnit('UN');
      setJustification(
        `Requisição avulsa da bateria ${initialBattery.batteryCode || initialBattery.serialNumber || ''} (${initialBattery.brand || ''} ${initialBattery.capacity || ''}) para aplicação na frota.`.trim()
      );
    } else {
      setSelectedStockItemId(initialStockItemId || '');
      setItemName('');
      setItemCode('');
      setQuantity(1);
      setUnit('UN');
      setJustification('');
    }
  }, [open, initialBattery, initialStockItemId, user]);

  const selectedStockItem = useMemo(
    () => stockItems.find((i) => i.id === selectedStockItemId) || null,
    [stockItems, selectedStockItemId]
  );

  const filteredStockItems = useMemo(() => {
    if (!itemSearch.trim()) return stockItems.slice(0, 80);
    const q = itemSearch.toLowerCase();
    return stockItems
      .filter(
        (i) =>
          (i.name || '').toLowerCase().includes(q) ||
          (i.fullName || '').toLowerCase().includes(q) ||
          (i.code || '').toLowerCase().includes(q)
      )
      .slice(0, 80);
  }, [stockItems, itemSearch]);

  const handleSelectStockItem = (id: string) => {
    if (id === '__NONE__') {
      setSelectedStockItemId('');
      return;
    }
    setSelectedStockItemId(id);
    const found = stockItems.find((i) => i.id === id);
    if (found) {
      setItemName(found.name || found.fullName || '');
      setItemCode(found.code || '');
      setUnit(found.unit || 'UN');
      if ((found.currentQuantity ?? 0) < quantity) {
        setDeductImmediately(false);
      }
    }
  };

  const handleWorkOrderChange = (woId: string) => {
    if (woId === '__NONE__') {
      setSelectedWorkOrderId('');
      return;
    }
    setSelectedWorkOrderId(woId);
    const wo = workOrders.find((w) => w.id === woId);
    const woVehId = wo?.vehicle?.id || wo?.vehicleId;
    if (woVehId) {
      setSelectedVehicleId(woVehId);
    }
  };

  const hasSufficientStock =
    !selectedStockItem || (selectedStockItem.currentQuantity ?? 0) >= (Number(quantity) || 1);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) {
      toast({
        title: 'Campo obrigatório',
        description: 'Informe ou selecione o item da requisição.',
        variant: 'destructive',
      });
      return;
    }
    if (!justification.trim()) {
      toast({
        title: 'Campo obrigatório',
        description: 'Informe a justificativa ou motivo da requisição.',
        variant: 'destructive',
      });
      return;
    }
    if (quantity <= 0) {
      toast({
        title: 'Quantidade inválida',
        description: 'A quantidade deve ser maior que zero.',
        variant: 'destructive',
      });
      return;
    }

    try {
      setSubmitting(true);
      const isStandalone = !selectedWorkOrderId;
      const payload: CreateRequisitionPayload = {
        workOrderId: selectedWorkOrderId || undefined,
        vehicleId: selectedVehicleId && selectedVehicleId !== '__NONE__' ? selectedVehicleId : undefined,
        stockItemId: selectedStockItemId || undefined,
        batteryId: initialBattery?.id || undefined,
        itemName: itemName.trim(),
        itemCode: itemCode.trim() || undefined,
        quantity: Number(quantity) || 1,
        unit: unit.trim() || 'UN',
        urgency,
        justification: justification.trim(),
        originDepartment: originDepartment || 'OPERATIONAL',
        standalone: isStandalone,
        deductStockImmediately: deductImmediately,
        receivedByName: receivedByName.trim() || undefined,
        deliveryNotes: deliveryNotes.trim() || undefined,
      };

      const created = await materialRequisitionService.createRequisition(payload);

      toast({
        title: deductImmediately
          ? 'Requisição registrada e baixada do estoque!'
          : 'Requisição enviada ao Almoxarifado!',
        description: deductImmediately
          ? `Requisição ${created.requisitionNumber} concluída com baixa automática no saldo de estoque.`
          : `Requisição ${created.requisitionNumber} registrada na aba Requisições Avulsas do Almoxarifado.`,
      });

      window.dispatchEvent(new CustomEvent('stock-data-changed'));
      if (onSuccess) onSuccess();
      onOpenChange(false);
    } catch (err: any) {
      toast({
        title: 'Erro ao gerar requisição',
        description: err?.response?.data?.message || err?.message || 'Não foi possível criar a requisição.',
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-seguranca-graphite border border-gray-600 text-seguranca-lightgray max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold flex items-center gap-2 text-white">
            {initialBattery ? (
              <BatteryCharging className="h-5 w-5 text-amber-400" />
            ) : (
              <ClipboardList className="h-5 w-5 text-seguranca-yellow" />
            )}
            {initialBattery ? 'Requisição Avulsa de Bateria' : 'Nova Requisição Avulsa ao Almoxarifado'}
          </DialogTitle>
          <DialogDescription className="text-gray-400 text-xs">
            Solicite baterias ou qualquer material do estoque sem necessidade obrigatória de OS. Toda requisição é listada no Almoxarifado e atualiza o saldo de estoque.
          </DialogDescription>
        </DialogHeader>

        {initialBattery && (
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <BatteryCharging className="h-4 w-4 text-amber-400 shrink-0" />
              <div>
                <span className="font-mono font-bold text-amber-300">
                  {initialBattery.batteryCode || initialBattery.serialNumber}
                </span>
                <span className="text-gray-300 ml-2">
                  {initialBattery.brand || ''} {initialBattery.model || ''} ({initialBattery.voltage || '12V'} · {initialBattery.capacity || '150Ah'})
                </span>
              </div>
            </div>
            <Badge className="bg-emerald-600/20 text-emerald-300 border border-emerald-500/40">
              Disponível no Estoque
            </Badge>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 py-1">
          {/* Seleção de item no estoque */}
          <div className="space-y-2">
            <Label className="text-xs text-gray-300 flex items-center gap-1.5">
              <Package className="h-3.5 w-3.5 text-emerald-400" />
              Item do Almoxarifado / Estoque {initialBattery ? '(Vínculo para baixa de saldo)' : '(Recomendado)'}
            </Label>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={itemSearch}
                onChange={(e) => setItemSearch(e.target.value)}
                placeholder="Filtrar item cadastrado no estoque por nome ou código..."
                className="pl-8 bg-seguranca-black border-gray-600 text-xs text-seguranca-lightgray h-8 mb-1.5"
              />
            </div>
            <Select
              value={selectedStockItemId || '__NONE__'}
              onValueChange={handleSelectStockItem}
              disabled={loadingRefs}
            >
              <SelectTrigger className="bg-seguranca-black border-gray-600 text-seguranca-lightgray text-xs">
                <SelectValue placeholder="Selecione um item do almoxarifado ou digite livremente abaixo..." />
              </SelectTrigger>
              <SelectContent className="bg-seguranca-graphite border-gray-600 text-seguranca-lightgray max-h-60">
                <SelectItem value="__NONE__" className="text-xs text-gray-400">
                  — Digitar item manualmente / fora do catálogo —
                </SelectItem>
                {filteredStockItems.map((it) => (
                  <SelectItem key={it.id} value={it.id} className="text-xs">
                    {it.code ? `[${it.code}] ` : ''}
                    {it.fullName || it.name} — Saldo: {it.currentQuantity ?? 0} {it.unit || 'UN'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {selectedStockItem && (
              <div
                className={`p-2.5 rounded-lg border text-xs flex items-center justify-between ${
                  hasSufficientStock
                    ? 'bg-emerald-950/40 border-emerald-600/40 text-emerald-300'
                    : 'bg-amber-950/40 border-amber-600/40 text-amber-300'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  {hasSufficientStock ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-400" />
                  )}
                  Saldo atual no almoxarifado:{' '}
                  <strong>
                    {selectedStockItem.currentQuantity ?? 0} {selectedStockItem.unit || 'UN'}
                  </strong>
                </span>
                {!hasSufficientStock && (
                  <span className="text-[11px] font-medium">Saldo insuficiente — seguirá para compras/cotação</span>
                )}
              </div>
            )}
          </div>

          {/* Nome e Código */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <Label className="text-xs text-gray-300 mb-1 block">Nome do Item / Material *</Label>
              <Input
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="Ex: Bateria Moura 150Ah, Filtro de Óleo, Lâmpada H7..."
                className="bg-seguranca-black border-gray-600 text-seguranca-lightgray text-sm"
                required
              />
            </div>
            <div>
              <Label className="text-xs text-gray-300 mb-1 block">Código / Serial</Label>
              <Input
                value={itemCode}
                onChange={(e) => setItemCode(e.target.value)}
                placeholder="Ex: BAT-001"
                className="bg-seguranca-black border-gray-600 text-seguranca-lightgray text-sm font-mono"
              />
            </div>
          </div>

          {/* Quantidade, Unidade, Urgência */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <Label className="text-xs text-gray-300 mb-1 block">Quantidade *</Label>
              <Input
                type="number"
                min={1}
                step={1}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                className="bg-seguranca-black border-gray-600 text-seguranca-lightgray text-sm"
                required
              />
            </div>
            <div>
              <Label className="text-xs text-gray-300 mb-1 block">Unidade</Label>
              <Input
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="bg-seguranca-black border-gray-600 text-seguranca-lightgray text-sm uppercase"
                placeholder="UN, PC, LT..."
              />
            </div>
            <div>
              <Label className="text-xs text-gray-300 mb-1 block">Urgência</Label>
              <Select value={urgency} onValueChange={(v: RequisitionUrgency) => setUrgency(v)}>
                <SelectTrigger className="bg-seguranca-black border-gray-600 text-seguranca-lightgray text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-seguranca-graphite border-gray-600 text-seguranca-lightgray">
                  <SelectItem value="NORMAL">Normal (72h)</SelectItem>
                  <SelectItem value="EMERGENCIA">🚨 Emergência (4h)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Veículo e OS (ambos opcionais) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-gray-300 mb-1 flex items-center gap-1.5">
                <Truck className="h-3.5 w-3.5 text-blue-400" />
                Veículo de Destino (Opcional)
              </Label>
              <Select
                value={selectedVehicleId || '__NONE__'}
                onValueChange={(v) => setSelectedVehicleId(v === '__NONE__' ? '' : v)}
              >
                <SelectTrigger className="bg-seguranca-black border-gray-600 text-seguranca-lightgray text-xs">
                  <SelectValue placeholder="Sem veículo específico (uso geral)" />
                </SelectTrigger>
                <SelectContent className="bg-seguranca-graphite border-gray-600 text-seguranca-lightgray max-h-60">
                  <SelectItem value="__NONE__" className="text-xs text-gray-400">
                    — Sem veículo específico (Uso Geral / Oficina) —
                  </SelectItem>
                  {vehicles.map((v) => (
                    <SelectItem key={v.id} value={v.id} className="text-xs">
                      {v.plate || v.placa} — {v.brand || v.marca || ''} {v.model || v.modelo || ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {allowWorkOrderLink && (
              <div>
                <Label className="text-xs text-gray-300 mb-1 block">
                  Ordem de Serviço / OS (Opcional — deixe vazio p/ Avulsa)
                </Label>
                <Select value={selectedWorkOrderId || '__NONE__'} onValueChange={handleWorkOrderChange}>
                  <SelectTrigger className="bg-seguranca-black border-gray-600 text-seguranca-lightgray text-xs">
                    <SelectValue placeholder="Requisição Avulsa (Sem OS)" />
                  </SelectTrigger>
                  <SelectContent className="bg-seguranca-graphite border-gray-600 text-seguranca-lightgray max-h-60">
                    <SelectItem value="__NONE__" className="text-xs text-amber-300 font-medium">
                      ✦ Requisição Avulsa (Sem OS)
                    </SelectItem>
                    {workOrders.map((wo) => (
                      <SelectItem key={wo.id} value={wo.id} className="text-xs">
                        #{wo.osNumber || wo.id.slice(0, 8)} · {wo.vehicle?.plate || 'N/D'} — {wo.title || 'Manutenção'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          {/* Departamento & Justificativa */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-gray-300 mb-1 flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-gray-400" />
                Departamento Solicitante
              </Label>
              <Select value={originDepartment} onValueChange={setOriginDepartment}>
                <SelectTrigger className="bg-seguranca-black border-gray-600 text-seguranca-lightgray text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-seguranca-graphite border-gray-600 text-seguranca-lightgray">
                  <SelectItem value="OPERATIONAL">⚙️ Operacional / Manutenção</SelectItem>
                  <SelectItem value="STOCK">📦 Estoque / Almoxarifado</SelectItem>
                  <SelectItem value="FROTA">🚌 Gestão de Frota</SelectItem>
                  <SelectItem value="RH_DP">👥 RH / Administrativo</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs text-gray-300 mb-1 block">Retirado / Recebido por</Label>
              <Input
                value={receivedByName}
                onChange={(e) => setReceivedByName(e.target.value)}
                placeholder="Nome de quem retirou o item"
                className="bg-seguranca-black border-gray-600 text-seguranca-lightgray text-xs"
              />
            </div>
          </div>

          <div>
            <Label className="text-xs text-gray-300 mb-1 block">Justificativa / Motivo da Requisição *</Label>
            <Textarea
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="Descreva o motivo da retirada/requisição do item..."
              className="bg-seguranca-black border-gray-600 text-seguranca-lightgray text-xs min-h-[68px]"
              required
            />
          </div>

          {/* Toggle de baixa imediata no estoque */}
          <div className="p-3 rounded-lg bg-emerald-950/30 border border-emerald-700/40 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-emerald-300">
                  Dar baixa imediata no estoque físico agora
                </p>
                <p className="text-[11px] text-gray-400">
                  {initialBattery
                    ? 'Deduz do estoque do almoxarifado e, se um veículo foi selecionado, já instala esta bateria no veículo.'
                    : 'Atualiza o saldo do estoque imediatamente e registra movimentação de saída. Desmarque para deixar pendente para separação no almoxarifado.'}
                </p>
              </div>
              <Switch checked={deductImmediately} onCheckedChange={setDeductImmediately} />
            </div>

            {deductImmediately && (
              <Input
                value={deliveryNotes}
                onChange={(e) => setDeliveryNotes(e.target.value)}
                placeholder="Observação opcional da retirada (ex: entregue no box 3 / garagem)..."
                className="bg-seguranca-black border-gray-700 text-xs text-seguranca-lightgray"
              />
            )}
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
              className="border-gray-600 text-gray-300 hover:bg-seguranca-black"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="bg-seguranca-yellow text-black hover:bg-yellow-500 font-semibold"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                  Processando...
                </>
              ) : deductImmediately ? (
                <>
                  <CheckCircle2 className="h-4 w-4 mr-1.5" />
                  Gerar Requisição & Baixar Estoque
                </>
              ) : (
                <>
                  <ClipboardList className="h-4 w-4 mr-1.5" />
                  Enviar Requisição ao Almoxarifado
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default StandaloneRequisitionModal;
