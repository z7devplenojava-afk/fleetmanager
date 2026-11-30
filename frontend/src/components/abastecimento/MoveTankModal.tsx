import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import fuelPumpService, { FuelTank } from '@/services/fuelPumpService';
import { garageService, Garage } from '@/services/garageService';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowRightLeft, Building2, Info } from 'lucide-react';

interface MoveTankModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    tank: FuelTank | null;
}

export const MoveTankModal: React.FC<MoveTankModalProps> = ({ isOpen, onClose, onSuccess, tank }) => {
    const { toast } = useToast();
    const [targetGarageId, setTargetGarageId] = useState('');
    const [moveLinkedPumps, setMoveLinkedPumps] = useState(true);

    const { data: garages = [] } = useQuery({
        queryKey: ['garages'],
        queryFn: () => garageService.list(),
        enabled: isOpen,
    });

    const mutation = useMutation({
        mutationFn: () => {
            if (!tank) throw new Error('Tanque não selecionado');
            return fuelPumpService.moveTank(tank.id, {
                targetGarageId,
                moveLinkedPumps,
            });
        },
        onSuccess: () => {
            toast({
                title: 'Tanque transferido!',
                description: 'Tanque movimentado com sucesso. Todo o histórico da garagem anterior foi mantido intacto.',
            });
            onSuccess();
            onClose();
        },
        onError: () => {
            toast({
                title: 'Erro ao transferir',
                description: 'Não foi possível transferir o tanque.',
                variant: 'destructive',
            });
        },
    });

    if (!tank) return null;

    const availableGarages = garages.filter((g: Garage) => g.id !== tank.garageId);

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
                        Transferir Tanque de Garagem
                    </DialogTitle>
                </DialogHeader>

                <div className="space-y-4 py-2 text-sm">
                    <div className="bg-seguranca-black/40 p-3 rounded-lg border border-gray-700/50 space-y-1">
                        <p className="text-gray-300">
                            Tanque: <strong className="text-white">{tank.name}</strong>
                        </p>
                        <p className="text-gray-400 text-xs">
                            Garagem Atual: <strong className="text-seguranca-yellow">{tank.garageName || 'Nenhuma'}</strong>
                        </p>
                    </div>

                    <div className="space-y-2">
                        <Label className="text-gray-200">Garagem de Destino *</Label>
                        <Select value={targetGarageId} onValueChange={setTargetGarageId}>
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

                    <div className="flex items-center space-x-2 pt-1">
                        <Checkbox
                            id="movePumps"
                            checked={moveLinkedPumps}
                            onCheckedChange={(checked) => setMoveLinkedPumps(!!checked)}
                            className="border-gray-500 data-[state=checked]:bg-blue-600"
                        />
                        <Label htmlFor="movePumps" className="text-xs text-gray-300 cursor-pointer">
                            Mover também todas as bombas de combustível conectadas a este tanque
                        </Label>
                    </div>

                    <div className="bg-blue-950/30 border border-blue-500/30 p-3 rounded-lg flex items-start gap-2.5 text-xs text-blue-200">
                        <Info size={16} className="text-blue-400 shrink-0 mt-0.5" />
                        <p>
                            <strong>Preservação Histórica:</strong> Os abastecimentos passados e leituras de bomba realizados na garagem anterior permanecerão vinculados àquela garagem para fins de auditoria e relatórios.
                        </p>
                    </div>
                </div>

                <DialogFooter>
                    <Button variant="ghost" onClick={onClose} className="text-gray-400">
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleTransfer}
                        className="bg-blue-600 hover:bg-blue-700 text-white"
                        disabled={mutation.isPending}
                    >
                        {mutation.isPending ? 'Transferindo...' : 'Confirmar Transferência'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
export default MoveTankModal;
