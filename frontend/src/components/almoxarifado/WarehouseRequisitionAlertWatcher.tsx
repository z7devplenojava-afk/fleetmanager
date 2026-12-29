import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { isPublicPortalRoute } from '@/components/billing/SubscriptionBlockedModal';
import { Client } from '@stomp/stompjs';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  Building2,
  Package,
  Truck,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { getWsUrl } from '@/config/environment';
import { materialRequisitionService } from '@/services/materialRequisitionService';
import { messageService } from '@/services/messageService';
import { useMessageStore } from '@/stores/messageStore';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export interface IncomingRequisitionAlert {
  requisitionId: string;
  companyId?: string;
  requisitionNumber?: string;
  workOrderNumber?: string;
  vehiclePlate?: string;
  vehicleModel?: string;
  itemName?: string;
  itemCode?: string;
  quantity?: number;
  unit?: string;
  urgency?: string;
  requesterName?: string;
  originDepartment?: string;
  justification?: string;
  status?: string;
  statusDescription?: string;
  createdAt?: string;
}

const ACTIVE_ALERT_STATUSES = new Set([
  'PENDING_CHECK',
  'RESERVED_STOCK',
  'WAITING_QUOTES',
  'QUOTES_RECEIVED',
  'APPROVED_BY_MANAGER',
]);

function extractNormalizedRoles(user: any): string[] {
  const out = new Set<string>();
  if (!user) return [];
  if (typeof user.role === 'string' && user.role.trim()) {
    out.add(user.role.trim().toUpperCase());
  }
  if (Array.isArray(user.roles)) {
    for (const r of user.roles) {
      const name = typeof r === 'string' ? r : r?.name;
      if (typeof name === 'string' && name.trim()) {
        out.add(name.trim().toUpperCase().replace(/^ROLE_/, ''));
      }
    }
  }
  return Array.from(out);
}

function isWarehouseAlertRecipient(user: any): boolean {
  if (!user) return false;
  if (user.permissions?.STOCK_MANAGE) return true;

  const roles = extractNormalizedRoles(user);
  return roles.some(
    (r) =>
      r.includes('ALMOXARIF') ||
      r === 'WAREHOUSE' ||
      r === 'STOCK_MANAGER' ||
      r === 'COMPRAS' ||
      r === 'GESTOR_DE_COMPRAS' ||
      r === 'GESTOR_COMPRAS' ||
      r === 'COMPANY_ADMIN' ||
      r === 'ADMIN' ||
      r === 'GESTOR'
  );
}

function playAttentionChime(isUrgent: boolean): void {
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = isUrgent ? [784, 1046.5, 784, 1046.5] : [659.25, 880];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.13);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.14);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, notes.length * 160 + 200);
  } catch {
    // Autoplay audio pode ser bloqueado antes da primeira interação do usuário
  }
}

