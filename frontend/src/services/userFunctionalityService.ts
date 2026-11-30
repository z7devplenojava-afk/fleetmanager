import api from '@/lib/axios';

export interface UserFunctionality {
  id: string;
  name: string;
  description?: string;
  icon?: string;
  route?: string;
  category?: string;
  /** Perfil (role) ao qual a funcionalidade pertence. */
  role?: string;
  order: number;
  enabled: boolean;
}

export const userFunctionalityService = {
  async list(userId: string): Promise<UserFunctionality[]> {
    const response = await api.get(`/users/${userId}/functionalities`);
    return Array.isArray(response.data) ? response.data : [];
  },

  async update(userId: string, enabled: Record<string, boolean>): Promise<UserFunctionality[]> {
    const response = await api.put(`/users/${userId}/functionalities`, { enabled });
    return Array.isArray(response.data) ? response.data : [];
  },
};
