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
  MaterialRequisition,
  RequisitionUrgency,
  StockItemAvailability,
  getRequisitionStatusDisplay,
} from '@/services/materialRequisitionService';
import {
  canDeductStockFromUser,
  mergeMaintenanceDepartments,
} from '@/constants/maintenanceDepartments';
import { stockService } from '@/services/stockService';
import fleetService from '@/services/fleetService';
import fleetWorkOrderService, { FleetWorkOrder } from '@/services/fleetWorkOrderService';
import departmentService, { Department } from '@/services/departmentService';
import { employeeService } from '@/services/employeeService';
import { VehicleBattery } from '@/services/vehicleBatteryService';
import {
  AlertTriangle,
  BatteryCharging,
  Building2,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  FileText,
  Loader2,
  Lock,
  Package,
  Plus,
  Search,
  ShoppingCart,
  Truck,
  User as UserIcon,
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
  /** Requisição existente para edição */
  initialRequisition?: MaterialRequisition | null;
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

const INITIAL_DEPARTMENTS: Department[] = mergeMaintenanceDepartments([]).map((d) => ({
  id: d.value,
  name: d.label,
}));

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
  initialRequisition = null,
  modalTitle,
  modalDescription,
}) => {
  const isEditing = Boolean(initialRequisition?.id);
  const { toast } = useToast();
  const { user } = useAuth();
  const canDeductStock = useMemo(() => canDeductStockFromUser(user), [user]);

  const [loadingRefs, setLoadingRefs] = useState(false);
  const [searchingServerItems, setSearchingServerItems] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [createdRequisition, setCreatedRequisition] = useState<MaterialRequisition | null>(null);
  const [openingPdf, setOpeningPdf] = useState(false);

  // Listas vindas do banco de dados
  const [catalogItems, setCatalogItems] = useState<UnifiedCatalogItem[]>([]);
  const [serverSearchItems, setServerSearchItems] = useState<UnifiedCatalogItem[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [workOrders, setWorkOrders] = useState<FleetWorkOrder[]>([]);
  const [departments, setDepartments] = useState<Department[]>(INITIAL_DEPARTMENTS);
  const [employees, setEmployees] = useState<any[]>([]);
  const [stockAvailability, setStockAvailability] = useState<StockItemAvailability | null>(null);
  const [checkingAvailability, setCheckingAvailability] = useState(false);
  const [requestPurchase, setRequestPurchase] = useState(false);

  // Controles de dropdowns inline pesquisáveis
  const [itemSearch, setItemSearch] = useState('');
  const [itemDropdownOpen, setItemDropdownOpen] = useState(false);
  const [itemNameDropdownOpen, setItemNameDropdownOpen] = useState(false);

  const [vehicleSearch, setVehicleSearch] = useState('');
  const [vehicleDropdownOpen, setVehicleDropdownOpen] = useState(false);

  const [woSearch, setWoSearch] = useState('');
  const [woDropdownOpen, setWoDropdownOpen] = useState(false);

  const [deptSearch, setDeptSearch] = useState('');
  const [deptDropdownOpen, setDeptDropdownOpen] = useState(false);

  const [requesterSearch, setRequesterSearch] = useState('');
  const [requesterDropdownOpen, setRequesterDropdownOpen] = useState(false);

  // Refs para fechar dropdown ao clicar fora
  const itemBoxRef = useRef<HTMLDivElement>(null);
  const itemNameBoxRef = useRef<HTMLDivElement>(null);
  const vehicleBoxRef = useRef<HTMLDivElement>(null);
  const woBoxRef = useRef<HTMLDivElement>(null);
  const deptBoxRef = useRef<HTMLDivElement>(null);
  const requesterBoxRef = useRef<HTMLDivElement>(null);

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
      if (itemNameBoxRef.current && !itemNameBoxRef.current.contains(target)) setItemNameDropdownOpen(false);
      if (vehicleBoxRef.current && !vehicleBoxRef.current.contains(target)) setVehicleDropdownOpen(false);
      if (woBoxRef.current && !woBoxRef.current.contains(target)) setWoDropdownOpen(false);
      if (deptBoxRef.current && !deptBoxRef.current.contains(target)) setDeptDropdownOpen(false);
      if (requesterBoxRef.current && !requesterBoxRef.current.contains(target)) setRequesterDropdownOpen(false);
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
      employeeService.getAllEmployees().then((res) => unwrapList<any>(res)).catch(() => []),
    ])
      .then(([rawStock, rawProducts, rawInventory, rawVehicles, rawWos, rawDepts, rawEmployees]) => {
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

        const mergedDepts: Department[] = mergeMaintenanceDepartments(safeDepts).map((d) => ({
          id: d.value,
          name: d.label,
        }));

        setCatalogItems(unifiedItems);
        setVehicles(safeVehicles);
        setWorkOrders(safeWos);
        setDepartments(mergedDepts);
        const safeEmployees = unwrapList<any>(rawEmployees)
          .filter((emp) => (emp?.name || emp?.fullName) && String(emp?.status || '').toUpperCase() !== 'TERMINATED')
          .sort((a, b) => String(a.name || a.fullName || '').localeCompare(String(b.name || b.fullName || ''), 'pt-BR'));
        setEmployees(safeEmployees);

        if (initialWorkOrderId) {
          const matchedWo = safeWos.find((w) => w.id === initialWorkOrderId);
          const resolvedVehId = matchedWo?.vehicle?.id || matchedWo?.vehicleId || initialVehicleId;
          if (resolvedVehId) {
            setSelectedVehicleId(resolvedVehId);
          }
          if ((matchedWo as any)?.maintenanceDepartment) {
            setOriginDepartment((matchedWo as any).maintenanceDepartment);
          }
        }

        // Selecionar departamento padrão se ainda não escolhido
        setOriginDepartment((prev) => {
          if (prev) return prev;
          const manut = mergedDepts.find((d) =>
            normalizeText(d.name).includes('manutencao mecanica') || normalizeText(d.name).includes('manut')
          );
          return (manut || mergedDepts[0])?.name || 'Manutenção Mecânica';
        });

        // Se abriu a partir de uma bateria específica, tentar vincular automaticamente o StockItem
        if (initialRequisition) {
          const matchedCatalog = unifiedItems.find(
            (i) =>
              (initialRequisition.stockItemId && i.stockItemId === initialRequisition.stockItemId) ||
              (initialRequisition.itemCode && normalizeText(i.code) === normalizeText(initialRequisition.itemCode))
          );
          if (matchedCatalog) {
            setSelectedCatalogItem(matchedCatalog);
          }
          if (initialRequisition.workOrderId && !initialRequisition.vehicleId) {
            const matchedWo = safeWos.find((w) => w.id === initialRequisition.workOrderId);
            const woVehId = matchedWo?.vehicle?.id || matchedWo?.vehicleId;
            if (woVehId) setSelectedVehicleId(woVehId);
          }
        } else if (initialBattery) {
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
  }, [open, initialBattery, initialStockItemId, initialRequisition, allowWorkOrderLink]);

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

  // Verifica saldo livre e reservas exclusivas ao selecionar item do catálogo
  useEffect(() => {
    if (!open || !selectedCatalogItem?.stockItemId) {
      setStockAvailability(null);
      setCheckingAvailability(false);
      return;
    }
    let cancelled = false;
    setCheckingAvailability(true);
    materialRequisitionService
      .checkAvailability(selectedCatalogItem.stockItemId)
      .then((avail) => {
        if (cancelled) return;
        setStockAvailability(avail);
        const free = Number(avail.availableFreeQuantity ?? 0);
        const reqQty = Number(quantity) || 1;
        if (free < reqQty) {
          setDeductImmediately(false);
          setRequestPurchase(true);
        } else {
          setRequestPurchase(false);
        }
      })
      .catch(() => {
        if (!cancelled) setStockAvailability(null);
      })
      .finally(() => {
        if (!cancelled) setCheckingAvailability(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, selectedCatalogItem?.stockItemId]);

  // Reset / Pré-preenchimento ao abrir o modal
  useEffect(() => {
    if (!open) return;
    setCreatedRequisition(null);
    setStockAvailability(null);
    setRequestPurchase(false);
    setItemSearch('');
    setItemDropdownOpen(false);
    setItemNameDropdownOpen(false);
    setVehicleSearch('');
    setVehicleDropdownOpen(false);
    setWoSearch('');
    setWoDropdownOpen(false);
    setDeptSearch('');
    setDeptDropdownOpen(false);
    setRequesterSearch('');
    setRequesterDropdownOpen(false);

    if (initialRequisition) {
      setSelectedWorkOrderId(initialRequisition.workOrderId || '');
      setSelectedVehicleId(initialRequisition.vehicleId || '');
      setUrgency(initialRequisition.urgency || 'NORMAL');
      setOriginDepartment(initialRequisition.originDepartment || 'Manutenção Mecânica');
      setReceivedByName(initialRequisition.requesterName || (user as any)?.name || (user as any)?.username || '');
      setDeliveryNotes(initialRequisition.deliveryNotes || '');
      setDeductImmediately(false);
      setSelectedCatalogItem(null);
      setItemName(initialRequisition.itemName || '');
      setItemCode(initialRequisition.itemCode || '');
      setQuantity(Number(initialRequisition.quantity) || 1);
      setUnit(initialRequisition.unit || 'UN');
      setJustification(initialRequisition.justification || '');
      return;
    }

    setSelectedWorkOrderId(initialWorkOrderId || '');
    setSelectedVehicleId(initialVehicleId || initialBattery?.vehicleId || '');
    setUrgency('NORMAL');
    setOriginDepartment(requireWorkOrder ? 'Manutenção Mecânica' : '');
    setReceivedByName((user as any)?.name || (user as any)?.username || '');
    setDeliveryNotes('');
    setDeductImmediately(
      canDeductStock
        ? (defaultDeductImmediately !== undefined ? defaultDeductImmediately : !requireWorkOrder)
        : false
    );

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
  }, [open, initialRequisition, initialBattery, initialStockItemId, initialWorkOrderId, initialVehicleId, requireWorkOrder, defaultDeductImmediately, user]);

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

  const loggedUserDisplayName = useMemo(
    () => ((user as any)?.name || (user as any)?.username || '').trim(),
    [user]
  );

  // Lista filtrada de funcionários para seleção do Requerente
  const filteredEmployees = useMemo(() => {
    const q = normalizeText(requesterSearch);
    if (!q) return employees.slice(0, 60);
    return employees
      .filter((emp) => {
        const empName = emp.name || emp.fullName || '';
        const empDoc = emp.registrationNumber || emp.cpf || emp.document || '';
        const empPos = emp.position?.name || emp.positionName || emp.positionDescription || emp.cargo || '';
        return normalizeText(`${empName} ${empDoc} ${empPos}`).includes(q);
      })
      .slice(0, 60);
  }, [employees, requesterSearch]);

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) || null,
    [vehicles, selectedVehicleId]
  );

  const selectedWorkOrder = useMemo(
    () => workOrders.find((w) => w.id === selectedWorkOrderId) || null,
    [workOrders, selectedWorkOrderId]
  );

  const resolvedVehicleLabel = useMemo(() => {
    if (selectedVehicle) {
      return `${selectedVehicle.plate || selectedVehicle.placa} — ${selectedVehicle.brand || selectedVehicle.marca || ''} ${selectedVehicle.model || selectedVehicle.modelo || ''}`.trim();
    }
    const woVehPlate = selectedWorkOrder?.vehicle?.plate || (selectedWorkOrder as any)?.vehiclePlate;
    const woVehModel = selectedWorkOrder?.vehicle?.model || (selectedWorkOrder as any)?.vehicleModel || '';
    if (woVehPlate) {
      return `${woVehPlate}${woVehModel ? ` — ${woVehModel}` : ''}`.trim();
    }
    return '';
  }, [selectedVehicle, selectedWorkOrder]);

  const handleSelectCatalogItem = (item: UnifiedCatalogItem | null) => {
    setSelectedCatalogItem(item);
    setItemDropdownOpen(false);
    setItemNameDropdownOpen(false);
    if (item) {
      setItemName(item.name);
      setItemCode(item.code || '');
      setUnit(item.unit || 'UN');
      setItemSearch(item.code ? `[${item.code}] ${item.name}` : item.name);
      if (item.currentQuantity < quantity) {
        setDeductImmediately(false);
        setRequestPurchase(true);
      }
    } else {
      setItemSearch('');
      setStockAvailability(null);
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
    if ((wo as any).maintenanceDepartment) {
      setOriginDepartment((wo as any).maintenanceDepartment);
    }
  };

  const freeStockQty = stockAvailability
    ? Number(stockAvailability.availableFreeQuantity ?? 0)
    : selectedCatalogItem
    ? selectedCatalogItem.currentQuantity
    : 0;

  const hasSufficientStock = !selectedCatalogItem
    ? false
    : freeStockQty >= (Number(quantity) || 1);

  const isReservedByAnother = Boolean(
    selectedCatalogItem &&
      stockAvailability &&
      !hasSufficientStock &&
      (stockAvailability.activeReservations?.length || 0) > 0
  );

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
    if (!isEditing && isReservedByAnother && !requestPurchase) {
      toast({
        title: 'Item reservado para outra requisição/mecânico',
        description: 'Marque "Solicitar compra do item ao Almoxarifado (Cotações)" para prosseguir sem conflito de reserva.',
        variant: 'destructive',
      });
      return;
    }

    try {
      setSubmitting(true);

      if (isEditing && initialRequisition) {
        const updated = await materialRequisitionService.updateRequisition(initialRequisition.id, {
          workOrderId: selectedWorkOrderId || undefined,
          vehicleId: selectedVehicleId || undefined,
          stockItemId: selectedCatalogItem?.stockItemId || initialRequisition.stockItemId || undefined,
          itemName: itemName.trim(),
          itemCode: itemCode.trim() || undefined,
          quantity: Number(quantity) || 1,
          unit: unit.trim() || 'UN',
          urgency,
          justification: justification.trim(),
          originDepartment: originDepartment.trim() || 'Manutenção Mecânica',
          requesterName: receivedByName.trim() || undefined,
        });

        toast({
          title: 'Requisição atualizada!',
          description: `Requisição #${updated.requisitionNumber} atualizada com sucesso.`,
        });

        window.dispatchEvent(new CustomEvent('stock-data-changed'));
        if (onSuccess) onSuccess();
        onOpenChange(false);
        return;
      }

      const isStandalone = !selectedWorkOrderId;
      const shouldRequestPurchase = requestPurchase || (Boolean(selectedCatalogItem) && !hasSufficientStock);
      const effectiveDeduct = canDeductStock && deductImmediately && !shouldRequestPurchase && hasSufficientStock;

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
        originDepartment: originDepartment.trim() || 'Manutenção Mecânica',
        standalone: isStandalone,
        deductStockImmediately: effectiveDeduct,
        requestPurchase: shouldRequestPurchase,
        requesterNameOverride: receivedByName.trim() || undefined,
        receivedByName: receivedByName.trim() || undefined,
        deliveryNotes: deliveryNotes.trim() || undefined,
      };

      const created = await materialRequisitionService.createRequisition(payload);
      setCreatedRequisition(created);

      const statusDisplay = getRequisitionStatusDisplay(created.status, created.statusDescription);

      toast({
        title: effectiveDeduct
          ? 'Requisição registrada e baixada do estoque!'
          : shouldRequestPurchase
          ? 'Solicitação de Compra enviada para Cotações!'
          : 'Requisição enviada ao Almoxarifado!',
        description: `Requisição ${created.requisitionNumber} (${statusDisplay.label})${
          selectedWorkOrder ? ` vinculada à OS #${selectedWorkOrder.osNumber || selectedWorkOrder.id.slice(0, 8)}` : ''
        }.`,
      });

      window.dispatchEvent(new CustomEvent('stock-data-changed'));
      if (onSuccess) onSuccess();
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

  const handleResetForNew = () => {
    setCreatedRequisition(null);
    setSelectedCatalogItem(null);
    setStockAvailability(null);
    setRequestPurchase(false);
    setItemSearch('');
    setItemName('');
    setItemCode('');
    setQuantity(1);
    setUnit('UN');
    setJustification('');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-seguranca-graphite border border-gray-600 text-seguranca-lightgray w-[95vw] sm:w-full max-w-2xl max-h-[92dvh] overflow-y-auto p-4 sm:p-6 shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold flex items-center gap-2 text-white">
            {initialBattery ? (
              <BatteryCharging className="h-5 w-5 text-amber-400" />
            ) : (
              <ClipboardList className="h-5 w-5 text-seguranca-yellow" />
            )}
            {modalTitle || (isEditing ? `Editar Requisição #${initialRequisition?.requisitionNumber}` : initialBattery ? 'Requisição Avulsa de Bateria' : requireWorkOrder ? 'Requisição de Peças ao Almoxarifado (OS)' : 'Nova Requisição Avulsa ao Almoxarifado')}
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
                className="pl-8 pr-16 bg-seguranca-black border-gray-600 text-base sm:text-xs text-seguranca-lightgray h-10 sm:h-9"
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
                className={`p-3 rounded-lg border text-xs space-y-2 ${
                  hasSufficientStock
                    ? 'bg-emerald-950/40 border-emerald-600/40 text-emerald-300'
                    : isReservedByAnother
                    ? 'bg-red-950/40 border-red-600/50 text-red-200'
                    : 'bg-amber-950/40 border-amber-600/40 text-amber-300'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    {checkingAvailability ? (
                      <Loader2 className="h-4 w-4 animate-spin text-gray-300" />
                    ) : hasSufficientStock ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : isReservedByAnother ? (
                      <Lock className="h-4 w-4 text-red-400" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-amber-400" />
                    )}
                    Físico:{' '}
                    <strong>
                      {stockAvailability?.currentQuantity ?? selectedCatalogItem.currentQuantity} {selectedCatalogItem.unit}
                    </strong>
                    {stockAvailability && (
                      <>
                        {' · '}Reservado:{' '}
                        <strong>{stockAvailability.reservedQuantity}</strong>
                        {' · '}Livre:{' '}
                        <strong>
                          {stockAvailability.availableFreeQuantity} {selectedCatalogItem.unit}
                        </strong>
                      </>
                    )}
                  </span>
                  {hasSufficientStock ? (
                    <Badge className="bg-emerald-600/30 text-emerald-200 border border-emerald-500/40 text-[10px]">
                      Disponível p/ Reserva
                    </Badge>
                  ) : isReservedByAnother ? (
                    <Badge className="bg-red-600/30 text-red-200 border border-red-500/40 text-[10px]">
                      Reservado Exclusivamente
                    </Badge>
                  ) : (
                    <Badge className="bg-amber-600/30 text-amber-200 border border-amber-500/40 text-[10px]">
                      Sem Saldo Livre
                    </Badge>
                  )}
                </div>

                {isReservedByAnother && stockAvailability?.activeReservations && (
                  <div className="text-[11px] bg-black/30 rounded p-2 border border-red-500/30 space-y-0.5">
                    <div className="font-semibold text-red-300">
                      Item já reservado no almoxarifado (não pode ser requisitado do estoque por outro usuário):
                    </div>
                    {stockAvailability.activeReservations.slice(0, 3).map((res, i) => (
                      <div key={res.reservationId || i} className="text-red-200/90">
                        • {res.reservedByName ? `Reservado p/ ${res.reservedByName}` : 'Reservado'}
                        {res.requisitionNumber ? ` · Req #${res.requisitionNumber}` : ''}
                        {res.workOrderNumber ? ` · OS #${res.workOrderNumber}` : ''}
                        {res.vehiclePlate ? ` (${res.vehiclePlate})` : ''} — {res.quantityReserved} {selectedCatalogItem.unit}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Opção explícita de Solicitar Compra ao Almoxarifado (Cotações) */}
            {(isReservedByAnother || !selectedCatalogItem || !hasSufficientStock) && (
              <div className="p-2.5 rounded-lg bg-amber-950/30 border border-amber-600/40 flex items-center justify-between gap-3">
                <div className="flex items-start gap-2">
                  <ShoppingCart className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-amber-300">
                      Solicitar compra do item ao Almoxarifado (Cotações)
                    </p>
                    <p className="text-[11px] text-gray-300/80">
                      Cria automaticamente uma Solicitação de Compra no setor de Compras para iniciar as cotações (status: Aguardando Compra de Item).
                    </p>
                  </div>
                </div>
                <Switch
                  checked={requestPurchase}
                  onCheckedChange={(v) => {
                    setRequestPurchase(v);
                    if (v) setDeductImmediately(false);
                  }}
                />
              </div>
            )}
          </div>

          {/* 2. NOME E CÓDIGO (Permite digitar manualmente E buscar simultaneamente na base do Almoxarifado) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 relative" ref={itemNameBoxRef}>
              <div className="flex items-center justify-between mb-1 gap-2">
                <Label className="text-xs text-gray-300">Nome do Item / Material *</Label>
                <span className="text-[10px] text-gray-400">Digite livre ou busque no banco</span>
              </div>
              <div className="relative">
                <Input
                  value={itemName}
                  onFocus={() => {
                    if (itemName.trim().length >= 2) {
                      setItemSearch(itemName);
                      setItemNameDropdownOpen(true);
                    }
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    setItemName(val);
                    setItemSearch(val);
                    if (selectedCatalogItem && normalizeText(val) !== normalizeText(selectedCatalogItem.name)) {
                      setSelectedCatalogItem(null);
                      setStockAvailability(null);
                    }
                    setItemNameDropdownOpen(val.trim().length >= 1);
                  }}
                  placeholder="Ex: Bateria Moura 150Ah, Abraçadeira, Filtro de Óleo..."
                  className="bg-seguranca-black border-gray-600 text-seguranca-lightgray text-base sm:text-sm h-10 sm:h-9 pr-14"
                  required
                />
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  {searchingServerItems && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-seguranca-yellow" />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setItemSearch(itemName);
                      setItemNameDropdownOpen((v) => !v);
                    }}
                    className="p-1 text-gray-400 hover:text-white touch-manipulation"
                    title="Buscar na base do almoxarifado"
                  >
                    <Search className="h-3.5 w-3.5" />
                  </button>
                </div>

                {itemNameDropdownOpen && (
                  <div className="absolute z-50 left-0 right-0 mt-1 max-h-60 overflow-y-auto rounded-lg border border-gray-600 bg-seguranca-black shadow-2xl divide-y divide-gray-800">
                    <button
                      type="button"
                      onClick={() => setItemNameDropdownOpen(false)}
                      className="w-full text-left px-3 py-2.5 text-xs text-amber-300 hover:bg-gray-800/80 transition-colors font-medium"
                    >
                      ✓ Usar texto digitado manualmente: &quot;{itemName.trim() || 'Novo item'}&quot;
                    </button>
                    {searchingServerItems && filteredCatalogItems.length === 0 ? (
                      <div className="px-3 py-3 text-center text-xs text-gray-400 flex items-center justify-center gap-2">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-seguranca-yellow" />
                        Buscando no almoxarifado...
                      </div>
                    ) : filteredCatalogItems.length === 0 ? (
                      <div className="px-3 py-3 text-center text-xs text-gray-400">
                        Nenhuma peça correspondente no estoque. Pressione OK ou solicite compra.
                      </div>
                    ) : (
                      filteredCatalogItems.map((it) => (
                        <button
                          key={`name-ac-${it.id}`}
                          type="button"
                          onClick={() => handleSelectCatalogItem(it)}
                          className={`w-full text-left px-3 py-2.5 hover:bg-gray-800 transition-colors flex items-center justify-between gap-2 text-xs touch-manipulation ${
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
            </div>
            <div>
              <Label className="text-xs text-gray-300 mb-1 block">Código / Serial</Label>
              <Input
                value={itemCode}
                onChange={(e) => setItemCode(e.target.value)}
                placeholder="Ex: BAT-001"
                className="bg-seguranca-black border-gray-600 text-seguranca-lightgray text-base sm:text-sm h-10 sm:h-9 font-mono"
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

          {/* 4. ORDEM DE SERVIÇO (PRIMEIRO) & VEÍCULO DE DESTINO (OPCIONAL) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Ordem de Serviço (OS) — vem primeiro para preencher automaticamente o veículo */}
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
                      const typed = e.target.value;
                      setWoSearch(typed);
                      setWoDropdownOpen(true);
                      const clean = normalizeText(typed).replace(/^#/, '');
                      if (clean.length >= 3) {
                        const exactWo = workOrders.find(
                          (wo) => normalizeText(wo.osNumber) === clean
                        );
                        if (exactWo) {
                          handleSelectWorkOrder(exactWo);
                        }
                      }
                    }}
                    placeholder={requireWorkOrder
                      ? 'Informe ou busque o número da OS (ex: OS-2026-000032)...'
                      : '✦ Requisição Avulsa (Sem OS) — clique p/ buscar OS'}
                    className="pr-12 bg-seguranca-black border-gray-600 text-seguranca-lightgray text-base sm:text-xs h-10 sm:h-9"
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

            {/* Veículo de Destino (Opcional) */}
            <div ref={vehicleBoxRef} className={`relative ${!(allowWorkOrderLink || requireWorkOrder) ? 'sm:col-span-2' : ''}`}>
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
                      : resolvedVehicleLabel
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
                  className="pr-12 bg-seguranca-black border-gray-600 text-seguranca-lightgray text-base sm:text-xs h-10 sm:h-9"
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
          </div>

          {/* 5. DEPARTAMENTO SOLICITANTE & REQUERENTE (Padrão Usuário Logado, podendo selecionar outro funcionário) */}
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
                  className="pr-8 bg-seguranca-black border-gray-600 text-seguranca-lightgray text-base sm:text-xs h-10 sm:h-9"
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

            <div ref={requesterBoxRef} className="relative">
              <div className="flex items-center justify-between mb-1">
                <Label className="text-xs text-gray-300 flex items-center gap-1.5">
                  <UserIcon className="h-3.5 w-3.5 text-purple-400" />
                  Requerente (Usuário Logado / Outro)
                </Label>
                <span className="text-[10px] text-gray-400">{employees.length} func.</span>
              </div>
              <div className="relative">
                <Input
                  value={requesterDropdownOpen ? requesterSearch : receivedByName}
                  onFocus={() => {
                    setRequesterSearch('');
                    setRequesterDropdownOpen(true);
                  }}
                  onChange={(e) => {
                    const typed = e.target.value;
                    setRequesterSearch(typed);
                    setReceivedByName(typed);
                    setRequesterDropdownOpen(true);
                  }}
                  placeholder="Usuário logado ou selecione outro funcionário..."
                  className="pr-14 bg-seguranca-black border-gray-600 text-seguranca-lightgray text-base sm:text-xs h-10 sm:h-9"
                />
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  {receivedByName && receivedByName !== loggedUserDisplayName && loggedUserDisplayName && (
                    <button
                      type="button"
                      onClick={() => {
                        setReceivedByName(loggedUserDisplayName);
                        setRequesterSearch('');
                        setRequesterDropdownOpen(false);
                      }}
                      className="p-0.5 text-gray-400 hover:text-white"
                      title={`Voltar para o usuário logado (${loggedUserDisplayName})`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setRequesterDropdownOpen((v) => !v)}
                    className="p-0.5 text-gray-400 hover:text-white"
                    title="Selecionar funcionário requerente"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {requesterDropdownOpen && (
                <div className="absolute z-50 left-0 right-0 mt-1 max-h-56 overflow-y-auto rounded-lg border border-gray-600 bg-seguranca-black shadow-2xl divide-y divide-gray-800">
                  {loggedUserDisplayName && (
                    <button
                      type="button"
                      onClick={() => {
                        setReceivedByName(loggedUserDisplayName);
                        setRequesterSearch('');
                        setRequesterDropdownOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2 text-xs hover:bg-gray-800 flex items-center justify-between gap-2 ${
                        receivedByName === loggedUserDisplayName ? 'bg-purple-950/50 text-purple-200 font-semibold' : 'text-emerald-300 font-medium'
                      }`}
                    >
                      <span className="truncate">✓ Usuário Logado: {loggedUserDisplayName}</span>
                    </button>
                  )}
                  {requesterSearch.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setReceivedByName(requesterSearch.trim());
                        setRequesterDropdownOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 text-xs text-amber-300 hover:bg-gray-800"
                    >
                      ✓ Usar nome digitado: &quot;{requesterSearch.trim()}&quot;
                    </button>
                  )}
                  {loadingRefs && filteredEmployees.length === 0 ? (
                    <div className="px-3 py-3 text-center text-xs text-gray-400">Carregando funcionários...</div>
                  ) : filteredEmployees.length === 0 ? (
                    <div className="px-3 py-3 text-center text-xs text-gray-400">Nenhum funcionário encontrado</div>
                  ) : (
                    filteredEmployees.map((emp) => {
                      const empName = (emp.name || emp.fullName || '').trim();
                      const empPos = emp.position?.name || emp.positionName || emp.positionDescription || emp.cargo || '';
                      return (
                        <button
                          key={emp.id || empName}
                          type="button"
                          onClick={() => {
                            setReceivedByName(empName);
                            setRequesterSearch('');
                            setRequesterDropdownOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 text-xs hover:bg-gray-800 touch-manipulation ${
                            receivedByName === empName ? 'bg-purple-950/50 text-purple-200 font-semibold' : 'text-gray-200'
                          }`}
                        >
                          <div className="truncate font-medium">{empName}</div>
                          {(empPos || emp.registrationNumber) && (
                            <div className="text-[10px] text-gray-400 truncate">
                              {[empPos, emp.registrationNumber ? `Mat: ${emp.registrationNumber}` : ''].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              )}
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

          {/* 7. TOGGLE DE BAIXA IMEDIATA NO ESTOQUE (Somente Admin / Gestor / Almoxarifado na criação) */}
          {isEditing ? null : canDeductStock && !requestPurchase && hasSufficientStock ? (
            <div className="p-3 rounded-lg bg-emerald-950/30 border border-emerald-700/40 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-emerald-300">
                    Dar baixa imediata no estoque físico agora
                  </p>
                  <p className="text-[11px] text-gray-400">
                    {initialBattery
                      ? 'Deduz do estoque do almoxarifado e, se um veículo foi selecionado, já instala esta bateria no veículo.'
                      : 'Atualiza o saldo do estoque imediatamente e registra movimentação de saída. Desmarque para deixar reservado no almoxarifado.'}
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
          ) : (
            <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-700/60 text-[11px] text-slate-300 flex items-center gap-2">
              <Lock className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              <span>
                {!canDeductStock
                  ? 'Somente Administrador, Gestor, Almoxarifado ou Auxiliar de Almoxarifado dão baixa no estoque físico. Esta requisição ficará registrada como Reservada (se houver saldo) ou Aguardando Compra.'
                  : requestPurchase || !hasSufficientStock
                  ? 'Como o item será solicitado para compra/cotação, a baixa no estoque ocorrerá somente após o recebimento no Almoxarifado.'
                  : 'Requisição será registrada no Almoxarifado.'}
              </span>
            </div>
          )}

          {createdRequisition ? (
            <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/40 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                  <div>
                    <div className="text-sm font-bold text-white">
                      Requisição #{createdRequisition.requisitionNumber} gerada com sucesso!
                    </div>
                    <div className="text-xs text-emerald-200/80">
                      Item: {createdRequisition.itemName} ({createdRequisition.quantity} {createdRequisition.unit})
                      {createdRequisition.workOrderNumber ? ` • OS #${createdRequisition.workOrderNumber}` : ''}
                      {createdRequisition.vehiclePlate ? ` • Veículo ${createdRequisition.vehiclePlate}` : ''}
                    </div>
                  </div>
                </div>
                <Badge className={`${getRequisitionStatusDisplay(createdRequisition.status, createdRequisition.statusDescription).className} border`}>
                  {getRequisitionStatusDisplay(createdRequisition.status, createdRequisition.statusDescription).label}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleResetForNew}
                  className="border-gray-600 text-gray-200 hover:bg-seguranca-black text-xs"
                >
                  <Plus className="h-3.5 w-3.5 mr-1.5" />
                  Nova Requisição
                </Button>
                <Button
                  type="button"
                  disabled={openingPdf}
                  onClick={async () => {
                    try {
                      setOpeningPdf(true);
                      await materialRequisitionService.openPdf(createdRequisition.id, createdRequisition.requisitionNumber);
                    } catch (err: any) {
                      toast({
                        title: 'Erro ao gerar PDF',
                        description: err?.response?.data?.message || err?.message || 'Não foi possível gerar o PDF da requisição.',
                        variant: 'destructive',
                      });
                    } finally {
                      setOpeningPdf(false);
                    }
                  }}
                  className="bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
                >
                  {openingPdf ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <FileText className="h-3.5 w-3.5 mr-1.5" />}
                  Visualizar / Gerar PDF
                </Button>
                <Button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                >
                  Concluir
                </Button>
              </div>
            </div>
          ) : (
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
              ) : isEditing ? (
                <>
                  <CheckCircle2 className="h-4 w-4 mr-1.5" />
                  Salvar Alterações
                </>
              ) : canDeductStock && deductImmediately && !requestPurchase && hasSufficientStock ? (
                <>
                  <CheckCircle2 className="h-4 w-4 mr-1.5" />
                  Gerar Requisição & Baixar Estoque
                </>
              ) : requestPurchase || (selectedCatalogItem && !hasSufficientStock) ? (
                <>
                  <ShoppingCart className="h-4 w-4 mr-1.5" />
                  Solicitar Compra ao Almoxarifado
                </>
              ) : (
                <>
                  <ClipboardList className="h-4 w-4 mr-1.5" />
                  Enviar Requisição ao Almoxarifado
                </>
              )}
            </Button>
          </DialogFooter>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default StandaloneRequisitionModal;
