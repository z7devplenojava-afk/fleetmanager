import api from '@/lib/axios';

/**
 * Remove strings vazias e objetos que ficam vazios após a limpeza (ex.: `{ id: '' }`),
 * para o Jackson não falhar em UUID/LocalDate no POST/PUT de funcionários.
 */
function sanitizeEmployeeWritePayload(raw: Record<string, unknown>): Record<string, unknown> {
  const walk = (v: unknown): unknown => {
    if (v === '') return undefined;
    if (Array.isArray(v)) {
      return v.map(walk).filter((x) => x !== undefined);
    }
    if (v !== null && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      for (const [k, val] of Object.entries(o)) {
        const c = walk(val);
        if (c === undefined) continue;
        out[k] = c;
      }
      if (Object.keys(out).length === 0) return undefined;
      return out;
    }
    return v;
  };
  const out: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(raw)) {
    const c = walk(val);
    if (c === undefined) continue;
    out[k] = c;
  }
  return out;
}

export interface Employee {
  id: string;
  name: string;
  cpf?: string;
  document?: string;
  birthDate?: string;
  registrationNumber?: string;
  hireDate?: string;
  terminationDate?: string;
  status?: string;
  notes?: string;
  address?: string;
  phone?: string;
  email?: string;
  cnhNumber?: string;
  cnhCategory?: string;
  cnhExpirationDate?: string;
  positionDescription?: string;
  role?: string;
  userId?: string;
  userRoles?: string[];
  userPosition?: string;
  companyId?: string;
  position?: { id?: string; name?: string; description?: string; cbo?: string };
  unit?: { id?: string; name?: string };
  department?: { id?: string; name?: string };
  user?: { id?: string; roles?: string[] };
  dependents?: Array<{
    id?: string;
    name: string;
    relationship?: string;
    birthDate?: string;
    cpf?: string;
    rg?: string;
    phone?: string;
    email?: string;
  }>;
  ctps?: string;
  cbo?: string;
  pis?: string;
  salario?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface SimpleEmployee {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  document?: string;
}

export interface PdfImportResult {
  totalProcessed: number;
  createdCount: number;
  updatedCount: number;
  employees: Array<{
    employeeId?: string;
    employeeName: string;
    cpf?: string;
    companyName?: string;
    companyCnpj?: string;
    isNew: boolean;
  }>;
  errors: string[];
  message?: string;
  requiresCnpjConfirmation?: boolean;
  targetCompanyId?: string;
  targetCompanyName?: string;
  targetCompanyCnpj?: string;
  detectedCnpjs?: string[];
  pendingRecordsCount?: number;
}

export interface ExcelImportResult {
  success: boolean;
  created: number;
  updated: number;
  errors: string[];
  warnings: string[];
  message: string;
  requiresCnpjConfirmation?: boolean;
  targetCompanyId?: string;
  targetCompanyName?: string;
  targetCompanyCnpj?: string;
  detectedCnpjs?: string[];
  pendingRecordsCount?: number;
}

export interface EmployeeImportOptions {
  companyId?: string;
  targetCnpj?: string;
  confirmCnpjMismatch?: boolean;
}

// Cache de alta performance e deduplicação de requisições em voo (escopado por empresa/usuário)
let employeesCache: { data: Employee[]; timestamp: number; scopeKey: string } | null = null;
let employeesInFlight: { promise: Promise<Employee[]>; scopeKey: string } | null = null;
const EMPLOYEES_CACHE_TTL_MS = 60 * 1000; // 60 segundos de retenção em memória

function getEmployeesCacheScopeKey(): string {
  try {
    const selectedCompany = localStorage.getItem('selectedCompanyId') || localStorage.getItem('companyId') || '';
    const empresaRaw = localStorage.getItem('empresa') || '';
    const userRaw = localStorage.getItem('user') || '';
    let empresaId = '';
    let userCompanyId = '';
    let userId = '';
    if (empresaRaw) {
      const parsed = JSON.parse(empresaRaw);
      empresaId = parsed?.id ? String(parsed.id) : '';
    }
    if (userRaw) {
      const parsed = JSON.parse(userRaw);
      userCompanyId = parsed?.companyId ? String(parsed.companyId) : '';
      userId = parsed?.id ? String(parsed.id) : '';
    }
    return `${selectedCompany}|${empresaId}|${userCompanyId}|${userId}`;
  } catch {
    return 'default';
  }
}

export const employeeService = {
  /**
   * Buscar todos os funcionários (com cache e deduplicação de alta performance)
   */
  async getAllEmployees(searchTerm?: string, forceRefresh = false): Promise<Employee[]> {
    try {
      const hasSearch = Boolean(searchTerm && searchTerm.trim());
      if (hasSearch) {
        const response = await api.get('/api/employees', { params: { searchTerm: searchTerm!.trim() } });
        return response.data || [];
      }

      const scopeKey = getEmployeesCacheScopeKey();

      // Reutiliza requisição idêntica já em andamento para o mesmo tenant/usuário
      if (employeesInFlight && employeesInFlight.scopeKey === scopeKey) {
        return employeesInFlight.promise;
      }

      // Retorna do cache em memória se ainda for válido, do mesmo escopo e não vazio
      if (
        !forceRefresh &&
        employeesCache &&
        employeesCache.scopeKey === scopeKey &&
        employeesCache.data.length > 0 &&
        Date.now() - employeesCache.timestamp < EMPLOYEES_CACHE_TTL_MS
      ) {
        return employeesCache.data;
      }

      const promise = (async () => {
        try {
          const response = await api.get('/api/employees');
          const list: Employee[] = Array.isArray(response.data) ? response.data : (response.data?.content || []);
          if (list.length > 0) {
            employeesCache = { data: list, timestamp: Date.now(), scopeKey };
          }
          return list;
        } finally {
          if (employeesInFlight?.promise === promise) {
            employeesInFlight = null;
          }
        }
      })();

      employeesInFlight = { promise, scopeKey };
      return promise;
    } catch (error) {
      console.warn('Erro ao buscar funcionários:', (error as any)?.message || error);
      const scopeKey = getEmployeesCacheScopeKey();
      if (employeesCache?.scopeKey === scopeKey && employeesCache.data.length > 0) {
        return employeesCache.data;
      }
      return [];
    }
  },

  /**
   * Buscar funcionários com filtros
   */
  async getEmployees(filters?: {
    registrationNumber?: string;
    positionId?: string;
    positionDescription?: string;
    unitId?: string;
    status?: string;
  }): Promise<Employee[]> {
    try {
      console.log('[EmployeeService] getEmployees chamado com filtros:', filters);
      const params: any = {};
      if (filters?.registrationNumber) params.registrationNumber = filters.registrationNumber;
      if (filters?.positionId) params.positionId = filters.positionId;
      if (filters?.positionDescription) params.positionDescription = filters.positionDescription;
      if (filters?.unitId) params.unitId = filters.unitId;
      if (filters?.status) params.status = filters.status;

      console.log('[EmployeeService] Parâmetros da requisição:', params);
      const response = await api.get('/api/employees', { params });
      console.log('[EmployeeService] Resposta recebida:', response.data?.length || 0, 'funcionários');
      return response.data || [];
    } catch (error) {
      console.error('[EmployeeService] Erro ao buscar funcionários com filtros:', error);
      return [];
    }
  },

  /**
   * Buscar funcionários simplificados para seleção
   */
  async getSimpleEmployees(): Promise<SimpleEmployee[]> {
    try {
      const response = await api.get('/api/employees/basic');
      const data = response.data;
      
      if (data && data.employees) {
        return data.employees.map((emp: any) => ({
          id: emp.id,
          name: emp.name,
          email: emp.email,
          phone: emp.phone,
          document: emp.document
        }));
      }
      
      return [];
    } catch (error) {
      console.error('Erro ao buscar funcionários simplificados:', error);
      return [];
    }
  },

  /**
   * Buscar funcionário por ID
   */
  async getEmployeeById(id: string): Promise<Employee | null> {
    if (!id || id.startsWith('00000000-0000-0000-0000')) {
      return null;
    }
    try {
      const response = await api.get(`/api/employees/${id}`);
      return response.data;
    } catch (error) {
      return null;
    }
  },

  /**
   * Buscar funcionários por nome
   */
  async searchEmployeesByName(name: string): Promise<Employee[]> {
    try {
      const response = await api.get(`/api/employees/search/name?name=${encodeURIComponent(name)}`);
      return response.data;
    } catch (error) {
      console.error('Erro ao buscar funcionários por nome:', error);
      return [];
    }
  },

  /**
   * Buscar funcionários por termo (nome ou documento)
   */
  async searchEmployees(query: string): Promise<Employee[]> {
    try {
      const response = await api.get(`/api/employees/search?q=${encodeURIComponent(query)}`);
      return response.data;
    } catch (error) {
      console.error('Erro ao buscar funcionários:', error);
      return [];
    }
  },

  /**
   * Buscar funcionários por status
   */
  async getEmployeesByStatus(status: string): Promise<Employee[]> {
    try {
      console.log(`[EmployeeService] Buscando funcionários com status: ${status}`);
      const response = await api.get(`/api/employees/status/${status.toUpperCase()}`);
      console.log(`[EmployeeService] Resposta recebida:`, response.data);
      
      if (!response.data) {
        console.warn('[EmployeeService] Resposta vazia do backend');
        return [];
      }
      
      // Garantir que seja um array
      const employees = Array.isArray(response.data) ? response.data : [];
      console.log(`[EmployeeService] ${employees.length} funcionários encontrados`);
      
      return employees;
    } catch (error: any) {
      console.error('[EmployeeService] Erro ao buscar funcionários por status:', error);
      console.error('[EmployeeService] Status do erro:', error.response?.status);
      console.error('[EmployeeService] Mensagem do erro:', error.response?.data);
      return [];
    }
  },

  /**
   * Buscar funcionário por CPF exato (normalizado)
   */
  async searchEmployeeByCpf(cpf: string): Promise<Employee | null> {
    try {
      // Normalizar CPF (remover caracteres não numéricos)
      const normalizedCpf = cpf.replace(/\D/g, '');
      if (!normalizedCpf || normalizedCpf.length < 11) {
        return null;
      }

      // Endpoint disponível no backend: /api/employees/search?q=
      const response = await api.get(`/api/employees/search?q=${encodeURIComponent(normalizedCpf)}`);
      const employees = Array.isArray(response.data) ? response.data : [];
      const exact = employees.find((emp: any) => {
        const empCpf = (emp.document || emp.cpf || '').replace(/\D/g, '');
        return empCpf === normalizedCpf;
      });
      return exact || employees[0] || null;
    } catch (error: any) {
      if (error.response?.status === 404) {
        // Funcionário não encontrado - não é erro
        return null;
      }
      console.error('Erro ao buscar funcionário por CPF:', error);
      return null;
    }
  },

  /**
   * Buscar funcionários simplificados por termo
   */
  async searchSimpleEmployees(query: string): Promise<SimpleEmployee[]> {
    try {
      const response = await api.get(`/api/employees/search/simple?q=${encodeURIComponent(query)}`);
      return response.data;
    } catch (error) {
      console.error('Erro ao buscar funcionários simplificados:', error);
      return [];
    }
  },

  /**
   * Criar novo funcionário
   */
  async createEmployee(employeeData: any): Promise<Employee> {
    try {
      // Converter bankData para bankInfo se existir
      const payload = { ...employeeData } as Record<string, unknown>;
      if (payload.bankData) {
        payload.bankInfo = {
          bank: payload.bankData.bank || '',
          agency: payload.bankData.agency || '',
          account: payload.bankData.account || '',
          accountType: payload.bankData.type || 'CORRENTE'
        };
        delete payload.bankData;
      }

      const cleaned = sanitizeEmployeeWritePayload(payload);
      const response = await api.post('/api/employees', cleaned);
      return response.data;
    } catch (error: any) {
      console.error('Erro ao criar funcionário:', error);
      throw new Error(error.response?.data?.message || 'Erro ao criar funcionário');
    }
  },

  /**
   * Atualizar funcionário existente
   */
  async updateEmployee(id: string, employeeData: any): Promise<Employee> {
    try {
      // Converter bankData para bankInfo se existir
      const payload = { ...employeeData } as Record<string, unknown>;
      if (payload.bankData) {
        payload.bankInfo = {
          bank: payload.bankData.bank || '',
          agency: payload.bankData.agency || '',
          account: payload.bankData.account || '',
          accountType: payload.bankData.type || 'CORRENTE'
        };
        delete payload.bankData;
      }

      const cleaned = sanitizeEmployeeWritePayload(payload);
      const response = await api.put(`/api/employees/${id}`, cleaned);
      return response.data;
    } catch (error: any) {
      console.error('Erro ao atualizar funcionário:', error);
      throw new Error(error.response?.data?.message || 'Erro ao atualizar funcionário');
    }
  },

  /**
   * Atualizar status do funcionário
   */
  async updateEmployeeStatus(id: string, status: string): Promise<Employee> {
    try {
      const response = await api.put(`/api/employees/${id}/status`, null, {
        params: { status }
      });
      return response.data;
    } catch (error: any) {
      console.error('Erro ao atualizar status do funcionário:', error);
      throw new Error(error.response?.data?.message || 'Erro ao atualizar status do funcionário');
    }
  },

  /**
   * Excluir funcionário
   */
  async deleteEmployee(id: string): Promise<void> {
    try {
      await api.delete(`/api/employees/${id}`);
    } catch (error: any) {
      console.error('Erro ao excluir funcionário:', error);
      throw new Error(error.response?.data?.message || 'Erro ao excluir funcionário');
    }
  },

  /**
   * Excluir múltiplos funcionários em lote
   */
  async bulkDeleteEmployees(ids: string[]): Promise<{ requested: number; deleted: number; failed: string[] }> {
    try {
      const response = await api.post('/api/employees/bulk-delete', ids);
      return response.data || { requested: ids.length, deleted: ids.length, failed: [] };
    } catch (error: any) {
      console.warn('Endpoint /bulk-delete falhou, tentando exclusão sequencial resiliente:', error);
      // Fallback resiliente: excluir um a um caso o endpoint em lote falhe
      let deleted = 0;
      const failed: string[] = [];
      for (const id of ids) {
        try {
          await api.delete(`/api/employees/${id}`);
          deleted++;
        } catch (e: any) {
          failed.push(id);
        }
      }
      return { requested: ids.length, deleted, failed };
    }
  },

  /**
   * Gerar PDF da ficha de registro do funcionário
   */
  async generateEmployeeRecordPdf(id: string): Promise<Blob> {
    try {
      const response = await api.get(`/api/employees/${id}/generate-record-pdf`, {
        responseType: 'blob'
      });
      return response.data;
    } catch (error: any) {
      console.error('Erro ao gerar PDF da ficha de registro:', error);
      throw new Error(error.response?.data?.message || 'Erro ao gerar PDF da ficha de registro');
    }
  },

  /**
   * Gerar Excel da ficha de registro do funcionário
   */
  async generateEmployeeRecordExcel(id: string): Promise<Blob> {
    try {
      const response = await api.get(`/api/employees/${id}/generate-record-excel`, {
        responseType: 'blob'
      });
      return response.data;
    } catch (error: any) {
      console.error('Erro ao gerar Excel da ficha de registro:', error);
      throw new Error(error.response?.data?.message || 'Erro ao gerar Excel da ficha de registro');
    }
  },

  /**
   * Importar funcionários de planilha Excel
   */
  async importEmployeesFromExcel(
    file: File,
    companyIdOrOptions?: string | EmployeeImportOptions
  ): Promise<ExcelImportResult> {
    try {
      const opts: EmployeeImportOptions =
        typeof companyIdOrOptions === 'string'
          ? { companyId: companyIdOrOptions }
          : companyIdOrOptions || {};

      const formData = new FormData();
      formData.append('file', file);
      if (opts.companyId) {
        formData.append('companyId', opts.companyId);
      }
      if (opts.targetCnpj) {
        formData.append('targetCnpj', opts.targetCnpj);
      }
      if (opts.confirmCnpjMismatch) {
        formData.append('confirmCnpjMismatch', 'true');
      }

      const params = new URLSearchParams();
      if (opts.companyId) params.set('companyId', opts.companyId);
      if (opts.targetCnpj) params.set('targetCnpj', opts.targetCnpj);
      if (opts.confirmCnpjMismatch) params.set('confirmCnpjMismatch', 'true');

      const qs = params.toString();
      const url = qs ? `/api/employees/import/excel?${qs}` : '/api/employees/import/excel';

      const response = await api.post(url, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          ...(opts.companyId ? { 'X-Company-Id': opts.companyId } : {}),
        },
        timeout: 300000, // 5 minutos
      });

      if (!response.data?.requiresCnpjConfirmation) {
        employeesCache = null;
      }

      return response.data;
    } catch (error: any) {
      console.error('Erro ao importar funcionários:', error);
      throw new Error(error.response?.data?.message || error.response?.data?.error || 'Erro ao importar funcionários');
    }
  },

  /**
   * Importar funcionários de PDF Ficha de Registro de Empregado (suporta múltiplos funcionários)
   */
  async importEmployeePdf(
    file: File,
    options?: EmployeeImportOptions
  ): Promise<PdfImportResult> {
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (options?.companyId) {
        formData.append('companyId', options.companyId);
      }
      if (options?.targetCnpj) {
        formData.append('targetCnpj', options.targetCnpj);
      }
      if (options?.confirmCnpjMismatch) {
        formData.append('confirmCnpjMismatch', 'true');
      }

      const params = new URLSearchParams();
      if (options?.companyId) params.set('companyId', options.companyId);
      if (options?.targetCnpj) params.set('targetCnpj', options.targetCnpj);
      if (options?.confirmCnpjMismatch) params.set('confirmCnpjMismatch', 'true');

      const qs = params.toString();
      const url = qs ? `/api/employees/import-pdf?${qs}` : '/api/employees/import-pdf';

      const response = await api.post(url, formData, {
        headers: options?.companyId ? { 'X-Company-Id': options.companyId } : undefined,
        timeout: 180000,
      });

      if (!response.data?.requiresCnpjConfirmation) {
        employeesCache = null;
      }

      return response.data;
    } catch (error: any) {
      console.error('Erro ao importar PDF da ficha de registro:', error);
      throw new Error(error.response?.data?.error || error.response?.data?.message || 'Erro ao importar PDF da ficha de registro');
    }
  }
};

export default employeeService;