import React, { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Plus,
  Archive,
  RefreshCw,
  Calendar,
  Gauge,
  Printer,
  Download,
  Fuel,
  Building2,
  Car,
  PackagePlus,
  TrendingUp,
  Search,
  ChevronLeft,
  ChevronRight,
  Droplets,
  DollarSign,
  Layers,
  FileText,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import fuelPumpService, { FuelDelivery, FuelTank } from '@/services/fuelPumpService';
import fleetService from '@/services/fleetService';
import { FuelRecord, Vehicle } from '@/types/fleet';
import { useAuth } from '@/contexts/AuthContext';
import LoadingSpinner from '@/components/LoadingSpinner';
import FuelReadingFormModal from './FuelReadingFormModal';

interface FuelReadingManagementProps {
  fuelRecords?: FuelRecord[];
  vehicles?: Vehicle[];
  onRefresh?: () => void;
}

const FUEL_TYPE_LABELS: Record<string, string> = {
  DIESEL: 'Óleo Diesel',
  GASOLINE: 'Gasolina',
  ETHANOL: 'Etanol',
  FLEX: 'Flex',
};

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const escapeHtml = (value?: string | number | null): string => {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

const fmtCurrency = (v: number): string =>
  `R$ ${(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fmtLiters = (v: number, digits = 2): string =>
  `${(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })} L`;

const fmtDateBr = (d?: string): string => {
  if (!d) return '—';
  const clean = d.includes('T') ? d.split('T')[0] : d;
  const parts = clean.split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return clean;
};

const extractYearMonth = (d?: string): string => {
  if (!d) return '';
  const clean = d.includes('T') ? d.split('T')[0] : d;
  return clean.length >= 7 ? clean.slice(0, 7) : '';
};

const isInternalRecord = (r: FuelRecord): boolean => {
  const anyR = r as any;
  if (anyR.isInternal === true || anyR.type === 'INTERNAL' || Boolean(anyR.pumpId || anyR.tankId || anyR.garageId)) {
    return true;
  }
  const notesLower = (r.notes || '').toLowerCase();
  const st = (r.station || '').toLowerCase();
  if (
    notesLower.includes('bomba/tanque:') ||
    notesLower.includes('garagem:') ||
    notesLower.includes('abastecimento interno') ||
    notesLower.includes('tanque interno')
  ) {
    return true;
  }
  if (
    st.includes('garagem') ||
    st.includes('interno') ||
    st.includes('base') ||
    st.includes('matriz') ||
    st.includes('bomba')
  ) {
    return true;
  }
  return false;
};

const resolveGarageOrStationLabel = (r: FuelRecord, internal: boolean): string => {
  const notes = r.notes || '';
  const gMatch = notes.match(/Garagem:\s*([^|]+)/i);
  if (internal && gMatch?.[1]?.trim() && gMatch[1].trim() !== 'N/I') {
    const g = gMatch[1].trim();
    return g.toLowerCase().includes('garagem') ? g : `Garagem ${g}`;
  }
  if (r.station && r.station.trim()) return r.station.trim();
  return internal ? 'Garagem Interna' : 'Posto Externo (Não Informado)';
};

export const FuelReadingManagement: React.FC<FuelReadingManagementProps> = ({
  fuelRecords: propFuelRecords,
  vehicles: propVehicles,
  onRefresh,
}) => {
  const { empresa } = useAuth();
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const [selectedMonth, setSelectedMonth] = useState<string>(defaultMonth); // 'YYYY-MM' ou 'ALL'
  const [scopeFilter, setScopeFilter] = useState<'ALL' | 'INTERNAL' | 'EXTERNAL'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [activeSubTab, setActiveSubTab] = useState<string>('abastecimentos');
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Dados de infraestrutura (leituras, bombas, tanques, entradas/compras de estoque)
  const { data: readings = [], isLoading: readingsLoading, refetch: refetchReadings } = useQuery({
    queryKey: ['fuelReadings'],
    queryFn: fuelPumpService.getReadings,
  });

  const { data: pumps = [] } = useQuery({
    queryKey: ['fuelPumps'],
    queryFn: fuelPumpService.getPumps,
  });

  const { data: tanks = [], refetch: refetchTanks } = useQuery({
    queryKey: ['fuelTanks'],
    queryFn: fuelPumpService.getTanks,
  });

  const { data: deliveries = [], isLoading: deliveriesLoading, refetch: refetchDeliveries } = useQuery({
    queryKey: ['fuelDeliveries'],
    queryFn: fuelPumpService.getDeliveries,
  });

  // Fallback caso o componente seja montado sem props
  const { data: fetchedRecords = [], isLoading: recordsLoading, refetch: refetchRecords } = useQuery({
    queryKey: ['fuelRecords'],
    queryFn: () => fleetService.getFuelRecords(),
    enabled: !propFuelRecords,
  });

  const { data: fetchedVehicles = [] } = useQuery({
    queryKey: ['vehicles'],
    queryFn: fleetService.getVehicles,
    enabled: !propVehicles,
  });

  const allFuelRecords = propFuelRecords ?? fetchedRecords;
  const vehicles = propVehicles ?? fetchedVehicles;

  const vehicleMap = useMemo(() => {
    const map = new Map<string, Vehicle>();
    vehicles.forEach((v) => {
      if (v.id) map.set(v.id, v);
    });
    return map;
  }, [vehicles]);

  const tankMap = useMemo(() => {
    const map = new Map<string, FuelTank>();
    tanks.forEach((t) => map.set(t.id, t));
    return map;
  }, [tanks]);

  // Navegação de mês
  const shiftMonth = (delta: number) => {
    const base = selectedMonth === 'ALL' ? defaultMonth : selectedMonth;
    const [y, m] = base.split('-').map(Number);
    const dt = new Date(y, m - 1 + delta, 1);
    setSelectedMonth(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`);
  };

  const competenceLabel = useMemo(() => {
    if (selectedMonth === 'ALL') return 'Todos os Períodos (Acumulado)';
    const [y, m] = selectedMonth.split('-').map(Number);
    if (!y || !m) return selectedMonth;
    return `${MONTH_NAMES[m - 1] || m} / ${y}`;
  }, [selectedMonth]);

  // 1. Abastecimentos do mês (Interno + Externo)
  const monthlyRecords = useMemo(() => {
    return allFuelRecords
      .filter((r) => {
        if (selectedMonth !== 'ALL' && extractYearMonth(r.date) !== selectedMonth) {
          return false;
        }
        return true;
      })
      .map((r) => {
        const internal = isInternalRecord(r);
        const veh = r.vehicleId ? vehicleMap.get(r.vehicleId) : undefined;
        const plate = r.vehiclePlate || veh?.plate || (veh as any)?.placa || '—';
        const model = veh ? `${veh.brand || ''} ${veh.model || ''}`.trim() : '';
        const garageOrStation = resolveGarageOrStationLabel(r, internal);
        const driverName = r.driver?.name || (r.notes?.match(/Responsável:\s*([^|]+)/i)?.[1]?.trim()) || '—';
        const liters = Number(r.quantity) || 0;
        const cost = Number(r.cost) || 0;
        const unitPrice = Number(r.pricePerLiter) || (liters > 0 ? cost / liters : 0);
        const kmDiff =
          r.mileage && r.initialMileage && r.mileage > r.initialMileage
            ? r.mileage - r.initialMileage
            : 0;
        return {
          ...r,
          _internal: internal,
          _plate: plate,
          _model: model,
          _garageOrStation: garageOrStation,
          _driverName: driverName,
          _liters: liters,
          _cost: cost,
          _unitPrice: unitPrice,
          _kmDiff: kmDiff,
        };
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [allFuelRecords, selectedMonth, vehicleMap]);

  const filteredMonthlyRecords = useMemo(() => {
    return monthlyRecords.filter((r) => {
      if (scopeFilter === 'INTERNAL' && !r._internal) return false;
      if (scopeFilter === 'EXTERNAL' && r._internal) return false;
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase().trim();
        const hay = `${r._plate} ${r._model} ${r._garageOrStation} ${r._driverName} ${r.fuelType} ${r.notes || ''}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [monthlyRecords, scopeFilter, searchTerm]);

  // 2. Compras / Reposição de Estoque do mês (FuelDelivery)
  const monthlyDeliveries = useMemo(() => {
    return deliveries
      .filter((d) => {
        if (selectedMonth !== 'ALL' && extractYearMonth(d.deliveryDate) !== selectedMonth) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (b.deliveryDate || '').localeCompare(a.deliveryDate || ''));
  }, [deliveries, selectedMonth]);

  // 3. Leituras de bomba do mês
  const monthlyReadings = useMemo(() => {
    return readings
      .filter((r) => {
        if (selectedMonth !== 'ALL' && extractYearMonth(r.readingDate) !== selectedMonth) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (b.readingDate || '').localeCompare(a.readingDate || ''));
  }, [readings, selectedMonth]);

  // KPIs consolidados
  const kpis = useMemo(() => {
    let internalLiters = 0;
    let internalCost = 0;
    let internalCount = 0;
    let externalLiters = 0;
    let externalCost = 0;
    let externalCount = 0;

    monthlyRecords.forEach((r) => {
      if (r._internal) {
        internalLiters += r._liters;
        internalCost += r._cost;
        internalCount += 1;
      } else {
        externalLiters += r._liters;
        externalCost += r._cost;
        externalCount += 1;
      }
    });

    const totalLiters = internalLiters + externalLiters;
    const totalCost = internalCost + externalCost;
    const totalCount = internalCount + externalCount;

    const purchasedLiters = monthlyDeliveries.reduce((acc, d) => acc + (Number(d.liters) || 0), 0);
    const purchasedCost = monthlyDeliveries.reduce((acc, d) => acc + (Number(d.totalPrice) || 0), 0);
    const avgPurchasePrice = purchasedLiters > 0 ? purchasedCost / purchasedLiters : 0;

    const currentTankStock = tanks.reduce((acc, t) => acc + (Number(t.currentLevel) || 0), 0);
    const totalTankCapacity = tanks.reduce((acc, t) => acc + (Number(t.capacity) || 0), 0);

    return {
      internalLiters,
      internalCost,
      internalCount,
      externalLiters,
      externalCost,
      externalCount,
      totalLiters,
      totalCost,
      totalCount,
      purchasedLiters,
      purchasedCost,
      avgPurchasePrice,
      deliveriesCount: monthlyDeliveries.length,
      stockBalanceDelta: purchasedLiters - internalLiters,
      currentTankStock,
      totalTankCapacity,
    };
  }, [monthlyRecords, monthlyDeliveries, tanks]);

  // Relatório 1: Por Veículo (inclui consumo km/L e custo/km)
  const byVehicleReport = useMemo(() => {
    const map = new Map<string, {
      vehicleId: string;
      plate: string;
      model: string;
      count: number;
      internalCount: number;
      externalCount: number;
      internalLiters: number;
      externalLiters: number;
      totalLiters: number;
      totalCost: number;
      minKm: number;
      maxKm: number;
      explicitKmSum: number;
    }>();

    filteredMonthlyRecords.forEach((r) => {
      const key = r.vehicleId || r._plate;
      const cur = map.get(key) || {
        vehicleId: r.vehicleId || key,
        plate: r._plate,
        model: r._model,
        count: 0,
        internalCount: 0,
        externalCount: 0,
        internalLiters: 0,
        externalLiters: 0,
        totalLiters: 0,
        totalCost: 0,
        minKm: Number.POSITIVE_INFINITY,
        maxKm: 0,
        explicitKmSum: 0,
      };

      cur.count += 1;
      if (r._internal) {
        cur.internalCount += 1;
        cur.internalLiters += r._liters;
      } else {
        cur.externalCount += 1;
        cur.externalLiters += r._liters;
      }
      cur.totalLiters += r._liters;
      cur.totalCost += r._cost;
      if (r._kmDiff > 0) cur.explicitKmSum += r._kmDiff;
      if (r.initialMileage && r.initialMileage > 0) {
        cur.minKm = Math.min(cur.minKm, r.initialMileage);
      }
      if (r.mileage && r.mileage > 0) {
        cur.minKm = Math.min(cur.minKm, r.mileage);
        cur.maxKm = Math.max(cur.maxKm, r.mileage);
      }
      map.set(key, cur);
    });

    return Array.from(map.values())
      .map((item) => {
        const kmByRange = item.maxKm > item.minKm && Number.isFinite(item.minKm) ? item.maxKm - item.minKm : 0;
        const kmTraveled = Math.max(item.explicitKmSum, kmByRange);
        const kmPerLiter = kmTraveled > 0 && item.totalLiters > 0 ? kmTraveled / item.totalLiters : 0;
        const costPerKm = kmTraveled > 0 && item.totalCost > 0 ? item.totalCost / kmTraveled : 0;
        const avgPrice = item.totalLiters > 0 ? item.totalCost / item.totalLiters : 0;
        return { ...item, kmTraveled, kmPerLiter, costPerKm, avgPrice };
      })
      .sort((a, b) => b.totalLiters - a.totalLiters);
  }, [filteredMonthlyRecords]);

  // Relatório 2: Por Garagem / Posto
  const byGarageReport = useMemo(() => {
    const map = new Map<string, {
      name: string;
      isInternal: boolean;
      count: number;
      vehicles: Set<string>;
      totalLiters: number;
      totalCost: number;
    }>();

    filteredMonthlyRecords.forEach((r) => {
      const key = `${r._internal ? 'INT' : 'EXT'}::${r._garageOrStation.toUpperCase()}`;
      const cur = map.get(key) || {
        name: r._garageOrStation,
        isInternal: r._internal,
        count: 0,
        vehicles: new Set<string>(),
        totalLiters: 0,
        totalCost: 0,
      };
      cur.count += 1;
      cur.vehicles.add(r._plate);
      cur.totalLiters += r._liters;
      cur.totalCost += r._cost;
      map.set(key, cur);
    });

    const totalAllLiters = filteredMonthlyRecords.reduce((s, r) => s + r._liters, 0);

    return Array.from(map.values())
      .map((item) => ({
        name: item.name,
        isInternal: item.isInternal,
        count: item.count,
        vehiclesCount: item.vehicles.size,
        totalLiters: item.totalLiters,
        totalCost: item.totalCost,
        avgPrice: item.totalLiters > 0 ? item.totalCost / item.totalLiters : 0,
        sharePct: totalAllLiters > 0 ? (item.totalLiters / totalAllLiters) * 100 : 0,
      }))
      .sort((a, b) => b.totalLiters - a.totalLiters);
  }, [filteredMonthlyRecords]);

  // Relatório 3: Reposição de Estoque por Tanque
  const stockByTankReport = useMemo(() => {
    return tanks.map((tank) => {
      const tankDeliveries = monthlyDeliveries.filter((d) => d.fuelTankId === tank.id);
      const boughtLiters = tankDeliveries.reduce((acc, d) => acc + (Number(d.liters) || 0), 0);
      const boughtCost = tankDeliveries.reduce((acc, d) => acc + (Number(d.totalPrice) || 0), 0);
      const pctFull = tank.capacity > 0 ? Math.min(100, (tank.currentLevel / tank.capacity) * 100) : 0;
      return {
        ...tank,
        deliveriesCount: tankDeliveries.length,
        boughtLiters,
        boughtCost,
        avgBuyPrice: boughtLiters > 0 ? boughtCost / boughtLiters : 0,
        pctFull,
      };
    });
  }, [tanks, monthlyDeliveries]);

  // Relatório 4: Consumo por Combustível + Média Geral da Frota
  const consumptionSummary = useMemo(() => {
    const byFuelMap = new Map<string, { fuelType: string; count: number; liters: number; cost: number }>();
    filteredMonthlyRecords.forEach((r) => {
      const ft = (r.fuelType || 'DIESEL').toUpperCase();
      const cur = byFuelMap.get(ft) || { fuelType: ft, count: 0, liters: 0, cost: 0 };
      cur.count += 1;
      cur.liters += r._liters;
      cur.cost += r._cost;
      byFuelMap.set(ft, cur);
    });

    const totalLiters = filteredMonthlyRecords.reduce((s, r) => s + r._liters, 0);
    const totalKm = byVehicleReport.reduce((s, v) => s + v.kmTraveled, 0);
    const totalCost = filteredMonthlyRecords.reduce((s, r) => s + r._cost, 0);
    const litersWithKm = byVehicleReport.filter((v) => v.kmTraveled > 0).reduce((s, v) => s + v.totalLiters, 0);
    const fleetAvgKmPerLiter = totalKm > 0 && litersWithKm > 0 ? totalKm / litersWithKm : 0;
    const fleetCostPerKm = totalKm > 0 && totalCost > 0 ? totalCost / totalKm : 0;

    const byFuel = Array.from(byFuelMap.values())
      .map((f) => ({
        ...f,
        label: FUEL_TYPE_LABELS[f.fuelType] || f.fuelType,
        avgPrice: f.liters > 0 ? f.cost / f.liters : 0,
        sharePct: totalLiters > 0 ? (f.liters / totalLiters) * 100 : 0,
      }))
      .sort((a, b) => b.liters - a.liters);

    return { byFuel, totalKm, fleetAvgKmPerLiter, fleetCostPerKm };
  }, [filteredMonthlyRecords, byVehicleReport]);

  // Função de impressão via iframe oculto (mesmo padrão confiável que nunca falha em modais/dark mode)
  const printReportHtml = (title: string, bodySectionsHtml: string) => {
    const companyTitle = empresa?.name || 'VIAÇÃO SÃO SILVESTRE S.A.';
    const generatedAt = new Date().toLocaleString('pt-BR');

    const fullHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)} - ${escapeHtml(competenceLabel)}</title>
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; color: #111827; background: #fff; font-size: 10.5px; line-height: 1.35; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111827; padding-bottom: 8px; margin-bottom: 12px; }
    .company { font-size: 14px; font-weight: 700; text-transform: uppercase; }
    .report-title { font-size: 12px; font-weight: 700; color: #1d4ed8; margin-top: 2px; }
    .meta { text-align: right; font-size: 9.5px; color: #4b5563; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
    .kpi { border: 1px solid #d1d5db; border-radius: 5px; padding: 7px 9px; background: #f9fafb; }
    .kpi-label { font-size: 8.5px; text-transform: uppercase; color: #4b5563; font-weight: 600; }
    .kpi-val { font-size: 13px; font-weight: 700; color: #111827; margin-top: 2px; }
    .kpi-sub { font-size: 8.5px; color: #6b7280; margin-top: 2px; }
    h3 { font-size: 11px; font-weight: 700; text-transform: uppercase; background: #e5e7eb; padding: 5px 8px; border-left: 4px solid #1d4ed8; margin: 12px 0 6px 0; page-break-after: avoid; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 9.5px; }
    th, td { border: 1px solid #d1d5db; padding: 4px 6px; text-align: left; }
    thead th { background: #f3f4f6; font-weight: 700; color: #1f2937; }
    .num { text-align: right; font-family: "Courier New", Consolas, monospace; }
    .badge-int { display: inline-block; padding: 1px 5px; border-radius: 3px; background: #dbeafe; color: #1e40af; font-weight: 700; font-size: 8.5px; }
    .badge-ext { display: inline-block; padding: 1px 5px; border-radius: 3px; background: #dcfce7; color: #166534; font-weight: 700; font-size: 8.5px; }
    .total-row td { background: #f3f4f6; font-weight: 700; border-top: 1.5px solid #6b7280; }
    .footer { margin-top: 16px; border-top: 1px solid #d1d5db; padding-top: 6px; font-size: 8.5px; color: #6b7280; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="company">${escapeHtml(companyTitle)}</div>
      <div class="report-title">${escapeHtml(title)}</div>
    </div>
    <div class="meta">
      <div><strong>Competência:</strong> ${escapeHtml(competenceLabel)}</div>
      <div>Emitido em: ${escapeHtml(generatedAt)}</div>
    </div>
  </div>

  <div class="kpi-grid">
    <div class="kpi">
      <div class="kpi-label">Abastecimento Total</div>
      <div class="kpi-val">${escapeHtml(fmtLiters(kpis.totalLiters))}</div>
      <div class="kpi-sub">Int: ${escapeHtml(fmtLiters(kpis.internalLiters, 1))} | Ext: ${escapeHtml(fmtLiters(kpis.externalLiters, 1))}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Custo Total Abastecimentos</div>
      <div class="kpi-val">${escapeHtml(fmtCurrency(kpis.totalCost))}</div>
      <div class="kpi-sub">${kpis.totalCount} lançamentos (${kpis.internalCount} int / ${kpis.externalCount} ext)</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Reposição Comprada (NF)</div>
      <div class="kpi-val">${escapeHtml(fmtLiters(kpis.purchasedLiters))}</div>
      <div class="kpi-sub">${escapeHtml(fmtCurrency(kpis.purchasedCost))} (${kpis.deliveriesCount} notas)</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Consumo Médio da Frota</div>
      <div class="kpi-val">${consumptionSummary.fleetAvgKmPerLiter > 0 ? `${consumptionSummary.fleetAvgKmPerLiter.toFixed(2)} km/L` : '—'}</div>
      <div class="kpi-sub">Estoque Tanques: ${escapeHtml(fmtLiters(kpis.currentTankStock, 0))}</div>
    </div>
  </div>

  ${bodySectionsHtml}

  <div class="footer">
    <span>FluxBus — Gestão Integrada de Frotas</span>
    <span>Fechamento Mensal de Combustível • ${escapeHtml(competenceLabel)}</span>
  </div>
</body>
</html>`;

    const existing = document.getElementById('fluxbus-closure-print-frame');
    if (existing) existing.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'fluxbus-closure-print-frame';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      iframe.remove();
      return;
    }

    doc.open();
    doc.write(fullHtml);
    doc.close();

    const runPrint = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        setTimeout(() => iframe.remove(), 1500);
      }
    };

    if (iframe.contentWindow.document.readyState === 'complete') {
      setTimeout(runPrint, 120);
    } else {
      iframe.onload = () => setTimeout(runPrint, 120);
    }
  };

  const buildSectionVehiclesHtml = () => `
    <h3>Relatório de Abastecimento e Consumo por Veículo</h3>
    <table>
      <thead>
        <tr>
          <th>Veículo</th>
          <th class="num">Qtd</th>
          <th class="num">Interno (L)</th>
          <th class="num">Externo (L)</th>
          <th class="num">Total (L)</th>
          <th class="num">KM Rodado</th>
          <th class="num">Média (km/L)</th>
          <th class="num">Custo/km</th>
          <th class="num">Custo Total</th>
        </tr>
      </thead>
      <tbody>
        ${
          byVehicleReport.length === 0
            ? '<tr><td colspan="9" style="text-align:center;">Nenhum abastecimento encontrado no período.</td></tr>'
            : byVehicleReport
                .map(
                  (v) => `<tr>
                    <td><strong>${escapeHtml(v.plate)}</strong>${v.model ? ` — ${escapeHtml(v.model)}` : ''}</td>
                    <td class="num">${v.count}</td>
                    <td class="num">${escapeHtml(fmtLiters(v.internalLiters))}</td>
                    <td class="num">${escapeHtml(fmtLiters(v.externalLiters))}</td>
                    <td class="num"><strong>${escapeHtml(fmtLiters(v.totalLiters))}</strong></td>
                    <td class="num">${v.kmTraveled > 0 ? `${v.kmTraveled.toLocaleString('pt-BR')} km` : '—'}</td>
                    <td class="num">${v.kmPerLiter > 0 ? v.kmPerLiter.toFixed(2) : '—'}</td>
                    <td class="num">${v.costPerKm > 0 ? escapeHtml(fmtCurrency(v.costPerKm)) : '—'}</td>
                    <td class="num"><strong>${escapeHtml(fmtCurrency(v.totalCost))}</strong></td>
                  </tr>`
                )
                .join('')
        }
      </tbody>
    </table>
  `;

  const buildSectionGaragesHtml = () => `
    <h3>Relatório de Abastecimento por Garagem / Posto</h3>
    <table>
      <thead>
        <tr>
          <th>Garagem / Posto</th>
          <th>Tipo</th>
          <th class="num">Lançamentos</th>
          <th class="num">Veículos</th>
          <th class="num">Total Litros</th>
          <th class="num">Preço Médio/L</th>
          <th class="num">Valor Total</th>
          <th class="num">% Vol.</th>
        </tr>
      </thead>
      <tbody>
        ${
          byGarageReport.length === 0
            ? '<tr><td colspan="8" style="text-align:center;">Nenhum lançamento encontrado no período.</td></tr>'
            : byGarageReport
                .map(
                  (g) => `<tr>
                    <td><strong>${escapeHtml(g.name)}</strong></td>
                    <td><span class="${g.isInternal ? 'badge-int' : 'badge-ext'}">${g.isInternal ? 'INTERNO' : 'EXTERNO'}</span></td>
                    <td class="num">${g.count}</td>
                    <td class="num">${g.vehiclesCount}</td>
                    <td class="num"><strong>${escapeHtml(fmtLiters(g.totalLiters))}</strong></td>
                    <td class="num">${g.avgPrice > 0 ? escapeHtml(fmtCurrency(g.avgPrice)) : '—'}</td>
                    <td class="num"><strong>${escapeHtml(fmtCurrency(g.totalCost))}</strong></td>
                    <td class="num">${g.sharePct.toFixed(1)}%</td>
                  </tr>`
                )
                .join('')
        }
      </tbody>
    </table>
  `;

  const buildSectionStockHtml = () => `
    <h3>Relatório de Reposição de Estoque de Combustível (Compras / NFs)</h3>
    <table>
      <thead>
        <tr>
          <th>Data</th>
          <th>Nº NF</th>
          <th>Fornecedor</th>
          <th>Tanque / Garagem</th>
          <th class="num">Litros Comprados</th>
          <th class="num">Preço/L</th>
          <th class="num">Valor Total</th>
        </tr>
      </thead>
      <tbody>
        ${
          monthlyDeliveries.length === 0
            ? '<tr><td colspan="7" style="text-align:center;">Nenhuma compra de reposição registrada neste período.</td></tr>'
            : monthlyDeliveries
                .map((d) => {
                  const t = tankMap.get(d.fuelTankId);
                  const tankLabel = `${d.fuelTankName || t?.name || '—'}${t?.garageName ? ` (${t.garageName})` : ''}`;
                  return `<tr>
                    <td>${escapeHtml(fmtDateBr(d.deliveryDate))}</td>
                    <td>${escapeHtml(d.invoiceNumber || 'S/N')}</td>
                    <td>${escapeHtml(d.supplier)}</td>
                    <td>${escapeHtml(tankLabel)}</td>
                    <td class="num"><strong>${escapeHtml(fmtLiters(d.liters))}</strong></td>
                    <td class="num">${escapeHtml(fmtCurrency(d.pricePerLiter))}</td>
                    <td class="num"><strong>${escapeHtml(fmtCurrency(d.totalPrice))}</strong></td>
                  </tr>`;
                })
                .join('')
        }
        <tr class="total-row">
          <td colspan="4">TOTAL COMPRADO PARA REPOSIÇÃO DE ESTOQUE NO PERÍODO</td>
          <td class="num">${escapeHtml(fmtLiters(kpis.purchasedLiters))}</td>
          <td class="num">${kpis.avgPurchasePrice > 0 ? escapeHtml(fmtCurrency(kpis.avgPurchasePrice)) : '—'}</td>
          <td class="num">${escapeHtml(fmtCurrency(kpis.purchasedCost))}</td>
        </tr>
      </tbody>
    </table>
  `;

  const buildSectionConsumptionHtml = () => `
    <h3>Relatório de Consumo por Tipo de Combustível</h3>
    <table>
      <thead>
        <tr>
          <th>Combustível</th>
          <th class="num">Qtd Abast.</th>
          <th class="num">Total Litros</th>
          <th class="num">Preço Médio/L</th>
          <th class="num">Valor Total</th>
          <th class="num">% Participação</th>
        </tr>
      </thead>
      <tbody>
        ${
          consumptionSummary.byFuel.length === 0
            ? '<tr><td colspan="6" style="text-align:center;">Sem dados de consumo no período.</td></tr>'
            : consumptionSummary.byFuel
                .map(
                  (f) => `<tr>
                    <td><strong>${escapeHtml(f.label)}</strong></td>
                    <td class="num">${f.count}</td>
                    <td class="num"><strong>${escapeHtml(fmtLiters(f.liters))}</strong></td>
                    <td class="num">${f.avgPrice > 0 ? escapeHtml(fmtCurrency(f.avgPrice)) : '—'}</td>
                    <td class="num"><strong>${escapeHtml(fmtCurrency(f.cost))}</strong></td>
                    <td class="num">${f.sharePct.toFixed(1)}%</td>
                  </tr>`
                )
                .join('')
        }
      </tbody>
    </table>
  `;

  const buildSectionAllRecordsHtml = () => `
    <h3>Relação Completa de Abastecimentos do Mês (Interno e Externo)</h3>
    <table>
      <thead>
        <tr>
          <th>Data</th>
          <th>Tipo</th>
          <th>Veículo</th>
          <th>Garagem / Posto</th>
          <th>Motorista / Resp.</th>
          <th>Combustível</th>
          <th class="num">Litros</th>
          <th class="num">KM</th>
          <th class="num">Valor</th>
        </tr>
      </thead>
      <tbody>
        ${
          filteredMonthlyRecords.length === 0
            ? '<tr><td colspan="9" style="text-align:center;">Nenhum abastecimento encontrado no período.</td></tr>'
            : filteredMonthlyRecords
                .map(
                  (r) => `<tr>
                    <td>${escapeHtml(fmtDateBr(r.date))}</td>
                    <td><span class="${r._internal ? 'badge-int' : 'badge-ext'}">${r._internal ? 'INT' : 'EXT'}</span></td>
                    <td><strong>${escapeHtml(r._plate)}</strong></td>
                    <td>${escapeHtml(r._garageOrStation)}</td>
                    <td>${escapeHtml(r._driverName)}</td>
                    <td>${escapeHtml(FUEL_TYPE_LABELS[r.fuelType] || r.fuelType)}</td>
                    <td class="num">${escapeHtml(fmtLiters(r._liters))}</td>
                    <td class="num">${r.mileage ? r.mileage.toLocaleString('pt-BR') : '—'}</td>
                    <td class="num">${escapeHtml(fmtCurrency(r._cost))}</td>
                  </tr>`
                )
                .join('')
        }
      </tbody>
    </table>
  `;

  const exportCsv = (filename: string, headers: string[], rows: (string | number)[][]) => {
    const csvLines = [
      headers.join(';'),
      ...rows.map((row) =>
        row
          .map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`)
          .join(';')
      ),
    ];
    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename}_${selectedMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSyncAll = () => {
    refetchReadings();
    refetchDeliveries();
    refetchTanks();
    if (!propFuelRecords) refetchRecords();
    onRefresh?.();
  };

  if (readingsLoading && deliveriesLoading && recordsLoading) {
    return <LoadingSpinner />;
  }

  return (
    <div className="space-y-6">
      {/* Barra Superior: Competência + Ações de Relatório */}
      <Card className="bg-seguranca-graphite border-gray-700">
        <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Archive className="h-5 w-5 text-purple-400" />
              Fechamento Mensal de Abastecimentos &amp; Relatórios
            </h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Consolidação de abastecimentos internos e externos, reposição de estoque (compras) e indicadores de consumo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Navegador de Mês */}
            <div className="flex items-center bg-gray-900 border border-gray-700 rounded-lg p-1 gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => shiftMonth(-1)}
                className="h-7 w-7 p-0 text-gray-300 hover:text-white"
                title="Mês anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <input
                type="month"
                value={selectedMonth === 'ALL' ? '' : selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value || 'ALL')}
                className="bg-transparent text-xs font-semibold text-white px-2 h-7 outline-none"
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => shiftMonth(1)}
                className="h-7 w-7 p-0 text-gray-300 hover:text-white"
                title="Próximo mês"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant={selectedMonth === 'ALL' ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => setSelectedMonth(selectedMonth === 'ALL' ? defaultMonth : 'ALL')}
                className={`h-7 px-2 text-xs ${selectedMonth === 'ALL' ? 'bg-purple-600 text-white hover:bg-purple-500' : 'text-gray-400 hover:text-white'}`}
              >
                Todos
              </Button>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSyncAll}
              className="border-gray-600 text-gray-200 hover:bg-gray-800 h-9"
            >
              <RefreshCw className="h-4 w-4 mr-1.5" />
              Atualizar
            </Button>

            <Button
              type="button"
              size="sm"
              onClick={() =>
                printReportHtml(
                  'Fechamento Mensal Consolidado de Combustível',
                  [
                    buildSectionConsumptionHtml(),
                    buildSectionGaragesHtml(),
                    buildSectionStockHtml(),
                    buildSectionVehiclesHtml(),
                    buildSectionAllRecordsHtml(),
                  ].join('')
                )
              }
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold h-9"
            >
              <Printer className="h-4 w-4 mr-1.5" />
              Imprimir Fechamento Completo
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* KPIs Consolidados do Mês */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="bg-seguranca-graphite border-gray-700">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                Total Abastecido ({competenceLabel})
              </span>
              <Droplets className="h-4 w-4 text-blue-400" />
            </div>
            <div className="text-2xl font-bold text-white">{fmtLiters(kpis.totalLiters, 1)}</div>
            <div className="text-xs text-gray-400 mt-1 flex items-center justify-between">
              <span className="text-blue-300">Interno: {fmtLiters(kpis.internalLiters, 1)}</span>
              <span className="text-emerald-300">Externo: {fmtLiters(kpis.externalLiters, 1)}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-seguranca-graphite border-gray-700">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                Custo Total Abastecimentos
              </span>
              <DollarSign className="h-4 w-4 text-amber-400" />
            </div>
            <div className="text-2xl font-bold text-seguranca-yellow">{fmtCurrency(kpis.totalCost)}</div>
            <div className="text-xs text-gray-400 mt-1">
              {kpis.totalCount} lançamento(s) • {kpis.internalCount} int / {kpis.externalCount} ext
            </div>
          </CardContent>
        </Card>

        <Card className="bg-seguranca-graphite border-emerald-700/50">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                Reposição Comprada (Estoque)
              </span>
              <PackagePlus className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="text-2xl font-bold text-emerald-400">{fmtLiters(kpis.purchasedLiters, 1)}</div>
            <div className="text-xs text-gray-400 mt-1 flex items-center justify-between">
              <span>{fmtCurrency(kpis.purchasedCost)}</span>
              <span>{kpis.deliveriesCount} NF(s)</span>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-seguranca-graphite border-gray-700">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                Consumo Médio &amp; Tanques
              </span>
              <TrendingUp className="h-4 w-4 text-purple-400" />
            </div>
            <div className="text-2xl font-bold text-purple-300">
              {consumptionSummary.fleetAvgKmPerLiter > 0
                ? `${consumptionSummary.fleetAvgKmPerLiter.toFixed(2)} km/L`
                : `${kpis.totalCount > 0 ? (kpis.totalLiters / kpis.totalCount).toFixed(1) : '0,0'} L/abast`}
            </div>
            <div className="text-xs text-gray-400 mt-1">
              Estoque atual tanques: <strong className="text-white">{fmtLiters(kpis.currentTankStock, 0)}</strong>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Sub-abas dos Relatórios de Fechamento */}
      <Tabs value={activeSubTab} onValueChange={setActiveSubTab} className="w-full">
        <TabsList className="flex items-center justify-start h-auto w-full bg-gray-900/90 border border-gray-700 overflow-x-auto no-scrollbar p-1 gap-1 rounded-xl">
          <TabsTrigger value="abastecimentos" className="text-xs px-3 py-2 data-[state=active]:bg-blue-600 data-[state=active]:text-white">
            <Layers className="h-3.5 w-3.5 mr-1.5" />
            Abastecimentos do Mês ({filteredMonthlyRecords.length})
          </TabsTrigger>
          <TabsTrigger value="veiculos" className="text-xs px-3 py-2 data-[state=active]:bg-blue-600 data-[state=active]:text-white">
            <Car className="h-3.5 w-3.5 mr-1.5" />
            Por Veículo ({byVehicleReport.length})
          </TabsTrigger>
          <TabsTrigger value="garagens" className="text-xs px-3 py-2 data-[state=active]:bg-blue-600 data-[state=active]:text-white">
            <Building2 className="h-3.5 w-3.5 mr-1.5" />
            Por Garagem / Posto ({byGarageReport.length})
          </TabsTrigger>
          <TabsTrigger value="reposicao" className="text-xs px-3 py-2 data-[state=active]:bg-emerald-600 data-[state=active]:text-white">
            <PackagePlus className="h-3.5 w-3.5 mr-1.5" />
            Reposição de Estoque ({monthlyDeliveries.length})
          </TabsTrigger>
          <TabsTrigger value="consumo" className="text-xs px-3 py-2 data-[state=active]:bg-amber-600 data-[state=active]:text-white">
            <TrendingUp className="h-3.5 w-3.5 mr-1.5" />
            Relatório de Consumo
          </TabsTrigger>
          <TabsTrigger value="bombas" className="text-xs px-3 py-2 data-[state=active]:bg-purple-600 data-[state=active]:text-white">
            <Gauge className="h-3.5 w-3.5 mr-1.5" />
            Leituras de Bomba ({monthlyReadings.length})
          </TabsTrigger>
        </TabsList>

        {/* SUB-ABA 1: TODOS OS ABASTECIMENTOS DO MÊS (INTERNO + EXTERNO) */}
        <TabsContent value="abastecimentos" className="mt-4">
          <Card className="bg-seguranca-graphite border-gray-700">
            <CardHeader className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-gray-700/60">
              <div>
                <CardTitle className="text-base text-white flex items-center gap-2">
                  <Fuel className="h-4 w-4 text-blue-400" />
                  Todos os Abastecimentos do Mês — Interno e Externo
                </CardTitle>
                <p className="text-xs text-gray-400 mt-0.5">
                  Competência: {competenceLabel}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-56">
                  <Search className="h-3.5 w-3.5 text-gray-400 absolute left-2.5 top-2.5" />
                  <Input
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Filtrar placa, garagem, motorista..."
                    className="h-8 pl-8 text-xs bg-gray-900 border-gray-700 text-white"
                  />
                </div>
                <div className="flex items-center bg-gray-900 border border-gray-700 rounded-md p-0.5 text-xs">
                  {(['ALL', 'INTERNAL', 'EXTERNAL'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setScopeFilter(mode)}
                      className={`px-2.5 py-1 rounded ${
                        scopeFilter === mode
                          ? 'bg-blue-600 text-white font-semibold'
                          : 'text-gray-400 hover:text-white'
                      }`}
                    >
                      {mode === 'ALL' ? 'Todos' : mode === 'INTERNAL' ? 'Internos' : 'Externos'}
                    </button>
                  ))}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    exportCsv(
                      'fechamento_abastecimentos',
                      ['Data', 'Tipo', 'Veículo', 'Garagem/Posto', 'Motorista', 'Combustível', 'Litros', 'KM', 'Valor Total'],
                      filteredMonthlyRecords.map((r) => [
                        fmtDateBr(r.date),
                        r._internal ? 'INTERNO' : 'EXTERNO',
                        r._plate,
                        r._garageOrStation,
                        r._driverName,
                        FUEL_TYPE_LABELS[r.fuelType] || r.fuelType,
                        r._liters.toFixed(2),
                        r.mileage || '',
                        r._cost.toFixed(2),
                      ])
                    )
                  }
                  className="h-8 text-xs border-gray-600 text-gray-200"
                >
                  <Download className="h-3.5 w-3.5 mr-1" /> CSV
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    printReportHtml('Relatório de Abastecimentos do Mês (Interno e Externo)', buildSectionAllRecordsHtml())
                  }
                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-500 text-white"
                >
                  <Printer className="h-3.5 w-3.5 mr-1" /> Imprimir
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-gray-700 bg-gray-900/50">
                    <TableHead>Data</TableHead>
                    <TableHead>Origem</TableHead>
                    <TableHead>Veículo</TableHead>
                    <TableHead>Garagem / Posto</TableHead>
                    <TableHead>Responsável / Motorista</TableHead>
                    <TableHead>Combustível</TableHead>
                    <TableHead className="text-right">Litros</TableHead>
                    <TableHead className="text-right">KM</TableHead>
                    <TableHead className="text-right">Custo Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredMonthlyRecords.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center text-gray-400 py-8">
                        Nenhum abastecimento encontrado para {competenceLabel}.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredMonthlyRecords.map((r) => (
                      <TableRow key={r.id} className="border-gray-700/60 hover:bg-gray-800/40">
                        <TableCell className="whitespace-nowrap text-xs">{fmtDateBr(r.date)}</TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              r._internal
                                ? 'bg-blue-500/15 text-blue-300 border-blue-500/40 text-[10px]'
                                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 text-[10px]'
                            }
                          >
                            {r._internal ? 'INTERNO' : 'EXTERNO'}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-semibold text-white whitespace-nowrap">
                          {r._plate}
                          {r._model && <span className="block text-[10px] font-normal text-gray-400">{r._model}</span>}
                        </TableCell>
                        <TableCell className="text-xs text-gray-200">{r._garageOrStation}</TableCell>
                        <TableCell className="text-xs text-gray-300">{r._driverName}</TableCell>
                        <TableCell className="text-xs">{FUEL_TYPE_LABELS[r.fuelType] || r.fuelType}</TableCell>
                        <TableCell className="text-right font-mono font-semibold text-blue-300 whitespace-nowrap">
                          {fmtLiters(r._liters)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs text-gray-300">
                          {r.mileage ? r.mileage.toLocaleString('pt-BR') : '—'}
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold text-seguranca-yellow whitespace-nowrap">
                          {fmtCurrency(r._cost)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* SUB-ABA 2: RELATÓRIO POR VEÍCULO */}
        <TabsContent value="veiculos" className="mt-4">
          <Card className="bg-seguranca-graphite border-gray-700">
            <CardHeader className="flex flex-row items-center justify-between border-b border-gray-700/60">
              <CardTitle className="text-base text-white flex items-center gap-2">
                <Car className="h-4 w-4 text-blue-400" />
                Relatório de Abastecimento por Veículo ({competenceLabel})
              </CardTitle>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    exportCsv(
                      'relatorio_abastecimento_por_veiculo',
                      ['Placa', 'Modelo', 'Qtd', 'Litros Interno', 'Litros Externo', 'Total Litros', 'KM Rodado', 'Média km/L', 'Custo/km', 'Custo Total'],
                      byVehicleReport.map((v) => [
                        v.plate,
                        v.model,
                        v.count,
                        v.internalLiters.toFixed(2),
                        v.externalLiters.toFixed(2),
                        v.totalLiters.toFixed(2),
                        v.kmTraveled,
                        v.kmPerLiter > 0 ? v.kmPerLiter.toFixed(2) : '',
                        v.costPerKm > 0 ? v.costPerKm.toFixed(2) : '',
                        v.totalCost.toFixed(2),
                      ])
                    )
                  }
                  className="h-8 text-xs border-gray-600 text-gray-200"
                >
                  <Download className="h-3.5 w-3.5 mr-1" /> CSV
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    printReportHtml('Relatório de Abastecimento por Veículo', buildSectionVehiclesHtml())
                  }
                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-500 text-white"
                >
                  <Printer className="h-3.5 w-3.5 mr-1" /> Imprimir / PDF
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-gray-700 bg-gray-900/50">
                    <TableHead>Veículo</TableHead>
                    <TableHead className="text-right">Qtd</TableHead>
                    <TableHead className="text-right">Interno (L)</TableHead>
                    <TableHead className="text-right">Externo (L)</TableHead>
                    <TableHead className="text-right">Total Litros</TableHead>
                    <TableHead className="text-right">KM Rodado</TableHead>
                    <TableHead className="text-right">Média (km/L)</TableHead>
                    <TableHead className="text-right">Custo/km</TableHead>
                    <TableHead className="text-right">Custo Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {byVehicleReport.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center text-gray-400 py-8">
                        Nenhum abastecimento por veículo em {competenceLabel}.
                      </TableCell>
                    </TableRow>
                  ) : (
                    byVehicleReport.map((v) => (
                      <TableRow key={v.vehicleId} className="border-gray-700/60 hover:bg-gray-800/40">
                        <TableCell>
                          <span className="font-bold text-white">{v.plate}</span>
                          {v.model && <span className="block text-[11px] text-gray-400">{v.model}</span>}
                        </TableCell>
                        <TableCell className="text-right font-mono">{v.count}</TableCell>
                        <TableCell className="text-right font-mono text-blue-300">{fmtLiters(v.internalLiters)}</TableCell>
                        <TableCell className="text-right font-mono text-emerald-300">{fmtLiters(v.externalLiters)}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-white">{fmtLiters(v.totalLiters)}</TableCell>
                        <TableCell className="text-right font-mono text-gray-300">
                          {v.kmTraveled > 0 ? `${v.kmTraveled.toLocaleString('pt-BR')} km` : '—'}
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold text-purple-300">
                          {v.kmPerLiter > 0 ? `${v.kmPerLiter.toFixed(2)} km/L` : '—'}
                        </TableCell>
                        <TableCell className="text-right font-mono text-gray-300">
                          {v.costPerKm > 0 ? fmtCurrency(v.costPerKm) : '—'}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-seguranca-yellow">
                          {fmtCurrency(v.totalCost)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* SUB-ABA 3: RELATÓRIO POR GARAGEM / POSTO */}
        <TabsContent value="garagens" className="mt-4">
          <Card className="bg-seguranca-graphite border-gray-700">
            <CardHeader className="flex flex-row items-center justify-between border-b border-gray-700/60">
              <CardTitle className="text-base text-white flex items-center gap-2">
                <Building2 className="h-4 w-4 text-blue-400" />
                Relatório de Abastecimento por Garagem / Posto ({competenceLabel})
              </CardTitle>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    exportCsv(
                      'relatorio_abastecimento_por_garagem',
                      ['Garagem/Posto', 'Tipo', 'Lançamentos', 'Veículos', 'Total Litros', 'Preço Médio/L', 'Valor Total', '% Volume'],
                      byGarageReport.map((g) => [
                        g.name,
                        g.isInternal ? 'INTERNO' : 'EXTERNO',
                        g.count,
                        g.vehiclesCount,
                        g.totalLiters.toFixed(2),
                        g.avgPrice.toFixed(2),
                        g.totalCost.toFixed(2),
                        `${g.sharePct.toFixed(1)}%`,
                      ])
                    )
                  }
                  className="h-8 text-xs border-gray-600 text-gray-200"
                >
                  <Download className="h-3.5 w-3.5 mr-1" /> CSV
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    printReportHtml('Relatório de Abastecimento por Garagem / Posto', buildSectionGaragesHtml())
                  }
                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-500 text-white"
                >
                  <Printer className="h-3.5 w-3.5 mr-1" /> Imprimir / PDF
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-gray-700 bg-gray-900/50">
                    <TableHead>Garagem / Posto</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead className="text-right">Lançamentos</TableHead>
                    <TableHead className="text-right">Veículos</TableHead>
                    <TableHead className="text-right">Total Litros</TableHead>
                    <TableHead className="text-right">Preço Médio/L</TableHead>
                    <TableHead className="text-right">Valor Total</TableHead>
                    <TableHead className="text-right">% Volume</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {byGarageReport.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-gray-400 py-8">
                        Nenhum abastecimento por garagem/posto em {competenceLabel}.
                      </TableCell>
                    </TableRow>
                  ) : (
                    byGarageReport.map((g, idx) => (
                      <TableRow key={idx} className="border-gray-700/60 hover:bg-gray-800/40">
                        <TableCell className="font-semibold text-white">{g.name}</TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              g.isInternal
                                ? 'bg-blue-500/15 text-blue-300 border-blue-500/40 text-[10px]'
                                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 text-[10px]'
                            }
                          >
                            {g.isInternal ? 'GARAGEM (INTERNO)' : 'POSTO EXTERNO'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-mono">{g.count}</TableCell>
                        <TableCell className="text-right font-mono">{g.vehiclesCount}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-blue-300">{fmtLiters(g.totalLiters)}</TableCell>
                        <TableCell className="text-right font-mono text-gray-300">
                          {g.avgPrice > 0 ? fmtCurrency(g.avgPrice) : '—'}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-seguranca-yellow">
                          {fmtCurrency(g.totalCost)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-gray-300">{g.sharePct.toFixed(1)}%</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* SUB-ABA 4: RELATÓRIO DE REPOSIÇÃO DE ESTOQUE (COMPRAS) */}
        <TabsContent value="reposicao" className="mt-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="bg-emerald-950/30 border-emerald-700/50">
              <CardContent className="p-4">
                <span className="text-xs uppercase font-semibold text-emerald-300">Litros Comprados para Reposição</span>
                <div className="text-2xl font-bold text-emerald-400 mt-1">{fmtLiters(kpis.purchasedLiters)}</div>
                <span className="text-xs text-gray-400">{kpis.deliveriesCount} entrada(s) / NF(s) no período</span>
              </CardContent>
            </Card>
            <Card className="bg-seguranca-graphite border-gray-700">
              <CardContent className="p-4">
                <span className="text-xs uppercase font-semibold text-gray-400">Investimento em Reposição</span>
                <div className="text-2xl font-bold text-seguranca-yellow mt-1">{fmtCurrency(kpis.purchasedCost)}</div>
                <span className="text-xs text-gray-400">
                  Preço médio compra: {kpis.avgPurchasePrice > 0 ? `${fmtCurrency(kpis.avgPurchasePrice)}/L` : '—'}
                </span>
              </CardContent>
            </Card>
            <Card className="bg-seguranca-graphite border-gray-700">
              <CardContent className="p-4">
                <span className="text-xs uppercase font-semibold text-gray-400">Balanço Comprado vs Saída Interna</span>
                <div className={`text-2xl font-bold mt-1 ${kpis.stockBalanceDelta >= 0 ? 'text-blue-400' : 'text-red-400'}`}>
                  {kpis.stockBalanceDelta >= 0 ? '+' : ''}{fmtLiters(kpis.stockBalanceDelta)}
                </div>
                <span className="text-xs text-gray-400">
                  Saída interna no mês: {fmtLiters(kpis.internalLiters)}
                </span>
              </CardContent>
            </Card>
          </div>

          <Card className="bg-seguranca-graphite border-gray-700">
            <CardHeader className="flex flex-row items-center justify-between border-b border-gray-700/60">
              <CardTitle className="text-base text-white flex items-center gap-2">
                <PackagePlus className="h-4 w-4 text-emerald-400" />
                Notas de Reposição de Estoque ({competenceLabel})
              </CardTitle>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    exportCsv(
                      'relatorio_reposicao_estoque_combustivel',
                      ['Data', 'Nº NF', 'Fornecedor', 'Tanque', 'Garagem', 'Litros Comprados', 'Preço/L', 'Valor Total'],
                      monthlyDeliveries.map((d) => {
                        const t = tankMap.get(d.fuelTankId);
                        return [
                          fmtDateBr(d.deliveryDate),
                          d.invoiceNumber || 'S/N',
                          d.supplier,
                          d.fuelTankName || t?.name || '',
                          t?.garageName || '',
                          Number(d.liters || 0).toFixed(2),
                          Number(d.pricePerLiter || 0).toFixed(2),
                          Number(d.totalPrice || 0).toFixed(2),
                        ];
                      })
                    )
                  }
                  className="h-8 text-xs border-gray-600 text-gray-200"
                >
                  <Download className="h-3.5 w-3.5 mr-1" /> CSV
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    printReportHtml('Relatório de Reposição de Estoque de Combustível', buildSectionStockHtml())
                  }
                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-500 text-white"
                >
                  <Printer className="h-3.5 w-3.5 mr-1" /> Imprimir / PDF
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-gray-700 bg-gray-900/50">
                    <TableHead>Data</TableHead>
                    <TableHead>Nº NF</TableHead>
                    <TableHead>Fornecedor</TableHead>
                    <TableHead>Tanque / Garagem</TableHead>
                    <TableHead className="text-right">Litros Comprados</TableHead>
                    <TableHead className="text-right">Preço/L</TableHead>
                    <TableHead className="text-right">Valor Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {monthlyDeliveries.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-gray-400 py-8">
                        Nenhuma compra de reposição de estoque encontrada em {competenceLabel}.
                      </TableCell>
                    </TableRow>
                  ) : (
                    monthlyDeliveries.map((d: FuelDelivery) => {
                      const t = tankMap.get(d.fuelTankId);
                      return (
                        <TableRow key={d.id} className="border-gray-700/60 hover:bg-gray-800/40">
                          <TableCell className="text-xs whitespace-nowrap">{fmtDateBr(d.deliveryDate)}</TableCell>
                          <TableCell className="font-mono text-xs text-white">{d.invoiceNumber || 'S/N'}</TableCell>
                          <TableCell className="text-xs text-gray-200">{d.supplier}</TableCell>
                          <TableCell className="text-xs text-gray-300">
                            {d.fuelTankName || t?.name || '—'}
                            {t?.garageName && <span className="text-gray-400"> ({t.garageName})</span>}
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold text-emerald-400">
                            {fmtLiters(d.liters)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs text-gray-300">
                            {fmtCurrency(d.pricePerLiter)}
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold text-seguranca-yellow">
                            {fmtCurrency(d.totalPrice)}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Resumo por Tanque */}
          {stockByTankReport.length > 0 && (
            <Card className="bg-seguranca-graphite border-gray-700">
              <CardHeader className="border-b border-gray-700/60">
                <CardTitle className="text-sm text-white flex items-center gap-2">
                  <FileText className="h-4 w-4 text-amber-400" />
                  Posição de Estoque &amp; Reposição por Tanque
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-gray-700 bg-gray-900/50">
                      <TableHead>Tanque</TableHead>
                      <TableHead>Garagem</TableHead>
                      <TableHead>Combustível</TableHead>
                      <TableHead className="text-right">Comprado no Mês</TableHead>
                      <TableHead className="text-right">Nível Atual</TableHead>
                      <TableHead className="text-right">Capacidade</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stockByTankReport.map((t) => (
                      <TableRow key={t.id} className="border-gray-700/60">
                        <TableCell className="font-semibold text-white">{t.name}</TableCell>
                        <TableCell className="text-xs text-gray-300">{t.garageName || '—'}</TableCell>
                        <TableCell className="text-xs">{FUEL_TYPE_LABELS[t.fuelType] || t.fuelType}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-emerald-400">
                          {fmtLiters(t.boughtLiters)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold text-blue-300">
                          {fmtLiters(t.currentLevel, 0)} ({t.pctFull.toFixed(0)}%)
                        </TableCell>
                        <TableCell className="text-right font-mono text-gray-400">
                          {fmtLiters(t.capacity, 0)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* SUB-ABA 5: RELATÓRIO DE CONSUMO */}
        <TabsContent value="consumo" className="mt-4 space-y-4">
          <Card className="bg-seguranca-graphite border-gray-700">
            <CardHeader className="flex flex-row items-center justify-between border-b border-gray-700/60">
              <CardTitle className="text-base text-white flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-amber-400" />
                Relatório de Consumo por Combustível ({competenceLabel})
              </CardTitle>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    exportCsv(
                      'relatorio_consumo_combustivel',
                      ['Combustível', 'Qtd Abastecimentos', 'Total Litros', 'Preço Médio/L', 'Valor Total', '% Participação'],
                      consumptionSummary.byFuel.map((f) => [
                        f.label,
                        f.count,
                        f.liters.toFixed(2),
                        f.avgPrice.toFixed(2),
                        f.cost.toFixed(2),
                        `${f.sharePct.toFixed(1)}%`,
                      ])
                    )
                  }
                  className="h-8 text-xs border-gray-600 text-gray-200"
                >
                  <Download className="h-3.5 w-3.5 mr-1" /> CSV
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    printReportHtml(
                      'Relatório de Consumo de Combustível',
                      buildSectionConsumptionHtml() + buildSectionVehiclesHtml()
                    )
                  }
                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-500 text-white"
                >
                  <Printer className="h-3.5 w-3.5 mr-1" /> Imprimir / PDF
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-gray-700 bg-gray-900/50">
                    <TableHead>Combustível</TableHead>
                    <TableHead className="text-right">Abastecimentos</TableHead>
                    <TableHead className="text-right">Volume Total</TableHead>
                    <TableHead className="text-right">Preço Médio/L</TableHead>
                    <TableHead className="text-right">Valor Total</TableHead>
                    <TableHead className="text-right">% Volume</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {consumptionSummary.byFuel.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-gray-400 py-8">
                        Sem dados de consumo em {competenceLabel}.
                      </TableCell>
                    </TableRow>
                  ) : (
                    consumptionSummary.byFuel.map((f) => (
                      <TableRow key={f.fuelType} className="border-gray-700/60">
                        <TableCell className="font-semibold text-white">{f.label}</TableCell>
                        <TableCell className="text-right font-mono">{f.count}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-blue-300">{fmtLiters(f.liters)}</TableCell>
                        <TableCell className="text-right font-mono text-gray-300">{fmtCurrency(f.avgPrice)}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-seguranca-yellow">{fmtCurrency(f.cost)}</TableCell>
                        <TableCell className="text-right font-mono">{f.sharePct.toFixed(1)}%</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="bg-seguranca-graphite border-gray-700">
              <CardContent className="p-4">
                <span className="text-xs text-gray-400 uppercase font-semibold">KM Rodado Apurado no Mês</span>
                <div className="text-xl font-bold text-white mt-1">
                  {consumptionSummary.totalKm > 0 ? `${consumptionSummary.totalKm.toLocaleString('pt-BR')} km` : '—'}
                </div>
              </CardContent>
            </Card>
            <Card className="bg-seguranca-graphite border-gray-700">
              <CardContent className="p-4">
                <span className="text-xs text-gray-400 uppercase font-semibold">Média Geral da Frota</span>
                <div className="text-xl font-bold text-purple-300 mt-1">
                  {consumptionSummary.fleetAvgKmPerLiter > 0 ? `${consumptionSummary.fleetAvgKmPerLiter.toFixed(2)} km/L` : '—'}
                </div>
              </CardContent>
            </Card>
            <Card className="bg-seguranca-graphite border-gray-700">
              <CardContent className="p-4">
                <span className="text-xs text-gray-400 uppercase font-semibold">Custo Médio por KM</span>
                <div className="text-xl font-bold text-seguranca-yellow mt-1">
                  {consumptionSummary.fleetCostPerKm > 0 ? `${fmtCurrency(consumptionSummary.fleetCostPerKm)} / km` : '—'}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* SUB-ABA 6: LEITURAS DE BOMBA (ENCERRANTES) */}
        <TabsContent value="bombas" className="mt-4">
          <Card className="bg-seguranca-graphite border-gray-700">
            <CardHeader className="flex flex-row items-center justify-between border-b border-gray-700/60">
              <CardTitle className="flex items-center text-base text-seguranca-lightgray">
                <Gauge className="mr-2 text-purple-400" size={18} />
                Fechamentos de Bomba — Leituras de Encerrante ({competenceLabel})
              </CardTitle>
              <Button size="sm" className="bg-purple-600 hover:bg-purple-700" onClick={() => setIsModalOpen(true)}>
                <Plus size={16} className="mr-1" /> Novo Fechamento de Bomba
              </Button>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-gray-700 bg-gray-900/50">
                    <TableHead>Data</TableHead>
                    <TableHead>Bomba</TableHead>
                    <TableHead className="text-right">Leitura Inicial</TableHead>
                    <TableHead className="text-right">Leitura Final</TableHead>
                    <TableHead className="text-right">Total de Saída</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {monthlyReadings.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-gray-400 py-8">
                        Nenhuma leitura de encerrante registrada para {competenceLabel}.
                      </TableCell>
                    </TableRow>
                  ) : (
                    monthlyReadings.map((reading) => (
                      <TableRow key={reading.id} className="border-gray-700/60">
                        <TableCell className="flex items-center gap-2 text-xs">
                          <Calendar size={14} className="text-gray-400" />
                          {fmtDateBr(reading.readingDate)}
                        </TableCell>
                        <TableCell className="font-medium text-white">{reading.fuelPumpName}</TableCell>
                        <TableCell className="text-right font-mono">{reading.initialValue.toLocaleString('pt-BR')} L</TableCell>
                        <TableCell className="text-right font-mono">{reading.finalValue.toLocaleString('pt-BR')} L</TableCell>
                        <TableCell className="text-right font-mono font-bold text-red-400">
                          {fmtLiters(reading.totalLiters)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <FuelReadingFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => refetchReadings()}
        pumps={pumps}
      />
    </div>
  );
};
