'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import {
  Fuel,
  Building2,
  Car,
  User,
  Calendar,
  Gauge,
  Hash,
  Droplets,
  AlertTriangle,
  CheckCircle2,
  Save,
  Loader2,
  ChevronRight,
  Info,
  MapPin,
  Briefcase,
  FileText,
  DollarSign,
} from 'lucide-react';
import fleetService from '@/services/fleetService';
import { employeeService } from '@/services/employeeService';
import { garageService } from '@/services/garageService';
import fuelPumpService, { FuelPump, FuelTank } from '@/services/fuelPumpService';
import { Vehicle } from '@/types/fleet';
import { SearchableSelect, SearchableOption } from '@/components/frota/SearchableSelect';
import { EmployeeCombobox } from '@/components/ui/employee-combobox';
import { VehicleCombobox } from '@/components/ui/vehicle-combobox';
import { workPostService, WorkPost } from '@/services/workPostService';
import { clientService, Client } from '@/services/clientService';
import arlaService from '@/services/arlaService';
import InternalFuelReceiptModal, { InternalFuelReceiptData } from './InternalFuelReceiptModal';

interface InternalFuelFormData {
  // Localização
  garageId: string;
  garageName: string;
  pumpId: string;
  pumpName: string;
  tankId: string;
  tankName: string;
  fuelCode: string;

  // Informações do abastecimento
  date: string;
  responsibleId: string;
  responsibleName: string;
  responsibleMode: 'EMPLOYEE' | 'MANUAL';

  // Veículo + Auto-fill
  vehicleId: string;
  vehiclePlate: string;
  clientName: string;
  obraName: string;

  // Combustível
  fuelType: 'GASOLINE' | 'ETHANOL' | 'DIESEL' | 'FLEX';
  initialMileage: number;
  mileage: number;
  liters: number;
  dieselPricePerLiter?: number;
  dieselCost?: number;

  // ARLA 32 Conjugado
  hasArla: boolean;
  arlaLiters: number;
  arlaPricePerLiter?: number;
  arlaCost: number;

  notes: string;
}

interface AbastecimentoInternoFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  veiculos: Vehicle[];
}

const FUEL_TYPE_LABELS: Record<string, string> = {
  GASOLINE: 'Gasolina',
  ETHANOL: 'Etanol',
  DIESEL: 'Diesel',
  FLEX: 'Flex',
};

const FUEL_TYPE_COLORS: Record<string, string> = {
  GASOLINE: 'bg-red-500/20 text-red-400 border-red-500/30',
  ETHANOL: 'bg-green-500/20 text-green-400 border-green-500/30',
  DIESEL: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  FLEX: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
};

const DEFAULT_FORM: InternalFuelFormData = {
  garageId: '',
  garageName: '',
  pumpId: '',
  pumpName: '',
  tankId: '',
  tankName: '',
  fuelCode: '',
  date: new Date().toISOString().split('T')[0],
  responsibleId: '',
  responsibleName: '',
  responsibleMode: 'EMPLOYEE',
  vehicleId: '',
  vehiclePlate: '',
  clientName: '',
  obraName: '',
  fuelType: 'DIESEL',
  initialMileage: 0,
  mileage: 0,
  liters: 0,
  dieselPricePerLiter: 0,
  dieselCost: 0,
  hasArla: false,
  arlaLiters: 0,
  arlaPricePerLiter: 0,
  arlaCost: 0,
  notes: '',
};

type WizardStep = 'localizacao' | 'veiculo' | 'abastecimento' | 'revisao';

const STEPS: { id: WizardStep; label: string; icon: React.ReactNode }[] = [
  { id: 'localizacao', label: 'Garagem / Bomba', icon: <Building2 className="h-4 w-4" /> },
  { id: 'veiculo', label: 'Veículo', icon: <Car className="h-4 w-4" /> },
  { id: 'abastecimento', label: 'Abastecimento', icon: <Fuel className="h-4 w-4" /> },
  { id: 'revisao', label: 'Revisão', icon: <CheckCircle2 className="h-4 w-4" /> },
];

