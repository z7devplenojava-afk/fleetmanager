import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { FuelTank, FuelTankAlert } from '@/services/fuelPumpService';
import fuelPumpService from '@/services/fuelPumpService';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle, Clock, Droplet } from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';

interface TankAlertsModalProps {
    isOpen: boolean;
    onClose: () => void;
    tank: FuelTank | null;
}

export const TankAlertsModal: React.FC<TankAlertsModalProps> = ({ isOpen, onClose, tank }) => {
    const { data: alerts = [], isLoading } = useQuery<FuelTankAlert[]>({
        queryKey: ['tankAlerts', tank?.id],
        queryFn: () => (tank ? fuelPumpService.getTankAlerts(tank.id) : Promise.resolve([])),
        enabled: isOpen && !!tank?.id,
    });

    if (!tank) return null;

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="bg-seguranca-graphite border-gray-600 text-seguranca-lightgray max-w-lg">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-xl font-bold text-white">
                        <AlertTriangle className="text-amber-400" size={22} />
                        Histórico de Alertas de Combustível Baixo
                    </DialogTitle>
                </DialogHeader>

                <div className="space-y-4 py-2">
                    <div className="bg-seguranca-black/50 p-3 rounded-lg border border-gray-700/60 text-xs text-gray-300">
                        <p>
                            Tanque: <strong className="text-white">{tank.name}</strong> ({tank.fuelType})
                        </p>
                        <p>
                            Nível Atual: <strong className="text-blue-400">{tank.currentLevel.toLocaleString()} L</strong> de{' '}
                            {tank.capacity.toLocaleString()} L
                        </p>
                        <p className="mt-1 text-gray-400">
                            Patamares automáticos monitorados: <span className="text-amber-400">5.000 L</span>,{' '}
                            <span className="text-orange-400">3.000 L</span> e <span className="text-red-500 font-bold">2.000 L</span>.
                        </p>
                    </div>

                    {isLoading ? (
                        <LoadingSpinner />
                    ) : alerts.length === 0 ? (
                        <div className="p-6 text-center bg-seguranca-black/30 rounded-xl border border-gray-800">
                            <CheckCircle className="mx-auto text-emerald-400 mb-2" size={32} />
                            <p className="text-sm font-medium text-white">Nenhum alerta crítico registrado</p>
                            <p className="text-xs text-gray-400 mt-1">
                                O estoque permaneceu acima dos patamares mínimos de segurança.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                            {alerts.map(alert => (
                                <div
                                    key={alert.id}
                                    className={`p-3 rounded-lg border text-xs flex flex-col gap-1 ${
                                        alert.resolved
                                            ? 'bg-seguranca-black/40 border-gray-800 text-gray-400'
                                            : 'bg-amber-950/20 border-amber-500/40 text-amber-200'
                                    }`}
                                >
                                    <div className="flex justify-between items-center">
                                        <span className="font-semibold flex items-center gap-1.5 text-sm">
                                            <AlertTriangle size={15} className={alert.resolved ? 'text-gray-500' : 'text-amber-400'} />
                                            Patamar de {alert.thresholdLiters.toLocaleString()} L atingido!
                                        </span>
                                        <span
                                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                                alert.resolved
                                                    ? 'bg-gray-800 text-gray-300'
                                                    : 'bg-red-500/30 text-red-300 border border-red-500/40'
                                            }`}
                                        >
                                            {alert.resolved ? 'Normalizado' : 'Ativo'}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center text-gray-400 mt-1">
                                        <span>Nível registrado: <strong>{alert.currentLevelLiters?.toLocaleString()} L</strong></span>
                                        <span className="flex items-center gap-1">
                                            <Clock size={12} />
                                            {alert.triggeredAt ? new Date(alert.triggeredAt).toLocaleString('pt-BR') : '—'}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <DialogFooter>
                    <Button onClick={onClose} className="bg-gray-700 hover:bg-gray-600 text-white">
                        Fechar
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
export default TankAlertsModal;
