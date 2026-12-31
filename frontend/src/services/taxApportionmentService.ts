import api from '@/lib/axios';

export interface RtcHealthStatus {
  regularOnline: boolean;
  regularUrl: string;
  simplesOnline: boolean;
  simplesUrl: string;
  checkedAt: string;
}

export interface CompanyFiscalProfile {
  id?: string;
  companyId?: string;
  taxRegime: string;
  municipalityIbge: string;
  municipalityName: string;
  stateUf: string;
  municipalRegistration?: string;
  stateRegistration?: string;
  cnaePrincipal?: string;
  defaultNbsCode?: string;
  defaultServiceCode?: string;
  defaultIssRate: number;
  defaultIcmsRate: number;
  defaultPisRate: number;
  defaultCofinsRate: number;
  defaultIbsUfRate: number;
  defaultIbsMunRate: number;
  defaultCbsRate: number;
  defaultIbscbsCst: string;
  defaultCClassTrib: string;
  nfseProvider: string;
  fiscalEnvironment: string;
}

export interface RtcSimulationInput {
  taxRegime?: string;
  documentType: string;
  municipalityIbge?: string;
  stateUf?: string;
  nbsOrNcm?: string;
  cst?: string;
  cClassTrib?: string;
  baseValue: number;
  issRate?: number;
  icmsRate?: number;
  pisRate?: number;
  cofinsRate?: number;
  ibsUfRate?: number;
  ibsMunRate?: number;
  cbsRate?: number;
}

export interface RtcSimulationResult {
  engine: string;
  usedOfficialRfbApi: boolean;
  baseValue: number;
  issAmount: number;
  icmsAmount: number;
  pisAmount: number;
  cofinsAmount: number;
  ibsUfAmount: number;
  ibsMunAmount: number;
  ibsTotalAmount: number;
  cbsAmount: number;
  totalLegacyTaxes: number;
  totalRtcTaxes: number;
  totalCombinedTaxes: number;
  rawRfbResponse?: string | null;
  note: string;
}

export interface TaxEntry {
  id?: string;
  competence: string;
  entryType: string;
  taxType: string;
  sourceDocumentType?: string;
  sourceDocumentNumber?: string;
  municipalityIbge?: string;
  municipalityName?: string;
  stateUf?: string;
  cClassTrib?: string;
  cst?: string;
  nbsOrNcm?: string;
  calculationBase: number;
  rate: number;
  taxAmount: number;
  status: string;
  dueDate?: string;
  paidAt?: string;
  calculationEngine?: string;
  calculationMemory?: string;
  notes?: string;
  createdBy?: string;
  createdAt?: string;
}

export interface TaxMonthlySummary {
  competence: string;
  totalEntries: number;
  totalDebits: number;
  totalCredits: number;
  totalRetentions: number;
  netPayable: number;
  totalLegacyTaxes: number;
  totalRtcTaxes: number;
  totalPaid: number;
  totalPending: number;
  byTaxType: Record<string, { debits: number; credits: number; retentions: number; net: number }>;
}

const taxApportionmentService = {
  async getRtcHealth(): Promise<RtcHealthStatus> {
    const { data } = await api.get('/fiscal/taxes/rtc/health');
    return data;
  },

  async getProfile(): Promise<CompanyFiscalProfile> {
    const { data } = await api.get('/fiscal/taxes/profile');
    return data;
  },

  async saveProfile(profile: Partial<CompanyFiscalProfile>): Promise<CompanyFiscalProfile> {
    const { data } = await api.put('/fiscal/taxes/profile', profile);
    return data;
  },

  async simulate(input: RtcSimulationInput): Promise<RtcSimulationResult> {
    const { data } = await api.post('/fiscal/taxes/simulate', input);
    return data;
  },

  async launchSimulation(payload: {
    competence: string;
    sourceDocumentNumber?: string;
    dueDate?: string;
    simulation: RtcSimulationInput;
  }): Promise<TaxEntry[]> {
    const { data } = await api.post('/fiscal/taxes/launch-simulation', payload);
    return data;
  },

  async autoApportion(competence: string): Promise<{ competence: string; processedDocuments: number; createdEntries: number }> {
    const { data } = await api.post('/fiscal/taxes/auto-apportion', null, { params: { competence } });
    return data;
  },

  async getSummary(competence: string): Promise<TaxMonthlySummary> {
    const { data } = await api.get('/fiscal/taxes/summary', { params: { competence } });
    return data;
  },

  async listEntries(competence: string): Promise<TaxEntry[]> {
    const { data } = await api.get('/fiscal/taxes/entries', { params: { competence } });
    return data;
  },

  async createManualEntry(entry: Partial<TaxEntry>): Promise<TaxEntry> {
    const { data } = await api.post('/fiscal/taxes/entries', entry);
    return data;
  },

  async updateStatus(id: string, status: string): Promise<TaxEntry> {
    const { data } = await api.patch(`/fiscal/taxes/entries/${id}/status`, { status });
    return data;
  },

  async deleteEntry(id: string): Promise<void> {
    await api.delete(`/fiscal/taxes/entries/${id}`);
  },
};

export default taxApportionmentService;