const AbastecimentoInternoFormModal: React.FC<AbastecimentoInternoFormModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  veiculos,
}) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [step, setStep] = useState<WizardStep>('localizacao');
  const [formData, setFormData] = useState<InternalFuelFormData>(DEFAULT_FORM);
  const [mileageError, setMileageError] = useState<string | null>(null);
  const [mileageWarning, setMileageWarning] = useState<string | null>(null);
  const [selectedVehicleObj, setSelectedVehicleObj] = useState<any>(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [receiptData, setReceiptData] = useState<InternalFuelReceiptData | null>(null);

  // Reset form when modal opens
  useEffect(() => {
    if (isOpen) {
      setStep('localizacao');
      setFormData({ ...DEFAULT_FORM, date: new Date().toISOString().split('T')[0] });
      setMileageError(null);
      setMileageWarning(null);
      setSelectedVehicleObj(null);
    }
  }, [isOpen]);

  // Queries
  const { data: garages = [] } = useQuery({
    queryKey: ['garages'],
    queryFn: garageService.list,
    enabled: isOpen,
  });

  const { data: pumps = [] } = useQuery({
    queryKey: ['fuelPumps'],
    queryFn: fuelPumpService.getPumps,
    enabled: isOpen,
  });

  const { data: tanks = [] } = useQuery({
    queryKey: ['fuelTanks'],
    queryFn: fuelPumpService.getTanks,
    enabled: isOpen,
  });

  const { data: workPostsData = [] } = useQuery({
    queryKey: ['workPostsAll'],
    queryFn: () => workPostService.getAllWorkPosts(),
    enabled: isOpen,
  });

  const { data: clientsData = [] } = useQuery({
    queryKey: ['clientsAll'],
    queryFn: () => clientService.getAllClients(),
    enabled: isOpen,
  });

  const workPosts: WorkPost[] = useMemo(() => {
    if (Array.isArray(workPostsData)) return workPostsData;
    if (workPostsData && Array.isArray((workPostsData as any).content)) return (workPostsData as any).content;
    return [];
  }, [workPostsData]);

  const clients: Client[] = useMemo(() => {
    if (Array.isArray(clientsData)) return clientsData;
    if (clientsData && Array.isArray((clientsData as any).content)) return (clientsData as any).content;
    return [];
  }, [clientsData]);

  const { data: lastFuelRecord } = useQuery({
    queryKey: ['lastFuelRecord', formData.vehicleId],
    queryFn: async () => {
      if (!formData.vehicleId) return null;
      try {
        return await fleetService.getLastFuelRecord(formData.vehicleId);
      } catch {
        return null;
      }
    },
    enabled: !!formData.vehicleId,
  });

  // Função inteligente para resolver Cliente e Obra/Setor do veículo
  const resolveVehicleClientAndObra = React.useCallback((vehicle: any, lastFuel?: any) => {
    if (!vehicle) return { clientName: '', obraName: '' };

    // 1. Resolver Cliente
    let resolvedClient = vehicle.clientName || vehicle.client?.name || vehicle.cliente || '';

    // Se não veio nome direto, tentar pelo clientId
    if (!resolvedClient && vehicle.clientId && clients.length > 0) {
      const foundClient = clients.find((c: any) => c.id === vehicle.clientId);
      if (foundClient) {
        resolvedClient = foundClient.name || (foundClient as any).corporateReason || (foundClient as any).tradeName || '';
      }
    }

    // Se o veículo tem workPostId e ainda não tem cliente, pegar do workPost
    if (vehicle.workPostId && workPosts.length > 0) {
      const foundWp = workPosts.find((w: any) => w.id === vehicle.workPostId);
      if (foundWp && foundWp.clientName) {
        resolvedClient = foundWp.clientName;
      }
    }

    // Se ainda não achou cliente, tentar pelo último abastecimento do veículo
    if (!resolvedClient && (lastFuel?.clientName || lastFuelRecord?.clientName)) {
      resolvedClient = lastFuel?.clientName || lastFuelRecord?.clientName || '';
    }

    // 2. Resolver Obra / Setor
    let resolvedObra = vehicle.workPostName || vehicle.postoDeTrabalho || vehicle.obraName || (vehicle as any).workPostEntity?.name || '';

    // Se tem workPostId, buscar nome nos workPosts
    if (!resolvedObra && vehicle.workPostId && workPosts.length > 0) {
      const foundWp = workPosts.find((w: any) => w.id === vehicle.workPostId);
      if (foundWp) {
        resolvedObra = foundWp.name || foundWp.description || '';
      }
    }

    // Se tem location, projectName ou operationName no veículo
    if (!resolvedObra) {
      resolvedObra = vehicle.location || vehicle.projectName || vehicle.operationName || '';
    }

    // Se achou o cliente, mas a obra continua vazia: procurar nos workPosts a obra associada a esse cliente
    if (!resolvedObra && resolvedClient && workPosts.length > 0) {
      const clientUpper = resolvedClient.trim().toUpperCase();
      const matchingWp = workPosts.find((w: any) => {
        const wpClient = (w.clientName || '').toUpperCase();
        return wpClient && (wpClient.includes(clientUpper) || clientUpper.includes(wpClient));
      });
      if (matchingWp) {
        resolvedObra = matchingWp.name || matchingWp.description || '';
      }
    }

    // Se ainda não achou obra, tentar pelo último abastecimento
    if (!resolvedObra && (lastFuel?.obraName || lastFuelRecord?.obraName)) {
      resolvedObra = lastFuel?.obraName || lastFuelRecord?.obraName || '';
    }

    // Fallback operacional para veículos de garagem sem alocação externa
    if (!resolvedClient && vehicle.garageName) {
      resolvedClient = 'OPERACIONAL';
      resolvedObra = resolvedObra || vehicle.garageName;
    }

    return {
      clientName: resolvedClient,
      obraName: resolvedObra,
    };
  }, [clients, workPosts, lastFuelRecord]);

  // Auto-fill do veículo quando o vehicleId ou lastFuelRecord mudam
  useEffect(() => {
    if (!formData.vehicleId) return;
    const vehicle = (selectedVehicleObj && selectedVehicleObj.id === formData.vehicleId)
      ? selectedVehicleObj
      : veiculos.find(v => v.id === formData.vehicleId);

    if (vehicle) {
      const autoKm = lastFuelRecord?.mileage ?? vehicle.currentMileage ?? 0;
      const { clientName, obraName } = resolveVehicleClientAndObra(vehicle, lastFuelRecord);

      setFormData(prev => ({
        ...prev,
        vehiclePlate: vehicle.plate || (vehicle as any).placa || '',
        clientName: clientName || prev.clientName || '',
        obraName: obraName || prev.obraName || '',
        fuelType: (vehicle.fuelType as any) || prev.fuelType,
        initialMileage: autoKm,
        mileage: prev.mileage > 0 ? prev.mileage : autoKm,
      }));
    }
  }, [formData.vehicleId, selectedVehicleObj, veiculos, lastFuelRecord, resolveVehicleClientAndObra]);

  // Auto-fill pump/tank name
  useEffect(() => {
    if (formData.pumpId) {
      const pump = pumps.find(p => p.id === formData.pumpId);
      if (pump) {
        setFormData(prev => ({ ...prev, pumpName: pump.name, tankId: pump.fuelTankId, tankName: pump.fuelTankName }));
      }
    }
  }, [formData.pumpId, pumps]);

  // Auto-fill responsible name when responsibleId changes
  useEffect(() => {
    if (!formData.responsibleId) {
      setField('responsibleName', '');
      return;
    }
    employeeService.getEmployeeById(formData.responsibleId).then(emp => {
      if (emp) setField('responsibleName', emp.name || emp.fullName || '');
    }).catch(() => {});
  }, [formData.responsibleId]);

  // Validate mileage
  useEffect(() => {
    if (!formData.mileage || !lastFuelRecord?.mileage) {
      setMileageError(null);
      setMileageWarning(null);
      return;
    }
    const current = Number(formData.mileage);
    const last = lastFuelRecord.mileage;
    if (current <= last) {
      setMileageError(`KM deve ser maior que o anterior (${last.toLocaleString('pt-BR')} km).`);
      setMileageWarning(null);
    } else {
      setMileageError(null);
      const diff = current - last;
      if (diff > 2000) {
        setMileageWarning(`Diferença alta: ${diff.toLocaleString('pt-BR')} km. Confira o valor.`);
      } else {
        setMileageWarning(null);
      }
    }
  }, [formData.mileage, lastFuelRecord]);

  // --- Filtered garage/pump/tank options ---
  const garageOptions: SearchableOption[] = useMemo(() =>
    garages.map(g => ({
      value: g.id,
      label: g.name,
      subtitle: g.address || '',
      keywords: [g.name, g.address || ''].filter(Boolean),
    })),
  [garages]);

  const pumpOptions: SearchableOption[] = useMemo(() => {
    const filtered = formData.garageId
      ? pumps.filter(p => !p.garageId || p.garageId === formData.garageId)
      : pumps;
    const list = filtered.length > 0 ? filtered : pumps;
    return list.map(p => ({
      value: p.id,
      label: p.name,
      subtitle: p.fuelTankName || '',
      keywords: [p.name, p.fuelTankName || ''].filter(Boolean),
    }));
  }, [pumps, formData.garageId]);

  const tankOptions: SearchableOption[] = useMemo(() => {
    const filtered = formData.garageId
      ? tanks.filter(t => !t.garageId || t.garageId === formData.garageId)
      : tanks;
    const list = filtered.length > 0 ? filtered : tanks;
    return list.map(t => ({
      value: t.id,
      label: t.name,
      subtitle: `${FUEL_TYPE_LABELS[t.fuelType] || t.fuelType} • ${t.currentLevel?.toFixed(0)}L disponíveis`,
      keywords: [t.name, t.fuelType, FUEL_TYPE_LABELS[t.fuelType] || ''].filter(Boolean),
    }));
  }, [tanks, formData.garageId]);

  const setField = <K extends keyof InternalFuelFormData>(field: K, value: InternalFuelFormData[K]) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const createMutation = useMutation({
    mutationFn: async (data: FormData) => {
      const record = await fleetService.createFuelRecord(data);
      if (formData.hasArla && formData.arlaLiters > 0 && formData.vehicleId) {
        try {
          await arlaService.create({
            vehicleId: formData.vehicleId,
            date: formData.date,
            quantity: formData.arlaLiters,
            cost: formData.arlaCost || 0,
            mileage: formData.mileage,
            station: formData.garageName
        ? (formData.garageName.toLowerCase().includes('garagem') ? formData.garageName : `Garagem ${formData.garageName}`)
        : 'Abastecimento Interno',
            notes: `Conjugado Diesel (${formData.liters}L) | Resp: ${formData.responsibleName || 'N/I'}`,
          });
        } catch (arlaErr) {
          console.warn('Aviso ao registrar ARLA 32 conjugado:', arlaErr);
        }
      }
      return record;
    },
    onSuccess: (savedRecord: any) => {
      toast({
        title: 'Sucesso!',
        description: formData.hasArla && formData.arlaLiters > 0
          ? `Abastecimento de Diesel (${formData.liters}L) e ARLA 32 (${formData.arlaLiters}L) registrados.`
          : 'Abastecimento interno registrado com sucesso.',
      });
      queryClient.invalidateQueries({ queryKey: ['fuelRecords'] });
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      queryClient.invalidateQueries({ queryKey: ['arlaRecords'] });
      queryClient.invalidateQueries({ queryKey: ['fuelTanks'] });
      onSuccess();

      // Abrir modal de comprovante de abastecimento interno automaticamente com opções A4 e 80mm
      setReceiptData({
        fuelRecordId: savedRecord?.id,
        fuelCode: formData.fuelCode,
        date: formData.date,
        garageName: formData.garageName,
        pumpName: formData.pumpName,
        tankName: formData.tankName,
        responsibleName: formData.responsibleName,
        vehiclePlate: formData.vehiclePlate,
        vehicleBrand: selectedVehicle?.brand,
        vehicleModel: selectedVehicle?.model,
        clientName: formData.clientName,
        obraName: formData.obraName,
        fuelType: formData.fuelType,
        initialMileage: formData.initialMileage,
        mileage: formData.mileage,
        liters: formData.liters,
        dieselPricePerLiter: formData.dieselPricePerLiter,
        dieselCost: formData.dieselCost,
        hasArla: formData.hasArla,
        arlaLiters: formData.arlaLiters,
        arlaPricePerLiter: formData.arlaPricePerLiter,
        arlaCost: formData.arlaCost,
        totalCost: ((formData.dieselCost || 0) + (formData.arlaCost || 0)) || undefined,
        notes: formData.notes,
      });
      setShowReceiptModal(true);
    },
    onError: (err: any) => {
      toast({
        title: 'Erro',
        description: err.response?.data?.message || 'Erro ao salvar abastecimento.',
        variant: 'destructive',
      });
    },
  });

  const handleSubmit = () => {
    if (mileageError) {
      toast({ title: 'Erro', description: 'Corrija o KM de abastecimento.', variant: 'destructive' });
      return;
    }

    const dieselTotal = formData.dieselCost || (formData.dieselPricePerLiter && formData.liters ? formData.liters * formData.dieselPricePerLiter : 0);
    const arlaTotal = formData.arlaCost || (formData.arlaPricePerLiter && formData.arlaLiters ? formData.arlaLiters * formData.arlaPricePerLiter : 0);
    const totalConsolidado = (dieselTotal || 0) + (arlaTotal || 0);

    const payload = {
      vehicleId: formData.vehicleId,
      date: formData.date,
      fuelType: formData.fuelType,
      quantity: formData.liters,
      cost: totalConsolidado,
      pricePerLiter: formData.dieselPricePerLiter || null,
      mileage: formData.mileage,
      initialMileage: formData.initialMileage || null,
      station: formData.garageName
        ? (formData.garageName.toLowerCase().includes('garagem') ? formData.garageName : `Garagem ${formData.garageName}`)
        : 'Abastecimento Interno',
      driverId: formData.responsibleId || null,
      notes: [
        `Código: ${formData.fuelCode || 'N/I'}`,
        `Garagem: ${formData.garageName || 'N/I'}`,
        `Bomba/Tanque: ${formData.pumpName || formData.tankName || 'N/I'}`,
        formData.responsibleName ? `Responsável: ${formData.responsibleName}` : null,
        formData.hasArla && formData.arlaLiters > 0 ? `ARLA 32: ${formData.arlaLiters}L${formData.arlaPricePerLiter ? ` (R$ ${formData.arlaPricePerLiter.toFixed(2)}/L = R$ ${(formData.arlaCost || (formData.arlaLiters * formData.arlaPricePerLiter)).toFixed(2)})` : (formData.arlaCost ? ` (R$ ${formData.arlaCost})` : '')}` : null,
        formData.notes,
      ].filter(Boolean).join(' | '),
      pumpId: formData.pumpId || null,
      tankId: formData.tankId || null,
      isInternal: true,
      costCenter: null,
      clientId: null,
      clientName: formData.clientName || null,
      workPostId: null,
      obraName: formData.obraName || null,
      contractId: null,
      contractNumber: null,
      supplierId: null,
    };

    const fd = new FormData();
    fd.append('fuelRecord', new Blob([JSON.stringify(payload)], { type: 'application/json' }));
    createMutation.mutate(fd as any);
  };

  const currentStepIndex = STEPS.findIndex(s => s.id === step);
  const canGoNext = (): boolean => {
    if (step === 'localizacao') return !!formData.garageId && !!formData.date;
    if (step === 'veiculo') return !!formData.vehicleId;
    if (step === 'abastecimento') return formData.liters > 0 && !mileageError;
    return true;
  };

  const goNext = () => {
    const nextStep = STEPS[currentStepIndex + 1];
    if (nextStep) setStep(nextStep.id);
  };

  const goBack = () => {
    const prevStep = STEPS[currentStepIndex - 1];
    if (prevStep) setStep(prevStep.id);
  };

  const selectedVehicle = (selectedVehicleObj && selectedVehicleObj.id === formData.vehicleId)
    ? selectedVehicleObj
    : veiculos.find(v => v.id === formData.vehicleId);

  const clientOptions = useMemo<SearchableOption[]>(() => {
    const set = new Set<string>();
    clients.forEach((c: any) => {
      const n = c.name || c.corporateReason || c.tradeName;
      if (n) set.add(n);
    });
    workPosts.forEach((w: any) => {
      if (w.clientName) set.add(w.clientName);
    });
    return Array.from(set).sort().map(name => ({
      value: name,
      label: name,
    }));
  }, [clients, workPosts]);

  const obraOptions = useMemo<SearchableOption[]>(() => {
    const currentClient = formData.clientName?.trim().toUpperCase();
    const set = new Set<string>();

    workPosts.forEach((w: any) => {
      const wpClient = (w.clientName || '').toUpperCase();
      if (!currentClient || wpClient.includes(currentClient) || currentClient.includes(wpClient)) {
        if (w.name) set.add(w.name);
        if (w.description) set.add(w.description);
      }
    });

    if (set.size === 0) {
      workPosts.forEach((w: any) => {
        if (w.name) set.add(w.name);
        if (w.description) set.add(w.description);
      });
    }

    return Array.from(set).sort().map(name => ({
      value: name,
      label: name,
    }));
  }, [workPosts, formData.clientName]);

  const selectedTank = tanks.find(t => t.id === formData.tankId);

  // Pre-compute to avoid > operator confusing Rollup's JSX parser
  const litersExceedsTank = selectedTank != null && formData.liters > 0 && formData.liters > selectedTank.currentLevel;
  const litersOk = selectedTank != null && formData.liters > 0 && formData.liters <= selectedTank.currentLevel;
  const tankStatusClass = litersExceedsTank
    ? 'flex items-center gap-2 text-xs rounded-lg px-3 py-2 bg-red-900/20 text-red-400 border border-red-800/30'
    : 'flex items-center gap-2 text-xs rounded-lg px-3 py-2 bg-emerald-900/20 text-emerald-400 border border-emerald-800/30';
  const tankStatusMsg = litersExceedsTank
    ? `Quantidade solicitada (${formData.liters}L) excede o nível atual do tanque (${selectedTank?.currentLevel?.toFixed(0)}L)`
    : selectedTank
    ? `Nível após abastecimento: ${(selectedTank.currentLevel - formData.liters).toFixed(0)}L restantes`
    : '';

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="!max-w-3xl max-h-[85vh] flex flex-col !p-0 overflow-hidden bg-gray-950 text-white border border-gray-850 rounded-2xl shadow-2xl">
        
        {/* ── HEADER ── */}
        <DialogHeader className="px-6 pt-5 pb-0 flex-none">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-600/20 border border-blue-500/30">
              <Fuel className="h-5 w-5 text-blue-400" />
            </div>
            <div>
              <DialogTitle className="text-xl font-bold text-white">Abastecimento Interno</DialogTitle>
              <DialogDescription className="text-gray-400 text-sm">
                Registro de abastecimento em garagem / bomba própria
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* ── WIZARD STEPS ── */}
        <div className="px-6 pt-4 pb-2 flex-none">
          <div className="flex items-center gap-0">
            {STEPS.map((s, idx) => {
              const isDone = idx < currentStepIndex;
              const isCurrent = idx === currentStepIndex;
              return (
                <React.Fragment key={s.id}>
                  <button
                    onClick={() => isDone && setStep(s.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      isCurrent
                        ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30'
                        : isDone
                        ? 'bg-emerald-900/40 text-emerald-400 hover:bg-emerald-900/60 cursor-pointer'
                        : 'bg-gray-800/50 text-gray-500 cursor-default'
                    }`}
                  >
                    {isDone ? <CheckCircle2 className="h-3.5 w-3.5" /> : s.icon}
                    <span className="hidden sm:inline">{s.label}</span>
                  </button>
                  {idx < STEPS.length - 1 && (
                    <ChevronRight className={`h-3.5 w-3.5 mx-1 flex-none ${idx < currentStepIndex ? 'text-emerald-500' : 'text-gray-700'}`} />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* ── CONTENT ── */}
        <div className="flex-1 overflow-y-auto px-6 py-4">

          {/* ── STEP 1: Localização ── */}
          {step === 'localizacao' && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-blue-900/10 border border-blue-800/30 flex items-start gap-3">
                <Info className="h-4 w-4 text-blue-400 mt-0.5 flex-none" />
                <p className="text-xs text-blue-300">
                  Selecione a garagem e a bomba/tanque de onde o abastecimento será realizado. O código de abastecimento é gerado automaticamente ou pode ser informado manualmente.
                </p>
              </div>

              {/* Garagem */}
              <div className="space-y-2">
                <Label className="text-gray-300 font-medium flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-blue-400" />
                  Garagem *
                </Label>
                <SearchableSelect
                  value={formData.garageId}
                  fallbackLabel={formData.garageName}
                  onChange={(val, opt) => {
                    const garage = garages.find(g => g.id === val);
                    setField('garageId', val);
                    setField('garageName', garage?.name || opt?.label || '');
                    // Auto-seleciona bomba/tanque da garagem se existir apenas uma
                    const garagePumps = pumps.filter(p => p.garageId === val);
                    if (garagePumps.length === 1) {
                      setField('pumpId', garagePumps[0].id);
                      setField('pumpName', garagePumps[0].name);
                      if (garagePumps[0].fuelTankId) {
                        setField('tankId', garagePumps[0].fuelTankId);
                        setField('tankName', garagePumps[0].fuelTankName || '');
                      }
                    }
                  }}
                  options={garageOptions}
                  placeholder="Selecione a garagem..."
                  searchPlaceholder="Buscar garagem..."
                  emptyText="Nenhuma garagem encontrada."
                />
              </div>

              {/* Bomba / Tanque */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-gray-300 font-medium flex items-center gap-2">
                    <Droplets className="h-4 w-4 text-cyan-400" />
                    Bomba / Dispensador
                  </Label>
                  <SearchableSelect
                    value={formData.pumpId}
                    onChange={(val, opt) => {
                      setField('pumpId', val);
                      if (opt) {
                        const pump = pumps.find(p => p.id === val);
                        setField('pumpName', pump?.name || opt.label);
                        if (pump) {
                          setField('tankId', pump.fuelTankId || '');
                          setField('tankName', pump.fuelTankName || '');
                        }
                      }
                    }}
                    options={pumpOptions}
                    placeholder="Selecione a bomba..."
                    searchPlaceholder="Buscar bomba..."
                    emptyText="Nenhuma bomba encontrada."
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-gray-300 font-medium flex items-center gap-2">
                    <Fuel className="h-4 w-4 text-amber-400" />
                    Tanque
                  </Label>
                  <SearchableSelect
                    value={formData.tankId}
                    onChange={(val, opt) => {
                      setField('tankId', val);
                      const tank = tanks.find(t => t.id === val);
                      setField('tankName', tank?.name || opt?.label || '');
                    }}
                    options={tankOptions}
                    placeholder="Selecione o tanque..."
                    searchPlaceholder="Buscar tanque..."
                    emptyText="Nenhum tanque encontrado."
                  />
                </div>
              </div>

              {/* Tanque info card */}
              {selectedTank && (
                <div className="p-3 rounded-lg bg-amber-900/10 border border-amber-700/30 flex items-center gap-3">
                  <Fuel className="h-5 w-5 text-amber-400 flex-none" />
                  <div>
                    <p className="text-sm font-medium text-amber-300">{selectedTank.name}</p>
                    <p className="text-xs text-amber-400/70">
                      {FUEL_TYPE_LABELS[selectedTank.fuelType] || selectedTank.fuelType} •
                      Capacidade: {selectedTank.capacity?.toLocaleString('pt-BR')} L •
                      Nível atual: <strong>{selectedTank.currentLevel?.toFixed(0)} L</strong>
                    </p>
                  </div>
                </div>
              )}

              {/* Código e Data */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-gray-300 font-medium flex items-center gap-2">
                    <Hash className="h-4 w-4 text-purple-400" />
                    Código de Abastecimento
                  </Label>
                  <Input
                    placeholder={`INT-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, '0')}-AUTO`}
                    value={formData.fuelCode}
                    onChange={e => setField('fuelCode', e.target.value)}
                    className="bg-gray-900/80 border-gray-700 text-white h-11 placeholder:text-gray-600"
                  />
                  <p className="text-xs text-gray-500">Deixe em branco para gerar automaticamente</p>
                </div>

                <div className="space-y-2">
                  <Label className="text-gray-300 font-medium flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-green-400" />
                    Data do Abastecimento *
                  </Label>
                  <Input
                    type="date"
                    value={formData.date}
                    onChange={e => setField('date', e.target.value)}
                    className="bg-gray-900/80 border-gray-700 text-white h-11"
                  />
                </div>
              </div>

              {/* Responsável */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-gray-300 font-medium flex items-center gap-2">
                    <User className="h-4 w-4 text-green-400" />
                    Quem Abasteceu (Responsável / Motorista) *
                  </Label>
                  <div className="flex items-center bg-gray-800 p-0.5 rounded-lg border border-gray-700 text-xs">
                    <button
                      type="button"
                      onClick={() => setField('responsibleMode', 'EMPLOYEE')}
                      className={`px-2.5 py-1 rounded-md transition-colors ${
                        formData.responsibleMode === 'EMPLOYEE'
                          ? 'bg-seguranca-yellow text-seguranca-black font-semibold'
                          : 'text-gray-400 hover:text-white'
                      }`}
                    >
                      Cadastrado
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setField('responsibleMode', 'MANUAL');
                        setField('responsibleId', '');
                      }}
                      className={`px-2.5 py-1 rounded-md transition-colors ${
                        formData.responsibleMode === 'MANUAL'
                          ? 'bg-seguranca-yellow text-seguranca-black font-semibold'
                          : 'text-gray-400 hover:text-white'
                      }`}
                    >
                      Outro (Manual)
                    </button>
                  </div>
                </div>

                {formData.responsibleMode === 'EMPLOYEE' ? (
                  <EmployeeCombobox
                    value={formData.responsibleId}
                    fallbackLabel={formData.responsibleName}
                    onChange={(val) => {
                      setField('responsibleId', val);
                    }}
                    onSelectEmployee={(emp) => {
                      setField('responsibleName', emp?.name || '');
                    }}
                    placeholder="Selecione o responsável / motorista..."
                    searchPlaceholder="Buscar funcionário ou motorista..."
                    emptyPlaceholder="Nenhum funcionário encontrado."
                  />
                ) : (
                  <Input
                    placeholder="Ex: GUILHERME, JEFERSON, GARAGEM, FRENTISTA..."
                    value={formData.responsibleName}
                    onChange={e => setField('responsibleName', e.target.value)}
                    className="bg-gray-900/80 border-gray-700 text-white h-11 placeholder:text-gray-600"
                  />
                )}
                <p className="text-xs text-gray-500">
                  {formData.responsibleMode === 'EMPLOYEE'
                    ? 'Selecione qualquer motorista ou funcionário interno cadastrado.'
                    : 'Informe o nome livremente (frentista, fiscal, operador de pátio ou garagem).'}
                </p>
              </div>
            </div>
          )}

          {/* ── STEP 2: Veículo ── */}
          {step === 'veiculo' && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-emerald-900/10 border border-emerald-800/30 flex items-start gap-3">
                <Info className="h-4 w-4 text-emerald-400 mt-0.5 flex-none" />
                <p className="text-xs text-emerald-300">
                  Ao selecionar o veículo, o cliente, obra e quilometragem anterior são preenchidos automaticamente com base na alocação atual.
                </p>
              </div>

              {/* Seleção do veículo */}
              <div className="space-y-2">
                <Label className="text-gray-300 font-medium flex items-center gap-2">
                  <Car className="h-4 w-4 text-blue-400" />
                  Veículo *
                </Label>
                <VehicleCombobox
                  value={formData.vehicleId}
                  onChange={(val, veh) => {
                    setSelectedVehicleObj(veh);
                    setField('vehicleId', val);
                    if (veh) {
                      const { clientName, obraName } = resolveVehicleClientAndObra(veh);
                      setFormData(prev => ({
                        ...prev,
                        vehicleId: val,
                        vehiclePlate: veh.plate || (veh as any).placa || '',
                        clientName: clientName || prev.clientName || '',
                        obraName: obraName || prev.obraName || '',
                        fuelType: (veh.fuelType as any) || prev.fuelType,
                        initialMileage: veh.currentMileage || prev.initialMileage,
                        mileage: prev.mileage > 0 ? prev.mileage : (veh.currentMileage || 0),
                      }));
                    }
                  }}
                />
              </div>

              {/* Auto-fill info card */}
              {selectedVehicle && (
                <div className="rounded-xl border border-gray-700/60 overflow-hidden">
                  <div className="px-4 py-2.5 bg-gray-800/60 border-b border-gray-700/60 flex items-center gap-2">
                    <Car className="h-4 w-4 text-blue-400" />
                    <span className="text-sm font-semibold text-white">{selectedVehicle.plate}</span>
                    <span className="text-gray-400 text-sm">—</span>
                    <span className="text-gray-300 text-sm">{selectedVehicle.brand} {selectedVehicle.model}</span>
                    {selectedVehicle.fuelType && (
                      <Badge className={`ml-auto text-xs ${FUEL_TYPE_COLORS[selectedVehicle.fuelType] || 'bg-gray-700 text-gray-300'}`}>
                        {FUEL_TYPE_LABELS[selectedVehicle.fuelType] || selectedVehicle.fuelType}
                      </Badge>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-0 divide-y md:divide-y-0 md:divide-x divide-gray-700/60">
                    <div className="px-4 py-3 bg-gray-900/40">
                      <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                        <Briefcase className="h-3 w-3" /> Cliente
                      </p>
                      <p className="text-sm font-medium text-white">{formData.clientName || '—'}</p>
                    </div>
                    <div className="px-4 py-3 bg-gray-900/40">
                      <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                        <MapPin className="h-3 w-3" /> Obra / Posto
                      </p>
                      <p className="text-sm font-medium text-white">{formData.obraName || '—'}</p>
                    </div>
                    <div className="px-4 py-3 bg-gray-900/40">
                      <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                        <Gauge className="h-3 w-3" /> KM Anterior
                      </p>
                      <p className="text-sm font-medium text-yellow-400">
                        {formData.initialMileage?.toLocaleString('pt-BR') || '—'} km
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Cliente / Obra overrides */}
              {selectedVehicle && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-gray-300 font-medium text-xs flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Briefcase className="h-3.5 w-3.5 text-emerald-400" />
                        Cliente
                      </span>
                      <span className="text-[10px] text-emerald-400 font-normal">autocompletado / pesquisável</span>
                    </Label>
                    <SearchableSelect
                      value={formData.clientName}
                      fallbackLabel={formData.clientName || undefined}
                      onChange={(val, opt) => setField('clientName', opt?.label || val)}
                      options={clientOptions}
                      placeholder="Selecione ou digite o cliente..."
                      searchPlaceholder="Pesquisar cliente cadastrado..."
                      emptyText="Nenhum cliente encontrado."
                      minSearchLength={3}
                      minSearchHint="Digite pelo menos 3 caracteres..."
                      allowCustomValue={true}
                      customValuePrefix="Informar cliente"
                      className="bg-gray-900 border-gray-700 text-white"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-gray-300 font-medium text-xs flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-blue-400" />
                        Obra / Setor
                      </span>
                      <span className="text-[10px] text-blue-400 font-normal">autocompletado / pesquisável</span>
                    </Label>
                    <SearchableSelect
                      value={formData.obraName}
                      fallbackLabel={formData.obraName || undefined}
                      onChange={(val, opt) => setField('obraName', opt?.label || val)}
                      options={obraOptions}
                      placeholder="Selecione ou digite a obra/setor..."
                      searchPlaceholder="Pesquisar obra ou setor..."
                      emptyText="Nenhuma obra encontrada."
                      minSearchLength={3}
                      minSearchHint="Digite pelo menos 3 caracteres..."
                      allowCustomValue={true}
                      customValuePrefix="Informar obra/setor"
                      className="bg-gray-900 border-gray-700 text-white"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── STEP 3: Abastecimento ── */}
          {step === 'abastecimento' && (
            <div className="space-y-5">
              {/* Tipo de Combustível */}
              <div className="space-y-2">
                <Label className="text-gray-300 font-medium flex items-center gap-2">
                  <Fuel className="h-4 w-4 text-amber-400" />
                  Tipo de Combustível
                </Label>
                <div className="grid grid-cols-4 gap-2">
                  {(['DIESEL', 'GASOLINE', 'ETHANOL', 'FLEX'] as const).map(type => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setField('fuelType', type)}
                      className={`py-2.5 px-3 rounded-lg text-sm font-medium border transition-all ${
                        formData.fuelType === type
                          ? FUEL_TYPE_COLORS[type]
                          : 'bg-gray-800/50 text-gray-400 border-gray-700 hover:border-gray-500'
                      }`}
                    >
                      {FUEL_TYPE_LABELS[type]}
                    </button>
                  ))}
                </div>
              </div>

              {/* KMs */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-gray-300 font-medium flex items-center gap-2">
                    <Gauge className="h-4 w-4 text-gray-400" />
                    KM Anterior (Leitura anterior)
                  </Label>
                  <div className="relative">
                    <Input
                      type="number"
                      readOnly
                      value={formData.initialMileage || lastFuelRecord?.mileage || 0}
                      className="bg-gray-800 border-gray-700 text-yellow-400 font-semibold h-11 cursor-not-allowed"
                    />
                    <span className="absolute right-3 top-3 text-xs text-gray-500">km</span>
                  </div>
                  <p className="text-xs text-gray-500">Preenchido automaticamente pelo sistema</p>
                </div>

                <div className="space-y-2">
                  <Label className="text-gray-300 font-medium flex items-center gap-2">
                    <Gauge className="h-4 w-4 text-blue-400" />
                    KM do Abastecimento *
                  </Label>
                  <div className="relative">
                    <Input
                      type="number"
                      value={formData.mileage || ''}
                      onChange={e => setField('mileage', Number(e.target.value))}
                      placeholder="0"
                      className={`bg-gray-900/80 border-gray-700 text-white h-11 ${mileageError ? 'border-red-500 focus:ring-red-500' : ''}`}
                    />
                    <span className="absolute right-3 top-3 text-xs text-gray-500">km</span>
                  </div>
                  {mileageError && (
                    <div className="flex items-center gap-1.5 text-xs text-red-400">
                      <AlertTriangle className="h-3.5 w-3.5 flex-none" />
                      {mileageError}
                    </div>
                  )}
                  {mileageWarning && !mileageError && (
                    <div className="flex items-center gap-1.5 text-xs text-yellow-400">
                      <AlertTriangle className="h-3.5 w-3.5 flex-none" />
                      {mileageWarning}
                    </div>
                  )}
                </div>
              </div>

              {/* Litros */}
              <div className="space-y-2">
                <Label className="text-gray-300 font-medium flex items-center gap-2">
                  <Droplets className="h-4 w-4 text-cyan-400" />
                  Quantidade (Litros) *
                </Label>
                <div className="relative">
                  <Input
                    type="number"
                    step="0.01"
                    value={formData.liters || ''}
                    onChange={e => setField('liters', Number(e.target.value))}
                    placeholder="0.00"
                    className="bg-gray-900/80 border-gray-700 text-white h-11 text-lg font-semibold"
                  />
                  <span className="absolute right-3 top-3 text-sm text-cyan-400 font-medium">L</span>
                </div>

                {/* Tanque info */}
                {(litersExceedsTank || litersOk) && (
                  <div className={tankStatusClass}>
                    {litersExceedsTank
                      ? <AlertTriangle className="h-3.5 w-3.5 flex-none" />
                      : <CheckCircle2 className="h-3.5 w-3.5 flex-none" />
                    }
                    {tankStatusMsg}
                  </div>
                )}
              </div>

              {/* ARLA 32 Conjugado */}
              <div className="p-4 rounded-xl border border-blue-800/40 bg-blue-950/20 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Droplets className="h-4 w-4 text-blue-400" />
                    <span className="text-sm font-semibold text-blue-200">Abasteceu ARLA 32 junto?</span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.hasArla}
                      onChange={(e) => setField('hasArla', e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                  </label>
                </div>

                {formData.hasArla && (
                  <div className="space-y-3 pt-2.5 border-t border-blue-900/40 animate-in fade-in-50">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs text-gray-300 font-medium">Litros de ARLA 32 *</Label>
                        <div className="relative">
                          <Input
                            type="number"
                            step="0.1"
                            value={formData.arlaLiters || ''}
                            onChange={(e) => {
                              const liters = Number(e.target.value);
                              const price = formData.arlaPricePerLiter || 0;
                              setFormData(prev => ({
                                ...prev,
                                arlaLiters: liters,
                                arlaCost: price > 0 ? Number((liters * price).toFixed(2)) : prev.arlaCost,
                              }));
                            }}
                            placeholder="Ex: 10.0"
                            className="bg-gray-900 border-blue-700/60 text-white h-10 text-sm font-semibold"
                          />
                          <span className="absolute right-3 top-2.5 text-xs text-blue-400 font-bold">L</span>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs text-gray-300 font-medium">Preço / Litro ARLA 32</Label>
                        <div className="relative">
                          <Input
                            type="number"
                            step="0.01"
                            value={formData.arlaPricePerLiter || ''}
                            onChange={(e) => {
                              const price = Number(e.target.value);
                              const liters = formData.arlaLiters || 0;
                              setFormData(prev => ({
                                ...prev,
                                arlaPricePerLiter: price,
                                arlaCost: liters > 0 ? Number((liters * price).toFixed(2)) : prev.arlaCost,
                              }));
                            }}
                            placeholder="Ex: 3.50"
                            className="bg-gray-900 border-blue-700/60 text-white h-10 text-sm"
                          />
                          <span className="absolute right-3 top-2.5 text-xs text-blue-300 font-mono">R$/L</span>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label className="text-xs text-gray-300 font-medium">Valor Total ARLA 32</Label>
                          <span className="text-[10px] text-emerald-400 font-medium">Soma Automática</span>
                        </div>
                        <div className="relative">
                          <Input
                            type="number"
                            step="0.01"
                            value={formData.arlaCost || ''}
                            onChange={(e) => {
                              const cost = Number(e.target.value);
                              const liters = formData.arlaLiters || 0;
                              setFormData(prev => ({
                                ...prev,
                                arlaCost: cost,
                                arlaPricePerLiter: liters > 0 ? Number((cost / liters).toFixed(2)) : prev.arlaPricePerLiter,
                              }));
                            }}
                            placeholder="0.00"
                            className="bg-gray-900 border-emerald-600/60 text-emerald-300 font-semibold h-10 text-sm"
                          />
                          <span className="absolute right-3 top-2.5 text-xs text-emerald-400 font-bold">R$</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Resumo da Soma / Totalização do Abastecimento */}
              <div className="p-3.5 rounded-xl border border-emerald-800/40 bg-emerald-950/20 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                    <DollarSign className="h-3.5 w-3.5 text-emerald-400" />
                    Composição e Total do Abastecimento
                  </span>
                  <span className="text-xs font-bold text-emerald-400 font-mono">
                    R$ {(((formData.dieselCost || 0) + (formData.hasArla ? (formData.arlaCost || 0) : 0))).toFixed(2)}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <label className="text-[11px] text-gray-400">Preço / Litro Diesel (R$ opcional)</label>
                    <div className="relative">
                      <Input
                        type="number"
                        step="0.01"
                        value={formData.dieselPricePerLiter || ''}
                        onChange={(e) => {
                          const price = Number(e.target.value);
                          setFormData(prev => ({
                            ...prev,
                            dieselPricePerLiter: price,
                            dieselCost: price > 0 ? Number((prev.liters * price).toFixed(2)) : 0,
                          }));
                        }}
                        placeholder="Ex: 5.89"
                        className="bg-gray-900 border-gray-700 text-white h-9 text-xs"
                      />
                      <span className="absolute right-3 top-2 text-[10px] text-gray-500 font-mono">R$/L</span>
                    </div>
                  </div>

                  <div className="bg-gray-900/60 p-2.5 rounded border border-gray-800 flex flex-col justify-center space-y-1 text-[11px]">
                    <div className="flex justify-between text-gray-300">
                      <span>Diesel ({formData.liters || 0} L):</span>
                      <span className="font-mono">{formData.dieselCost ? `R$ ${formData.dieselCost.toFixed(2)}` : 'R$ 0,00'}</span>
                    </div>
                    {formData.hasArla && formData.arlaLiters > 0 && (
                      <div className="flex justify-between text-blue-300">
                        <span>ARLA 32 ({formData.arlaLiters} L):</span>
                        <span className="font-mono">{formData.arlaCost ? `+ R$ ${formData.arlaCost.toFixed(2)}` : 'R$ 0,00'}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-emerald-400 border-t border-gray-700 pt-1">
                      <span>Valor Total:</span>
                      <span className="font-mono">
                        R$ {(((formData.dieselCost || 0) + (formData.hasArla ? (formData.arlaCost || 0) : 0))).toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Observações */}
              <div className="space-y-2">
                <Label className="text-gray-300 font-medium flex items-center gap-2">
                  <FileText className="h-4 w-4 text-gray-400" />
                  Observações
                </Label>
                <Textarea
                  value={formData.notes}
                  onChange={e => setField('notes', e.target.value)}
                  placeholder="Adicione observações sobre este abastecimento..."
                  className="bg-gray-900/80 border-gray-700 text-white min-h-[80px] resize-none"
                />
              </div>
            </div>
          )}

          {/* ── STEP 4: Revisão ── */}
          {step === 'revisao' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-900/10 border border-emerald-800/30 flex items-start gap-3">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 mt-0.5 flex-none" />
                <p className="text-xs text-emerald-300">
                  Revise os dados antes de confirmar. Após salvo, o abastecimento não pode ser editado nesta tela.
                </p>
              </div>

              {/* Summary grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[
                  { icon: <Building2 className="h-4 w-4 text-blue-400" />, label: 'Garagem', value: formData.garageName || '—' },
                  { icon: <Droplets className="h-4 w-4 text-cyan-400" />, label: 'Bomba / Tanque', value: `${formData.pumpName || '—'} / ${formData.tankName || '—'}` },
                  { icon: <Hash className="h-4 w-4 text-purple-400" />, label: 'Código', value: formData.fuelCode || 'Gerado automaticamente' },
                  { icon: <Calendar className="h-4 w-4 text-green-400" />, label: 'Data', value: new Date(formData.date + 'T12:00:00').toLocaleDateString('pt-BR') },
                  { icon: <User className="h-4 w-4 text-green-400" />, label: 'Responsável', value: formData.responsibleName || '—' },
                  { icon: <Car className="h-4 w-4 text-blue-400" />, label: 'Veículo', value: `${formData.vehiclePlate} — ${selectedVehicle?.brand || ''} ${selectedVehicle?.model || ''}` },
                  { icon: <Briefcase className="h-4 w-4 text-orange-400" />, label: 'Cliente', value: formData.clientName || '—' },
                  { icon: <MapPin className="h-4 w-4 text-orange-400" />, label: 'Obra / Setor', value: formData.obraName || '—' },
                  { icon: <Fuel className="h-4 w-4 text-amber-400" />, label: 'Combustível', value: FUEL_TYPE_LABELS[formData.fuelType] },
                  { icon: <Gauge className="h-4 w-4 text-yellow-400" />, label: 'KM Anterior', value: `${formData.initialMileage?.toLocaleString('pt-BR') || '0'} km` },
                  { icon: <Gauge className="h-4 w-4 text-blue-400" />, label: 'KM Abastecimento', value: `${formData.mileage?.toLocaleString('pt-BR') || '0'} km` },
                  { icon: <Droplets className="h-4 w-4 text-cyan-400" />, label: 'Litros Diesel', value: `${formData.liters?.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} L${formData.dieselCost ? ` (R$ ${formData.dieselCost.toFixed(2)})` : ''}` },
                  ...(formData.hasArla && formData.arlaLiters > 0 ? [{
                    icon: <Droplets className="h-4 w-4 text-blue-400" />,
                    label: 'ARLA 32',
                    value: `${formData.arlaLiters.toLocaleString('pt-BR', { minimumFractionDigits: 1 })} L${formData.arlaPricePerLiter ? ` (R$ ${formData.arlaPricePerLiter.toFixed(2)}/L)` : ''}${formData.arlaCost ? ` = R$ ${formData.arlaCost.toFixed(2)}` : ''}`
                  }] : []),
                ].map((item, idx) => (
                  <div key={idx} className="flex items-center gap-3 p-3 rounded-lg bg-gray-900/60 border border-gray-800">
                    <div className="flex-none">{item.icon}</div>
                    <div className="min-w-0">
                      <p className="text-[10px] text-gray-500 uppercase tracking-wider">{item.label}</p>
                      <p className="text-sm font-medium text-white truncate">{item.value}</p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Card Destacado com Valor Total Consolidado */}
              <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-950/60 to-gray-900 border border-emerald-500/40 flex items-center justify-between">
                <div>
                  <p className="text-[10px] text-emerald-400 font-semibold uppercase tracking-wider">
                    Valor Total do Abastecimento
                  </p>
                  <p className="text-xs text-gray-400">
                    Diesel: {formData.dieselCost ? `R$ ${formData.dieselCost.toFixed(2)}` : 'R$ 0,00'}
                    {formData.hasArla && formData.arlaLiters > 0 && ` + ARLA 32: R$ ${(formData.arlaCost || 0).toFixed(2)}`}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-2xl font-bold font-mono text-emerald-300">
                    R$ {(((formData.dieselCost || 0) + (formData.hasArla ? (formData.arlaCost || 0) : 0))).toFixed(2)}
                  </span>
                </div>
              </div>

              {formData.notes && (
                <div className="p-3 rounded-lg bg-gray-900/60 border border-gray-800">
                  <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">Observações</p>
                  <p className="text-sm text-gray-300">{formData.notes}</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── FOOTER NAVIGATION ── */}
        <div className="flex-none px-6 py-4 border-t border-gray-800 bg-gray-950 flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="ghost"
            onClick={step === 'localizacao' ? onClose : goBack}
            className="text-gray-400 hover:text-white border border-gray-700 hover:border-gray-500"
          >
            {step === 'localizacao' ? 'Cancelar' : '← Voltar'}
          </Button>

          <div className="flex items-center gap-2">
            {/* Progress dots */}
            <div className="flex gap-1.5 mr-2">
              {STEPS.map((s, idx) => (
                <div
                  key={s.id}
                  className={`h-1.5 rounded-full transition-all ${
                    idx <= currentStepIndex
                      ? idx < currentStepIndex ? 'w-4 bg-emerald-500' : 'w-4 bg-blue-500'
                      : 'w-1.5 bg-gray-700'
                  }`}
                />
              ))}
            </div>

            {step !== 'revisao' ? (
              <Button
                type="button"
                onClick={goNext}
                disabled={!canGoNext()}
                className="bg-blue-600 hover:bg-blue-700 text-white min-w-[120px]"
              >
                Próximo →
              </Button>
            ) : (
              <Button
                type="button"
                onClick={handleSubmit}
                disabled={createMutation.isPending || !!mileageError}
                className="bg-emerald-600 hover:bg-emerald-700 text-white min-w-[160px]"
              >
                {createMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Salvando...
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" />
                    Confirmar Abastecimento
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>

      {/* Modal de Comprovante de Abastecimento Interno (A4 e 80mm) */}
      <InternalFuelReceiptModal
        isOpen={showReceiptModal}
        onClose={() => {
          setShowReceiptModal(false);
          onClose();
        }}
        data={receiptData}
      />
    </Dialog>
  );
};

export default AbastecimentoInternoFormModal;
