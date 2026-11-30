import api from '@/lib/axios';

export interface FleetInspectionControl {
  id: string;
  companyId: string;
  vehicleId?: string;
  plate: string;
  vehicleEquipment?: string;
  category: 'REVISAO_OLEO_FILTROS' | 'CRONOTACOGRAFO' | 'PREVENTIVA_MENSAL' | 'CRACHA_ACESSO' | string;
  clientId?: string;
  clientName?: string;
  locationCity?: string;
  contractId?: string;
  contractInfo?: string;
  isAggregated: boolean;
  aggregatedOwner?: string;
  laborType?: string;
  lastInspectionDate?: string;
  nextInspectionDate?: string;
  intervalDays?: number;
  daysRemaining?: number;
  dateStatus: 'OK' | 'ATENCAO' | 'VENCIDO' | 'SEM_INFORMACAO';
  lastInspectionKm?: number;
  currentKm?: number;
  nextInspectionKm?: number;
  intervalKm?: number;
  kmRemaining?: number;
  kmStatus: 'OK' | 'ATENCAO' | 'VENCIDO' | 'SEM_INFORMACAO';
  overallStatus: 'OK' | 'ATENCAO' | 'VENCIDO' | 'SEM_INFORMACAO';
  situationNotes?: string;
  lastWorkOrderId?: string;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface InspectionSummary {
  total: number;
  ok: number;
  atencao: number;
  vencidos: number;
}

export interface ListInspectionParams {
  category?: string;
  clientName?: string;
  overallStatus?: string;
  searchTerm?: string;
  page?: number;
  size?: number;
  sort?: string;
}

export const fleetInspectionControlService = {
  async list(params: ListInspectionParams = {}) {
    const query = new URLSearchParams();
    if (params.category) query.append('category', params.category);
    if (params.clientName) query.append('clientName', params.clientName);
    if (params.overallStatus) query.append('overallStatus', params.overallStatus);
    if (params.searchTerm) query.append('searchTerm', params.searchTerm);
    if (params.page !== undefined) query.append('page', params.page.toString());
    query.append('size', (params.size ?? 50).toString());
    if (params.sort) query.append('sort', params.sort);

    const response = await api.get(`/api/fleet-inspection-controls?${query.toString()}`);
    return response.data;
  },

  async getById(id: string): Promise<FleetInspectionControl> {
    const response = await api.get(`/api/fleet-inspection-controls/${id}`);
    return response.data;
  },

  async create(data: Partial<FleetInspectionControl>): Promise<FleetInspectionControl> {
    const response = await api.post('/api/fleet-inspection-controls', data);
    return response.data;
  },

  async update(id: string, data: Partial<FleetInspectionControl>): Promise<FleetInspectionControl> {
    const response = await api.put(`/api/fleet-inspection-controls/${id}`, data);
    return response.data;
  },

  async delete(id: string): Promise<void> {
    await api.delete(`/api/fleet-inspection-controls/${id}`);
  },

  async getSummary(category?: string): Promise<InspectionSummary> {
    const query = category ? `?category=${encodeURIComponent(category)}` : '';
    const response = await api.get(`/api/fleet-inspection-controls/summary${query}`);
    return response.data;
  },

  async getClients(): Promise<string[]> {
    const response = await api.get('/api/fleet-inspection-controls/clients');
    return response.data || [];
  },

  async getCategories(): Promise<string[]> {
    const response = await api.get('/api/fleet-inspection-controls/categories');
    return response.data || [];
  },

  async syncMileage(): Promise<{ success: boolean; updatedRecords: number }> {
    const response = await api.post('/api/fleet-inspection-controls/sync-mileage');
    return response.data;
  },

  async importBatch(items: Partial<FleetInspectionControl>[]): Promise<{ success: boolean; importedCount: number }> {
    const response = await api.post('/api/fleet-inspection-controls/import-batch', items);
    return response.data;
  }
};

export default fleetInspectionControlService;
