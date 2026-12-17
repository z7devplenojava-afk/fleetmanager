import api from './api';
import { silentErrorLog, withSilentFallback } from '@/utils/silentFallback';

export type RequisitionUrgency = 'NORMAL' | 'EMERGENCIA';

export type RequisitionStatus =
  | 'PENDING_CHECK'
  | 'RESERVED_STOCK'
  | 'WAITING_QUOTES'
  | 'QUOTES_RECEIVED'
  | 'APPROVED_BY_MANAGER'
  | 'OC_GENERATED'
  | 'WAITING_DELIVERY'
  | 'AVAILABLE_FOR_INSTALLATION'
  | 'INSTALLED_COMPLETED'
  | 'REJECTED'
  | 'CANCELLED';

export interface ReservationConflictDetail {
  reservationId: string;
  workOrderId?: string;
  workOrderNumber?: string;
  vehicleId?: string;
  vehiclePlate?: string;
  vehicleModel?: string;
  quantityReserved: number;
  status: string;
  reservedByName?: string;
  requisitionNumber?: string;
}

export interface RequisitionStatusDisplay {
  label: string;
  className: string;
}

export const getRequisitionStatusDisplay = (
  status?: string,
  fallbackDescription?: string
): RequisitionStatusDisplay => {
  switch (status) {
    case 'RESERVED_STOCK':
      return {
        label: 'Reservado',
        className: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
      };
    case 'WAITING_QUOTES':
      return {
        label: 'Aguardando Compra de Item',
        className: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
      };
    case 'QUOTES_RECEIVED':
      return {
        label: 'Aguardando Compra de Item (Cotações)',
        className: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40',
      };
    case 'APPROVED_BY_MANAGER':
      return {
        label: 'Aguardando Compra de Item (Aprovado)',
        className: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
      };
    case 'OC_GENERATED':
    case 'WAITING_DELIVERY':
      return {
        label: 'Aguardando Entrega do Item pelo Fornecedor',
        className: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
      };
    case 'AVAILABLE_FOR_INSTALLATION':
      return {
        label: 'Disponível para Instalação',
        className: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
      };
    case 'INSTALLED_COMPLETED':
      return {
        label: 'Instalado / Baixado',
        className: 'bg-zinc-500/20 text-zinc-300 border-zinc-500/40',
      };
    case 'PENDING_CHECK':
      return {
        label: 'Aguardando Almoxarifado',
        className: 'bg-slate-500/20 text-slate-300 border-slate-500/40',
      };
    case 'REJECTED':
      return {
        label: 'Rejeitado',
        className: 'bg-red-500/20 text-red-300 border-red-500/40',
      };
    case 'CANCELLED':
      return {
        label: 'Cancelado',
        className: 'bg-gray-500/20 text-gray-400 border-gray-500/40',
      };
    default:
      return {
        label: fallbackDescription || status || 'Desconhecido',
        className: 'bg-gray-500/20 text-gray-300 border-gray-500/40',
      };
  }
};

export interface StockItemAvailability {
  stockItemId: string;
  itemName: string;
  itemCode: string;
  currentQuantity: number;
  reservedQuantity: number;
  availableFreeQuantity: number;
  isAvailable: boolean;
  hasConflict: boolean;
  activeReservations: ReservationConflictDetail[];
}

export interface MaterialRequisition {
  id: string;
  companyId: string;
  requisitionNumber: string;
  workOrderId?: string;
  workOrderNumber?: string;
  vehicleId?: string;
  vehiclePlate?: string;
  vehicleModel?: string;
  stockItemId?: string;
  itemName: string;
  itemCode?: string;
  quantity: number;
  unit: string;
  urgency: RequisitionUrgency;
  justification: string;
  requesterId?: string;
  requesterName?: string;
  originDepartment?: 'OPERATIONAL' | 'RH_DP' | 'STOCK' | string;
  status: RequisitionStatus;
  statusDescription: string;
  managerApprovalId?: string;
  managerApprovalName?: string;
  managerApprovalDate?: string;
  rejectionReason?: string;
  releasedAt?: string;
  slaLeadTimeMinutes?: number;
  slaTargetMinutes?: number;
  isSlaBreached?: boolean;
  createdAt: string;
  updatedAt: string;
  purchaseOrderId?: string;
  ocNumber?: string;
  quoteComparisonId?: string;
  quotesCount?: number;
  supplierName?: string;
  totalAmount?: number;
  deliveryEstimatedDate?: string;
  deliveryDate?: string;
  deliveredAt?: string;
  deliveredById?: string;
  deliveredByName?: string;
  receivedByName?: string;
  deliveryNotes?: string;
  standalone?: boolean;
  unitCost?: number;
  estimatedTotalCost?: number;
}

export interface CreateRequisitionPayload {
  workOrderId?: string;
  vehicleId?: string;
  stockItemId?: string;
  itemName: string;
  itemCode?: string;
  quantity: number;
  unit?: string;
  urgency: RequisitionUrgency;
  justification: string;
  originDepartment?: string;
  standalone?: boolean;
  deductStockImmediately?: boolean;
  batteryId?: string;
  receivedByName?: string;
  deliveryNotes?: string;
  requestPurchase?: boolean;
  requesterNameOverride?: string;
}

export interface UpdateRequisitionPayload {
  workOrderId?: string;
  vehicleId?: string;
  stockItemId?: string;
  itemName: string;
  itemCode?: string;
  quantity: number;
  unit?: string;
  urgency: RequisitionUrgency;
  justification: string;
  originDepartment?: string;
  requesterName?: string;
}

