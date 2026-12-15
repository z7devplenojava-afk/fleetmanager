import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import api from '@/lib/axios';
import {
  materialRequisitionService,
  CreateRequisitionPayload,
  RequisitionUrgency,
} from '@/services/materialRequisitionService';
import { stockService } from '@/services/stockService';
import fleetService from '@/services/fleetService';
import fleetWorkOrderService, { FleetWorkOrder } from '@/services/fleetWorkOrderService';
import departmentService, { Department } from '@/services/departmentService';
import { VehicleBattery } from '@/services/vehicleBatteryService';
import {
  AlertTriangle,
  BatteryCharging,
  Building2,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Loader2,
  Package,
  Search,
  Truck,
  Wrench,
  X,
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
  /** ID de OS pré-selecionado (ex: ao abrir pela Área do Mecânico) */
  initialWorkOrderId?: string;
  /** ID do veículo pré-selecionado */
  initialVehicleId?: string;
  /** Exige informar o número da Ordem de Serviço */
  requireWorkOrder?: boolean;
  /** Valor inicial do toggle de baixa imediata no estoque */
  defaultDeductImmediately?: boolean;
  /** Título e descrição customizados do modal */
  modalTitle?: string;
  modalDescription?: string;
}

interface UnifiedCatalogItem {
  id: string;
  stockItemId?: string;
  code: string;
  name: string;
  unit: string;
  currentQuantity: number;
  description?: string;
  source: 'STOCK' | 'PRODUCT' | 'INVENTORY';
}

const normalizeText = (value?: string | null): string =>
  (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

const unwrapList = <T,>(raw: any): T[] => {
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.content)) return raw.content;
  if (Array.isArray(raw?.data)) return raw.data;
  if (Array.isArray(raw?.data?.content)) return raw.data.content;
  return [];
};

const FALLBACK_DEPARTMENTS: Department[] = [
  { id: 'OPERATIONAL', name: 'Operacional / Manutenção' },
  { id: 'STOCK', name: 'Estoque / Almoxarifado' },
  { id: 'FROTA', name: 'Gestão de Frota' },
  { id: 'RH_DP', name: 'RH / Administrativo' },
];

