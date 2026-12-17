import React from 'react';
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Wrench, ChevronRight, AlertCircle, Clock } from "lucide-react";

interface Task {
    id: string;
    type: 'WORK_ORDER' | 'ALERT';
    title: string;
    vehiclePlate: string;
    vehicleFleetNumber: string;
    priority: string;
    status: string;
    description: string;
}

interface MechanicMobileFeedProps {
    tasks: Task[];
    onTaskClick: (task: Task) => void;
}

export function MechanicMobileFeed({ tasks, onTaskClick }: MechanicMobileFeedProps) {
    const activeTask = tasks.find(t => t.status === 'IN_PROGRESS');
    const otherTasks = tasks.filter(t => t.id !== activeTask?.id);

    return (
        <div className="flex flex-col flex-1 min-h-0 bg-slate-950 text-white pb-20 overflow-y-auto">
            {/* Cabeçalho Mobile */}
            <div className="px-4 py-3.5 bg-amber-500 text-zinc-950">
                <h1 className="text-xl font-black uppercase tracking-tight">Oficina Mobile</h1>
                <p className="text-xs font-bold opacity-80">Ordens de Serviço em campo</p>
            </div>

            <div className="p-3 sm:p-4 space-y-5">
                {/* O.S. em Execução */}
                {activeTask && (
                    <div>
                        <h2 className="text-xs font-bold text-slate-400 uppercase mb-2 tracking-wider">Em Execução Agora</h2>
                        <Card
                            onClick={() => onTaskClick(activeTask)}
                            className="bg-slate-900 border-l-4 border-amber-500 rounded-xl overflow-hidden cursor-pointer active:bg-slate-800/80 transition-colors"
                        >
                            <CardContent className="p-4 space-y-3">
                                <div className="flex justify-between items-start gap-2">
                                    <div className="min-w-0">
                                        <div className="text-xl font-bold text-white truncate">{activeTask.vehiclePlate || activeTask.vehicleFleetNumber}</div>
                                        <div className="text-slate-400 font-mono text-xs">{activeTask.vehicleFleetNumber}</div>
                                    </div>
                                    <Clock className="w-6 h-6 text-amber-400 animate-pulse shrink-0" />
                                </div>

                                <div className="py-2.5 border-y border-slate-800">
                                    <p className="text-sm font-semibold leading-snug text-slate-100">{activeTask.title}</p>
                                    {activeTask.description && (
                                        <p className="text-xs text-slate-400 mt-1 line-clamp-2">{activeTask.description}</p>
                                    )}
                                </div>

                                <Button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onTaskClick(activeTask);
                                    }}
                                    className="w-full h-11 text-sm font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg touch-manipulation"
                                >
                                    <Wrench className="w-4 h-4 mr-2" /> Abrir / Atualizar O.S.
                                </Button>
                            </CardContent>
                        </Card>
                    </div>
                )}

                {/* Próximas Tarefas */}
                <div>
                    <h2 className="text-xs font-bold text-slate-400 uppercase mb-2 tracking-wider">
                        Demais Ordens ({otherTasks.length})
                    </h2>
                    <div className="space-y-2.5">
                        {otherTasks.map(task => (
                            <div
                                key={task.id}
                                onClick={() => onTaskClick(task)}
                                className="group flex items-center justify-between p-3.5 rounded-xl bg-slate-900 border border-slate-800 active:bg-slate-800 transition-colors cursor-pointer touch-manipulation gap-3"
                            >
                                <div className="flex items-center gap-3 min-w-0">
                                    {task.type === 'ALERT' ? (
                                        <div className="w-10 h-10 bg-red-900/50 flex items-center justify-center rounded-full shrink-0">
                                            <AlertCircle className="w-5 h-5 text-red-500" />
                                        </div>
                                    ) : (
                                        <div className="w-10 h-10 bg-slate-800 flex items-center justify-center rounded-full text-slate-300 text-xs font-bold shrink-0">
                                            {(task.vehiclePlate || task.vehicleFleetNumber || 'OS').substring(0, 3)}
                                        </div>
                                    )}
                                    <div className="min-w-0">
                                        <h3 className="font-bold text-sm text-slate-200 truncate">{task.title}</h3>
                                        <p className="text-xs text-slate-400 truncate">
                                            {task.vehiclePlate || 'Sem placa'} • {task.priority}
                                        </p>
                                    </div>
                                </div>
                                <ChevronRight className="text-slate-500 shrink-0" />
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
