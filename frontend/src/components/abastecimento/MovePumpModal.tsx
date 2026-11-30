import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import fuelPumpService, { FuelPump, FuelTank } from '@/services/fuelPumpService';
import { garageService, Garage } from '@/services/garageService';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowRightLeft, Fuel, Info } from 'lucide-react';

interface MovePumpModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    pump: FuelPump | null;
    tanks: FuelTank[];
}

export const MovePumpModal: React.FC<MovePumpModalProps> = ({ isOpen, onClose, onSuccess, pump, tanks }) => {
    const { toast } = useToast();
    const [targetGarageId, setTargetGarageId] = useState('');
    const [targetTankId, setTargetTankId] = useState('');

    const { data: garages = [] } = useQuery({
        queryKey: ['garages'],
        queryFn: () => garageService.list(),
        enabled: isOpen,
    });

    const mutation = useMutation({
        mutationFn: () => {
            if (!pump) throw new Error('Bomba não selecionada');
            return fuelPumpService.movePump(pump.id, {
                targetGarageId,
                targetFuelTankId: targetTankId || undefined,
            });
        },
        onSuccess: () => {
            toast({
                title: 'Bomba transferida!',
                description: 'Bomba movimentada com sucesso. Todo o histórico da garagem anterior foi preservado.',
            });
            onSuccess();
            onClose();
        },
        onError: () => {
            toast({
                title: 'Erro ao transferir',
                description: 'Não foi possível transferir a bomba.',
                variant: 'destructive',
            });
        },
    });

    if (!pump) return null;

    const availableGarages = garages.filter((g: Garage) => g.id !== pump.garageId);
    const candidateTanks = targetGarageId ? tanks.filter(t => t.garageId === targetGarageId) : tanks;

    const handleTransfer = () => {
        if (!targetGarageId) {
            toast({ title: 'Atenção', description: 'Selecione a garagem de destino.', variant: 'destructive' });
            return;
        }
        mutation.mutate();
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="bg-seguranca-graphite border-gray-600 text-seguranca-lightgray max-w-md">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-lg font-bold text-white">
                        <ArrowRightLeft className="text-seguranca-yellow" size={20} />
                        Transferir Bomba de Garagem
                    </DialogTitle>
                </DialogHeader>

                <div className="space-y-4 py-2 text-sm">
                    <div className="bg-seguranca-black/40 p-3 rounded-lg border border-gray-700/50 space-y-1">
                        <p className="text-gray-300">
                            Bomba: <strong className="text-white">{pump.name}</strong>
                        </p>
                        <p className="text-gray-400 text-xs">
                            Garagem Atual: <strong className="text-seguranca-yellow">{pump.garageName || 'Nenhuma'}</strong>
                        </p>
                        <p className="text-gray-400 text-xs">
                            Tanque Atual: <span className="text-white">{pump.fuelTankName}</span>
                        </p>
                    </div>

                    <div className="space-y-2">
                        <Label className="text-gray-200">Garagem de Destino *</Label>
                        <Select value={targetGarageId} onValueChange={(val) => {
                            setTargetGarageId(val);
                            setTargetTankId('');
                        }}>
                            <SelectTrigger className="bg-seguranca-black border-gray-600 text-white">
                                <SelectValue placeholder="Selecione a nova garagem" />
                            </SelectTrigger>
                            <SelectContent className="bg-seguranca-graphite border-gray-600 text-white">
                                {availableGarages.map((g: Garage) => (
                                    <SelectItem key={g.id} value={g.id}>
                                        {g.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="space-y-2">
                        <Label className="text-gray-200">Novo Tanque de Alimentação (Opcional)</Label>
                        <Select value={targetTankId} onValueChange={setTargetTankId}>
                            <SelectTrigger className="bg-seguranca-black border-gray-600 text-white">
                                <SelectValue placeholder="Manter ou selecionar tanque da nova garagem" />
                            </SelectTrigger>
                            <SelectContent className="bg-seguranca-graphite border-gray-600 text-white">
                                {candidateTanks.map((t: FuelTank) => (
                                    <SelectItem key={t.id} value={t.id}>
                                        {t.name} ({t.fuelType} - {t.garageName || 'Sem Garagem'})
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="bg-blue-950/30 border border-blue-500/30 p-3 rounded-lg flex items-start gap-2.5 text-xs text-blue-200">
                        <Info size={16} className="text-blue-400 shrink-0 mt-0.5" />
                        <p>
                            <strong>Preservação Histórica:</strong> As medições de hodômetro/litros e abastecimentos antigos permanecem gravados na garagem anterior.
                        </p>
                    </div>
                </div>

                <DialogFooter>
                    <Button variant="ghost" onClick={onClose} className="text-gray-400">
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleTransfer}
                        className="bg-seguranca-yellow hover:bg-yellow-600 text-black font-semibold"
                        disabled={mutation.isPending}
                    >
                        {mutation.isPending ? 'Transferindo...' : 'Confirmar Transferência'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
export default MovePumpModal;
