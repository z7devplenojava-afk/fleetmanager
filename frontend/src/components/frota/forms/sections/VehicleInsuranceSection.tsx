import React, { useMemo } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { VehicleFormSectionProps } from '../types';
import { Shield, FileText, CheckCircle2, AlertTriangle, Clock, Receipt, Calendar } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { contasAPagarService, ContaAPagar } from '@/services/contasAPagarService';
import { vehicleDocumentService, VehicleDocument } from '@/services/vehicleDocumentService';

const fmtCurrency = (v: number): string =>
    `R$ ${(Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fmtDateBr = (iso?: string): string => {
    if (!iso) return '—';
    const clean = iso.includes('T') ? iso.split('T')[0] : iso;
    const parts = clean.split('-');
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : clean;
};

export const VehicleInsuranceSection: React.FC<VehicleFormSectionProps> = ({ formData, handleInputChange }) => {
    const vehicleId = formData.vehicleId || '';
    const cleanPlate = (formData.placa || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const policyNumber = (formData.insurancePolicyNumber || '').trim().toUpperCase();
    const policy2Number = (formData.insuranceSecondPolicyNumber || '').trim().toUpperCase();

    // Buscar pagamentos de Seguro no Contas a Pagar vinculados à placa ou nº da apólice
    const { data: insurancePayments = [] } = useQuery({
        queryKey: ['vehicle-insurance-payments', cleanPlate, policyNumber, policy2Number],
        queryFn: async () => {
            try {
                const all: ContaAPagar[] = await contasAPagarService.getContasAPagar({});
                return (all || [])
                    .filter((inv) => {
                        const rawText = `${inv.category || ''} ${inv.description || ''} ${inv.notes || ''} ${inv.invoiceNumber || ''} ${inv.supplierName || ''}`;
                        const lower = rawText.toLowerCase();
                        const upperClean = rawText.toUpperCase().replace(/[^A-Z0-9\s]/g, '');

                        const isInsurance =
                            lower.includes('seguro') ||
                            lower.includes('apólice') ||
                            lower.includes('apolice') ||
                            lower.includes('seguradora') ||
                            (policyNumber && policyNumber.length >= 4 && rawText.toUpperCase().includes(policyNumber)) ||
                            (policy2Number && policy2Number.length >= 4 && rawText.toUpperCase().includes(policy2Number));

                        if (!isInsurance) return false;

                        if (cleanPlate && cleanPlate.length >= 6 && upperClean.includes(cleanPlate)) return true;
                        if (policyNumber && policyNumber.length >= 4 && rawText.toUpperCase().includes(policyNumber)) return true;
                        if (policy2Number && policy2Number.length >= 4 && rawText.toUpperCase().includes(policy2Number)) return true;
                        return false;
                    })
                    .sort((a, b) => (b.dueDate || '').localeCompare(a.dueDate || ''));
            } catch {
                return [];
            }
        },
        enabled: Boolean(cleanPlate || policyNumber || policy2Number),
        retry: 1,
    });

    // Documentos de Seguro anexados ao veículo
    const { data: insuranceDocs = [] } = useQuery({
        queryKey: ['vehicle-insurance-docs', vehicleId],
        queryFn: async () => {
            try {
                if (!vehicleId) return [];
                const docs: VehicleDocument[] = await vehicleDocumentService.list(vehicleId);
                return (docs || []).filter((d) => d.docType === 'SEGURO');
            } catch {
                return [];
            }
        },
        enabled: Boolean(vehicleId),
        retry: 1,
    });

    // Status de vigência da apólice principal
    const policyValidity = useMemo(() => {
        if (!formData.vencimentoSeguro) {
            return { label: 'Vigência não informada', tone: 'neutral' as const };
        }
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const exp = new Date(formData.vencimentoSeguro);
        exp.setHours(0, 0, 0, 0);
        const diffDays = Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays < 0) {
            return { label: `Apólice vencida há ${Math.abs(diffDays)} dia(s)`, tone: 'danger' as const };
        }
        if (diffDays <= 30) {
            return { label: `Apólice vence em ${diffDays} dia(s)`, tone: 'warn' as const };
        }
        return { label: `Apólice vigente (${diffDays} dias restantes)`, tone: 'ok' as const };
    }, [formData.vencimentoSeguro]);

    const paymentStats = useMemo(() => {
        const todayStr = new Date().toISOString().split('T')[0];
        let paidTotal = 0;
        let paidCount = 0;
        let pendingTotal = 0;
        let pendingCount = 0;
        let overdueTotal = 0;
        let overdueCount = 0;
        let nextDue: string | undefined;

        insurancePayments.forEach((p) => {
            const st = (p.status || '').toUpperCase();
            const val = Number(p.amount) || 0;
            if (st === 'PAGA' || st === 'PAID') {
                paidTotal += val;
                paidCount++;
            } else if (st === 'VENCIDA' || st === 'OVERDUE' || (p.dueDate && p.dueDate < todayStr)) {
                overdueTotal += val;
                overdueCount++;
            } else {
                pendingTotal += val;
                pendingCount++;
                if (p.dueDate && (!nextDue || p.dueDate < nextDue)) {
                    nextDue = p.dueDate;
                }
            }
        });

        return { paidTotal, paidCount, pendingTotal, pendingCount, overdueTotal, overdueCount, nextDue };
    }, [insurancePayments]);

    return (
        <div className="space-y-6">
            {/* Apólice Principal */}
            <div className="bg-gray-800/30 p-4 rounded-lg border border-gray-700">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-2">
                        <div className="p-2 bg-green-500/20 rounded-lg">
                            <Shield className="h-5 w-5 text-green-400" />
                        </div>
                        <h3 className="text-lg font-semibold text-white">Apólice de Seguro Principal</h3>
                    </div>
                    <Badge
                        variant="outline"
                        className={
                            policyValidity.tone === 'danger'
                                ? 'bg-red-900/50 text-red-300 border-red-700'
                                : policyValidity.tone === 'warn'
                                ? 'bg-amber-900/50 text-amber-300 border-amber-700'
                                : policyValidity.tone === 'ok'
                                ? 'bg-emerald-900/50 text-emerald-300 border-emerald-700'
                                : 'bg-gray-800 text-gray-300 border-gray-600'
                        }
                    >
                        {policyValidity.label}
                    </Badge>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    <div className="space-y-2">
                        <Label htmlFor="insurancePolicyNumber" className="text-gray-300 font-medium">Nº Apólice</Label>
                        <Input
                            id="insurancePolicyNumber"
                            value={formData.insurancePolicyNumber}
                            onChange={(e) => handleInputChange('insurancePolicyNumber', e.target.value)}
                            placeholder="Número da apólice"
                            className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-green-500 focus:ring-green-500/20 transition-all duration-200"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="insuranceCompany" className="text-gray-300 font-medium">Seguradora</Label>
                        <Input
                            id="insuranceCompany"
                            value={formData.insuranceCompany}
                            onChange={(e) => handleInputChange('insuranceCompany', e.target.value)}
                            placeholder="Ex: Porto Seguro, Bradesco"
                            className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-green-500 focus:ring-green-500/20 transition-all duration-200"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="insurancePremiumValue" className="text-gray-300 font-medium">Prêmio Anual (R$)</Label>
                        <Input
                            id="insurancePremiumValue"
                            type="number"
                            step="0.01"
                            value={formData.insurancePremiumValue}
                            onChange={(e) => handleInputChange('insurancePremiumValue', parseFloat(e.target.value) || 0)}
                            min="0"
                            placeholder="Ex: 8500.00"
                            className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-green-500 focus:ring-green-500/20 transition-all duration-200"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="insuranceCoverageType" className="text-gray-300 font-medium">Tipo de Cobertura</Label>
                        <Input
                            id="insuranceCoverageType"
                            value={formData.insuranceCoverageType}
                            onChange={(e) => handleInputChange('insuranceCoverageType', e.target.value)}
                            placeholder="Ex: Todo risco, Colisão, RC"
                            className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-green-500 focus:ring-green-500/20 transition-all duration-200"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="vencimentoSeguro" className="text-gray-300 font-medium">Data Vencimento</Label>
                        <Input
                            id="vencimentoSeguro"
                            type="date"
                            value={formData.vencimentoSeguro ? formData.vencimentoSeguro.toISOString().split('T')[0] : ''}
                            onChange={(e) => handleInputChange('vencimentoSeguro', e.target.value ? new Date(e.target.value) : null)}
                            className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-green-500 focus:ring-green-500/20 transition-all duration-200"
                        />
                    </div>
                </div>
            </div>

            {/* Atualizações e Histórico de Pagamento de Seguro */}
            {(vehicleId || cleanPlate) && (
                <div className="bg-gray-800/30 p-4 rounded-lg border border-gray-700 space-y-4">
                    <div className="flex items-center gap-2">
                        <div className="p-2 bg-emerald-500/20 rounded-lg">
                            <Receipt className="h-5 w-5 text-emerald-400" />
                        </div>
                        <div>
                            <h3 className="text-base font-semibold text-white">
                                Atualizações de Pagamento do Seguro
                            </h3>
                            <p className="text-xs text-gray-400">
                                Parcelas e quitações do seguro vinculadas no Contas a Pagar pela placa {formData.placa || '—'} ou nº da apólice.
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="p-3 rounded-lg bg-emerald-950/30 border border-emerald-700/40">
                            <span className="text-[10px] uppercase text-emerald-300 font-semibold">
                                Parcelas Pagas ({paymentStats.paidCount})
                            </span>
                            <div className="text-lg font-bold text-emerald-400 mt-0.5">{fmtCurrency(paymentStats.paidTotal)}</div>
                        </div>
                        <div className="p-3 rounded-lg bg-amber-950/30 border border-amber-700/40">
                            <span className="text-[10px] uppercase text-amber-300 font-semibold">
                                A Vencer ({paymentStats.pendingCount})
                            </span>
                            <div className="text-lg font-bold text-amber-300 mt-0.5">{fmtCurrency(paymentStats.pendingTotal)}</div>
                            {paymentStats.nextDue && (
                                <span className="text-[10px] text-gray-400 flex items-center gap-1 mt-0.5">
                                    <Calendar className="h-3 w-3" /> Próx. venc.: {fmtDateBr(paymentStats.nextDue)}
                                </span>
                            )}
                        </div>
                        <div className="p-3 rounded-lg bg-red-950/30 border border-red-700/40">
                            <span className="text-[10px] uppercase text-red-300 font-semibold">
                                Em Atraso ({paymentStats.overdueCount})
                            </span>
                            <div className="text-lg font-bold text-red-400 mt-0.5">{fmtCurrency(paymentStats.overdueTotal)}</div>
                        </div>
                    </div>

                    {insurancePayments.length === 0 ? (
                        <div className="p-4 text-center text-xs text-gray-400 bg-gray-900/40 rounded-lg border border-gray-700/60">
                            Nenhum lançamento de pagamento de seguro localizado no Contas a Pagar para a placa{' '}
                            <strong className="text-white">{formData.placa || '—'}</strong>
                            {policyNumber ? ` ou apólice ${policyNumber}` : ''}.
                            Ao lançar parcelas de seguro no Financeiro com a placa ou nº da apólice na descrição, as atualizações aparecerão aqui automaticamente.
                        </div>
                    ) : (
                        <div className="overflow-x-auto rounded-lg border border-gray-700">
                            <table className="w-full text-xs text-left">
                                <thead className="bg-gray-900/80 text-gray-400 uppercase text-[10px]">
                                    <tr>
                                        <th className="p-2.5">Seguradora / Descrição</th>
                                        <th className="p-2.5">Vencimento</th>
                                        <th className="p-2.5">Data Pagamento</th>
                                        <th className="p-2.5 text-right">Valor</th>
                                        <th className="p-2.5 text-center">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-700/60">
                                    {insurancePayments.map((p) => {
                                        const st = (p.status || '').toUpperCase();
                                        const todayStr = new Date().toISOString().split('T')[0];
                                        const isPaid = st === 'PAGA' || st === 'PAID';
                                        const isOverdue = !isPaid && (st === 'VENCIDA' || st === 'OVERDUE' || Boolean(p.dueDate && p.dueDate < todayStr));
                                        return (
                                            <tr key={p.id} className="hover:bg-gray-800/40">
                                                <td className="p-2.5">
                                                    <div className="font-medium text-white">{p.description || 'Parcela de Seguro'}</div>
                                                    {p.supplierName && <div className="text-[10px] text-gray-400">{p.supplierName}</div>}
                                                </td>
                                                <td className="p-2.5 whitespace-nowrap text-gray-300">{fmtDateBr(p.dueDate)}</td>
                                                <td className="p-2.5 whitespace-nowrap text-gray-400">{fmtDateBr(p.paymentDate)}</td>
                                                <td className="p-2.5 text-right font-mono font-semibold text-white whitespace-nowrap">
                                                    {fmtCurrency(Number(p.amount) || 0)}
                                                </td>
                                                <td className="p-2.5 text-center whitespace-nowrap">
                                                    {isPaid ? (
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-900/50 text-emerald-300 border border-emerald-700/50">
                                                            <CheckCircle2 className="h-3 w-3" /> Pago
                                                        </span>
                                                    ) : isOverdue ? (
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
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {insuranceDocs.length > 0 && (
                        <div className="pt-2 border-t border-gray-700/60">
                            <p className="text-xs font-semibold text-gray-300 mb-2">Apólices / Comprovantes Anexados ({insuranceDocs.length})</p>
                            <div className="flex flex-wrap gap-2">
                                {insuranceDocs.map((doc) => (
                                    <span
                                        key={doc.id}
                                        className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded bg-gray-900 border border-gray-700 text-gray-200"
                                    >
                                        <FileText className="h-3.5 w-3.5 text-green-400" />
                                        {doc.title || doc.originalName}
                                        {doc.expiryDate && <span className="text-gray-400">({fmtDateBr(doc.expiryDate)})</span>}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Segunda Apólice */}
            <div className="bg-gray-800/30 p-4 rounded-lg border border-gray-700">
                <div className="flex items-center gap-2 mb-4">
                    <div className="p-2 bg-blue-500/20 rounded-lg">
                        <FileText className="h-5 w-5 text-blue-400" />
                    </div>
                    <h3 className="text-lg font-semibold text-white">Segunda Apólice (Opcional)</h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    <div className="space-y-2">
                        <Label htmlFor="insuranceSecondPolicyNumber" className="text-gray-300 font-medium">Nº Apólice 2</Label>
                        <Input
                            id="insuranceSecondPolicyNumber"
                            value={formData.insuranceSecondPolicyNumber}
                            onChange={(e) => handleInputChange('insuranceSecondPolicyNumber', e.target.value)}
                            placeholder="Número da segunda apólice"
                            className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-blue-500 focus:ring-blue-500/20 transition-all duration-200"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="insuranceSecondCompany" className="text-gray-300 font-medium">Seguradora 2</Label>
                        <Input
                            id="insuranceSecondCompany"
                            value={formData.insuranceSecondCompany}
                            onChange={(e) => handleInputChange('insuranceSecondCompany', e.target.value)}
                            placeholder="Segunda seguradora"
                            className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-blue-500 focus:ring-blue-500/20 transition-all duration-200"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="insuranceSecondPremiumValue" className="text-gray-300 font-medium">Prêmio Anual 2 (R$)</Label>
                        <Input
                            id="insuranceSecondPremiumValue"
                            type="number"
                            step="0.01"
                            value={formData.insuranceSecondPremiumValue}
                            onChange={(e) => handleInputChange('insuranceSecondPremiumValue', parseFloat(e.target.value) || 0)}
                            min="0"
                            placeholder="Valor do prêmio"
                            className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-blue-500 focus:ring-blue-500/20 transition-all duration-200"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="insuranceSecondExpiryDate" className="text-gray-300 font-medium">Vencimento Apólice 2</Label>
                        <Input
                            id="insuranceSecondExpiryDate"
                            type="date"
                            value={formData.insuranceSecondExpiryDate}
                            onChange={(e) => handleInputChange('insuranceSecondExpiryDate', e.target.value)}
                            className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-blue-500 focus:ring-blue-500/20 transition-all duration-200"
                        />
                    </div>
                </div>
            </div>
        </div>
    );
};