export interface ConfirmDeliveryPayload {
  deliveryDate?: string;
  receivedByName?: string;
  notes?: string;
  authorizedByName?: string;
  authorizedById?: string;
}

export const materialRequisitionService = {
  checkAvailability: async (stockItemId: string, excludeWorkOrderId?: string): Promise<StockItemAvailability> => {
    const params = new URLSearchParams({ stockItemId });
    if (excludeWorkOrderId) params.append('excludeWorkOrderId', excludeWorkOrderId);
    const response = await api.get(`/api/material-requisitions/check-availability?${params.toString()}`);
    return response.data;
  },

  createRequisition: async (payload: CreateRequisitionPayload): Promise<MaterialRequisition> => {
    const response = await api.post('/api/material-requisitions', payload);
    return response.data;
  },

  updateRequisition: async (id: string, payload: UpdateRequisitionPayload): Promise<MaterialRequisition> => {
    const response = await api.put(`/api/material-requisitions/${id}`, payload);
    return response.data;
  },

  deleteRequisition: async (id: string): Promise<void> => {
    await api.delete(`/api/material-requisitions/${id}`);
  },

  bulkDeleteRequisitions: async (ids: string[]): Promise<{ requested: number; deleted: number; skippedNonPending: number; messages: string[] }> => {
    const response = await api.post('/api/material-requisitions/bulk-delete', { ids });
    return response.data;
  },

  approveRequisition: async (id: string, notes?: string): Promise<MaterialRequisition> => {
    const response = await api.post(`/api/material-requisitions/${id}/approve`, { notes });
    return response.data;
  },

  rejectRequisition: async (id: string, reason: string): Promise<MaterialRequisition> => {
    const response = await api.post(`/api/material-requisitions/${id}/reject`, { reason });
    return response.data;
  },

  listRequisitions: async (status?: RequisitionStatus): Promise<MaterialRequisition[]> => {
    return withSilentFallback(
      async () => {
        const params = status ? `?status=${status}` : '';
        const response = await api.get(`/api/material-requisitions${params}`, silentErrorLog());
        return Array.isArray(response.data) ? response.data : [];
      },
      [],
      {
        key: 'material-requisitions:list',
        message:
          '[materialRequisitionService] Endpoint /api/material-requisitions indisponível no backend. Exibindo lista vazia como fallback.',
      }
    );
  },

  getAll: async (status?: RequisitionStatus): Promise<MaterialRequisition[]> => {
    return materialRequisitionService.listRequisitions(status);
  },

  findAll: async (status?: RequisitionStatus): Promise<MaterialRequisition[]> => {
    return materialRequisitionService.listRequisitions(status);
  },

  getById: async (id: string): Promise<MaterialRequisition> => {
    const response = await api.get(`/api/material-requisitions/${id}`);
    return response.data;
  },

  reserveStockDirectly: async (workOrderId: string, stockItemId: string, quantity: number, notes?: string) => {
    const response = await api.post('/api/material-requisitions/reserve-stock', {
      workOrderId,
      stockItemId,
      quantity,
      notes
    });
    return response.data;
  },

  confirmDelivery: async (id: string, payload?: ConfirmDeliveryPayload): Promise<MaterialRequisition> => {
    const response = await api.post(`/api/material-requisitions/${id}/deliver`, payload || {});
    return response.data;
  },

  downloadPdfBlob: async (id: string): Promise<Blob> => {
    const response = await api.get(`/api/material-requisitions/${id}/pdf`, {
      responseType: 'blob',
    });
    return response.data;
  },

  openPdf: async (id: string, reqNumber?: string): Promise<void> => {
    const blob = await materialRequisitionService.downloadPdfBlob(id);
    const url = window.URL.createObjectURL(blob);
    const opened = window.open(url, '_blank', 'noopener,noreferrer');
    if (!opened) {
      const a = document.createElement('a');
      a.href = url;
      a.download = `requisicao-${reqNumber || id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
    setTimeout(() => window.URL.revokeObjectURL(url), 60_000);
  },

  listByWorkOrder: async (workOrderId: string): Promise<MaterialRequisition[]> => {
    if (!workOrderId) return [];
    return withSilentFallback(
      async () => {
        try {
          const response = await api.get(`/api/material-requisitions/by-work-order/${workOrderId}`, silentErrorLog());
          if (Array.isArray(response.data)) return response.data;
        } catch (_) { }
        try {
          const fallback = await api.get(`/api/material-requisitions?workOrderId=${workOrderId}`, silentErrorLog());
          return Array.isArray(fallback.data) ? fallback.data : [];
        } catch (_) {
          return [];
        }
      },
      [],
      {
        key: `material-requisitions:work-order:${workOrderId}`,
        message: '[materialRequisitionService] Endpoint /by-work-order indisponível.',
      }
    );
  },

  listByVehicle: async (vehicleId: string): Promise<MaterialRequisition[]> => {
    if (!vehicleId) return [];
    return withSilentFallback(
      async () => {
        try {
          const response = await api.get(`/api/material-requisitions/by-vehicle/${vehicleId}`, silentErrorLog());
          if (Array.isArray(response.data)) return response.data;
        } catch (_) { }
        return [];
      },
      [],
      {
        key: `material-requisitions:vehicle:${vehicleId}`,
        message: '[materialRequisitionService] Endpoint /by-vehicle indisponível.',
      }
    );
  }
};
