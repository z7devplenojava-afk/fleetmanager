import api from './api';

export interface FuelTank {
    id: string;
    name: string;
    capacity: number;
    currentLevel: number;
    fuelType: string;
    garageId?: string;
    garageName?: string;
}

export interface FuelPump {
    id: string;
    name: string;
    fuelTankId: string;
    fuelTankName: string;
    lastMeterReading: number;
    garageId?: string;
    garageName?: string;
}

export interface FuelDelivery {
    id: string;
    deliveryDate: string;
    invoiceNumber: string;
    supplier: string;
    liters: number;
    pricePerLiter: number;
    totalPrice: number;
    fuelTankId: string;
    fuelTankName: string;
}

export interface FuelPumpReading {
    id: string;
    readingDate: string;
    initialValue: number;
    finalValue: number;
    totalLiters: number;
    fuelPumpId: string;
    fuelPumpName: string;
}

export interface FuelTankAlert {
    id: string;
    fuelTankId: string;
    fuelTankName: string;
    garageName: string;
    thresholdLiters: number;
    currentLevelLiters: number;
    triggeredAt: string;
    resolvedAt?: string;
    resolved: boolean;
}

export interface FuelNfeItem {
    itemNumber?: number;
    productCode?: string;
    productDescription?: string;
    ncm?: string;
    cfop?: string;
    unit?: string;
    quantity?: number;
    unitPrice?: number;
    totalPrice?: number;
}

export interface FuelNfeTankAllocation {
    fuelTankId: string;
    liters: number;
    unitPrice?: number;
    totalPrice?: number;
}

export interface FuelNfeImportRequest {
    supplierName?: string;
    supplierCnpj?: string;
    supplierAddress?: string;
    invoiceNumber?: string;
    series?: string;
    accessKey?: string;
    issueDate?: string;
    entryDate?: string;
    totalInvoiceAmount?: number;
    items?: FuelNfeItem[];
    bankSlipLine?: string;
    dueDate?: string;
    notes?: string;
    allocations: FuelNfeTankAllocation[];
}

const fuelPumpService = {
    // Tanks
    getTanks: async (): Promise<FuelTank[]> => {
        const response = await api.get('/fuel-infra/tanks');
        return response.data;
    },
    createTank: async (tank: Omit<FuelTank, 'id'>): Promise<FuelTank> => {
        const response = await api.post('/fuel-infra/tanks', tank);
        return response.data;
    },
    updateTank: async (id: string, tank: Partial<FuelTank>): Promise<FuelTank> => {
        const response = await api.put(`/fuel-infra/tanks/${id}`, tank);
        return response.data;
    },
    deleteTank: async (id: string): Promise<void> => {
        await api.delete(`/fuel-infra/tanks/${id}`);
    },
    moveTank: async (id: string, payload: { targetGarageId: string; moveLinkedPumps?: boolean }): Promise<FuelTank> => {
        const response = await api.post(`/fuel-infra/tanks/${id}/move`, payload);
        return response.data;
    },
    getTankAlerts: async (id: string): Promise<FuelTankAlert[]> => {
        const response = await api.get(`/fuel-infra/tanks/${id}/alerts`);
        return response.data;
    },

    // Pumps
    getPumps: async (): Promise<FuelPump[]> => {
        const response = await api.get('/fuel-infra/pumps');
        return response.data;
    },
    createPump: async (pump: Omit<FuelPump, 'id' | 'fuelTankName'>): Promise<FuelPump> => {
        const response = await api.post('/fuel-infra/pumps', pump);
        return response.data;
    },
    updatePump: async (id: string, pump: Partial<FuelPump>): Promise<FuelPump> => {
        const response = await api.put(`/fuel-infra/pumps/${id}`, pump);
        return response.data;
    },
    deletePump: async (id: string): Promise<void> => {
        await api.delete(`/fuel-infra/pumps/${id}`);
    },
    movePump: async (id: string, payload: { targetGarageId: string; targetFuelTankId?: string }): Promise<FuelPump> => {
        const response = await api.post(`/fuel-infra/pumps/${id}/move`, payload);
        return response.data;
    },

    // Deliveries
    getDeliveries: async (): Promise<FuelDelivery[]> => {
        const response = await api.get('/fuel-infra/deliveries');
        return response.data;
    },
    recordDelivery: async (delivery: Omit<FuelDelivery, 'id' | 'fuelTankName'>): Promise<FuelDelivery> => {
        const response = await api.post('/fuel-infra/deliveries', delivery);
        return response.data;
    },
    importFuelNfe: async (payload: FuelNfeImportRequest): Promise<any> => {
        const response = await api.post('/fuel-infra/import-fuel-nfe', payload);
        return response.data;
    },

    // Readings
    getReadings: async (): Promise<FuelPumpReading[]> => {
        const response = await api.get('/fuel-infra/readings');
        return response.data;
    },
    recordReading: async (reading: Omit<FuelPumpReading, 'id' | 'fuelPumpName'>): Promise<FuelPumpReading> => {
        const response = await api.post('/fuel-infra/readings', reading);
        return response.data;
    },
};

export default fuelPumpService;