export const WarehouseRequisitionAlertWatcher: React.FC = () => {
  const { user, empresa } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const [alertQueue, setAlertQueue] = useState<IncomingRequisitionAlert[]>([]);

  const knownIdsRef = useRef<Set<string>>(new Set());
  const baselineReadyRef = useRef<boolean>(false);
  const seenAlertIdsRef = useRef<Set<string>>(new Set());
  const clientRef = useRef<Client | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeCompanyId = useMemo(
    () => (empresa?.id || user?.companyId || '').trim(),
    [empresa?.id, user?.companyId]
  );

  const isPublicPage = isPublicPortalRoute(location.pathname);

  const eligible = useMemo(
    () => !isPublicPage && Boolean(user?.id && activeCompanyId && isWarehouseAlertRecipient(user)),
    [isPublicPage, user, activeCompanyId]
  );

  const refreshBellAndCaches = useCallback(async () => {
    try {
      queryClient.invalidateQueries({ queryKey: ['material-requisitions'] });
      queryClient.invalidateQueries({ queryKey: ['system-alerts-center'] });
      const res = await messageService.getSystemMessages(0, 10);
      useMessageStore.getState().setSystemMessages(res.messages);
    } catch {
      // Silenciar falha transitória ao atualizar sino
    }
  }, [queryClient]);

  const enqueueAlert = useCallback(
    (incoming: IncomingRequisitionAlert) => {
      if (!incoming?.requisitionId) return;
      if (incoming.companyId && activeCompanyId && incoming.companyId !== activeCompanyId) {
        return;
      }
      if (seenAlertIdsRef.current.has(incoming.requisitionId)) {
        return;
      }

      seenAlertIdsRef.current.add(incoming.requisitionId);
      knownIdsRef.current.add(incoming.requisitionId);

      const urgencyUpper = (incoming.urgency || '').toUpperCase();
      playAttentionChime(urgencyUpper === 'EMERGENCIA' || urgencyUpper === 'URGENTE');
      refreshBellAndCaches();

      setAlertQueue((prev) => {
        if (prev.some((item) => item.requisitionId === incoming.requisitionId)) {
          return prev;
        }
        return [...prev, incoming];
      });
    },
    [activeCompanyId, refreshBellAndCaches]
  );

  // Resetar controles ao trocar usuário ou empresa (isolamento multiempresa)
  useEffect(() => {
    knownIdsRef.current = new Set();
    baselineReadyRef.current = false;
    seenAlertIdsRef.current = new Set();
    setAlertQueue([]);
  }, [user?.id, activeCompanyId]);

  // Conexão STOMP WebSocket dedicada ao tópico do Almoxarifado da empresa ativa
  useEffect(() => {
    if (!eligible || !activeCompanyId || !user?.username) {
      return;
    }

    const token = localStorage.getItem('token');
    if (!token || token === 'null' || token === 'undefined') {
      return;
    }

    let cancelled = false;
    let attempts = 0;

    const connectWs = () => {
      if (cancelled) return;
      if (clientRef.current) {
        try {
          clientRef.current.deactivate();
        } catch {
          // ignore
        }
        clientRef.current = null;
      }

      const wsUrl =
        getWsUrl() ||
        `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws`;

      const client = new Client({
        brokerURL: wsUrl,
        connectHeaders: {
          Authorization: `Bearer ${token}`,
          'X-Username': user.username || '',
        },
        debug: () => {},
        reconnectDelay: 0,
        heartbeatIncoming: 10000,
        heartbeatOutgoing: 10000,
      });

      client.onConnect = () => {
        attempts = 0;
        client.subscribe(`/topic/material-requisitions/${activeCompanyId}`, (frame) => {
          try {
            const payload = JSON.parse(frame.body);
            if (!payload?.requisitionId) return;
            enqueueAlert(payload as IncomingRequisitionAlert);
          } catch {
            // Ignorar payload inválido
          }
        });
      };

      const scheduleReconnect = () => {
        if (cancelled || attempts >= 6) return;
        attempts += 1;
        const delay = Math.min(3000 * attempts, 20000);
        if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = setTimeout(connectWs, delay);
      };

      client.onStompError = scheduleReconnect;
      client.onWebSocketClose = scheduleReconnect;

      client.activate();
      clientRef.current = client;
    };

    connectWs();

    return () => {
      cancelled = true;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (clientRef.current) {
        try {
          clientRef.current.deactivate();
        } catch {
          // ignore
        }
        clientRef.current = null;
      }
    };
  }, [eligible, activeCompanyId, user?.username, enqueueAlert]);

  // Polling de contingência (15s) caso o proxy/rede não mantenha WebSocket aberto
  useEffect(() => {
    if (!eligible || !activeCompanyId) return;

    let cancelled = false;

    const checkRequisitions = async () => {
      try {
        const list = await materialRequisitionService.listRequisitions();
        if (cancelled || !Array.isArray(list)) return;

        if (!baselineReadyRef.current) {
          list.forEach((req) => {
            if (req.id) knownIdsRef.current.add(req.id);
          });
          baselineReadyRef.current = true;
          return;
        }

        const newOnes = list.filter(
          (req) =>
            req.id &&
            !knownIdsRef.current.has(req.id) &&
            (!req.status || ACTIVE_ALERT_STATUSES.has(req.status))
        );

        list.forEach((req) => {
          if (req.id) knownIdsRef.current.add(req.id);
        });

        for (const req of newOnes) {
          enqueueAlert({
            requisitionId: req.id,
            companyId: req.companyId || activeCompanyId,
            requisitionNumber: req.requisitionNumber,
            workOrderNumber: req.workOrderNumber,
            vehiclePlate: req.vehiclePlate,
            vehicleModel: req.vehicleModel,
            itemName: req.itemName,
            itemCode: req.itemCode,
            quantity: req.quantity,
            unit: req.unit,
            urgency: req.urgency,
            requesterName: req.requesterName,
            originDepartment: req.originDepartment,
            justification: req.justification,
            status: req.status,
            statusDescription: req.statusDescription,
            createdAt: req.createdAt,
          });
        }
      } catch {
        // Falha silenciosa em polling de fundo
      }
    };

    checkRequisitions();
    const interval = setInterval(checkRequisitions, 15000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [eligible, activeCompanyId, enqueueAlert]);

  const currentAlert = alertQueue[0] || null;
  if (!eligible || !currentAlert) {
    return null;
  }

  const urgencyUpper = (currentAlert.urgency || 'NORMAL').toUpperCase();
  const isEmergency = urgencyUpper === 'EMERGENCIA';
  const isUrgent = urgencyUpper === 'URGENTE';

  const dismissCurrent = () => {
    setAlertQueue((prev) => prev.slice(1));
  };

  const handleOpenAlmoxarifado = () => {
    dismissCurrent();
    navigate('/almoxarifado/requisicoes?tab=requisitions');
  };

  const handleOpenStockTab = () => {
    dismissCurrent();
    navigate('/estoque-simplificado?tab=requisitions');
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="warehouse-req-alert-title"
      className="fixed inset-0 z-[100020] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-200"
    >
      <div
        className={`relative w-full max-w-xl rounded-2xl border-2 bg-zinc-950 text-zinc-100 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 ${
          isEmergency
            ? 'border-red-500 shadow-red-500/30'
            : isUrgent
            ? 'border-amber-500 shadow-amber-500/25'
            : 'border-amber-400 shadow-amber-400/20'
        }`}
      >
        {/* Faixa superior de atenção pulsante */}
        <div
          className={`flex items-center justify-between px-5 py-3.5 ${
            isEmergency
              ? 'bg-gradient-to-r from-red-700 via-red-600 to-orange-600'
              : 'bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-600 text-zinc-950'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`p-2 rounded-xl animate-bounce ${
                isEmergency ? 'bg-white/20 text-white' : 'bg-zinc-950/15 text-zinc-950'
              }`}
            >
              <BellRing className="w-6 h-6" />
            </div>
            <div>
              <h2
                id="warehouse-req-alert-title"
                className="text-base sm:text-lg font-extrabold tracking-tight uppercase"
              >
                Nova Requisição de Peça ao Almoxarifado!
              </h2>
              <p
                className={`text-xs font-semibold ${
                  isEmergency ? 'text-red-100' : 'text-zinc-900'
                }`}
              >
                Atendimento necessário • Requisição #{currentAlert.requisitionNumber || 'Nova'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={dismissCurrent}
            aria-label="Dispensar alerta"
            className={`p-1.5 rounded-lg transition-colors ${
              isEmergency
                ? 'text-white/80 hover:text-white hover:bg-white/15'
                : 'text-zinc-900/80 hover:text-zinc-950 hover:bg-zinc-950/10'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corpo com detalhes da peça, OS e solicitante */}
        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge
                className={
                  isEmergency
                    ? 'bg-red-600 text-white animate-pulse font-bold'
                    : isUrgent
                    ? 'bg-amber-500 text-zinc-950 font-bold'
                    : 'bg-sky-600 text-white font-bold'
                }
              >
                <AlertTriangle className="w-3.5 h-3.5 mr-1" />
                {isEmergency ? 'EMERGÊNCIA (VEÍCULO PARADO)' : isUrgent ? 'URGENTE' : 'NORMAL'}
              </Badge>
              {currentAlert.statusDescription && (
                <Badge variant="outline" className="border-zinc-700 text-zinc-300">
                  {currentAlert.statusDescription}
                </Badge>
              )}
            </div>

            {alertQueue.length > 1 && (
              <Badge variant="secondary" className="bg-zinc-800 text-amber-300 font-semibold">
                +{alertQueue.length - 1} na fila
              </Badge>
            )}
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-4 space-y-3">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
                <Package className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs uppercase tracking-wider text-zinc-400 font-semibold">
                  Peça / Material Solicitado
                </p>
                <p className="text-base font-bold text-white break-words">
                  {currentAlert.itemName || 'Item solicitado'}
                </p>
                <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-zinc-300">
                  <span className="font-semibold text-amber-300">
                    Qtd: {currentAlert.quantity ?? 1} {currentAlert.unit || 'UN'}
                  </span>
                  {currentAlert.itemCode && (
                    <span className="font-mono text-zinc-400">Cód: {currentAlert.itemCode}</span>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-zinc-800/80 text-xs">
              <div className="flex items-center gap-2 text-zinc-300">
                <Wrench className="w-4 h-4 text-sky-400 flex-shrink-0" />
                <span>
                  <strong className="text-zinc-400">OS:</strong>{' '}
                  {currentAlert.workOrderNumber || 'Avulsa'}
                </span>
              </div>
              <div className="flex items-center gap-2 text-zinc-300">
                <Truck className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                <span>
                  <strong className="text-zinc-400">Veículo:</strong>{' '}
                  {currentAlert.vehiclePlate || 'Não informado'}
                </span>
              </div>
              <div className="flex items-center gap-2 text-zinc-300">
                <User className="w-4 h-4 text-purple-400 flex-shrink-0" />
                <span>
                  <strong className="text-zinc-400">Solicitante:</strong>{' '}
                  {currentAlert.requesterName || 'Oficina / Mecânico'}
                </span>
              </div>
              {currentAlert.originDepartment && (
                <div className="flex items-center gap-2 text-zinc-300">
                  <Building2 className="w-4 h-4 text-amber-400 flex-shrink-0" />
                  <span>
                    <strong className="text-zinc-400">Setor:</strong> {currentAlert.originDepartment}
                  </span>
                </div>
              )}
            </div>

            {currentAlert.justification && (
              <div className="pt-2 border-t border-zinc-800/80 text-xs text-zinc-300">
                <strong className="text-zinc-400">Motivo: </strong>
                {currentAlert.justification}
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1">
            <Button
              type="button"
              variant="ghost"
              onClick={dismissCurrent}
              className="text-zinc-400 hover:text-white hover:bg-zinc-800"
            >
              Dispensar
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleOpenStockTab}
              className="border-zinc-700 text-zinc-200 hover:bg-zinc-800"
            >
              Abrir Estoque Simplificado
            </Button>
            <Button
              type="button"
              onClick={handleOpenAlmoxarifado}
              className="bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold shadow-lg shadow-amber-500/20"
            >
              Ver Requisição no Almoxarifado
              <ArrowRight className="w-4 h-4 ml-1.5" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WarehouseRequisitionAlertWatcher;
