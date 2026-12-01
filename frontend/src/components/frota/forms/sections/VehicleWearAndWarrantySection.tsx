import React, { useEffect, useMemo, useRef } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { VehicleFormSectionProps } from '../types';
import {
    Droplet,
    Filter,
    Disc,
    ShieldCheck,
    AlertTriangle,
    CheckCircle2,
    RefreshCw,
    Wrench,
    FileText,
    Clock,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import fleetComponentControlService, { FleetComponentControlRow } from '@/services/fleetComponentControlService';
import { fleetWorkOrderService, FleetWorkOrder } from '@/services/fleetWorkOrderService';
import { useToast } from '@/hooks/use-toast';

interface OsMatchInfo {
    km: number;
    date?: string;
    osNumber?: string;
    sourceLabel: string;
}

const normalize = (txt?: string | null): string =>
    (txt || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

const fmtDateBr = (iso?: string): string => {
    if (!iso) return '';
    const clean = iso.includes('T') ? iso.split('T')[0] : iso;
    const parts = clean.split('-');
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : clean;
};

const toDateInput = (iso?: string): string => {
    if (!iso) return '';
    return iso.includes('T') ? iso.split('T')[0] : iso.slice(0, 10);
};

export const VehicleWearAndWarrantySection: React.FC<VehicleFormSectionProps> = ({
    formData,
    handleInputChange
}) => {
    const { toast } = useToast();
    const currentKm = Number(formData.quilometragem) || 0;
    const vehicleId = formData.vehicleId || '';
    const cleanPlate = (formData.placa || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const hasAutoSyncedRef = useRef<string>('');

    // 1. Buscar Controles Preventivos (Alertas de Preventiva) do veículo
    const { data: componentRows = [], refetch: refetchComponents } = useQuery({
        queryKey: ['vehicle-component-controls', vehicleId, cleanPlate],
        queryFn: async () => {
            try {
                const dash = await fleetComponentControlService.getDashboard();
                const allRows = dash?.rows || [];
                return allRows.filter((r: FleetComponentControlRow) => {
                    if (vehicleId && r.vehicleId === vehicleId) return true;
                    if (cleanPlate && r.plate) {
                        return r.plate.toUpperCase().replace(/[^A-Z0-9]/g, '') === cleanPlate;
                    }
                    return false;
                });
            } catch {
                return [];
            }
        },
        enabled: Boolean(vehicleId || cleanPlate),
        retry: 1,
    });

    // 2. Buscar Ordens de Serviço (OS) do veículo para rastrear últimas trocas reais
    const { data: vehicleWorkOrders = [], refetch: refetchWorkOrders } = useQuery({
        queryKey: ['vehicle-wear-work-orders', vehicleId, cleanPlate],
        queryFn: async () => {
            try {
                const all = await fleetWorkOrderService.getWorkOrders();
                return (all || [])
                    .filter((wo: FleetWorkOrder) => {
                        if (vehicleId && wo.vehicleId === vehicleId) return true;
                        if (cleanPlate && wo.vehiclePlate) {
                            return wo.vehiclePlate.toUpperCase().replace(/[^A-Z0-9]/g, '') === cleanPlate;
                        }
                        return false;
                    })
                    .sort((a, b) => {
                        const kmB = Number((b as any).odometerOut || b.odometerIn || 0);
                        const kmA = Number((a as any).odometerOut || a.odometerIn || 0);
                        const dateB = new Date((b as any).completionDate || (b as any).exitDate || b.entryDate || b.createdAt || 0).getTime();
                        const dateA = new Date((a as any).completionDate || (a as any).exitDate || a.entryDate || a.createdAt || 0).getTime();
                        return dateB !== dateA ? dateB - dateA : kmB - kmA;
                    });
            } catch {
                return [];
            }
        },
        enabled: Boolean(vehicleId || cleanPlate),
        retry: 1,
    });

    // Extrair última troca de cada item a partir das OS (prioriza concluídas/em andamento com KM) e Controles Preventivos
    const osExtracted = useMemo(() => {
        const result: {
            oil?: OsMatchInfo;
            timingBelt?: OsMatchInfo;
            oilFilter?: OsMatchInfo;
            airFilter?: OsMatchInfo;
            fuelFilter?: OsMatchInfo;
            cabinFilter?: OsMatchInfo;
        } = {};

        const validOrders = vehicleWorkOrders.filter(
            (wo) => wo.status !== 'CANCELLED' && wo.status !== 'DRAFT'
        );

        const buildWoText = (wo: FleetWorkOrder): string => {
            const itemsText = (wo.items || []).map((i) => i.description || '').join(' ');
            const checklistText = ((wo as any).checklist || [])
                .filter((c: any) => c.situacao === 'TROCAR' || c.reparoRealizado)
                .map((c: any) => `${c.checklistItemDescricao || ''} ${c.reparoRealizado || ''}`)
                .join(' ');
            return normalize(
                `${wo.maintenanceType || ''} ${wo.anomaliesDescription || ''} ${wo.notes || ''} ${itemsText} ${checklistText}`
            );
        };

        const extractKmAndDate = (wo: FleetWorkOrder) => {
            const km = Number((wo as any).odometerOut || wo.odometerIn || 0);
            const rawDate = (wo as any).completionDate || (wo as any).exitDate || wo.entryDate || wo.createdAt;
            const osNum = wo.osNumber ? `OS #${wo.osNumber}` : `OS ${wo.id.slice(0, 6).toUpperCase()}`;
            return { km, date: toDateInput(rawDate), osNumber: osNum };
        };

        for (const wo of validOrders) {
            const { km, date, osNumber } = extractKmAndDate(wo);
            if (km <= 0 && !date) continue;

            const text = buildWoText(wo);
            const types = ((wo as any).preventiveControlTypes || []) as string[];
            const anyWo = wo as any;

            if (
                !result.oil &&
                (types.includes('ENGINE_OIL') ||
                    wo.maintenanceType === 'LUBRIFICACAO' ||
                    text.includes('oleo do motor') ||
                    text.includes('oleo motor') ||
                    text.includes('troca de oleo') ||
                    text.includes('lubrificante'))
            ) {
                result.oil = { km, date, osNumber, sourceLabel: osNumber };
            }

            if (
                !result.timingBelt &&
                (text.includes('correia dentada') ||
                    text.includes('correia de acessorio') ||
                    text.includes('correia auxiliar') ||
                    text.includes('correia do alternador') ||
                    text.includes('troca de correia') ||
                    text.includes('correia'))
            ) {
                result.timingBelt = { km, date, osNumber, sourceLabel: osNumber };
            }

            if (
                !result.oilFilter &&
                (anyWo.oilFilterChanged === true ||
                    text.includes('filtro de oleo') ||
                    text.includes('filtro oleo'))
            ) {
                result.oilFilter = { km, date, osNumber, sourceLabel: osNumber };
            }

            if (
                !result.airFilter &&
                (anyWo.airFilterChanged === true ||
                    text.includes('filtro de ar') ||
                    text.includes('filtro ar'))
            ) {
                result.airFilter = { km, date, osNumber, sourceLabel: osNumber };
            }

            if (
                !result.fuelFilter &&
                (anyWo.dieselFilterChanged === true ||
                    anyWo.waterSeparatorFilterChanged === true ||
                    text.includes('filtro de combustivel') ||
                    text.includes('filtro diesel') ||
                    text.includes('racor') ||
                    text.includes('separador de agua'))
            ) {
                result.fuelFilter = { km, date, osNumber, sourceLabel: osNumber };
            }

            if (
                !result.cabinFilter &&
                (text.includes('filtro de cabine') ||
                    text.includes('filtro cabine') ||
                    text.includes('filtro ar condicionado') ||
                    text.includes('filtro de polen'))
            ) {
                result.cabinFilter = { km, date, osNumber, sourceLabel: osNumber };
            }
        }

        // Complementar com o controle de componentes preventivos (ENGINE_OIL traz flags dos filtros + OS vinculada)
        const engineOilCtrl = componentRows.find((r) => r.controlType === 'ENGINE_OIL' && r.hasHistory);
        if (engineOilCtrl && (engineOilCtrl.serviceKm || 0) > 0) {
            const osLabel = engineOilCtrl.osNumber ? `OS #${engineOilCtrl.osNumber}` : 'Controle Preventivo';
            const info: OsMatchInfo = {
                km: engineOilCtrl.serviceKm || 0,
                date: toDateInput(engineOilCtrl.serviceDate),
                osNumber: engineOilCtrl.osNumber ? `OS #${engineOilCtrl.osNumber}` : undefined,
                sourceLabel: osLabel,
            };
            if (!result.oil || info.km > result.oil.km) result.oil = info;
            if (engineOilCtrl.oilFilterChanged && (!result.oilFilter || info.km > result.oilFilter.km)) {
                result.oilFilter = info;
            }
            if (engineOilCtrl.airFilterChanged && (!result.airFilter || info.km > result.airFilter.km)) {
                result.airFilter = info;
            }
            if (
                (engineOilCtrl.dieselFilterChanged || engineOilCtrl.waterSeparatorFilterChanged) &&
                (!result.fuelFilter || info.km > result.fuelFilter.km)
            ) {
                result.fuelFilter = info;
            }
        }

        return result;
    }, [vehicleWorkOrders, componentRows]);

    // Sincronizar automaticamente campos vazios (ou defasados) com os dados vindos das OS
    const applyOsSync = (forceNotify = false) => {
        let updatedCount = 0;
        if (osExtracted.oil && osExtracted.oil.km > 0 && (!formData.lastOilChangeKm || osExtracted.oil.km > formData.lastOilChangeKm)) {
            handleInputChange('lastOilChangeKm', osExtracted.oil.km);
            updatedCount++;
        }
        if (osExtracted.oil?.date && !formData.lastOilChangeDate) {
            handleInputChange('lastOilChangeDate', osExtracted.oil.date);
        }
        if (osExtracted.timingBelt && osExtracted.timingBelt.km > 0 && (!formData.lastTimingBeltChangeKm || osExtracted.timingBelt.km > formData.lastTimingBeltChangeKm)) {
            handleInputChange('lastTimingBeltChangeKm', osExtracted.timingBelt.km);
            updatedCount++;
        }
        if (osExtracted.oilFilter && osExtracted.oilFilter.km > 0 && (!formData.lastOilFilterChangeKm || osExtracted.oilFilter.km > formData.lastOilFilterChangeKm)) {
            handleInputChange('lastOilFilterChangeKm', osExtracted.oilFilter.km);
            updatedCount++;
        }
        if (osExtracted.airFilter && osExtracted.airFilter.km > 0 && (!formData.lastAirFilterChangeKm || osExtracted.airFilter.km > formData.lastAirFilterChangeKm)) {
            handleInputChange('lastAirFilterChangeKm', osExtracted.airFilter.km);
            updatedCount++;
        }
        if (osExtracted.fuelFilter && osExtracted.fuelFilter.km > 0 && (!formData.lastFuelFilterChangeKm || osExtracted.fuelFilter.km > formData.lastFuelFilterChangeKm)) {
            handleInputChange('lastFuelFilterChangeKm', osExtracted.fuelFilter.km);
            updatedCount++;
        }
        if (osExtracted.cabinFilter && osExtracted.cabinFilter.km > 0 && (!formData.lastCabinFilterChangeKm || osExtracted.cabinFilter.km > formData.lastCabinFilterChangeKm)) {
            handleInputChange('lastCabinFilterChangeKm', osExtracted.cabinFilter.km);
            updatedCount++;
        }

        if (forceNotify) {
            toast({
                title: updatedCount > 0 ? 'Dados sincronizados com as OS!' : 'Campos já atualizados',
                description:
                    updatedCount > 0
                        ? `${updatedCount} campo(s) de última troca preenchido(s) a partir das Ordens de Serviço do veículo.`
                        : 'Nenhuma troca mais recente encontrada nas Ordens de Serviço deste veículo.',
            });
        }
    };

    useEffect(() => {
        const key = `${vehicleId}|${cleanPlate}|${vehicleWorkOrders.length}|${componentRows.length}`;
        if (!vehicleId && !cleanPlate) return;
        if (vehicleWorkOrders.length === 0 && componentRows.length === 0) return;
        if (hasAutoSyncedRef.current === key) return;
        hasAutoSyncedRef.current = key;
        applyOsSync(false);
    }, [vehicleId, cleanPlate, vehicleWorkOrders.length, componentRows.length, osExtracted]);

    // Alertas preventivos ativos (OVERDUE ou DUE_SOON)
    const activePreventiveAlerts = useMemo(
        () => componentRows.filter((r) => r.alertStatus === 'OVERDUE' || r.alertStatus === 'DUE_SOON'),
        [componentRows]
    );

    // Função para calcular status de desgaste baseado na KM
    const getWearStatus = (lastKm?: number, intervalKm: number = 10000) => {
        if (!lastKm || lastKm <= 0) {
            return {
                status: 'UNKNOWN',
                shortLabel: 'Não informado',
                label: 'Não informado',
                color: 'text-gray-400',
                bgColor: 'bg-gray-800/60 border-gray-700',
                badgeBg: 'bg-gray-700 text-gray-300',
                percent: 0,
                kmRemaining: intervalKm,
                nextKm: currentKm + intervalKm
            };
        }

        const kmDrivenSince = Math.max(0, currentKm - lastKm);
        const kmRemaining = intervalKm - kmDrivenSince;
        const percent = Math.min(100, Math.max(0, Math.round((kmDrivenSince / intervalKm) * 100)));
        const nextKm = lastKm + intervalKm;

        if (kmRemaining <= 0) {
            return {
                status: 'OVERDUE',
                shortLabel: 'Vencido',
                label: `Vencido (${Math.abs(kmRemaining).toLocaleString('pt-BR')} km atrás)`,
                color: 'text-red-400',
                bgColor: 'bg-red-950/30 border-red-800/50',
                badgeBg: 'bg-red-900/60 text-red-300 border border-red-700/60',
                percent: 100,
                kmRemaining,
                nextKm
            };
        }

        if (kmRemaining <= intervalKm * 0.15 || kmRemaining <= 1500) {
            return {
                status: 'WARNING',
                shortLabel: 'Atenção',
                label: `Atenção: faltam ${kmRemaining.toLocaleString('pt-BR')} km`,
                color: 'text-amber-400',
                bgColor: 'bg-amber-950/30 border-amber-800/50',
                badgeBg: 'bg-amber-900/60 text-amber-300 border border-amber-700/60',
                percent,
                kmRemaining,
                nextKm
            };
        }

        return {
            status: 'OK',
            shortLabel: 'Em dia',
            label: `Em dia (restam ${kmRemaining.toLocaleString('pt-BR')} km)`,
            color: 'text-emerald-400',
            bgColor: 'bg-emerald-950/30 border-emerald-800/50',
            badgeBg: 'bg-emerald-900/60 text-emerald-300 border border-emerald-700/60',
            percent,
            kmRemaining,
            nextKm
        };
    };

    // Cálculos dos itens
    const oilInterval = Number(formData.oilChangeIntervalKm) || 10000;
    const oilStatus = getWearStatus(formData.lastOilChangeKm, oilInterval);

    const timingBeltInterval = Number(formData.timingBeltIntervalKm) || 50000;
    const timingBeltStatus = getWearStatus(formData.lastTimingBeltChangeKm, timingBeltInterval);

    const oilFilterStatus = getWearStatus(formData.lastOilFilterChangeKm, oilInterval);
    const airFilterStatus = getWearStatus(formData.lastAirFilterChangeKm, 15000);
    const fuelFilterStatus = getWearStatus(formData.lastFuelFilterChangeKm, 20000);
    const cabinFilterStatus = getWearStatus(formData.lastCabinFilterChangeKm, 15000);

    // Status da Garantia de Fábrica
    const getWarrantyStatus = () => {
        const warrantyDate = formData.warrantyExpiryDate ? new Date(formData.warrantyExpiryDate) : null;
        const warrantyKm = Number(formData.warrantyLimitKm) || 0;
        const today = new Date();

        if (!warrantyDate && !warrantyKm) {
            return { label: 'Não informado', badge: 'bg-gray-700 text-gray-300', active: false };
        }

        const isDateExpired = warrantyDate ? warrantyDate < today : false;
        const isKmExpired = warrantyKm > 0 ? currentKm > warrantyKm : false;

        if (isDateExpired || isKmExpired) {
            return {
                label: `Garantia Expirada ${isKmExpired ? `(KM excedida)` : `(Prazo vencido)`}`,
                badge: 'bg-red-900/60 text-red-300 border border-red-700/60',
                active: false
            };
        }

        return {
            label: 'Garantia Ativa de Fábrica',
            badge: 'bg-emerald-900/60 text-emerald-300 border border-emerald-700/60',
            active: true
        };
    };

    const warrantyInfo = getWarrantyStatus();

    const renderSourceTag = (info?: OsMatchInfo) => {
        if (!info) return null;
        return (
            <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-blue-950/70 text-blue-300 border border-blue-700/50">
                <FileText className="h-2.5 w-2.5" />
                {info.sourceLabel}{info.date ? ` • ${fmtDateBr(info.date)}` : ''}
            </span>
        );
    };

    return (
        <div className="space-y-5">
            {/* Header com resumo de KM e botão de sincronização com OS */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-gray-900/60 border border-gray-700 rounded-lg">
                <div>
                    <h4 className="text-base font-semibold text-white flex items-center gap-2">
                        <Droplet className="h-5 w-5 text-yellow-400" />
                        Troca Periódica de Óleo, Filtros, Correias e Preventivas
                    </h4>
                    <p className="text-xs text-gray-400 mt-0.5">
                        Os campos de última troca são sincronizados automaticamente com as <strong>Ordens de Serviço (OS)</strong> e o <strong>Controle Preventivo</strong> do veículo ({currentKm.toLocaleString('pt-BR')} km).
                    </p>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    {(vehicleId || cleanPlate) && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                                refetchWorkOrders();
                                refetchComponents();
                                applyOsSync(true);
                            }}
                            className="h-8 text-xs border-blue-600/60 bg-blue-950/40 text-blue-300 hover:bg-blue-900/50"
                        >
                            <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                            Sincronizar com OS ({vehicleWorkOrders.length})
                        </Button>
                    )}
                    <div className="px-3 py-1.5 bg-gray-800 border border-gray-600 rounded-lg text-xs flex items-center gap-2">
                        <span className="text-gray-400">Odômetro Atual:</span>
                        <span className="font-bold text-white text-sm">{currentKm.toLocaleString('pt-BR')} KM</span>
                    </div>
                </div>
            </div>

            {/* Banner de Alertas de Preventiva Ativos do Veículo */}
            {componentRows.length > 0 && (
                <div
                    className={`p-4 rounded-lg border ${
                        activePreventiveAlerts.length > 0
                            ? 'bg-red-950/25 border-red-700/60'
                            : 'bg-emerald-950/20 border-emerald-700/40'
                    }`}
                >
                    <div className="flex items-center justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2">
                            {activePreventiveAlerts.length > 0 ? (
                                <AlertTriangle className="h-4 w-4 text-red-400" />
                            ) : (
                                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                            )}
                            <h5 className="text-sm font-semibold text-white">
                                {activePreventiveAlerts.length > 0
                                    ? `Alertas de Manutenção Preventiva Ativos (${activePreventiveAlerts.length})`
                                    : 'Controles Preventivos do Veículo — Todos em Dia'}
                            </h5>
                        </div>
                        <span className="text-[11px] text-gray-400">
                            Origem: Controles Preventivos &amp; OS de Frota
                        </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {componentRows.map((row) => {
                            const isOverdue = row.alertStatus === 'OVERDUE';
                            const isSoon = row.alertStatus === 'DUE_SOON';
                            return (
                                <div
                                    key={`${row.controlType}-${row.id || row.vehicleId}`}
                                    className={`p-2.5 rounded-lg border text-xs ${
                                        isOverdue
                                            ? 'bg-red-950/40 border-red-700/60'
                                            : isSoon
                                            ? 'bg-amber-950/40 border-amber-700/60'
                                            : 'bg-gray-900/60 border-gray-700'
                                    }`}
                                >
                                    <div className="flex items-center justify-between gap-2 mb-1">
                                        <span className="font-semibold text-white flex items-center gap-1.5 truncate">
                                            <Wrench className="h-3 w-3 text-amber-400 shrink-0" />
                                            {row.controlLabel}
                                        </span>
                                        <span
                                            className={`text-[10px] px-1.5 py-0.5 rounded font-bold shrink-0 ${
                                                isOverdue
                                                    ? 'bg-red-600 text-white'
                                                    : isSoon
                                                    ? 'bg-amber-500 text-black'
                                                    : 'bg-emerald-900/70 text-emerald-300'
                                            }`}
                                        >
                                            {isOverdue ? 'VENCIDO' : isSoon ? 'PRÓXIMO' : 'EM DIA'}
                                        </span>
                                    </div>
                                    <div className="text-[11px] text-gray-300 space-y-0.5">
                                        <div>
                                            Última troca:{' '}
                                            <strong>
                                                {row.serviceKm ? `${row.serviceKm.toLocaleString('pt-BR')} km` : 'Sem registro'}
                                            </strong>
                                            {row.serviceDate ? ` (${fmtDateBr(row.serviceDate)})` : ''}
                                        </div>
                                        <div className="flex items-center justify-between">
                                            <span>
                                                Próx.: <strong>{row.nextDueKm?.toLocaleString('pt-BR')} km</strong>
                                            </span>
                                            <span className={isOverdue ? 'text-red-300 font-bold' : isSoon ? 'text-amber-300 font-semibold' : 'text-emerald-300'}>
                                                {row.kmRemaining <= 0
                                                    ? `${Math.abs(row.kmRemaining).toLocaleString('pt-BR')} km venc.`
                                                    : `Faltam ${row.kmRemaining.toLocaleString('pt-BR')} km`}
                                            </span>
                                        </div>
                                        {row.osNumber && (
                                            <div className="text-[10px] text-blue-300 flex items-center gap-1 pt-0.5">
                                                <Clock className="h-2.5 w-2.5" />
                                                Vinculado à OS #{row.osNumber}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Grid dos Itens Principais */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* 1. ÓLEO DE MOTOR */}
                <div className={`p-4 rounded-lg border transition-all duration-200 ${oilStatus.bgColor}`}>
                    <div className="flex items-start justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2">
                            <div className="p-2 bg-yellow-500/20 rounded-lg">
                                <Droplet className="h-5 w-5 text-yellow-400" />
                            </div>
                            <div>
                                <h5 className="font-semibold text-white text-sm">Óleo do Motor</h5>
                                <span className={`inline-block text-[11px] px-2 py-0.5 rounded-full font-medium mt-0.5 ${oilStatus.badgeBg}`}>
                                    {oilStatus.label}
                                </span>
                            </div>
                        </div>
                        {renderSourceTag(osExtracted.oil)}
                    </div>

                    {/* Barra de Progresso de Desgaste */}
                    <div className="mb-4">
                        <div className="flex justify-between text-[11px] text-gray-400 mb-1">
                            <span>Vida útil do óleo</span>
                            <span className="font-medium text-white">{oilStatus.percent}%</span>
                        </div>
                        <div className="w-full bg-gray-900 rounded-full h-2 overflow-hidden">
                            <div
                                className={`h-2 rounded-full transition-all duration-300 ${
                                    oilStatus.status === 'OVERDUE'
                                        ? 'bg-red-500'
                                        : oilStatus.status === 'WARNING'
                                        ? 'bg-amber-400'
                                        : 'bg-emerald-500'
                                }`}
                                style={{ width: `${oilStatus.percent}%` }}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                        <div className="space-y-1">
                            <Label className="text-gray-400 text-[11px]">KM da Última Troca</Label>
                            <Input
                                type="number"
                                value={formData.lastOilChangeKm || ''}
                                onChange={(e) => handleInputChange('lastOilChangeKm', Number(e.target.value))}
                                placeholder="Ex: 45000"
                                className="bg-gray-900/80 border-gray-600 text-white h-8 text-xs"
                            />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-gray-400 text-[11px]">Intervalo (KM)</Label>
                            <Input
                                type="number"
                                value={formData.oilChangeIntervalKm || 10000}
                                onChange={(e) => handleInputChange('oilChangeIntervalKm', Number(e.target.value))}
                                placeholder="10000"
                                className="bg-gray-900/80 border-gray-600 text-white h-8 text-xs"
                            />
                        </div>
                        <div className="space-y-1 col-span-2 sm:col-span-1">
                            <Label className="text-gray-400 text-[11px]">Data da Troca</Label>
                            <Input
                                type="date"
                                value={formData.lastOilChangeDate || ''}
                                onChange={(e) => handleInputChange('lastOilChangeDate', e.target.value)}
                                className="bg-gray-900/80 border-gray-600 text-white h-8 text-xs"
                            />
                        </div>
                    </div>
                </div>

                {/* 2. CORREIA DENTADA / ACESSÓRIOS */}
                <div className={`p-4 rounded-lg border transition-all duration-200 ${timingBeltStatus.bgColor}`}>
                    <div className="flex items-start justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2">
                            <div className="p-2 bg-orange-500/20 rounded-lg">
                                <Disc className="h-5 w-5 text-orange-400" />
                            </div>
                            <div>
                                <h5 className="font-semibold text-white text-sm">Correia Dentada / Acessórios</h5>
                                <span className={`inline-block text-[11px] px-2 py-0.5 rounded-full font-medium mt-0.5 ${timingBeltStatus.badgeBg}`}>
                                    {timingBeltStatus.label}
                                </span>
                            </div>
                        </div>
                        {renderSourceTag(osExtracted.timingBelt)}
                    </div>

                    <div className="mb-4">
                        <div className="flex justify-between text-[11px] text-gray-400 mb-1">
                            <span>Desgaste da correia</span>
                            <span className="font-medium text-white">{timingBeltStatus.percent}%</span>
                        </div>
                        <div className="w-full bg-gray-900 rounded-full h-2 overflow-hidden">
                            <div
                                className={`h-2 rounded-full transition-all duration-300 ${
                                    timingBeltStatus.status === 'OVERDUE'
                                        ? 'bg-red-500'
                                        : timingBeltStatus.status === 'WARNING'
                                        ? 'bg-amber-400'
                                        : 'bg-emerald-500'
                                }`}
                                style={{ width: `${timingBeltStatus.percent}%` }}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                        <div className="space-y-1">
                            <Label className="text-gray-400 text-[11px]">KM da Última Troca</Label>
                            <Input
                                type="number"
                                value={formData.lastTimingBeltChangeKm || ''}
                                onChange={(e) => handleInputChange('lastTimingBeltChangeKm', Number(e.target.value))}
                                placeholder="Ex: 80000"
                                className="bg-gray-900/80 border-gray-600 text-white h-8 text-xs"
                            />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-gray-400 text-[11px]">Intervalo (KM)</Label>
                            <Input
                                type="number"
                                value={formData.timingBeltIntervalKm || 50000}
                                onChange={(e) => handleInputChange('timingBeltIntervalKm', Number(e.target.value))}
                                placeholder="50000"
                                className="bg-gray-900/80 border-gray-600 text-white h-8 text-xs"
                            />
                        </div>
                    </div>
                </div>
            </div>

            {/* Grid dos 4 Filtros */}
            <div>
                <h5 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
                    <Filter className="h-4 w-4 text-cyan-400" />
                    Controle de Filtros (Sincronizado via OS)
                </h5>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {/* Filtro de Óleo */}
                    <div className={`p-3 rounded-lg border ${oilFilterStatus.bgColor} space-y-2`}>
                        <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-semibold text-white">Filtro de Óleo</span>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${oilFilterStatus.badgeBg}`}>
                                {oilFilterStatus.shortLabel}
                            </span>
                        </div>
                        {renderSourceTag(osExtracted.oilFilter)}
                        <div className="space-y-1">
                            <Label className="text-[10px] text-gray-400">KM Última Troca</Label>
                            <Input
                                type="number"
                                value={formData.lastOilFilterChangeKm || ''}
                                onChange={(e) => handleInputChange('lastOilFilterChangeKm', Number(e.target.value))}
                                placeholder="KM troca"
                                className="bg-gray-900/80 border-gray-600 text-white h-7 text-xs"
                            />
                        </div>
                    </div>

                    {/* Filtro de Ar do Motor */}
                    <div className={`p-3 rounded-lg border ${airFilterStatus.bgColor} space-y-2`}>
                        <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-semibold text-white">Filtro de Ar Motor</span>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${airFilterStatus.badgeBg}`}>
                                {airFilterStatus.shortLabel}
                            </span>
                        </div>
                        {renderSourceTag(osExtracted.airFilter)}
                        <div className="space-y-1">
                            <Label className="text-[10px] text-gray-400">KM Última Troca</Label>
                            <Input
                                type="number"
                                value={formData.lastAirFilterChangeKm || ''}
                                onChange={(e) => handleInputChange('lastAirFilterChangeKm', Number(e.target.value))}
                                placeholder="KM troca"
                                className="bg-gray-900/80 border-gray-600 text-white h-7 text-xs"
                            />
                        </div>
                    </div>

                    {/* Filtro de Combustível */}
                    <div className={`p-3 rounded-lg border ${fuelFilterStatus.bgColor} space-y-2`}>
                        <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-semibold text-white">Filtro de Combustível</span>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${fuelFilterStatus.badgeBg}`}>
                                {fuelFilterStatus.shortLabel}
                            </span>
                        </div>
                        {renderSourceTag(osExtracted.fuelFilter)}
                        <div className="space-y-1">
                            <Label className="text-[10px] text-gray-400">KM Última Troca</Label>
                            <Input
                                type="number"
                                value={formData.lastFuelFilterChangeKm || ''}
                                onChange={(e) => handleInputChange('lastFuelFilterChangeKm', Number(e.target.value))}
                                placeholder="KM troca"
                                className="bg-gray-900/80 border-gray-600 text-white h-7 text-xs"
                            />
                        </div>
                    </div>

                    {/* Filtro de Cabine */}
                    <div className={`p-3 rounded-lg border ${cabinFilterStatus.bgColor} space-y-2`}>
                        <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-semibold text-white">Filtro de Cabine (AC)</span>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${cabinFilterStatus.badgeBg}`}>
                                {cabinFilterStatus.shortLabel}
                            </span>
                        </div>
                        {renderSourceTag(osExtracted.cabinFilter)}
                        <div className="space-y-1">
                            <Label className="text-[10px] text-gray-400">KM Última Troca</Label>
                            <Input
                                type="number"
                                value={formData.lastCabinFilterChangeKm || ''}
                                onChange={(e) => handleInputChange('lastCabinFilterChangeKm', Number(e.target.value))}
                                placeholder="KM troca"
                                className="bg-gray-900/80 border-gray-600 text-white h-7 text-xs"
                            />
                        </div>
                    </div>
                </div>
            </div>

            {/* Controle de Garantia de Fábrica */}
            <div className="p-4 bg-gray-900/40 border border-gray-700 rounded-lg space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                    <h5 className="text-sm font-semibold text-white flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-emerald-400" />
                        Garantia de Fábrica / Revisão
                    </h5>
                    <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${warrantyInfo.badge}`}>
                        {warrantyInfo.label}
                    </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="space-y-1.5">
                        <Label className="text-gray-400 text-xs">Validade da Garantia (Data)</Label>
                        <Input
                            type="date"
                            value={formData.warrantyExpiryDate || ''}
                            onChange={(e) => handleInputChange('warrantyExpiryDate', e.target.value)}
                            className="bg-gray-900/80 border-gray-600 text-white h-9 text-xs"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <Label className="text-gray-400 text-xs">Limite de Quilometragem da Garantia (KM)</Label>
                        <Input
                            type="number"
                            value={formData.warrantyLimitKm || ''}
                            onChange={(e) => handleInputChange('warrantyLimitKm', Number(e.target.value))}
                            placeholder="Ex: 100000"
                            className="bg-gray-900/80 border-gray-600 text-white h-9 text-xs"
                        />
                    </div>
                </div>
            </div>
        </div>
    );
};
