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
  workOrderId: string;
  workOrderNumber: string;
  vehicleId?: string;
  vehiclePlate?: string;
  vehicleModel?: string;
  quantityReserved: number;
  status: string;
}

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
