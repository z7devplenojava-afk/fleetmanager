import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { FuelTank, FuelPump } from '@/services/fuelPumpService';
import { Badge } from '@/components/ui/badge';
import { Droplet, Fuel, MapPin, Gauge, AlertTriangle, Layers } from 'lucide-react';

interface TankDetailsModalProps {
    isOpen: boolean;
    onClose: () => void;
    tank: FuelTank | null;
    pumps: FuelPump[];
}

export const TankDetailsModal: React.FC<TankDetailsModalProps> = ({ isOpen, onClose, tank, pumps }) => {
    if (!tank) return null;

    const percentage = Math.min(100, Math.max(0, (tank.currentLevel / tank.capacity) * 100));
    const linkedPumps = pumps.filter(p => p.fuelTankId === tank.id);

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="bg-seguranca-graphite border-gray-600 text-seguranca-lightgray max-w-lg">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-xl font-bold text-white">
                        <Droplet className="text-blue-400" size={22} />
                        Detalhes do Tanque: {tank.name}
                    </DialogTitle>
                </DialogHeader>

                <div className="space-y-4 py-2">
                    {/* Status de Volume */}
                    <div className="bg-seguranca-black/60 p-4 rounded-xl border border-gray-700/60 space-y-3">
                        <div className="flex justify-between items-center text-sm">
                            <span className="text-gray-400">Capacidade Total:</span>
                            <span className="font-semibold text-white">{tank.capacity.toLocaleString()} L</span>
                        </div>
                        <div className="flex justify-between items-center text-sm">
                            <span className="text-gray-400">Nível Atual Disponível:</span>
                            <span className="font-bold text-blue-400">{tank.currentLevel.toLocaleString()} L ({percentage.toFixed(1)}%)</span>
                        </div>
                        <div className="w-full bg-gray-800 h-3 rounded-full overflow-hidden border border-gray-700">
                            <div
                                className={`h-full transition-all duration-500 ${
                                    percentage < 15 ? 'bg-red-500' : percentage < 30 ? 'bg-amber-500' : 'bg-emerald-500'
                                }`}
                                style={{ width: `${percentage}%` }}
                            />
                        </div>
                    </div>

                    {/* Informações Cadastrais */}
                    <div className="grid grid-cols-2 gap-3 text-sm">
                        <div className="bg-seguranca-black/40 p-3 rounded-lg border border-gray-700/40">
                            <span className="text-xs text-gray-400 flex items-center gap-1 mb-1">
                                <MapPin size={14} className="text-seguranca-yellow" /> Garagem
                            </span>
                            <p className="font-medium text-white">{tank.garageName || 'Não vinculada'}</p>
                        </div>
                        <div className="bg-seguranca-black/40 p-3 rounded-lg border border-gray-700/40">
                            <span className="text-xs text-gray-400 flex items-center gap-1 mb-1">
                                <Layers size={14} className="text-seguranca-yellow" /> Tipo Combustível
                            </span>
                            <Badge variant="outline" className="text-seguranca-yellow border-seguranca-yellow/40">
                                {tank.fuelType}
                            </Badge>
                        </div>
                    </div>

                    {/* Bombas Ligadas a este Tanque */}
                    <div className="space-y-2">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
                            <Fuel size={14} className="text-blue-400" /> Bombas Conectadas ({linkedPumps.length})
                        </h4>
                        {linkedPumps.length === 0 ? (
                            <p className="text-xs text-gray-500 italic p-2 bg-seguranca-black/20 rounded border border-gray-800">
                                Nenhuma bomba ativa conectada a este tanque.
                            </p>
                        ) : (
                            <div className="space-y-1.5 max-h-40 overflow-y-auto">
                                {linkedPumps.map(pump => (
                                    <div
                                        key={pump.id}
                                        className="flex items-center justify-between p-2.5 bg-seguranca-black/50 rounded-lg border border-gray-700/50 text-xs"
                                    >
                                        <div className="flex items-center gap-2">
                                            <Fuel size={14} className="text-seguranca-yellow" />
                                            <span className="font-medium text-white">{pump.name}</span>
                                        </div>
                                        <span className="text-gray-300">
                                            Última Leitura: <strong className="text-white">{pump.lastMeterReading.toLocaleString()} L</strong>
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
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
export default TankDetailsModal;
