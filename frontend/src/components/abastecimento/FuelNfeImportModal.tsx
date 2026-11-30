import React, { useState, useRef } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { stockNfeService } from '@/services/stockNfeService';
import fuelPumpService, { FuelTank, FuelNfeImportRequest, FuelNfeTankAllocation } from '@/services/fuelPumpService';
import { garageService, Garage } from '@/services/garageService';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
    FileUp,
    FileText,
    Building2,
    Calendar,
    Barcode,
    AlertTriangle,
    CheckCircle2,
    Fuel,
    Plus,
    Trash2,
    DollarSign,
    Layers,
    Info,
} from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';

interface FuelNfeImportModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

export const FuelNfeImportModal: React.FC<FuelNfeImportModalProps> = ({ isOpen, onClose, onSuccess }) => {
    const { toast } = useToast();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [isParsing, setIsParsing] = useState(false);
    const [parsedData, setParsedData] = useState<any | null>(null);

    // Rateio/Alocação nos tanques
    const [allocations, setAllocations] = useState<
        Array<{
            fuelTankId: string;
            liters: number;
        }>
    >([]);

    const [bankSlipLine, setBankSlipLine] = useState('');
    const [dueDate, setDueDate] = useState('');
    const [invoiceNumber, setInvoiceNumber] = useState('');
    const [supplierName, setSupplierName] = useState('');
    const [supplierCnpj, setSupplierCnpj] = useState('');
    const [supplierAddress, setSupplierAddress] = useState('');
    const [totalInvoiceAmount, setTotalInvoiceAmount] = useState<number>(0);
    const [totalLitersNota, setTotalLitersNota] = useState<number>(0);
    const [unitPrice, setUnitPrice] = useState<number>(0);
    const [selectedGarageId, setSelectedGarageId] = useState<string>('');

    const { data: garages = [] } = useQuery({
        queryKey: ['garages'],
        queryFn: () => garageService.list(),
        enabled: isOpen,
    });

    const { data: tanks = [] } = useQuery({
        queryKey: ['fuelTanks'],
        queryFn: fuelPumpService.getTanks,
        enabled: isOpen,
    });

    // Tanques filtrados pela garagem selecionada (ou todos se não selecionou ou se a garagem não tiver tanques)
    const filteredTanks = selectedGarageId
        ? tanks.filter((t) => t.garageId === selectedGarageId)
        : tanks;

    // Tanques a exibir: se filtrados estiver vazio mas houver tanques gerais, exibe todos para nunca sumir
    const displayTanks = filteredTanks.length > 0 ? filteredTanks : tanks;

    // Se o usuário selecionar uma garagem e já houver tanques nela, sugere alocação no tanque dessa garagem
    const handleSelectGarage = (garageId: string) => {
        setSelectedGarageId(garageId);
        const tanksInGarage = tanks.filter((t) => t.garageId === garageId);
        if (tanksInGarage.length > 0 && totalLitersNota > 0) {
            setAllocations([
                {
                    fuelTankId: tanksInGarage[0].id,
                    liters: totalLitersNota,
                },
            ]);
        }
    };

    // Auto-alocação inicial quando tiver tanques
    React.useEffect(() => {
        if (parsedData && tanks.length > 0 && totalLitersNota > 0 && allocations.length === 0) {
            const firstTank = tanks[0];
            if (firstTank.garageId) setSelectedGarageId(firstTank.garageId);
            setAllocations([
                {
                    fuelTankId: firstTank.id,
                    liters: totalLitersNota,
                },
            ]);
        }
    }, [tanks, parsedData, totalLitersNota, allocations.length]);

    const resetState = () => {
        setParsedData(null);
        setAllocations([]);
        setSelectedGarageId('');
        setBankSlipLine('');
        setDueDate('');
        setInvoiceNumber('');
        setSupplierName('');
        setSupplierCnpj('');
        setSupplierAddress('');
        setTotalInvoiceAmount(0);
        setTotalLitersNota(0);
        setUnitPrice(0);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsParsing(true);
        try {
            const data: any = await stockNfeService.parseNfe(file);
            setParsedData(data);

            const sName = data.supplierName || data.supplierTradeName || 'FORNECEDOR DE COMBUSTÍVEL';
            const sCnpj = data.supplierCnpj || '';
            const invNum = data.invoiceNumber || '';
            const totalVal = data.totalInvoiceAmount ?? data.totalAmount ?? data.totalProductsAmount ?? 0;

            setSupplierName(sName);
            setSupplierCnpj(sCnpj);
            setSupplierAddress(data.supplierAddress || '');
            setInvoiceNumber(invNum);
            setTotalInvoiceAmount(totalVal);

            // Filtrar apenas itens reais de combustível (desconsidera itens avulsos de 1L ou taxa de NF de valor 0 se houver item de combustível expressivo)
            let rawItems = data.items || [];
            let fuelItems = rawItems;
            
            // Se houver um item com quantidade expressiva (ex: > 100L ou descrição com Diesel/Gasolina/Etanol/Combustível/Óleo), filtra
            const identifiedFuels = rawItems.filter((i: any) => {
                const desc = (i.description || i.productDescription || '').toUpperCase();
                return desc.includes('DIESEL') || desc.includes('GASOLINA') || desc.includes('ETANOL') || desc.includes('OLEO') || desc.includes('COMBUSTIVEL') || (i.quantity && i.quantity >= 50);
            });
            if (identifiedFuels.length > 0) {
                fuelItems = identifiedFuels;
            }

            let litersTotal = 0;
            let avgUnitPrice = 0;
            if (fuelItems.length > 0) {
                litersTotal = fuelItems.reduce((acc: number, item: any) => acc + (item.quantity || 0), 0);
                const firstWithPrice = fuelItems.find((i: any) => i.unitPrice > 0);
                if (firstWithPrice) {
                    avgUnitPrice = firstWithPrice.unitPrice;
                } else if (litersTotal > 0 && totalVal > 0) {
                    avgUnitPrice = totalVal / litersTotal;
                }
            } else if (rawItems.length > 0) {
                litersTotal = rawItems.reduce((acc: number, item: any) => acc + (item.quantity || 0), 0);
            }

            setTotalLitersNota(litersTotal);
            setUnitPrice(avgUnitPrice);

            // Extrair informações de boleto e vencimento
            if (data.installments && data.installments.length > 0) {
                const firstInst = data.installments[0];
                if (firstInst.dueDate) setDueDate(firstInst.dueDate);
                if (firstInst.linhaDigitavel) setBankSlipLine(firstInst.linhaDigitavel);
                else if (firstInst.barcode) setBankSlipLine(firstInst.barcode);
            }

            // Sugestão padrão de alocação no primeiro tanque compatível ou existente
            if (tanks.length > 0 && litersTotal > 0) {
                setAllocations([
                    {
                        fuelTankId: tanks[0].id,
                        liters: litersTotal,
                    },
                ]);
            } else if (tanks.length > 0) {
                setAllocations([
                    {
                        fuelTankId: tanks[0].id,
                        liters: 0,
                    },
                ]);
            }

            toast({
                title: 'NF-e Processada!',
                description: `Fornecedor: ${sName} | Volume: ${litersTotal.toLocaleString()} L`,
            });
        } catch (error: any) {
            console.error('Erro ao ler DANFE/XML:', error);
            toast({
                title: 'Erro ao processar arquivo',
                description: error.response?.data?.message || 'Não foi possível extrair os dados da NF-e.',
                variant: 'destructive',
            });
        } finally {
            setIsParsing(false);
        }
    };

    const addAllocationRow = () => {
        if (tanks.length === 0) return;
        setAllocations([...allocations, { fuelTankId: tanks[0].id, liters: 0 }]);
    };

    const removeAllocationRow = (index: number) => {
        setAllocations(allocations.filter((_, i) => i !== index));
    };

    const updateAllocation = (index: number, field: string, value: any) => {
        const next = [...allocations];
        next[index] = { ...next[index], [field]: value };
        setAllocations(next);
    };

    // Cálculos de validação
    const totalAllocatedLiters = allocations.reduce((acc, curr) => acc + (Number(curr.liters) || 0), 0);
    const remainingLitersToAllocate = totalLitersNota - totalAllocatedLiters;

    const importMutation = useMutation({
        mutationFn: (payload: FuelNfeImportRequest) => fuelPumpService.importFuelNfe(payload),
        onSuccess: (res) => {
            toast({
                title: 'Combustível Importado com Sucesso!',
                description: `Estoque abastecido e título de despesa (NF ${invoiceNumber}) gerado no Contas a Pagar.`,
            });
            onSuccess();
            onClose();
            resetState();
        },
        onError: (err: any) => {
            toast({
                title: 'Falha na Importação',
                description: err.response?.data?.message || 'Ocorreu um erro ao importar a nota.',
                variant: 'destructive',
            });
        },
    });

    const handleConfirmImport = () => {
        if (!parsedData) {
            toast({ title: 'Atenção', description: 'Carregue uma NF primeiro.', variant: 'destructive' });
            return;
        }

        if (allocations.length === 0) {
            toast({ title: 'Atenção', description: 'Adicione pelo menos um tanque de destino.', variant: 'destructive' });
            return;
        }

        if (totalAllocatedLiters <= 0) {
            toast({ title: 'Atenção', description: 'Informe os litros a serem alocados nos tanques.', variant: 'destructive' });
            return;
        }

        const payload: FuelNfeImportRequest = {
            supplierName,
            supplierCnpj,
            supplierAddress,
            invoiceNumber,
            series: parsedData.series,
            accessKey: parsedData.accessKey,
            issueDate: parsedData.issueDate,
            entryDate: parsedData.entryDate || new Date().toISOString().split('T')[0],
            totalInvoiceAmount: Number(totalInvoiceAmount),
            bankSlipLine: bankSlipLine || undefined,
            dueDate: dueDate || undefined,
            notes: `Importação Automática DANFE/XML de Abastecimento Interno. Cód Prod: ${
                parsedData.items?.[0]?.productCode || 'N/A'
            }. NCM: ${parsedData.items?.[0]?.ncm || 'N/A'}.`,
            items: (parsedData.items || []).map((it: any) => ({
                productCode: it.productCode,
                productDescription: it.productDescription,
                ncm: it.ncm,
                cfop: it.cfop,
                unit: it.unit,
                quantity: it.quantity,
                unitPrice: it.unitPrice,
                totalPrice: it.totalPrice,
            })),
            allocations: allocations.map(a => ({
                fuelTankId: a.fuelTankId,
                liters: Number(a.liters),
                unitPrice: unitPrice > 0 ? unitPrice : undefined,
                totalPrice: unitPrice > 0 ? Number(a.liters) * unitPrice : undefined,
            })),
        };

        importMutation.mutate(payload);
    };

    return (
        <Dialog
            open={isOpen}
            onOpenChange={(open) => {
                if (!open) resetState();
                onClose();
            }}
        >
            <DialogContent className="bg-seguranca-graphite border-gray-600 text-seguranca-lightgray max-w-4xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-xl font-bold text-white">
                        <FileUp className="text-seguranca-yellow" size={24} />
                        Importar Nota Fiscal de Abastecimento Interno (PDF / XML)
                    </DialogTitle>
                </DialogHeader>

                <div className="space-y-6 py-2">
                    {/* Upload de DANFE/XML */}
                    {!parsedData && (
                        <div
                            onClick={() => fileInputRef.current?.click()}
                            className="border-2 border-dashed border-gray-600 hover:border-seguranca-yellow/80 rounded-xl p-8 text-center cursor-pointer transition-all bg-seguranca-black/30 hover:bg-seguranca-black/50"
                        >
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".pdf,.xml"
                                className="hidden"
                                onChange={handleFileChange}
                            />
                            {isParsing ? (
                                <div className="space-y-3">
                                    <LoadingSpinner />
                                    <p className="text-sm text-seguranca-yellow font-medium animate-pulse">
                                        Lendo dados da DANFE, fornecedor, itens, estoque e boleto...
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    <div className="mx-auto w-12 h-12 rounded-full bg-seguranca-yellow/10 flex items-center justify-center text-seguranca-yellow">
                                        <FileText size={26} />
                                    </div>
                                    <p className="text-base font-semibold text-white">
                                        Clique para selecionar o PDF (DANFE) ou XML da NF-e
                                    </p>
                                    <p className="text-xs text-gray-400">
                                        Identificação automática de fornecedor, dados cadastrais, itens, código de barras/linha digitável de boleto e atualização de estoque.
                                    </p>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Dados Extraídos da NF-e */}
                    {parsedData && (
                        <div className="space-y-4">
                            {/* Card Fornecedor & Dados Gerais */}
                            <div className="bg-seguranca-black/60 p-4 rounded-xl border border-gray-700/60 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                                <div className="md:col-span-2 space-y-1">
                                    <span className="text-gray-400 flex items-center gap-1 font-semibold uppercase">
                                        <Building2 size={13} className="text-seguranca-yellow" /> Fornecedor Identificado
                                    </span>
                                    <p className="font-bold text-sm text-white">{supplierName}</p>
                                    <p className="text-gray-400">CNPJ: {supplierCnpj || 'Não identificado'}</p>
                                    {supplierAddress && <p className="text-gray-500">{supplierAddress}</p>}
                                </div>
                                <div className="space-y-1 bg-seguranca-black/40 p-3 rounded-lg border border-gray-800">
                                    <p className="text-gray-400">
                                        NF Número: <strong className="text-white">{invoiceNumber}</strong>
                                    </p>
                                    <p className="text-gray-400">
                                        Série: <strong className="text-white">{parsedData.series || '1'}</strong>
                                    </p>
                                    <p className="text-gray-400">
                                        Valor Total:{' '}
                                        <strong className="text-emerald-400 font-bold text-sm">
                                            R$ {totalInvoiceAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                        </strong>
                                    </p>
                                    <p className="text-gray-400">
                                        Volume da Nota:{' '}
                                        <strong className="text-seguranca-yellow font-bold text-sm">
                                            {totalLitersNota.toLocaleString('pt-BR')} L
                                        </strong>
                                    </p>
                                </div>
                            </div>

                            {/* Boleto & Financeiro (Contas a Pagar) */}
                            <div className="bg-seguranca-black/60 p-4 rounded-xl border border-amber-500/30 space-y-3">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                                        <Barcode size={16} /> Integração Financeira (Contas a Pagar & Boleto)
                                    </h4>
                                    <Badge variant="outline" className="text-amber-400 border-amber-500/40">
                                        Gera Título a Pagar
                                    </Badge>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                    <div className="md:col-span-2 space-y-1">
                                        <Label className="text-xs text-gray-300">
                                            Linha Digitável / Código de Barras (Extraído do Boleto / DDA)
                                        </Label>
                                        <Input
                                            value={bankSlipLine}
                                            onChange={(e) => setBankSlipLine(e.target.value)}
                                            placeholder="ex: 38990.06708 30207.916682 00138.342720 8 16400003090000"
                                            className="bg-seguranca-black border-gray-700 text-xs font-mono text-seguranca-yellow"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-xs text-gray-300">Data de Vencimento</Label>
                                        <Input
                                            type="date"
                                            value={dueDate}
                                            onChange={(e) => setDueDate(e.target.value)}
                                            className="bg-seguranca-black border-gray-700 text-xs text-white"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Itens da NF */}
                            {parsedData.items && parsedData.items.length > 0 && (
                                <div className="space-y-2">
                                    <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
                                        <Layers size={14} className="text-blue-400" /> Itens Identificados na NF
                                    </h4>
                                    <div className="max-h-36 overflow-y-auto border border-gray-700/60 rounded-lg">
                                        <Table>
                                            <TableHeader>
                                                <TableRow className="bg-seguranca-black/80 text-[11px]">
                                                    <TableHead>Cód</TableHead>
                                                    <TableHead>Descrição do Produto / Serviço</TableHead>
                                                    <TableHead>NCM/SH</TableHead>
                                                    <TableHead>CFOP</TableHead>
                                                    <TableHead>UN</TableHead>
                                                    <TableHead className="text-right">Qtd</TableHead>
                                                    <TableHead className="text-right">Unitário</TableHead>
                                                    <TableHead className="text-right">Total</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {parsedData.items.map((it: any, idx: number) => (
                                                    <TableRow key={idx} className="text-xs">
                                                        <TableCell className="font-mono text-gray-400">{it.productCode || '—'}</TableCell>
                                                        <TableCell className="font-medium text-white">{it.productDescription}</TableCell>
                                                        <TableCell className="text-gray-400">{it.ncm || '—'}</TableCell>
                                                        <TableCell className="text-gray-400">{it.cfop || '—'}</TableCell>
                                                        <TableCell className="text-gray-400">{it.unit || 'L'}</TableCell>
                                                        <TableCell className="text-right font-semibold text-seguranca-yellow">
                                                            {it.quantity?.toLocaleString('pt-BR')} L
                                                        </TableCell>
                                                        <TableCell className="text-right text-gray-300">
                                                            R$ {it.unitPrice?.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                                        </TableCell>
                                                        <TableCell className="text-right font-bold text-emerald-400">
                                                            R$ {it.totalPrice?.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                                        </TableCell>
                                                    </TableRow>
                                                ))}
                                            </TableBody>
                                        </Table>
                                    </div>
                                </div>
                            )}

                            {/* Alocação em Tanques (Estoque Físico) */}
                            <div className="bg-seguranca-black/60 p-4 rounded-xl border border-gray-700/60 space-y-4">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <div>
                                        <h4 className="text-xs font-bold uppercase tracking-wider text-blue-400 flex items-center gap-1.5">
                                            <Fuel size={16} /> Destino do Combustível & Tanques da Garagem
                                        </h4>
                                        <p className="text-[11px] text-gray-400">
                                            Selecione a garagem e o tanque onde o combustível será descarregado <em>(Novo Nível = Atual + Nota)</em>.
                                        </p>
                                    </div>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={addAllocationRow}
                                        className="h-7 text-xs border-blue-500/40 text-blue-400 hover:bg-blue-950/40"
                                    >
                                        <Plus size={13} className="mr-1" /> Ratear em outro Tanque
                                    </Button>
                                </div>

                                {/* Campo da Garagem */}
                                <div className="bg-seguranca-black/40 p-3 rounded-lg border border-gray-800 space-y-1.5">
                                    <div className="flex items-center justify-between">
                                        <Label className="text-xs text-gray-200 font-semibold flex items-center gap-1.5">
                                            <Building2 size={14} className="text-seguranca-yellow" />
                                            Garagem de Execução / Descarga *
                                        </Label>
                                        {selectedGarageId && (
                                            <Badge variant="outline" className="text-seguranca-yellow border-seguranca-yellow/40 text-[10px]">
                                                {filteredTanks.length} {filteredTanks.length === 1 ? 'tanque disponível' : 'tanques disponíveis'}
                                            </Badge>
                                        )}
                                    </div>
                                    <Select
                                        value={selectedGarageId}
                                        onValueChange={handleSelectGarage}
                                    >
                                        <SelectTrigger className="bg-seguranca-black border-gray-700 text-white text-xs">
                                            <SelectValue placeholder="Selecione a garagem para filtrar os tanques" />
                                        </SelectTrigger>
                                        <SelectContent className="bg-seguranca-graphite border-gray-600 text-white">
                                            {garages.map((g: Garage) => (
                                                <SelectItem key={g.id} value={g.id}>
                                                    {g.name} ({g.code || 'Garagem Operacional'})
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>

                                {/* Resumo Visual dos Tanques e Estoque Atual */}
                                {displayTanks.length > 0 ? (
                                    <div className="space-y-1.5">
                                        <div className="flex justify-between items-center">
                                            <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
                                                Tanques e Nível de Estoque Atual:
                                            </span>
                                            <span className="text-[10px] text-gray-500">
                                                (Clique no card para direcionar a descarga da nota)
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                                            {displayTanks.map((t) => {
                                                const pct = Math.min(100, Math.max(0, (t.currentLevel / t.capacity) * 100));
                                                const isAllocated = allocations.some((a) => a.fuelTankId === t.id && Number(a.liters) > 0);
                                                return (
                                                    <div
                                                        key={t.id}
                                                        onClick={() => {
                                                            if (allocations.length === 0) {
                                                                setAllocations([{ fuelTankId: t.id, liters: totalLitersNota }]);
                                                            } else {
                                                                updateAllocation(0, 'fuelTankId', t.id);
                                                            }
                                                        }}
                                                        className={`p-2.5 rounded-lg border cursor-pointer transition-all ${
                                                            isAllocated
                                                                ? 'bg-blue-950/40 border-blue-500/80 shadow-md shadow-blue-900/20'
                                                                : 'bg-seguranca-black/30 border-gray-800 hover:border-gray-600'
                                                        }`}
                                                    >
                                                        <div className="flex justify-between items-center text-xs">
                                                            <strong className="text-white">{t.name}</strong>
                                                            <Badge variant="outline" className="text-[10px] py-0 px-1 border-gray-600 text-gray-300">
                                                                {t.fuelType}
                                                            </Badge>
                                                        </div>
                                                        <div className="text-[11px] text-gray-400 mt-0.5 truncate">
                                                            Garagem: <span className="text-seguranca-yellow">{t.garageName || 'Garagem Principal'}</span>
                                                        </div>
                                                        <div className="flex justify-between items-baseline mt-1 text-[11px]">
                                                            <span className="text-gray-400">Estoque Atual:</span>
                                                            <span className="font-bold text-blue-400">
                                                                {t.currentLevel.toLocaleString()} L / {t.capacity.toLocaleString()} L
                                                            </span>
                                                        </div>
                                                        <div className="w-full bg-gray-800 h-1.5 rounded-full overflow-hidden mt-1.5 border border-gray-700">
                                                            <div
                                                                className={`h-full ${
                                                                    pct < 20 ? 'bg-red-500' : pct < 50 ? 'bg-amber-500' : 'bg-emerald-500'
                                                                }`}
                                                                style={{ width: `${pct}%` }}
                                                            />
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="p-3 bg-seguranca-black/40 rounded-lg border border-gray-800 text-center text-xs text-gray-400">
                                        Nenhum tanque cadastrado na base. Cadastre um tanque na aba "Tanques & Bombas" para gerenciar o estoque.
                                    </div>
                                )}

                                {/* Linhas de Alocação de Litros por Tanque */}
                                <div className="space-y-3 pt-1">
                                    {allocations.length === 0 ? (
                                        <div className="p-4 bg-seguranca-black/40 rounded-lg border border-gray-700/60 text-center">
                                            <p className="text-gray-300 text-xs mb-2">Nenhum tanque vinculado para alocação.</p>
                                            <Button
                                                size="sm"
                                                onClick={addAllocationRow}
                                                className="bg-blue-600 hover:bg-blue-700 text-white text-xs"
                                            >
                                                <Plus size={14} className="mr-1" /> Selecionar Tanque de Destino
                                            </Button>
                                        </div>
                                    ) : (
                                        allocations.map((alloc, idx) => {
                                            const tank = tanks.find((t) => t.id === alloc.fuelTankId);
                                            const currentLiters = tank?.currentLevel || 0;
                                            const cap = tank?.capacity || 0;
                                            const allocated = Number(alloc.liters) || 0;
                                            const newTotal = currentLiters + allocated;
                                            const exceedsCapacity = cap > 0 && newTotal > cap;

                                            return (
                                                <div
                                                    key={idx}
                                                    className="p-3 bg-seguranca-black/50 rounded-lg border border-gray-700/60 flex flex-col md:flex-row items-center gap-3 text-xs"
                                                >
                                                    <div className="flex-1 w-full space-y-1">
                                                        <Label className="text-[11px] text-gray-400">Tanque de Destino *</Label>
                                                        <Select
                                                            value={alloc.fuelTankId}
                                                            onValueChange={(val) => updateAllocation(idx, 'fuelTankId', val)}
                                                        >
                                                            <SelectTrigger className="bg-seguranca-black border-gray-700 text-white">
                                                                <SelectValue placeholder="Selecione o tanque" />
                                                            </SelectTrigger>
                                                            <SelectContent className="bg-seguranca-graphite border-gray-600 text-white">
                                                                {(filteredTanks.length > 0 ? filteredTanks : tanks).map((t) => (
                                                                    <SelectItem key={t.id} value={t.id}>
                                                                        {t.name} ({t.fuelType} - Garagem: {t.garageName || 'N/A'}) - Estoque Atual: {t.currentLevel.toLocaleString()} L / {t.capacity.toLocaleString()} L
                                                                    </SelectItem>
                                                                ))}
                                                            </SelectContent>
                                                        </Select>
                                                    </div>

                                                    <div className="w-full md:w-44 space-y-1">
                                                        <Label className="text-[11px] text-gray-400">Litros a Inserir *</Label>
                                                        <Input
                                                            type="number"
                                                            value={alloc.liters || ''}
                                                            onChange={(e) => updateAllocation(idx, 'liters', parseFloat(e.target.value) || 0)}
                                                            className="bg-seguranca-black border-gray-700 text-white font-bold"
                                                        />
                                                    </div>

                                                    {/* Previsão de Estoque */}
                                                    <div className="w-full md:w-64 bg-seguranca-black/70 p-2 rounded border border-gray-800 space-y-0.5">
                                                        <div className="flex justify-between text-[11px]">
                                                            <span className="text-gray-400">Nível Atual:</span>
                                                            <span className="text-white">{currentLiters.toLocaleString()} L</span>
                                                        </div>
                                                        <div className="flex justify-between text-[11px] font-bold">
                                                            <span className="text-blue-400">Novo Total Previsto:</span>
                                                            <span className={exceedsCapacity ? 'text-red-400' : 'text-emerald-400'}>
                                                                {newTotal.toLocaleString()} L / {cap.toLocaleString()} L
                                                            </span>
                                                        </div>
                                                        {exceedsCapacity && (
                                                            <p className="text-[10px] text-red-400 flex items-center gap-1 font-semibold">
                                                                <AlertTriangle size={12} /> Ultrapassa a capacidade do tanque!
                                                            </p>
                                                        )}
                                                    </div>

                                                    {allocations.length > 1 && (
                                                        <Button
                                                            size="icon"
                                                            variant="ghost"
                                                            onClick={() => removeAllocationRow(idx)}
                                                            className="text-gray-500 hover:text-red-400 h-8 w-8"
                                                        >
                                                            <Trash2 size={15} />
                                                        </Button>
                                                    )}
                                                </div>
                                            );
                                        })
                                    )}
                                </div>

                                {/* Sumário de Litros da Alocação */}
                                <div className="flex justify-between items-center text-xs p-2 bg-seguranca-black/30 rounded border border-gray-800">
                                    <span className="text-gray-400">
                                        Total da NF: <strong className="text-white">{totalLitersNota.toLocaleString()} L</strong> |
                                        Alocado nos Tanques:{' '}
                                        <strong className={remainingLitersToAllocate === 0 ? 'text-emerald-400' : 'text-amber-400'}>
                                            {totalAllocatedLiters.toLocaleString()} L
                                        </strong>
                                    </span>
                                    {remainingLitersToAllocate !== 0 && (
                                        <span className="text-amber-400 font-medium">
                                            Diferença a alocar: {remainingLitersToAllocate.toLocaleString()} L
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                <DialogFooter className="flex flex-col sm:flex-row justify-between items-center w-full gap-3">
                    {parsedData ? (
                        <Button
                            variant="ghost"
                            onClick={resetState}
                            className="text-gray-400 hover:text-white text-xs"
                        >
                            Carregar Outro Arquivo
                        </Button>
                    ) : <div />}

                    <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                        {parsedData && totalAllocatedLiters <= 0 && (
                            <span className="text-[11px] text-amber-400 font-medium">
                                * Defina o tanque e os litros a alocar para habilitar
                            </span>
                        )}
                        <Button variant="ghost" onClick={onClose} className="text-gray-400">
                            Cancelar
                        </Button>
                        <Button
                            onClick={handleConfirmImport}
                            disabled={!parsedData || totalAllocatedLiters <= 0 || importMutation.isPending}
                            className={`font-semibold text-white ${
                                totalAllocatedLiters > 0
                                    ? 'bg-emerald-600 hover:bg-emerald-700 shadow-lg shadow-emerald-900/30'
                                    : 'bg-gray-700 text-gray-400 cursor-not-allowed'
                            }`}
                        >
                            {importMutation.isPending ? 'Importando e Atualizando...' : 'Confirmar Importação de Combustível'}
                        </Button>
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
export default FuelNfeImportModal;
