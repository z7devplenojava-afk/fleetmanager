import React, { useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { VehicleFormSectionProps, FinancingStatus } from '../types';
import {
    TrendingUp,
    CreditCard,
    FileCheck,
    AlertTriangle,
    CheckCircle2,
    Clock,
    Receipt,
    ShieldAlert,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { contasAPagarService, ContaAPagar } from '@/services/contasAPagarService';
import fleetService from '@/services/fleetService';
import { vehicleDocumentService, VehicleDocument } from '@/services/vehicleDocumentService';

const FINANCING_STATUS_OPTIONS: { value: FinancingStatus; label: string; icon: string }[] = [
    { value: 'OWNED', label: 'Próprio / Quitado', icon: '✅' },
    { value: 'FINANCED', label: 'Financiado', icon: '🏦' },
    { value: 'LEASED', label: 'Alugado / Locação', icon: '📋' },
    { value: 'RENTED', label: 'Cedido / Empréstimo', icon: '🤝' },
];

const fmtCurrency = (v: number): string =>
    `R$ ${(Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fmtDateBr = (iso?: string): string => {
    if (!iso) return '—';
    const clean = iso.includes('T') ? iso.split('T')[0] : iso;
    const parts = clean.split('-');
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : clean;
};

type VehicleExpenseKind = 'ALL' | 'DOC_TAX' | 'FINE' | 'OTHER';

interface UnifiedVehiclePayment {
    id: string;
    kind: 'DOC_TAX' | 'FINE' | 'OTHER';
    category: string;
    description: string;
    dueDate?: string;
    paymentDate?: string;
    amount: number;
    status: 'PAID' | 'OVERDUE' | 'PENDING';
    source: string;
}

export const VehicleFinancingSection: React.FC<VehicleFormSectionProps> = ({ formData, handleInputChange }) => {
    const [filterKind, setFilterKind] = useState<VehicleExpenseKind>('ALL');
    const vehicleId = formData.vehicleId || '';
    const cleanPlate = (formData.placa || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const fleetNum = (formData.fleetNumber || '').toUpperCase().trim();

    // 1. Buscar Contas a Pagar relacionadas ao veículo (IPVA, Licenciamento, DPVAT, ANTT, Multas, etc.)
    const { data: vehicleInvoices = [] } = useQuery({
        queryKey: ['vehicle-financial-invoices', vehicleId, cleanPlate],
        queryFn: async () => {
            try {
                const all: ContaAPagar[] = await contasAPagarService.getContasAPagar({});
                return (all || []).filter((inv) => {
                    const hay = `${inv.description || ''} ${inv.notes || ''} ${inv.invoiceNumber || ''} ${(inv as any).centroCusto || ''}`
                        .toUpperCase()
                        .replace(/[^A-Z0-9\s]/g, '');
                    if (cleanPlate && cleanPlate.length >= 6 && hay.includes(cleanPlate)) return true;
                    if (fleetNum && fleetNum.length >= 3 && hay.includes(fleetNum)) return true;
                    return false;
                });
            } catch {
                return [];
            }
        },
        enabled: Boolean(cleanPlate || fleetNum),
        retry: 1,
    });

    // 2. Buscar Multas do veículo
    const { data: vehicleFines = [] } = useQuery({
        queryKey: ['vehicle-financial-fines', vehicleId, cleanPlate],
        queryFn: async () => {
            try {
                let list = vehicleId ? await fleetService.getFines(vehicleId) : [];
                if ((!list || list.length === 0) && cleanPlate) {
                    const all = await fleetService.getFines();
                    list = (all || []).filter((f: any) => {
                        if (vehicleId && f.vehicleId === vehicleId) return true;
                        const fp = (f.licensePlate || f.vehiclePlate || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
                        return fp === cleanPlate;
                    });
                }
                return list || [];
            } catch {
                return [];
            }
        },
        enabled: Boolean(vehicleId || cleanPlate),
        retry: 1,
    });

    // 3. Buscar Documentos cadastrados do veículo (IPVA, CRLV, DUT, etc.)
    const { data: vehicleDocs = [] } = useQuery({
        queryKey: ['vehicle-financial-docs', vehicleId],
        queryFn: async () => {
            try {
                return vehicleId ? await vehicleDocumentService.list(vehicleId) : [];
            } catch {
                return [];
            }
        },
        enabled: Boolean(vehicleId),
        retry: 1,
    });

    // Unificar pagamentos de IPVA / Documentos / Multas / Despesas do veículo
    const unifiedPayments = useMemo<UnifiedVehiclePayment[]>(() => {
        const items: UnifiedVehiclePayment[] = [];
        const todayStr = new Date().toISOString().split('T')[0];

        vehicleInvoices.forEach((inv) => {
            const text = `${inv.category || ''} ${inv.description || ''} ${inv.notes || ''}`.toLowerCase();
            // Seguro tem painel dedicado na aba Seguros, mas mantemos documentos/IPVA/multas aqui
            const isDocTax =
                text.includes('ipva') ||
                text.includes('licenciamento') ||
                text.includes('crlv') ||
                text.includes('dpvat') ||
                text.includes('antt') ||
                text.includes('detran') ||
                text.includes('taxa') ||
                text.includes('document');
            const isFine = text.includes('multa') || text.includes('infração') || text.includes('infracao') || text.includes('ait');

            const rawStatus = (inv.status || '').toUpperCase();
            let status: 'PAID' | 'OVERDUE' | 'PENDING' = 'PENDING';
            if (rawStatus === 'PAGA' || rawStatus === 'PAID') {
                status = 'PAID';
            } else if (rawStatus === 'VENCIDA' || rawStatus === 'OVERDUE' || (inv.dueDate && inv.dueDate < todayStr)) {
                status = 'OVERDUE';
            }

            items.push({
                id: `inv-${inv.id}`,
                kind: isFine ? 'FINE' : isDocTax ? 'DOC_TAX' : 'OTHER',
                category: inv.category || (isDocTax ? 'Documento / IPVA' : isFine ? 'Multa' : 'Despesa Veículo'),
                description: inv.description || `Fatura ${inv.invoiceNumber || ''}`,
                dueDate: inv.dueDate,
                paymentDate: inv.paymentDate,
                amount: Number(inv.amount) || 0,
                status,
                source: 'Contas a Pagar',
            });
        });

        vehicleFines.forEach((f: any) => {
            const rawStatus = (f.status || '').toUpperCase();
            const due = f.dueDate || f.infractionDate || f.date;
            let status: 'PAID' | 'OVERDUE' | 'PENDING' = 'PENDING';
            if (rawStatus === 'PAID' || rawStatus === 'PAGA') {
                status = 'PAID';
            } else if (rawStatus === 'OVERDUE' || rawStatus === 'VENCIDA' || (due && due < todayStr)) {
                status = 'OVERDUE';
            }

            items.push({
                id: `fine-${f.id}`,
                kind: 'FINE',
                category: 'Multa de Trânsito',
                description: `${f.infractionType || 'Infração'}${f.fineNumber ? ` (AIT ${f.fineNumber})` : ''}${f.location ? ` • ${f.location}` : ''}`,
                dueDate: due,
                paymentDate: f.paymentDate,
                amount: Number(f.amount) || 0,
                status,
                source: 'Gestão de Multas',
            });
        });

        return items.sort((a, b) => (b.dueDate || '').localeCompare(a.dueDate || ''));
    }, [vehicleInvoices, vehicleFines]);

    const filteredPayments = useMemo(() => {
        if (filterKind === 'ALL') return unifiedPayments;
        return unifiedPayments.filter((p) => p.kind === filterKind);
    }, [unifiedPayments, filterKind]);

    const stats = useMemo(() => {
        let paid = 0;
        let pending = 0;
        let overdue = 0;
        let overdueCount = 0;
        unifiedPayments.forEach((p) => {
            if (p.status === 'PAID') paid += p.amount;
            else if (p.status === 'OVERDUE') {
                overdue += p.amount;
                overdueCount++;
            } else {
                pending += p.amount;
            }
        });
        return { paid, pending, overdue, overdueCount };
    }, [unifiedPayments]);

    return (
        <div className="space-y-6">
            {/* Valor de Mercado */}
            <div className="bg-gray-800/30 p-4 rounded-lg border border-gray-700">
                <div className="flex items-center gap-2 mb-4">
                    <div className="p-2 bg-yellow-500/20 rounded-lg">
                        <TrendingUp className="h-5 w-5 text-yellow-400" />
                    </div>
                    <h3 className="text-lg font-semibold text-white">Valor de Mercado</h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <div className="space-y-2">
                        <Label htmlFor="marketValue" className="text-gray-300 font-medium">Valor de Mercado (R$)</Label>
                        <Input
                            id="marketValue"
                            type="number"
                            step="0.01"
                            value={formData.marketValue}
                            onChange={(e) => handleInputChange('marketValue', parseFloat(e.target.value) || 0)}
                            min="0"
                            placeholder="Ex: 250000.00"
                            className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-yellow-500 focus:ring-yellow-500/20 transition-all duration-200"
                        />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="acquisitionValue" className="text-gray-300 font-medium">Valor de Aquisição (R$)</Label>
                        <Input
                            id="acquisitionValue"
                            type="number"
                            step="0.01"
                            value={formData.valor_aquisicao}
                            onChange={(e) => handleInputChange('valor_aquisicao', parseFloat(e.target.value) || 0)}
                            min="0"
                            placeholder="Ex: 300000.00"
                            className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-yellow-500 focus:ring-yellow-500/20 transition-all duration-200"
                        />
                    </div>
                </div>
            </div>

            {/* Status do Financiamento */}
            <div className="bg-gray-800/30 p-4 rounded-lg border border-gray-700">
                <div className="flex items-center gap-2 mb-4">
                    <div className="p-2 bg-blue-500/20 rounded-lg">
                        <CreditCard className="h-5 w-5 text-blue-400" />
                    </div>
                    <h3 className="text-lg font-semibold text-white">Status do Financiamento</h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    <div className="space-y-2">
                        <Label htmlFor="financingStatus" className="text-gray-300 font-medium">Status</Label>
                        <Select value={formData.financingStatus} onValueChange={(value) => handleInputChange('financingStatus', value)}>
                            <SelectTrigger className="bg-gray-900/50 border-gray-600 text-white focus:border-blue-500 focus:ring-blue-500/20 transition-all duration-200">
                                <SelectValue placeholder="Selecione" />
                            </SelectTrigger>
                            <SelectContent className="bg-gray-900 border-gray-600">
                                {FINANCING_STATUS_OPTIONS.map((option) => (
                                    <SelectItem key={option.value} value={option.value}>
                                        {option.icon} {option.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="financingBankOrInstitution" className="text-gray-300 font-medium">Banco / Instituição</Label>
                        <Input
                            id="financingBankOrInstitution"
                            value={formData.financingBankOrInstitution}
                            onChange={(e) => handleInputChange('financingBankOrInstitution', e.target.value)}
                            placeholder="Ex: Itaú, Bradesco"
                            className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-blue-500 focus:ring-blue-500/20 transition-all duration-200"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="financingContractNumber" className="text-gray-300 font-medium">Nº Contrato</Label>
                        <Input
                            id="financingContractNumber"
                            value={formData.financingContractNumber}
                            onChange={(e) => handleInputChange('financingContractNumber', e.target.value)}
                            placeholder="Número do contrato"
                            className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-blue-500 focus:ring-blue-500/20 transition-all duration-200"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="financingInstallmentValue" className="text-gray-300 font-medium">Valor da Parcela (R$)</Label>
                        <Input
                            id="financingInstallmentValue"
                            type="number"
                            step="0.01"
                            value={formData.financingInstallmentValue}
                            onChange={(e) => handleInputChange('financingInstallmentValue', parseFloat(e.target.value) || 0)}
                            min="0"
                            placeholder="Ex: 3500.00"
                            className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-blue-500 focus:ring-blue-500/20 transition-all duration-200"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="financingRemainingInstallments" className="text-gray-300 font-medium">Parcelas Restantes</Label>
                        <Input
                            id="financingRemainingInstallments"
                            type="number"
                            value={formData.financingRemainingInstallments}
                            onChange={(e) => handleInputChange('financingRemainingInstallments', parseInt(e.target.value) || 0)}
                            min="0"
                            placeholder="Ex: 36"
                            className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-blue-500 focus:ring-blue-500/20 transition-all duration-200"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="financingPayoffBalance" className="text-gray-300 font-medium">Saldo para Quitação (R$)</Label>
                        <Input
                            id="financingPayoffBalance"
                            type="number"
                            step="0.01"
                            value={formData.financingPayoffBalance}
                            onChange={(e) => handleInputChange('financingPayoffBalance', parseFloat(e.target.value) || 0)}
                            min="0"
                            placeholder="Ex: 126000.00"
                            className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-blue-500 focus:ring-blue-500/20 transition-all duration-200"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="financingStartDate" className="text-gray-300 font-medium">Data Início</Label>
                        <Input
                            id="financingStartDate"
                            type="date"
                            value={formData.financingStartDate}
                            onChange={(e) => handleInputChange('financingStartDate', e.target.value)}
                            className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-blue-500 focus:ring-blue-500/20 transition-all duration-200"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="financingEndDate" className="text-gray-300 font-medium">Data Término</Label>
                        <Input
                            id="financingEndDate"
                            type="date"
                            value={formData.financingEndDate}
                            onChange={(e) => handleInputChange('financingEndDate', e.target.value)}
                            className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-blue-500 focus:ring-blue-500/20 transition-all duration-200"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="financialDifference" className="text-gray-300 font-medium">Diferença (R$)</Label>
                        <Input
                            id="financialDifference"
                            type="number"
                            step="0.01"
                            value={formData.financialDifference}
                            onChange={(e) => handleInputChange('financialDifference', parseFloat(e.target.value) || 0)}
                            placeholder="Valor mercado - Saldo quitação"
                            className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-blue-500 focus:ring-blue-500/20 transition-all duration-200"
                        />
                    </div>
                </div>
            </div>

            {/* Pagamentos de Documentos (IPVA, Licenciamento, CRLV), Multas e Despesas do Veículo */}
            {(vehicleId || cleanPlate) && (
                <div className="bg-gray-800/30 p-4 rounded-lg border border-gray-700 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                            <div className="p-2 bg-emerald-500/20 rounded-lg">
                                <Receipt className="h-5 w-5 text-emerald-400" />
                            </div>
                            <div>
                                <h3 className="text-base font-semibold text-white">
                                    Pagamentos de Documentos (IPVA, Licenciamento), Multas e Despesas
                                </h3>
                                <p className="text-xs text-gray-400">
                                    Lançamentos financeiros integrados do Contas a Pagar, Multas e Documentação da placa {formData.placa || '—'}.
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center bg-gray-900 border border-gray-700 rounded-lg p-0.5 text-xs">
                            {(
                                [
                                    ['ALL', 'Todos'],
                                    ['DOC_TAX', 'IPVA / Docs'],
                                    ['FINE', 'Multas'],
                                    ['OTHER', 'Outros'],
                                ] as [VehicleExpenseKind, string][]
                            ).map(([k, lbl]) => (
                                <button
                                    key={k}
                                    type="button"
                                    onClick={() => setFilterKind(k)}
                                    className={`px-2.5 py-1 rounded-md transition-colors ${
                                        filterKind === k
                                            ? 'bg-yellow-600 text-white font-semibold'
                                            : 'text-gray-400 hover:text-white'
                                    }`}
                                >
                                    {lbl}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* KPIs de Pagamentos do Veículo */}
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div className="p-3 rounded-lg bg-emerald-950/30 border border-emerald-700/40">
                            <span className="text-[10px] uppercase text-emerald-300 font-semibold">Total Pago</span>
                            <div className="text-lg font-bold text-emerald-400 mt-0.5">{fmtCurrency(stats.paid)}</div>
                        </div>
                        <div className="p-3 rounded-lg bg-amber-950/30 border border-amber-700/40">
                            <span className="text-[10px] uppercase text-amber-300 font-semibold">Pendente / A Vencer</span>
                            <div className="text-lg font-bold text-amber-300 mt-0.5">{fmtCurrency(stats.pending)}</div>
                        </div>
                        <div className="p-3 rounded-lg bg-red-950/30 border border-red-700/40">
                            <span className="text-[10px] uppercase text-red-300 font-semibold">
                                Vencidos ({stats.overdueCount})
                            </span>
                            <div className="text-lg font-bold text-red-400 mt-0.5">{fmtCurrency(stats.overdue)}</div>
                        </div>
                        <div className="p-3 rounded-lg bg-gray-900/60 border border-gray-700">
                            <span className="text-[10px] uppercase text-gray-400 font-semibold">Documentos Anexados</span>
                            <div className="text-lg font-bold text-white mt-0.5">{vehicleDocs.length} doc(s)</div>
                        </div>
                    </div>

                    {/* Lista de Documentos Cadastrados (IPVA, CRLV, DUT) */}
                    {vehicleDocs.length > 0 && (
                        <div className="space-y-2">
                            <p className="text-xs font-semibold text-gray-300 flex items-center gap-1.5">
                                <FileCheck className="h-3.5 w-3.5 text-blue-400" />
                                Documentação do Veículo (IPVA, CRLV, DUT)
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                {vehicleDocs.map((doc: VehicleDocument) => {
                                    const isExpired = doc.expiryDate ? doc.expiryDate < new Date().toISOString().split('T')[0] : false;
                                    return (
                                        <div
                                            key={doc.id}
                                            className={`p-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                                                isExpired ? 'bg-red-950/30 border-red-700/50' : 'bg-gray-900/60 border-gray-700'
                                            }`}
                                        >
                                            <div className="min-w-0">
                                                <div className="font-semibold text-white truncate">
                                                    {doc.docType} {doc.title ? `— ${doc.title}` : ''}
                                                </div>
                                                <div className="text-[11px] text-gray-400">
                                                    Vencimento: {fmtDateBr(doc.expiryDate)}
                                                </div>
                                            </div>
                                            <Badge
                                                variant="outline"
                                                className={
                                                    isExpired
                                                        ? 'bg-red-900/60 text-red-300 border-red-700 text-[10px]'
                                                        : 'bg-emerald-900/50 text-emerald-300 border-emerald-700 text-[10px]'
                                                }
                                            >
                                                {isExpired ? 'Vencido' : 'Vigente'}
                                            </Badge>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* Tabela de Pagamentos (IPVA, Documentos, Multas e Despesas) */}
                    {filteredPayments.length === 0 ? (
                        <div className="p-4 text-center text-xs text-gray-400 bg-gray-900/40 rounded-lg border border-gray-700/60">
                            Nenhum pagamento de IPVA, licenciamento, multa ou despesa encontrado para a placa{' '}
                            <strong className="text-white">{formData.placa || '—'}</strong>.
                            Cadastre títulos no Contas a Pagar informando a placa na descrição/observações ou lance na aba Multas.
                        </div>
                    ) : (
                        <div className="overflow-x-auto rounded-lg border border-gray-700">
                            <table className="w-full text-xs text-left">
                                <thead className="bg-gray-900/80 text-gray-400 uppercase text-[10px]">
                                    <tr>
                                        <th className="p-2.5">Categoria</th>
                                        <th className="p-2.5">Descrição</th>
                                        <th className="p-2.5">Vencimento</th>
                                        <th className="p-2.5">Pagamento</th>
                                        <th className="p-2.5 text-right">Valor</th>
                                        <th className="p-2.5 text-center">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-700/60">
                                    {filteredPayments.map((item) => (
                                        <tr key={item.id} className="hover:bg-gray-800/40">
                                            <td className="p-2.5 whitespace-nowrap">
                                                <span className="inline-flex items-center gap-1 font-medium text-gray-200">
                                                    {item.kind === 'FINE' && <ShieldAlert className="h-3 w-3 text-rose-400" />}
                                                    {item.category}
                                                </span>
                                                <span className="block text-[10px] text-gray-500">{item.source}</span>
                                            </td>
                                            <td className="p-2.5 text-gray-200 max-w-xs truncate" title={item.description}>
                                                {item.description}
                                            </td>
                                            <td className="p-2.5 whitespace-nowrap text-gray-300">{fmtDateBr(item.dueDate)}</td>
                                            <td className="p-2.5 whitespace-nowrap text-gray-400">{fmtDateBr(item.paymentDate)}</td>
                                            <td className="p-2.5 text-right font-mono font-semibold text-white whitespace-nowrap">
                                                {fmtCurrency(item.amount)}
                                            </td>
                                            <td className="p-2.5 text-center whitespace-nowrap">
                                                {item.status === 'PAID' ? (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-900/50 text-emerald-300 border border-emerald-700/50">
                                                        <CheckCircle2 className="h-3 w-3" /> Pago
                                                    </span>
                                                ) : item.status === 'OVERDUE' ? (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-900/50 text-red-300 border border-red-700/50">
                                                        <AlertTriangle className="h-3 w-3" /> Vencido
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-900/50 text-amber-300 border border-amber-700/50">
                                                        <Clock className="h-3 w-3" /> Pendente
                                                    </span>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};
