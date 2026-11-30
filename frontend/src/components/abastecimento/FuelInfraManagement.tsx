import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Droplet, Plus, Eye, AlertTriangle, Edit, Trash2, ArrowRightLeft, Fuel } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import fuelPumpService, { FuelTank, FuelPump } from '@/services/fuelPumpService';
import { Badge } from '@/components/ui/badge';
import LoadingSpinner from '@/components/LoadingSpinner';
import { useToast } from '@/hooks/use-toast';
import FuelTankFormModal from './FuelTankFormModal';
import FuelPumpFormModal from './FuelPumpFormModal';
import TankDetailsModal from './TankDetailsModal';
import TankAlertsModal from './TankAlertsModal';
import MoveTankModal from './MoveTankModal';
import MovePumpModal from './MovePumpModal';

export const FuelInfraManagement: React.FC = () => {
    const { toast } = useToast();
    const queryClient = useQueryClient();

    // Modais Tanques
    const [isTankModalOpen, setIsTankModalOpen] = useState(false);
    const [selectedTankForEdit, setSelectedTankForEdit] = useState<FuelTank | null>(null);
    const [selectedTankForDetails, setSelectedTankForDetails] = useState<FuelTank | null>(null);
    const [selectedTankForAlerts, setSelectedTankForAlerts] = useState<FuelTank | null>(null);
    const [selectedTankForMove, setSelectedTankForMove] = useState<FuelTank | null>(null);

    // Modais Bombas
    const [isPumpModalOpen, setIsPumpModalOpen] = useState(false);
    const [selectedPumpForEdit, setSelectedPumpForEdit] = useState<FuelPump | null>(null);
    const [selectedPumpForMove, setSelectedPumpForMove] = useState<FuelPump | null>(null);

    const { data: tanks = [], isLoading: tanksLoading, refetch: refetchTanks } = useQuery({
        queryKey: ['fuelTanks'],
        queryFn: fuelPumpService.getTanks,
    });

    const { data: pumps = [], isLoading: pumpsLoading, refetch: refetchPumps } = useQuery({
        queryKey: ['fuelPumps'],
        queryFn: fuelPumpService.getPumps,
    });

    // Exclusão de Tanque
    const deleteTankMutation = useMutation({
        mutationFn: (id: string) => fuelPumpService.deleteTank(id),
        onSuccess: () => {
            toast({ title: 'Tanque removido', description: 'Tanque excluído com sucesso.' });
            refetchTanks();
            refetchPumps();
        },
        onError: () => {
            toast({
                title: 'Erro ao excluir tanque',
                description: 'Verifique se há bombas ou abastecimentos vinculados a este tanque.',
                variant: 'destructive',
            });
        },
    });

    // Exclusão de Bomba
    const deletePumpMutation = useMutation({
        mutationFn: (id: string) => fuelPumpService.deletePump(id),
        onSuccess: () => {
            toast({ title: 'Bomba removida', description: 'Bomba excluída com sucesso.' });
            refetchPumps();
        },
        onError: () => {
            toast({
                title: 'Erro ao excluir bomba',
                description: 'Verifique se há abastecimentos vinculados a esta bomba.',
                variant: 'destructive',
            });
        },
    });

    const handleDeleteTank = (tank: FuelTank) => {
        if (confirm(`Deseja realmente excluir o tanque "${tank.name}"?`)) {
            deleteTankMutation.mutate(tank.id);
        }
    };

    const handleDeletePump = (pump: FuelPump) => {
        if (confirm(`Deseja realmente excluir a bomba "${pump.name}"?`)) {
            deletePumpMutation.mutate(pump.id);
        }
    };

    if (tanksLoading || pumpsLoading) return <LoadingSpinner />;

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Tanques */}
                <Card className="bg-seguranca-graphite border-gray-600">
                    <CardHeader className="flex flex-row items-center justify-between">
                        <CardTitle className="flex items-center text-lg text-seguranca-lightgray">
                            <Droplet className="mr-2 text-blue-400" size={20} />
                            Tanques de Combustível
                        </CardTitle>
                        <Button
                            size="sm"
                            className="bg-blue-600 hover:bg-blue-700 text-white"
                            onClick={() => {
                                setSelectedTankForEdit(null);
                                setIsTankModalOpen(true);
                            }}
                        >
                            <Plus size={16} className="mr-1" /> Novo Tanque
                        </Button>
                    </CardHeader>
                    <CardContent>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Nome</TableHead>
                                    <TableHead>Garagem</TableHead>
                                    <TableHead>Combustível</TableHead>
                                    <TableHead>Capacidade</TableHead>
                                    <TableHead>Nível Atual</TableHead>
                                    <TableHead className="text-right">Ações</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {tanks.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={6} className="text-center text-gray-500 py-4">
                                            Nenhum tanque cadastrado
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    tanks.map(tank => (
                                        <TableRow key={tank.id}>
                                            <TableCell className="font-medium text-white">{tank.name}</TableCell>
                                            <TableCell className="text-gray-300 text-sm">{tank.garageName || '—'}</TableCell>
                                            <TableCell>
                                                <Badge variant="outline" className="border-gray-500 text-gray-200">
                                                    {tank.fuelType}
                                                </Badge>
                                            </TableCell>
                                            <TableCell>{tank.capacity.toLocaleString()} L</TableCell>
                                            <TableCell>
                                                <div className="flex flex-col gap-1 min-w-[90px]">
                                                    <span className="text-xs font-semibold">{tank.currentLevel.toLocaleString()} L</span>
                                                    <div className="w-full bg-gray-700 h-1.5 rounded-full overflow-hidden">
                                                        <div
                                                            className={`h-full ${
                                                                tank.currentLevel <= 2000
                                                                    ? 'bg-red-500'
                                                                    : tank.currentLevel <= 5000
                                                                    ? 'bg-amber-500'
                                                                    : 'bg-blue-500'
                                                            }`}
                                                            style={{
                                                                width: `${Math.min(100, (tank.currentLevel / tank.capacity) * 100)}%`,
                                                            }}
                                                        />
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex items-center justify-end gap-1">
                                                    {/* Visualização */}
                                                    <Button
                                                        size="icon"
                                                        variant="ghost"
                                                        className="h-7 w-7 text-gray-400 hover:text-blue-400"
                                                        title="Visualizar detalhes do tanque"
                                                        onClick={() => setSelectedTankForDetails(tank)}
                                                    >
                                                        <Eye size={14} />
                                                    </Button>
                                                    {/* Alerta de Nível */}
                                                    <Button
                                                        size="icon"
                                                        variant="ghost"
                                                        className={`h-7 w-7 ${
                                                            tank.currentLevel <= 5000
                                                                ? 'text-amber-400 hover:text-amber-300 animate-pulse'
                                                                : 'text-gray-400 hover:text-amber-400'
                                                        }`}
                                                        title="Alertas de nível de combustível (5.000L, 3.000L, 2.000L)"
                                                        onClick={() => setSelectedTankForAlerts(tank)}
                                                    >
                                                        <AlertTriangle size={14} />
                                                    </Button>
                                                    {/* Editar */}
                                                    <Button
                                                        size="icon"
                                                        variant="ghost"
                                                        className="h-7 w-7 text-gray-400 hover:text-green-400"
                                                        title="Editar informações do tanque"
                                                        onClick={() => {
                                                            setSelectedTankForEdit(tank);
                                                            setIsTankModalOpen(true);
                                                        }}
                                                    >
                                                        <Edit size={14} />
                                                    </Button>
                                                    {/* Mover de Garagem */}
                                                    <Button
                                                        size="icon"
                                                        variant="ghost"
                                                        className="h-7 w-7 text-gray-400 hover:text-seguranca-yellow"
                                                        title="Mover tanque para outra garagem (mantém histórico)"
                                                        onClick={() => setSelectedTankForMove(tank)}
                                                    >
                                                        <ArrowRightLeft size={14} />
                                                    </Button>
                                                    {/* Excluir */}
                                                    <Button
                                                        size="icon"
                                                        variant="ghost"
                                                        className="h-7 w-7 text-gray-400 hover:text-red-400"
                                                        title="Excluir tanque"
                                                        onClick={() => handleDeleteTank(tank)}
                                                    >
                                                        <Trash2 size={14} />
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>

                {/* Bombas */}
                <Card className="bg-seguranca-graphite border-gray-600">
                    <CardHeader className="flex flex-row items-center justify-between">
                        <CardTitle className="flex items-center text-lg text-seguranca-lightgray">
                            <Fuel className="mr-2 text-seguranca-yellow" size={20} />
                            Bombas Ativas
                        </CardTitle>
                        <Button
                            size="sm"
                            className="bg-seguranca-yellow hover:bg-yellow-600 text-black font-semibold"
                            onClick={() => {
                                setSelectedPumpForEdit(null);
                                setIsPumpModalOpen(true);
                            }}
                        >
                            <Plus size={16} className="mr-1" /> Nova Bomba
                        </Button>
                    </CardHeader>
                    <CardContent>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Nome</TableHead>
                                    <TableHead>Garagem</TableHead>
                                    <TableHead>Tanque</TableHead>
                                    <TableHead>Última Leitura</TableHead>
                                    <TableHead className="text-right">Ações</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {pumps.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={5} className="text-center text-gray-500 py-4">
                                            Nenhuma bomba cadastrada
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    pumps.map(pump => (
                                        <TableRow key={pump.id}>
                                            <TableCell className="font-medium text-white">{pump.name}</TableCell>
                                            <TableCell className="text-gray-300 text-sm">{pump.garageName || '—'}</TableCell>
                                            <TableCell>{pump.fuelTankName}</TableCell>
                                            <TableCell>{pump.lastMeterReading.toLocaleString()} L</TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex items-center justify-end gap-1">
                                                    {/* Editar */}
                                                    <Button
                                                        size="icon"
                                                        variant="ghost"
                                                        className="h-7 w-7 text-gray-400 hover:text-green-400"
                                                        title="Editar informações da bomba"
                                                        onClick={() => {
                                                            setSelectedPumpForEdit(pump);
                                                            setIsPumpModalOpen(true);
                                                        }}
                                                    >
                                                        <Edit size={14} />
                                                    </Button>
                                                    {/* Mover de Garagem/Tanque */}
                                                    <Button
                                                        size="icon"
                                                        variant="ghost"
                                                        className="h-7 w-7 text-gray-400 hover:text-seguranca-yellow"
                                                        title="Mover bomba para outra garagem (mantém histórico)"
                                                        onClick={() => setSelectedPumpForMove(pump)}
                                                    >
                                                        <ArrowRightLeft size={14} />
                                                    </Button>
                                                    {/* Excluir */}
                                                    <Button
                                                        size="icon"
                                                        variant="ghost"
                                                        className="h-7 w-7 text-gray-400 hover:text-red-400"
                                                        title="Excluir bomba"
                                                        onClick={() => handleDeletePump(pump)}
                                                    >
                                                        <Trash2 size={14} />
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </div>

            {/* Modal Cadastro/Edição Tanque */}
            <FuelTankFormModal
                isOpen={isTankModalOpen}
                onClose={() => {
                    setIsTankModalOpen(false);
                    setSelectedTankForEdit(null);
                }}
                onSuccess={() => refetchTanks()}
                tankToEdit={selectedTankForEdit}
            />

            {/* Modal Cadastro/Edição Bomba */}
            <FuelPumpFormModal
                isOpen={isPumpModalOpen}
                onClose={() => {
                    setIsPumpModalOpen(false);
                    setSelectedPumpForEdit(null);
                }}
                onSuccess={() => {
                    refetchPumps();
                    refetchTanks();
                }}
                tanks={tanks}
                pumpToEdit={selectedPumpForEdit}
            />

            {/* Modal Detalhes do Tanque */}
            <TankDetailsModal
                isOpen={!!selectedTankForDetails}
                onClose={() => setSelectedTankForDetails(null)}
                tank={selectedTankForDetails}
                pumps={pumps}
            />

            {/* Modal Alertas de Estoque do Tanque */}
            <TankAlertsModal
                isOpen={!!selectedTankForAlerts}
                onClose={() => setSelectedTankForAlerts(null)}
                tank={selectedTankForAlerts}
            />

            {/* Modal Transferir Tanque */}
            <MoveTankModal
                isOpen={!!selectedTankForMove}
                onClose={() => setSelectedTankForMove(null)}
                onSuccess={() => {
                    refetchTanks();
                    refetchPumps();
                }}
                tank={selectedTankForMove}
            />

            {/* Modal Transferir Bomba */}
            <MovePumpModal
                isOpen={!!selectedPumpForMove}
                onClose={() => setSelectedPumpForMove(null)}
                onSuccess={() => {
                    refetchPumps();
                }}
                pump={selectedPumpForMove}
                tanks={tanks}
            />
        </div>
    );
};


