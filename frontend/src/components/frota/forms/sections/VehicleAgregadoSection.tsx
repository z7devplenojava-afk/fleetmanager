import React, { useState, useEffect, useMemo } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { VehicleFormSectionProps, AggregatedPaymentType } from '../types';
import { UserCheck, DollarSign, FileText, Building2, Plus, CheckCircle2, AlertTriangle, Clock, Receipt } from 'lucide-react';
import { contasAPagarService, Supplier, CreateSupplierRequest, ContaAPagar } from '@/services/contasAPagarService';
import { SearchableSelect, SearchableOption } from '@/components/frota/SearchableSelect';
import SupplierFormModal from '@/components/estoque/SupplierFormModal';
import { useQuery } from '@tanstack/react-query';

const PAYMENT_TYPE_OPTIONS: { value: AggregatedPaymentType; label: string; icon: string }[] = [
    { value: 'DAILY', label: 'Diário', icon: '📅' },
    { value: 'MONTHLY', label: 'Mensal', icon: '📆' },
    { value: 'PER_TRIP', label: 'Por Viagem', icon: '🚌' },
    { value: 'PERCENTAGE', label: 'Percentual sobre Faturamento', icon: '📊' },
];

export const VehicleAgregadoSection: React.FC<VehicleFormSectionProps> = ({ formData, handleInputChange }) => {
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [loadingSuppliers, setLoadingSuppliers] = useState(false);
    const [isSupplierModalOpen, setIsSupplierModalOpen] = useState(false);

    // Carrega fornecedores/agregados cadastrados no Contas a Pagar / Fornecedores
    const loadSuppliers = async () => {
        setLoadingSuppliers(true);
        try {
            const list = await contasAPagarService.getFornecedores();
            setSuppliers(Array.isArray(list) ? list : []);
        } catch (e) {
            console.error('Erro ao carregar fornecedores/agregados:', e);
        } finally {
            setLoadingSuppliers(false);
        }
    };

    useEffect(() => {
        if (formData.isAggregated && suppliers.length === 0) {
            loadSuppliers();
        }
    }, [formData.isAggregated]);

    // Opções de Agregados / Fornecedores formatados para o SearchableSelect
    const supplierOptions: SearchableOption[] = useMemo(() => {
        return suppliers.map((s) => {
            const doc = s.cnpj || s.registrationNumber || '';
            const trade = s.tradeName && s.tradeName !== s.name ? ` (${s.tradeName})` : '';
            return {
                value: s.id,
                label: `${s.name}${trade}`,
                subtitle: [doc, s.phone, s.email].filter(Boolean).join(' • '),
                badge: doc ? (doc.length > 14 ? 'CNPJ' : 'CPF') : 'Agregado',
                keywords: [s.name, s.tradeName || '', doc, s.phone || '', s.email || ''].filter(Boolean),
            };
        });
    }, [suppliers]);

    // Histórico de pagamentos / repasses do agregado no Contas a Pagar
    const cleanPlate = (formData.placa || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const ownerNameUpper = (formData.aggregatedOwnerName || '').trim().toUpperCase();
    const { data: aggregatedPayments = [] } = useQuery({
        queryKey: ['vehicle-aggregated-payments', cleanPlate, ownerNameUpper],
        queryFn: async () => {
            try {
                const all: ContaAPagar[] = await contasAPagarService.getContasAPagar({});
                return (all || [])
                    .filter((inv) => {
                        const hay = `${inv.supplierName || ''} ${inv.description || ''} ${inv.notes || ''} ${inv.category || ''}`.toUpperCase();
                        const matchOwner = ownerNameUpper.length >= 4 && hay.includes(ownerNameUpper);
                        const matchPlateAndAgg =
                            cleanPlate.length >= 6 &&
                            hay.replace(/[^A-Z0-9\s]/g, '').includes(cleanPlate) &&
                            (hay.includes('AGREGAD') || hay.includes('REPASSE') || hay.includes('FRETE') || hay.includes('LOCA'));
                        return matchOwner || matchPlateAndAgg;
                    })
                    .sort((a, b) => (b.dueDate || '').localeCompare(a.dueDate || ''))
                    .slice(0, 20);
            } catch {
                return [];
            }
        },
        enabled: Boolean(formData.isAggregated && (ownerNameUpper.length >= 4 || cleanPlate.length >= 6)),
        retry: 1,
    });

    // Ao selecionar um Agregado da lista, preenche automaticamente os dados do proprietário
    const handleSelectAgregado = (supplierId: string) => {
        const found = suppliers.find((s) => s.id === supplierId);
        if (!found) return;

        handleInputChange('aggregatedOwnerName', found.name || found.tradeName || '');
        if (found.cnpj || found.registrationNumber) {
            handleInputChange('aggregatedOwnerCpfCnpj', found.cnpj || found.registrationNumber || '');
        }
        if (found.phone) {
            handleInputChange('aggregatedOwnerPhone', found.phone);
        }
        if (found.email) {
            handleInputChange('aggregatedOwnerEmail', found.email);
        }
    };

    // Cadastro rápido de novo Fornecedor / Agregado
    const handleCreateSupplier = async (payload: CreateSupplierRequest) => {
        try {
            const created = await contasAPagarService.createFornecedor(payload);
            await loadSuppliers();
            setIsSupplierModalOpen(false);
            if (created) {
                handleSelectAgregado(created.id);
            }
        } catch (e) {
            console.error('Erro ao cadastrar novo agregado:', e);
        }
    };

    return (
        <div className="space-y-6">
            <div className="bg-gray-800/30 p-4 rounded-lg border border-gray-700">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-gray-700/70">
                    <div className="flex items-center gap-2.5">
                        <div className={`p-2 rounded-lg ${formData.isAggregated ? 'bg-orange-500/20' : 'bg-emerald-500/20'}`}>
                            <UserCheck className={`h-5 w-5 ${formData.isAggregated ? 'text-orange-400' : 'text-emerald-400'}`} />
                        </div>
                        <div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="text-lg font-semibold text-white">Vínculo de Agregado (Terceiro)</h3>
                                <span
                                    className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                                        formData.isAggregated
                                            ? 'bg-orange-600/30 text-orange-300 border border-orange-500/50'
                                            : 'bg-emerald-600/25 text-emerald-300 border border-emerald-500/40'
                                    }`}
                                >
                                    {formData.isAggregated ? 'Veículo de Agregado' : 'Veículo Próprio da Empresa'}
                                </span>
                            </div>
                            <p className="text-xs text-gray-400">
                                {formData.isAggregated
                                    ? `Proprietário terceiro: ${formData.aggregatedOwnerName || 'Selecione ou informe abaixo'}`
                                    : 'Ative a chave ao lado se este veículo pertence a um motorista ou parceiro agregado.'}
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                        <Switch
                            id="isAggregated"
                            checked={formData.isAggregated}
                            onCheckedChange={(checked) => handleInputChange('isAggregated', checked)}
                        />
                        <Label htmlFor="isAggregated" className="text-gray-200 text-sm font-medium cursor-pointer">
                            É veículo de Agregado?
                        </Label>
                    </div>
                </div>

                {formData.isAggregated && (
                    <div className="space-y-6">
                        {/* Seletor Rápido de Agregados / Fornecedores Cadastrados */}
                        <div className="p-3.5 bg-orange-950/20 border border-orange-600/30 rounded-xl space-y-2">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                                <Label className="text-xs font-bold uppercase tracking-wider text-orange-400 flex items-center gap-1.5">
                                    <Building2 className="w-3.5 h-3.5" />
                                    Vincular a Agregado / Fornecedor (Cadastro Financeiro para Pagamento)
                                </Label>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setIsSupplierModalOpen(true)}
                                    className="h-7 px-2 text-xs border-orange-500/50 text-orange-300 hover:bg-orange-500/10 flex items-center gap-1"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    Novo Agregado / Fornecedor
                                </Button>
                            </div>

                            <p className="text-[11px] text-gray-400">
                                Selecione um agregado cadastrado para preencher automaticamente o nome, CPF/CNPJ, telefone e e-mail. Este vínculo garante que os pagamentos e lançamentos no Contas a Pagar sejam direcionados corretamente.
                            </p>

                            <SearchableSelect
                                options={supplierOptions}
                                value={
                                    suppliers.find(
                                        (s) =>
                                            s.name === formData.aggregatedOwnerName ||
                                            (formData.aggregatedOwnerCpfCnpj && (s.cnpj === formData.aggregatedOwnerCpfCnpj || s.registrationNumber === formData.aggregatedOwnerCpfCnpj))
                                    )?.id || ''
                                }
                                fallbackLabel={formData.aggregatedOwnerName || ''}
                                onChange={handleSelectAgregado}
                                placeholder={loadingSuppliers ? 'Carregando lista de agregados...' : 'Pesquise por nome, CPF/CNPJ ou telefone do agregado...'}
                                searchPlaceholder="Digitar nome ou CPF/CNPJ..."
                                emptyText="Nenhum agregado encontrado. Cadastre no botão ao lado."
                                className="bg-gray-900 border-gray-600 text-white"
                            />
                        </div>

                        {/* Dados do Proprietário */}
                        <div>
                            <p className="text-xs text-orange-400 uppercase tracking-wider mb-3 font-medium">Dados do Proprietário</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                                <div className="space-y-2">
                                    <Label htmlFor="aggregatedOwnerName" className="text-gray-300 font-medium">Nome do Proprietário *</Label>
                                    <Input
                                        id="aggregatedOwnerName"
                                        value={formData.aggregatedOwnerName}
                                        onChange={(e) => handleInputChange('aggregatedOwnerName', e.target.value)}
                                        placeholder="Nome completo ou Razão Social"
                                        className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-orange-500 focus:ring-orange-500/20 transition-all duration-200"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="aggregatedOwnerCpfCnpj" className="text-gray-300 font-medium">CPF / CNPJ</Label>
                                    <Input
                                        id="aggregatedOwnerCpfCnpj"
                                        value={formData.aggregatedOwnerCpfCnpj}
                                        onChange={(e) => handleInputChange('aggregatedOwnerCpfCnpj', e.target.value)}
                                        placeholder="000.000.000-00"
                                        className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-orange-500 focus:ring-orange-500/20 transition-all duration-200"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="aggregatedOwnerPhone" className="text-gray-300 font-medium">Telefone</Label>
                                    <Input
                                        id="aggregatedOwnerPhone"
                                        value={formData.aggregatedOwnerPhone}
                                        onChange={(e) => handleInputChange('aggregatedOwnerPhone', e.target.value)}
                                        placeholder="(00) 00000-0000"
                                        className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-orange-500 focus:ring-orange-500/20 transition-all duration-200"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="aggregatedOwnerEmail" className="text-gray-300 font-medium">E-mail</Label>
                                    <Input
                                        id="aggregatedOwnerEmail"
                                        type="email"
                                        value={formData.aggregatedOwnerEmail}
                                        onChange={(e) => handleInputChange('aggregatedOwnerEmail', e.target.value)}
                                        placeholder="email@exemplo.com"
                                        className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-orange-500 focus:ring-orange-500/20 transition-all duration-200"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Valores e Pagamento */}
                        <div>
                            <p className="text-xs text-orange-400 uppercase tracking-wider mb-3 font-medium flex items-center gap-1">
                                <DollarSign className="h-3 w-3" /> Valores e Pagamento
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                                <div className="space-y-2">
                                    <Label htmlFor="aggregatedPaymentType" className="text-gray-300 font-medium">Tipo de Pagamento</Label>
                                    <Select value={formData.aggregatedPaymentType} onValueChange={(value) => handleInputChange('aggregatedPaymentType', value)}>
                                        <SelectTrigger className="bg-gray-900/50 border-gray-600 text-white focus:border-orange-500 focus:ring-orange-500/20 transition-all duration-200">
                                            <SelectValue placeholder="Selecione" />
                                        </SelectTrigger>
                                        <SelectContent className="bg-gray-900 border-gray-600">
                                            {PAYMENT_TYPE_OPTIONS.map((option) => (
                                                <SelectItem key={option.value} value={option.value}>
                                                    {option.icon} {option.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="aggregatedDailyRate" className="text-gray-300 font-medium">Valor Diário (R$)</Label>
                                    <Input
                                        id="aggregatedDailyRate"
                                        type="number"
                                        step="0.01"
                                        value={formData.aggregatedDailyRate}
                                        onChange={(e) => handleInputChange('aggregatedDailyRate', parseFloat(e.target.value) || 0)}
                                        min="0"
                                        placeholder="Ex: 350.00"
                                        className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-orange-500 focus:ring-orange-500/20 transition-all duration-200"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="aggregatedMonthlyRate" className="text-gray-300 font-medium">Valor Mensal (R$)</Label>
                                    <Input
                                        id="aggregatedMonthlyRate"
                                        type="number"
                                        step="0.01"
                                        value={formData.aggregatedMonthlyRate}
                                        onChange={(e) => handleInputChange('aggregatedMonthlyRate', parseFloat(e.target.value) || 0)}
                                        min="0"
                                        placeholder="Ex: 8500.00"
                                        className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-orange-500 focus:ring-orange-500/20 transition-all duration-200"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Contrato */}
                        <div>
                            <p className="text-xs text-orange-400 uppercase tracking-wider mb-3 font-medium flex items-center gap-1">
                                <FileText className="h-3 w-3" /> Contrato
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                <div className="space-y-2">
                                    <Label htmlFor="aggregatedContractStartDate" className="text-gray-300 font-medium">Data Início Contrato</Label>
                                    <Input
                                        id="aggregatedContractStartDate"
                                        type="date"
                                        value={formData.aggregatedContractStartDate}
                                        onChange={(e) => handleInputChange('aggregatedContractStartDate', e.target.value)}
                                        className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-orange-500 focus:ring-orange-500/20 transition-all duration-200"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="aggregatedContractEndDate" className="text-gray-300 font-medium">Data Término Contrato</Label>
                                    <Input
                                        id="aggregatedContractEndDate"
                                        type="date"
                                        value={formData.aggregatedContractEndDate}
                                        onChange={(e) => handleInputChange('aggregatedContractEndDate', e.target.value)}
                                        className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-orange-500 focus:ring-orange-500/20 transition-all duration-200"
                                    />
                                </div>

                                <div className="space-y-2 sm:col-span-2">
                                    <Label htmlFor="aggregatedNotes" className="text-gray-300 font-medium">Observações do Agregado</Label>
                                    <Textarea
                                        id="aggregatedNotes"
                                        value={formData.aggregatedNotes}
                                        onChange={(e) => handleInputChange('aggregatedNotes', e.target.value)}
                                        placeholder="Condições especiais, regras, etc."
                                        className="bg-gray-900/50 border-gray-600 text-white placeholder-gray-400 focus:border-orange-500 focus:ring-orange-500/20 transition-all duration-200 min-h-[80px]"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Histórico de Pagamentos / Repasses ao Agregado */}
                        <div className="pt-4 border-t border-gray-700/70 space-y-3">
                            <p className="text-xs text-orange-400 uppercase tracking-wider font-semibold flex items-center gap-1.5">
                                <Receipt className="h-3.5 w-3.5" />
                                Repasses / Pagamentos do Agregado ({aggregatedPayments.length})
                            </p>
                            {aggregatedPayments.length === 0 ? (
                                <div className="p-3 text-xs text-gray-400 bg-gray-900/40 rounded-lg border border-gray-700/60">
                                    Nenhum pagamento/repasse encontrado no Contas a Pagar para este agregado ainda.
                                </div>
                            ) : (
                                <div className="overflow-x-auto rounded-lg border border-gray-700">
                                    <table className="w-full text-xs text-left">
                                        <thead className="bg-gray-900/80 text-gray-400 uppercase text-[10px]">
                                            <tr>
                                                <th className="p-2">Descrição</th>
                                                <th className="p-2">Vencimento</th>
                                                <th className="p-2 text-right">Valor</th>
                                                <th className="p-2 text-center">Status</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-700/60">
                                            {aggregatedPayments.map((p) => {
                                                const st = (p.status || '').toUpperCase();
                                                const isPaid = st === 'PAGA' || st === 'PAID';
                                                const isOverdue = !isPaid && (st === 'VENCIDA' || st === 'OVERDUE');
                                                return (
                                                    <tr key={p.id}>
                                                        <td className="p-2 text-gray-200">{p.description || p.invoiceNumber || 'Repasse Agregado'}</td>
                                                        <td className="p-2 text-gray-300 whitespace-nowrap">
                                                            {p.dueDate ? p.dueDate.split('T')[0].split('-').reverse().join('/') : '—'}
                                                        </td>
                                                        <td className="p-2 text-right font-mono font-semibold text-white whitespace-nowrap">
                                                            R$ {(Number(p.amount) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                        </td>
                                                        <td className="p-2 text-center whitespace-nowrap">
                                                            {isPaid ? (
                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-emerald-900/50 text-emerald-300">
                                                                    <CheckCircle2 className="h-3 w-3" /> Pago
                                                                </span>
                                                            ) : isOverdue ? (
                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-red-900/50 text-red-300">
                                                                    <AlertTriangle className="h-3 w-3" /> Vencido
                                                                </span>
                                                            ) : (
                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-amber-900/50 text-amber-300">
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
                        </div>
                    </div>
                )}

                {!formData.isAggregated && (
                    <div className="p-4 bg-gray-900/30 border border-gray-700 rounded-lg text-center">
                        <UserCheck className="h-8 w-8 text-gray-600 mx-auto mb-2" />
                        <p className="text-sm text-gray-400">
                            Este veículo é <span className="text-green-400 font-semibold">da Empresa</span>.
                        </p>
                        <p className="text-xs text-gray-500 mt-1">
                            Ative a opção "Veículo de Agregado" se o veículo pertence a um terceiro.
                        </p>
                    </div>
                )}
            </div>

            {/* Modal para cadastrar novo fornecedor/agregado diretamente se não existir */}
            {isSupplierModalOpen && (
                <SupplierFormModal
                    isOpen={isSupplierModalOpen}
                    onClose={() => setIsSupplierModalOpen(false)}
                    onSave={handleCreateSupplier}
                />
            )}
        </div>
    );
};