export const StandaloneRequisitionModal: React.FC<StandaloneRequisitionModalProps> = ({
  open,
  onOpenChange,
  onSuccess,
  initialBattery = null,
  initialStockItemId,
  allowWorkOrderLink = true,
  initialWorkOrderId,
  initialVehicleId,
  requireWorkOrder = false,
  defaultDeductImmediately,
  modalTitle,
  modalDescription,
}) => {
  const { toast } = useToast();
  const { user } = useAuth();

  const [loadingRefs, setLoadingRefs] = useState(false);
  const [searchingServerItems, setSearchingServerItems] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Listas vindas do banco de dados
  const [catalogItems, setCatalogItems] = useState<UnifiedCatalogItem[]>([]);
  const [serverSearchItems, setServerSearchItems] = useState<UnifiedCatalogItem[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [workOrders, setWorkOrders] = useState<FleetWorkOrder[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  // Controles de dropdowns inline pesquisáveis
  const [itemSearch, setItemSearch] = useState('');
  const [itemDropdownOpen, setItemDropdownOpen] = useState(false);

  const [vehicleSearch, setVehicleSearch] = useState('');
  const [vehicleDropdownOpen, setVehicleDropdownOpen] = useState(false);

  const [woSearch, setWoSearch] = useState('');
  const [woDropdownOpen, setWoDropdownOpen] = useState(false);

  const [deptSearch, setDeptSearch] = useState('');
  const [deptDropdownOpen, setDeptDropdownOpen] = useState(false);

  // Refs para fechar dropdown ao clicar fora
  const itemBoxRef = useRef<HTMLDivElement>(null);
  const vehicleBoxRef = useRef<HTMLDivElement>(null);
  const woBoxRef = useRef<HTMLDivElement>(null);
  const deptBoxRef = useRef<HTMLDivElement>(null);

  // Campos do formulário
  const [selectedCatalogItem, setSelectedCatalogItem] = useState<UnifiedCatalogItem | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [selectedWorkOrderId, setSelectedWorkOrderId] = useState<string>('');
  const [itemName, setItemName] = useState('');
  const [itemCode, setItemCode] = useState('');
  const [quantity, setQuantity] = useState<number>(1);
  const [unit, setUnit] = useState<string>('UN');
  const [urgency, setUrgency] = useState<RequisitionUrgency>('NORMAL');
  const [originDepartment, setOriginDepartment] = useState<string>('');
  const [justification, setJustification] = useState('');
  const [deductImmediately, setDeductImmediately] = useState<boolean>(true);
  const [receivedByName, setReceivedByName] = useState<string>('');
  const [deliveryNotes, setDeliveryNotes] = useState<string>('');

  // Fechar dropdowns ao clicar fora
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (itemBoxRef.current && !itemBoxRef.current.contains(target)) setItemDropdownOpen(false);
      if (vehicleBoxRef.current && !vehicleBoxRef.current.contains(target)) setVehicleDropdownOpen(false);
      if (woBoxRef.current && !woBoxRef.current.contains(target)) setWoDropdownOpen(false);
      if (deptBoxRef.current && !deptBoxRef.current.contains(target)) setDeptDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Carregar dados reais do banco de dados ao abrir o modal
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoadingRefs(true);

    Promise.all([
      stockService.getAllItems().catch(() => []),
      api.get('/api/products').then((r) => unwrapList<any>(r.data)).catch(() => []),
      api.get('/api/inventory-items/all').then((r) => unwrapList<any>(r.data)).catch(() => []),
      fleetService
        .getVehicles(true)
        .catch(() => api.get('/api/vehicles').then((r) => unwrapList<any>(r.data)).catch(() => [])),
      allowWorkOrderLink
        ? fleetWorkOrderService
            .findAll()
            .then((res) => unwrapList<FleetWorkOrder>(res))
            .catch(() => api.get('/api/fleet-work-orders').then((r) => unwrapList<FleetWorkOrder>(r.data)).catch(() => []))
        : Promise.resolve([]),
      departmentService
        .listActive()
        .then((res) => {
          const active = unwrapList<Department>(res);
          if (active.length > 0) return active;
          return departmentService.listAll().then((all) => unwrapList<Department>(all)).catch(() => []);
        })
        .catch(() => departmentService.listAll().then((all) => unwrapList<Department>(all)).catch(() => [])),
    ])
      .then(([rawStock, rawProducts, rawInventory, rawVehicles, rawWos, rawDepts]) => {
        if (cancelled) return;

        // Consolidar itens do estoque (priorizando stock_items, complementando com products e inventory_items)
        const mergedMap = new Map<string, UnifiedCatalogItem>();

        unwrapList<any>(rawStock).forEach((si) => {
          const name = (si.fullName || si.name || '').trim();
          if (!name) return;
          const code = (si.code || '').trim();
          const key = code ? `code:${normalizeText(code)}` : `name:${normalizeText(name)}`;
          mergedMap.set(key, {
            id: si.id,
            stockItemId: si.id,
            code,
            name,
            unit: si.unit || si.unitMeasure || 'UN',
            currentQuantity: Number(si.currentQuantity ?? 0),
            description: si.description || '',
            source: 'STOCK',
          });
        });

        unwrapList<any>(rawProducts).forEach((p) => {
          const name = (p.name || p.description || '').trim();
          if (!name) return;
          const code = (p.sku || p.code || '').trim();
          const key = code ? `code:${normalizeText(code)}` : `name:${normalizeText(name)}`;
          if (!mergedMap.has(key)) {
            mergedMap.set(key, {
              id: `prod-${p.id}`,
              code,
              name,
              unit: p.unit || p.unitOfMeasure || 'UN',
              currentQuantity: Number(p.currentStock ?? p.quantity ?? p.stockQuantity ?? 0),
              description: p.description || '',
              source: 'PRODUCT',
            });
          }
        });

        unwrapList<any>(rawInventory).forEach((inv) => {
          const name = (inv.itemName || inv.name || '').trim();
          if (!name) return;
          const code = (inv.code || inv.sku || '').trim();
          const key = code ? `code:${normalizeText(code)}` : `name:${normalizeText(name)}`;
          if (!mergedMap.has(key)) {
            mergedMap.set(key, {
              id: `inv-${inv.id}`,
              code,
              name,
              unit: inv.unit || 'UN',
              currentQuantity: Number(inv.quantity ?? inv.currentQuantity ?? 0),
              description: inv.brand || inv.description || '',
              source: 'INVENTORY',
            });
          }
        });

        const unifiedItems = Array.from(mergedMap.values()).sort((a, b) =>
          a.name.localeCompare(b.name, 'pt-BR')
        );
        const safeVehicles = unwrapList<any>(rawVehicles);
        const safeWos = unwrapList<FleetWorkOrder>(rawWos);
        const safeDepts = unwrapList<Department>(rawDepts);

        setCatalogItems(unifiedItems);
        setVehicles(safeVehicles);
        setWorkOrders(safeWos);
        setDepartments(safeDepts.length > 0 ? safeDepts : FALLBACK_DEPARTMENTS);

        if (initialWorkOrderId) {
          const matchedWo = safeWos.find((w) => w.id === initialWorkOrderId);
          const resolvedVehId = matchedWo?.vehicle?.id || matchedWo?.vehicleId || initialVehicleId;
          if (resolvedVehId) {
            setSelectedVehicleId(resolvedVehId);
          }
        }

        // Selecionar primeiro departamento do banco se ainda não escolhido
        setOriginDepartment((prev) => {
          if (prev) return prev;
          const list = safeDepts.length > 0 ? safeDepts : FALLBACK_DEPARTMENTS;
          const manut = list.find((d) =>
            normalizeText(d.name).includes('manut') || normalizeText(d.name).includes('operac')
          );
          return (manut || list[0])?.name || 'Operacional / Manutenção';
        });

        // Se abriu a partir de uma bateria específica, tentar vincular automaticamente o StockItem
        if (initialBattery) {
          let matchedItem: UnifiedCatalogItem | undefined;
          const notes = initialBattery.notes || '';
          const idMatch = notes.match(/\[STOCK_ITEM:([0-9a-fA-F-]+)\]/);
          if (idMatch) {
            matchedItem = unifiedItems.find((i) => i.stockItemId === idMatch[1]);
          }
          if (!matchedItem) {
            const codeMatch = notes.match(/Item:\s*([^\s[]+)/);
            if (codeMatch) {
              matchedItem = unifiedItems.find(
                (i) => normalizeText(i.code) === normalizeText(codeMatch[1])
              );
            }
          }
          if (!matchedItem && initialBattery.model) {
            const mNorm = normalizeText(initialBattery.model);
            matchedItem = unifiedItems.find((i) => normalizeText(i.name).includes(mNorm));
          }
          if (matchedItem) {
            setSelectedCatalogItem(matchedItem);
          }
        } else if (initialStockItemId) {
          const found = unifiedItems.find(
            (i) => i.stockItemId === initialStockItemId || i.id === initialStockItemId
          );
          if (found) {
            setSelectedCatalogItem(found);
            setItemName(found.name);
            setItemCode(found.code);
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

  // Busca complementar no servidor (/api/stock/items/search) quando usuário digita 2+ caracteres
  useEffect(() => {
    if (!open) return;
    const term = itemSearch.trim();
    if (term.length < 2) {
      setServerSearchItems([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      setSearchingServerItems(true);
      stockService
        .searchItems({ searchTerm: term }, 0, 50)
        .then((page) => {
          if (cancelled) return;
          const list = unwrapList<any>(page).map((si) => ({
            id: si.id,
            stockItemId: si.id,
            code: (si.code || '').trim(),
            name: (si.fullName || si.name || '').trim(),
            unit: si.unit || si.unitMeasure || 'UN',
            currentQuantity: Number(si.currentQuantity ?? 0),
            description: si.description || '',
            source: 'STOCK' as const,
          }));
          setServerSearchItems(list);
        })
        .catch(() => {
          if (!cancelled) setServerSearchItems([]);
        })
        .finally(() => {
          if (!cancelled) setSearchingServerItems(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, itemSearch]);

  // Reset / Pré-preenchimento ao abrir o modal
  useEffect(() => {
    if (!open) return;
    setItemSearch('');
    setItemDropdownOpen(false);
    setVehicleSearch('');
    setVehicleDropdownOpen(false);
    setWoSearch('');
    setWoDropdownOpen(false);
    setDeptSearch('');
    setDeptDropdownOpen(false);
    setSelectedWorkOrderId(initialWorkOrderId || '');
    setSelectedVehicleId(initialVehicleId || initialBattery?.vehicleId || '');
    setUrgency('NORMAL');
    setOriginDepartment(requireWorkOrder ? 'Operacional / Manutenção' : '');
    setReceivedByName((user as any)?.name || (user as any)?.username || '');
    setDeliveryNotes('');
    setDeductImmediately(defaultDeductImmediately !== undefined ? defaultDeductImmediately : !requireWorkOrder);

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
      setSelectedCatalogItem(null);
      setItemName(label || `Bateria ${initialBattery.batteryCode || ''}`.trim());
      setItemCode(initialBattery.batteryCode || initialBattery.serialNumber || '');
      setQuantity(1);
      setUnit('UN');
      setJustification(
        `Requisição avulsa da bateria ${initialBattery.batteryCode || initialBattery.serialNumber || ''} (${initialBattery.brand || ''} ${initialBattery.capacity || ''}) para aplicação na frota.`.trim()
      );
    } else {
      setSelectedCatalogItem(null);
      setItemName('');
      setItemCode('');
      setQuantity(1);
      setUnit('UN');
      setJustification('');
    }
  }, [open, initialBattery, initialStockItemId, initialWorkOrderId, initialVehicleId, requireWorkOrder, defaultDeductImmediately, user]);

  // Lista combinada e filtrada (sem acento) de itens do estoque
  const filteredCatalogItems = useMemo(() => {
    const q = normalizeText(itemSearch);
    const byId = new Map<string, UnifiedCatalogItem>();
    catalogItems.forEach((it) => byId.set(it.id, it));
    serverSearchItems.forEach((it) => byId.set(it.id, it));
    const all = Array.from(byId.values());

    if (!q) return all.slice(0, 60);
    return all
      .filter((i) => {
        const hay = normalizeText(`${i.name} ${i.code} ${i.description || ''}`);
        return hay.includes(q);
      })
      .slice(0, 60);
  }, [catalogItems, serverSearchItems, itemSearch]);

  // Lista filtrada de veículos
  const filteredVehicles = useMemo(() => {
    const q = normalizeText(vehicleSearch);
    if (!q) return vehicles.slice(0, 60);
    return vehicles
      .filter((v) => {
        const hay = normalizeText(
          `${v.plate || v.placa || ''} ${v.fleetNumber || v.prefixo || ''} ${v.brand || v.marca || ''} ${v.model || v.modelo || ''}`
        );
        return hay.includes(q);
      })
      .slice(0, 60);
  }, [vehicles, vehicleSearch]);

  // Lista filtrada de OSs
  const filteredWorkOrders = useMemo(() => {
    const q = normalizeText(woSearch);
    if (!q) return workOrders.slice(0, 60);
    return workOrders
      .filter((wo) => {
        const plate = wo.vehicle?.plate || (wo as any).vehiclePlate || '';
        const model = wo.vehicle?.model || (wo as any).vehicleModel || '';
        const hay = normalizeText(`${wo.osNumber || wo.id} ${plate} ${model} ${wo.title || ''} ${(wo as any).description || ''}`);
        return hay.includes(q);
      })
      .slice(0, 60);
  }, [workOrders, woSearch]);

  // Lista filtrada de departamentos
  const filteredDepartments = useMemo(() => {
    const q = normalizeText(deptSearch);
    if (!q) return departments;
    return departments.filter((d) =>
      normalizeText(`${d.name} ${d.description || ''}`).includes(q)
    );
  }, [departments, deptSearch]);

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) || null,
    [vehicles, selectedVehicleId]
  );

  const selectedWorkOrder = useMemo(
    () => workOrders.find((w) => w.id === selectedWorkOrderId) || null,
    [workOrders, selectedWorkOrderId]
  );

  const handleSelectCatalogItem = (item: UnifiedCatalogItem | null) => {
    setSelectedCatalogItem(item);
    setItemDropdownOpen(false);
    if (item) {
      setItemName(item.name);
      setItemCode(item.code || '');
      setUnit(item.unit || 'UN');
      setItemSearch(item.code ? `[${item.code}] ${item.name}` : item.name);
      if (item.currentQuantity < quantity) {
        setDeductImmediately(false);
      }
    } else {
      setItemSearch('');
    }
  };

  const handleSelectWorkOrder = (wo: FleetWorkOrder | null) => {
    setWoDropdownOpen(false);
    if (!wo) {
      setSelectedWorkOrderId('');
      setWoSearch('');
      return;
    }
    setSelectedWorkOrderId(wo.id);
    setWoSearch(`#${wo.osNumber || wo.id.slice(0, 8)} · ${wo.vehicle?.plate || (wo as any).vehiclePlate || 'N/D'}`);
    const woVehId = wo.vehicle?.id || wo.vehicleId;
    if (woVehId) {
      setSelectedVehicleId(woVehId);
    }
  };

  const hasSufficientStock =
    !selectedCatalogItem || selectedCatalogItem.currentQuantity >= (Number(quantity) || 1);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (requireWorkOrder && !selectedWorkOrderId) {
      toast({
        title: 'Número da OS obrigatório',
        description: 'Informe ou selecione o número da Ordem de Serviço para vincular a requisição ao histórico do veículo.',
        variant: 'destructive',
      });
      return;
    }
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
        vehicleId: selectedVehicleId || undefined,
        stockItemId: selectedCatalogItem?.stockItemId || undefined,
        batteryId: initialBattery?.id || undefined,
        itemName: itemName.trim(),
        itemCode: itemCode.trim() || undefined,
        quantity: Number(quantity) || 1,
        unit: unit.trim() || 'UN',
        urgency,
        justification: justification.trim(),
        originDepartment: originDepartment.trim() || 'OPERATIONAL',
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
          : selectedWorkOrder
          ? `Requisição ${created.requisitionNumber} vinculada à OS #${selectedWorkOrder.osNumber || selectedWorkOrder.id.slice(0, 8)} e ao histórico do veículo.`
          : `Requisição ${created.requisitionNumber} registrada no Almoxarifado.`,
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
            {modalTitle || (initialBattery ? 'Requisição Avulsa de Bateria' : requireWorkOrder ? 'Requisição de Peças ao Almoxarifado (OS)' : 'Nova Requisição Avulsa ao Almoxarifado')}
          </DialogTitle>
          <DialogDescription className="text-gray-400 text-xs">
            {modalDescription || (requireWorkOrder
              ? 'Informe o número da Ordem de Serviço (OS) e as peças necessárias. Toda requisição vinculada à OS fica registrada no Almoxarifado e no Histórico do Veículo.'
              : 'Solicite baterias ou qualquer material do estoque sem necessidade obrigatória de OS. Toda requisição é listada no Almoxarifado e atualiza o saldo de estoque.')}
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
          {/* 1. ITEM DO ALMOXARIFADO / ESTOQUE (Combobox Inline Pesquisável no Banco) */}
          <div className="space-y-1.5" ref={itemBoxRef}>
            <div className="flex items-center justify-between">
              <Label className="text-xs text-gray-300 flex items-center gap-1.5">
                <Package className="h-3.5 w-3.5 text-emerald-400" />
                Item do Almoxarifado / Estoque {initialBattery ? '(Vínculo para baixa de saldo)' : '(Buscar no banco)'}
              </Label>
              <span className="text-[11px] text-gray-400">
                {loadingRefs ? 'Carregando...' : `${catalogItems.length} item(ns) no banco`}
              </span>
            </div>

            <div className="relative">
              <Search className="h-3.5 w-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={itemSearch}
                onFocus={() => setItemDropdownOpen(true)}
                onChange={(e) => {
                  setItemSearch(e.target.value);
                  setItemDropdownOpen(true);
                  if (selectedCatalogItem) setSelectedCatalogItem(null);
                }}
                placeholder="Digite nome ou código do item (ex: abraçadeira, bateria, filtro) ou clique para listar..."
                className="pl-8 pr-16 bg-seguranca-black border-gray-600 text-xs text-seguranca-lightgray h-9"
              />
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {(loadingRefs || searchingServerItems) && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-seguranca-yellow" />
                )}
                {(itemSearch || selectedCatalogItem) && (
                  <button
                    type="button"
                    onClick={() => handleSelectCatalogItem(null)}
                    className="p-0.5 text-gray-400 hover:text-white"
                    title="Limpar seleção"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setItemDropdownOpen((v) => !v)}
                  className="p-0.5 text-gray-400 hover:text-white"
                  title="Mostrar lista"
                >
                  <ChevronDown className="h-4 w-4" />
                </button>
              </div>

              {itemDropdownOpen && (
                <div className="absolute z-50 left-0 right-0 mt-1 max-h-60 overflow-y-auto rounded-lg border border-gray-600 bg-seguranca-black shadow-2xl divide-y divide-gray-800">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCatalogItem(null);
                      setItemDropdownOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs text-gray-400 hover:bg-gray-800/80 transition-colors"
                  >
                    — Digitar item manualmente / fora do catálogo —
                  </button>
                  {loadingRefs && filteredCatalogItems.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-gray-400 flex items-center justify-center gap-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-seguranca-yellow" />
                      Buscando itens no banco de dados...
                    </div>
                  ) : filteredCatalogItems.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-gray-400">
                      Nenhum item encontrado para &quot;{itemSearch}&quot;. Você pode digitar o nome manualmente abaixo.
                    </div>
                  ) : (
                    filteredCatalogItems.map((it) => (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() => handleSelectCatalogItem(it)}
                        className={`w-full text-left px-3 py-2 hover:bg-gray-800 transition-colors flex items-center justify-between gap-2 text-xs ${
                          selectedCatalogItem?.id === it.id ? 'bg-emerald-950/50 text-emerald-200' : 'text-gray-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-medium truncate">
                            {it.code && <span className="font-mono text-amber-300 mr-1.5">[{it.code}]</span>}
                            {it.name}
                          </div>
                          {it.description && (
                            <div className="text-[11px] text-gray-400 truncate">{it.description}</div>
                          )}
                        </div>
                        <Badge
                          variant="outline"
                          className={`shrink-0 text-[10px] ${
                            it.currentQuantity > 0
                              ? 'border-emerald-500/50 text-emerald-300 bg-emerald-500/10'
                              : 'border-amber-500/50 text-amber-300 bg-amber-500/10'
                          }`}
                        >
                          Saldo: {it.currentQuantity} {it.unit}
                        </Badge>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {selectedCatalogItem && (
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
                    {selectedCatalogItem.currentQuantity} {selectedCatalogItem.unit}
                  </strong>
                </span>
                {!hasSufficientStock && (
                  <span className="text-[11px] font-medium">Saldo insuficiente — seguirá para compras/cotação</span>
                )}
              </div>
            )}
          </div>

          {/* 2. NOME E CÓDIGO */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <Label className="text-xs text-gray-300 mb-1 block">Nome do Item / Material *</Label>
              <Input
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="Ex: Bateria Moura 150Ah, Abraçadeira, Filtro de Óleo..."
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

          {/* 3. QUANTIDADE, UNIDADE E URGÊNCIA */}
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

          {/* 4. VEÍCULO DE DESTINO & ORDEM DE SERVIÇO (Comboboxes Inline do Banco) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Veículo de Destino */}
            <div ref={vehicleBoxRef} className="relative">
              <div className="flex items-center justify-between mb-1">
                <Label className="text-xs text-gray-300 flex items-center gap-1.5">
                  <Truck className="h-3.5 w-3.5 text-blue-400" />
                  Veículo de Destino (Opcional)
                </Label>
                <span className="text-[10px] text-gray-400">{vehicles.length} veículo(s)</span>
              </div>
              <div className="relative">
                <Input
                  value={
                    vehicleDropdownOpen
                      ? vehicleSearch
                      : selectedVehicle
                      ? `${selectedVehicle.plate || selectedVehicle.placa} — ${selectedVehicle.brand || selectedVehicle.marca || ''} ${selectedVehicle.model || selectedVehicle.modelo || ''}`.trim()
                      : ''
                  }
                  onFocus={() => {
                    setVehicleSearch('');
                    setVehicleDropdownOpen(true);
                  }}
                  onChange={(e) => {
                    setVehicleSearch(e.target.value);
                    setVehicleDropdownOpen(true);
                  }}
                  placeholder="— Sem veículo específico (clique p/ buscar placa) —"
                  className="pr-12 bg-seguranca-black border-gray-600 text-seguranca-lightgray text-xs h-9"
                />
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  {selectedVehicleId && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedVehicleId('');
                        setVehicleSearch('');
                      }}
                      className="p-0.5 text-gray-400 hover:text-white"
                      title="Remover veículo"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setVehicleDropdownOpen((v) => !v)}
                    className="p-0.5 text-gray-400 hover:text-white"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {vehicleDropdownOpen && (
                <div className="absolute z-50 left-0 right-0 mt-1 max-h-56 overflow-y-auto rounded-lg border border-gray-600 bg-seguranca-black shadow-2xl divide-y divide-gray-800">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedVehicleId('');
                      setVehicleSearch('');
                      setVehicleDropdownOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs text-gray-400 hover:bg-gray-800"
                  >
                    — Sem veículo específico (Uso Geral / Oficina) —
                  </button>
                  {loadingRefs && filteredVehicles.length === 0 ? (
                    <div className="px-3 py-3 text-center text-xs text-gray-400">Carregando veículos...</div>
                  ) : filteredVehicles.length === 0 ? (
                    <div className="px-3 py-3 text-center text-xs text-gray-400">Nenhum veículo encontrado</div>
                  ) : (
                    filteredVehicles.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => {
                          setSelectedVehicleId(v.id);
                          setVehicleSearch('');
                          setVehicleDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2 text-xs hover:bg-gray-800 flex items-center justify-between gap-2 ${
                          selectedVehicleId === v.id ? 'bg-blue-950/50 text-blue-200' : 'text-gray-200'
                        }`}
                      >
                        <span className="truncate">
                          <strong className="font-mono text-seguranca-yellow">{v.plate || v.placa}</strong>
                          {(v.fleetNumber || v.prefixo) ? ` [Frota ${v.fleetNumber || v.prefixo}]` : ''}
                          {' — '}
                          {v.brand || v.marca || ''} {v.model || v.modelo || ''}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Ordem de Serviço (OS) */}
            {(allowWorkOrderLink || requireWorkOrder) && (
              <div ref={woBoxRef} className="relative">
                <div className="flex items-center justify-between mb-1">
                  <Label className="text-xs text-gray-300 flex items-center gap-1.5">
                    <Wrench className="h-3.5 w-3.5 text-amber-400" />
                    {requireWorkOrder ? 'Ordem de Serviço / Número da OS *' : 'Ordem de Serviço / OS (Opcional)'}
                  </Label>
                  <span className="text-[10px] text-gray-400">{workOrders.length} OS(s)</span>
                </div>
                <div className="relative">
                  <Input
                    value={
                      woDropdownOpen
                        ? woSearch
                        : selectedWorkOrder
                        ? `#${selectedWorkOrder.osNumber || selectedWorkOrder.id.slice(0, 8)} · ${selectedWorkOrder.vehicle?.plate || (selectedWorkOrder as any).vehiclePlate || 'N/D'}`
                        : ''
                    }
                    onFocus={() => {
                      setWoSearch('');
                      setWoDropdownOpen(true);
                    }}
                    onChange={(e) => {
                      setWoSearch(e.target.value);
                      setWoDropdownOpen(true);
                    }}
                    placeholder={requireWorkOrder
                      ? 'Informe ou busque o número da OS (ex: OS-2026-000032)...'
                      : '✦ Requisição Avulsa (Sem OS) — clique p/ buscar OS'}
                    className="pr-12 bg-seguranca-black border-gray-600 text-seguranca-lightgray text-xs h-9"
                  />
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    {selectedWorkOrderId && (
                      <button
                        type="button"
                        onClick={() => handleSelectWorkOrder(null)}
                        className="p-0.5 text-gray-400 hover:text-white"
                        title={requireWorkOrder ? 'Limpar seleção da OS' : 'Deixar como Requisição Avulsa'}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setWoDropdownOpen((v) => !v)}
                      className="p-0.5 text-gray-400 hover:text-white"
                    >
                      <ChevronDown className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {woDropdownOpen && (
                  <div className="absolute z-50 left-0 right-0 mt-1 max-h-56 overflow-y-auto rounded-lg border border-gray-600 bg-seguranca-black shadow-2xl divide-y divide-gray-800">
                    {!requireWorkOrder && (
                      <button
                        type="button"
                        onClick={() => handleSelectWorkOrder(null)}
                        className="w-full text-left px-3 py-2 text-xs text-emerald-300 font-medium hover:bg-gray-800"
                      >
                        ✦ Requisição Avulsa (Sem Ordem de Serviço)
                      </button>
                    )}
                    {loadingRefs && filteredWorkOrders.length === 0 ? (
                      <div className="px-3 py-3 text-center text-xs text-gray-400">Carregando OSs...</div>
                    ) : filteredWorkOrders.length === 0 ? (
                      <div className="px-3 py-3 text-center text-xs text-gray-400">Nenhuma OS encontrada</div>
                    ) : (
                      filteredWorkOrders.map((wo) => (
                        <button
                          key={wo.id}
                          type="button"
                          onClick={() => handleSelectWorkOrder(wo)}
                          className={`w-full text-left px-3 py-2 text-xs hover:bg-gray-800 ${
                            selectedWorkOrderId === wo.id ? 'bg-amber-950/50 text-amber-200' : 'text-gray-200'
                          }`}
                        >
                          <div className="font-mono font-semibold text-amber-300">
                            #{wo.osNumber || wo.id.slice(0, 8)} · {wo.vehicle?.plate || (wo as any).vehiclePlate || 'Sem placa'}
                          </div>
                          <div className="text-[11px] text-gray-400 truncate">
                            {wo.title || (wo as any).description || 'Manutenção'} {wo.status ? `(${wo.status})` : ''}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 5. DEPARTAMENTO SOLICITANTE (Do Banco de Dados) & RETIRADO POR */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div ref={deptBoxRef} className="relative">
              <div className="flex items-center justify-between mb-1">
                <Label className="text-xs text-gray-300 flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-gray-400" />
                  Departamento Solicitante
                </Label>
                <span className="text-[10px] text-gray-400">{departments.length} dept(s)</span>
              </div>
              <div className="relative">
                <Input
                  value={deptDropdownOpen ? deptSearch : originDepartment}
                  onFocus={() => {
                    setDeptSearch('');
                    setDeptDropdownOpen(true);
                  }}
                  onChange={(e) => {
                    setDeptSearch(e.target.value);
                    setOriginDepartment(e.target.value);
                    setDeptDropdownOpen(true);
                  }}
                  placeholder="Selecione ou busque o departamento..."
                  className="pr-8 bg-seguranca-black border-gray-600 text-seguranca-lightgray text-xs h-9"
                />
                <button
                  type="button"
                  onClick={() => setDeptDropdownOpen((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-gray-400 hover:text-white"
                >
                  <ChevronDown className="h-4 w-4" />
                </button>
              </div>

              {deptDropdownOpen && (
                <div className="absolute z-50 left-0 right-0 mt-1 max-h-48 overflow-y-auto rounded-lg border border-gray-600 bg-seguranca-black shadow-2xl divide-y divide-gray-800">
                  {filteredDepartments.length === 0 ? (
                    <div className="px-3 py-3 text-center text-xs text-gray-400">Nenhum departamento encontrado</div>
                  ) : (
                    filteredDepartments.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => {
                          setOriginDepartment(d.name);
                          setDeptSearch('');
                          setDeptDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2 text-xs hover:bg-gray-800 ${
                          originDepartment === d.name ? 'bg-seguranca-yellow/15 text-seguranca-yellow font-semibold' : 'text-gray-200'
                        }`}
                      >
                        <div>{d.name}</div>
                        {d.description && (
                          <div className="text-[10px] text-gray-400 truncate">{d.description}</div>
                        )}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <div>
              <Label className="text-xs text-gray-300 mb-1 block">Retirado / Recebido por</Label>
              <Input
                value={receivedByName}
                onChange={(e) => setReceivedByName(e.target.value)}
                placeholder="Nome de quem retirou o item"
                className="bg-seguranca-black border-gray-600 text-seguranca-lightgray text-xs h-9"
              />
            </div>
          </div>

          {/* 6. JUSTIFICATIVA */}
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

          {/* 7. TOGGLE DE BAIXA IMEDIATA NO ESTOQUE */}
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
