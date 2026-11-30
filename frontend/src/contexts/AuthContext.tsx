import React, { createContext, useContext, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '@/components/ui/use-toast';
import { useQueryClient } from '@tanstack/react-query';
import api from '@/lib/axios';
import { User, AuthContextType, UserGroupData, UserRole, EmpresaInfo } from '@/types/user';
import { generatePermissions, generatePermissionsFromGroups, combinePermissions } from '@/utils/permissions';
import { getDashboardRouteForRole, isDriverUser } from '@/utils/roleRouting';
import { groupService } from '@/services/groupService';
import { companyService } from '@/services/companyService';
import { getApiUrl } from '@/config/environment';
import { getStoredCompanyBranding } from '@/utils/logoUtils';

const AuthContext = (globalThis as any).__AUTH_CONTEXT__ ||
  ((globalThis as any).__AUTH_CONTEXT__ = createContext<AuthContextType | undefined>(undefined));

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

interface AuthProviderProps {
  children: React.ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [pendingProfiles, setPendingProfiles] = useState<string[]>([]);
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [empresa, setEmpresa] = useState<EmpresaInfo | null>(null);
  const [profile, setProfile] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Troca de usuário/empresa precisa descartar todo o cache do React Query,
  // senão a lista da empresa anterior (ex.: OS da VSS) aparece para a empresa nova.
  const clearTenantCache = () => {
    queryClient.clear();
    sessionStorage.removeItem('admin_target_company_id');
  };

  // Determina a "função efetiva" do usuário com base em roles e grupos
  const determineEffectiveRole = (currentRole: UserRole | undefined, groups: UserGroupData[] | undefined): UserRole => {
    // Se já for um papel forte (não colaborador), mantém
    if (currentRole && currentRole !== 'COLABORADOR') {
      return currentRole;
    }

    if (!groups || groups.length === 0) {
      return currentRole || 'COLABORADOR';
    }

    const groupNames = groups.map((g) => g.groupName);

    // Prioridades por grupo
    if (groupNames.includes('GRUPO_DPE')) {
      return 'DEPARTAMENTO_PESSOAL';
    }
    if (groupNames.includes('GRUPO_RH')) {
      return 'RH';
    }
    if (groupNames.includes('GRUPO_GESTOR')) {
      return 'GESTOR';
    }

    // Se cair aqui, mantém como colaborador
    return currentRole || 'COLABORADOR';
  };

  // Limpar localStorage corrompido se houver
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token === 'fake-token') {
      console.log('🔍 Limpando token fake do localStorage');
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      localStorage.removeItem('refreshToken');
    }
  }, []);

  useEffect(() => {
    const loadUser = async () => {
      try {
        // Se o usuário recarregou a página durante a escolha de perfil,
        // volta obrigatoriamente para a tela de seleção — não carrega a sessão.
        const pendingRaw = sessionStorage.getItem('pending_profile_selection');
        if (pendingRaw) {
          const pending = JSON.parse(pendingRaw);
          if (Array.isArray(pending?.profiles) && pending.profiles.length > 1) {
            setPendingProfiles(pending.profiles);
            setPendingToken(pending.token || null);
            setIsLoading(false);
            return;
          }
          sessionStorage.removeItem('pending_profile_selection');
        }

        const token = localStorage.getItem('token');
        const savedUser = localStorage.getItem('user');

        console.log('🔍 AuthContext: Carregando usuário...');
        console.log('🔍 Token encontrado:', !!token);
        console.log('🔍 Usuário salvo:', !!savedUser);

        if (token && savedUser) {
          const userData = JSON.parse(savedUser);
          const savedEmpresa = localStorage.getItem('empresa');
          const empresaData = savedEmpresa ? JSON.parse(savedEmpresa) : null;
          const storedBranding = getStoredCompanyBranding(userData.companyId || empresaData?.id);
          if (empresaData) {
            if (empresaData.logoUrl && empresaData.logoUrl.includes('e9654118-53a8-4dd8-b57c-bc50997f081b')) {
              empresaData.logoUrl = null;
            }
            if (storedBranding.logoUrl && !empresaData.logoUrl) {
              empresaData.logoUrl = storedBranding.logoUrl;
            }
            if (storedBranding.iconUrl && !empresaData.iconUrl) {
              empresaData.iconUrl = storedBranding.iconUrl;
            }
            try {
              localStorage.setItem('empresa', JSON.stringify(empresaData));
            } catch (_) { }
            console.log('🔍 AuthContext: Empresa carregada do localStorage:', empresaData);
            setEmpresa(empresaData);
          }

          if (userData?.company?.logoUrl && userData.company.logoUrl.includes('e9654118-53a8-4dd8-b57c-bc50997f081b')) {
            userData.company.logoUrl = null;
          }

          if (userData.companyId) {
            companyService.getCompanyById(userData.companyId)
              .then((comp) => {
                if (comp) {
                  const latestBranding = getStoredCompanyBranding(comp.id || userData.companyId);
                  const cleanLogoUrl = (comp.logoUrl && comp.logoUrl.includes('e9654118-53a8-4dd8-b57c-bc50997f081b')) ? null : comp.logoUrl;
                  const fetchedEmpresa: EmpresaInfo = {
                    id: comp.id || userData.companyId,
                    nome: comp.name || comp.nome || '',
                    sigla: comp.sigla || empresaData?.sigla,
                    logoUrl: cleanLogoUrl || latestBranding.logoUrl || empresaData?.logoUrl,
                    iconUrl: comp.iconUrl || latestBranding.iconUrl || empresaData?.iconUrl,
                    temaCor: comp.temaCor,
                    branchName: comp.branchName,
                    unitName: comp.unitName,
                    enabledFeatures: comp.enabledFeatures || []
                  };
                  setEmpresa(fetchedEmpresa);
                  localStorage.setItem('empresa', JSON.stringify(fetchedEmpresa));
                  console.log('✅ AuthContext: Empresa atualizada do backend:', fetchedEmpresa);
                }
              })
              .catch((err) => {
                console.warn('⚠️ AuthContext: Não foi possível obter dados da empresa do backend:', err);
              });
          } else if (!empresaData) {
            // Se não houver empresa no localStorage nem companyId
            if (userData.role === 'SUPER_ADMIN' || userData.role === 'FLEX_ADMIN') {
              console.log('ℹ️ AuthContext: Usuário administrativo carregado sem empresa (comportamento esperado).');
            } else {
              console.warn('⚠️ AuthContext: Nenhuma empresa encontrada no localStorage para o usuário.');
            }
          }
          console.log('🔍 Usuário carregado:', userData.name, userData.role);

          // Gerar permissões a partir do role principal
          const rolePermissions = generatePermissions(userData.role);
          const userWithPermissions = {
            ...userData,
            permissions: rolePermissions,
            firstAccessCompleted: userData.firstAccessCompleted ?? false
          };

          console.log('🔍 AuthContext - Usuário carregado:', {
            name: userData.name,
            role: userData.role,
            permissions: rolePermissions,
            firstAccessCompleted: userWithPermissions.firstAccessCompleted,
            isSuperAdmin: userData.role === 'SUPER_ADMIN',
            allPermissions: rolePermissions.ALL_PERMISSIONS
          });

          setUser(userWithPermissions);
          console.log('🔍 Usuário definido no estado');
          localStorage.setItem('user', JSON.stringify(userWithPermissions));

          setRefreshToken(token);

          // Atualizar dados do perfil em segundo plano com o banco de dados
          void refreshUser();

          const roleKey = (userWithPermissions.role ?? '').toUpperCase();
          if (!['COLABORADOR', 'ROLE_COLABORADOR'].includes(roleKey) && userWithPermissions.id) {
            void loadUserGroups(userWithPermissions.id);
          }

          // Verificar se precisa redirecionar para primeiro acesso / LGPD
          const currentPath = window.location.pathname;
          const protectedPaths = ['/first-access/change-password', '/first-access/activate-2fa', '/lgpd-consent'];
          if (!protectedPaths.includes(currentPath)) {
            const isSuperAdminRole = (userWithPermissions.role ?? '').toUpperCase().includes('SUPER_ADMIN');
            if (!isSuperAdminRole && userWithPermissions.requiresLgpdConsent) {
              console.log('🔒 Usuário precisa aceitar termos LGPD, redirecionando...');
              setTimeout(() => {
                navigate('/lgpd-consent', { replace: true });
              }, 100);
            } else if (!isSuperAdminRole && !userWithPermissions.firstAccessCompleted) {
              console.log('🔒 Usuário precisa completar primeiro acesso, redirecionando...');
              setTimeout(() => {
                navigate('/first-access/change-password', { replace: true });
              }, 100);
            }
          }
        } else {
          console.log('🔍 Nenhum token ou usuário encontrado');
        }
      } catch (error) {
        console.error('Erro ao carregar dados do usuário:', error);
        localStorage.removeItem('token');
        localStorage.removeItem('user');
      }
      setIsLoading(false);
    };

    loadUser();

    const handleBrandingUpdated = (evt: Event) => {
      const detail = (evt as CustomEvent)?.detail;
      setEmpresa((prev) => {
        const savedEmpresa = localStorage.getItem('empresa');
        const parsed = savedEmpresa ? JSON.parse(savedEmpresa) : null;
        const base: EmpresaInfo = prev || parsed || {
          id: detail?.companyId || '19b92948-1acd-401f-935a-9fb376961e33',
          nome: 'FluxBus Transportes',
        };
        return {
          ...base,
          ...(detail?.logoUrl !== undefined ? { logoUrl: detail.logoUrl || undefined } : {}),
          ...(detail?.iconUrl !== undefined ? { iconUrl: detail.iconUrl || undefined } : {}),
        };
      });
    };

    window.addEventListener('fluxbus:company-branding-updated', handleBrandingUpdated);
    return () => {
      window.removeEventListener('fluxbus:company-branding-updated', handleBrandingUpdated);
    };
  }, []);

  const loadUserGroups = async (userId: string) => {
    try {
      const groups = await groupService.getGroupsByUserId(userId);
      const savedUser = localStorage.getItem('user');
      if (savedUser) {
        const userData = JSON.parse(savedUser);
        const updatedUser = { ...userData, groups };

        // Gerar permissões combinadas
        const rolePermissions = generatePermissions(userData.role);
        const groupPermissions = generatePermissionsFromGroups(groups);
        const combinedPermissions = combinePermissions(rolePermissions, groupPermissions);

        // Ajustar função exibida de acordo com os grupos — mas NUNCA rebaixa um SUPER_ADMIN
        // (determineEffectiveRole só promove COLABORADOR; manter o role atual se já for forte)
        const effectiveRole = updatedUser.role && updatedUser.role !== 'COLABORADOR'
          ? (updatedUser.role as UserRole)
          : determineEffectiveRole(updatedUser.role as UserRole, groups);
        const userWithPermissions = { ...updatedUser, role: effectiveRole, permissions: combinedPermissions };

        setUser(userWithPermissions);
        localStorage.setItem('user', JSON.stringify(userWithPermissions));
      }
    } catch (error: any) {
      const status = error?.response?.status;

      // Tratamento específico para erro 522 (servidor indisponível)
      if (status === 522 || (error as any)?.is522Error) {
        console.warn('⚠️ [AuthContext] Erro 522 ao carregar grupos - servidor temporariamente indisponível. Continuando sem grupos.');
        console.warn('⚠️ [AuthContext] O retry automático do axios já foi tentado. Continuando sem grupos para não bloquear o login.');
        return;
      }

      if (error?.isConnectionError) {
        console.warn('⚠️ [AuthContext] Backend não está disponível. Continuando sem grupos.');
        return;
      }

      if (status === 403) {
        console.info('[AuthContext] Grupo não carregado (403) - usuário sem permissão para /groups, continuando sem grupos.');
      } else if (status === 401) {
        console.info('[AuthContext] Grupo não carregado (401) - sessão inválida, sem impacto crítico.');
      } else {
        console.error('Erro ao carregar grupos do usuário:', error);
        console.warn('Não foi possível carregar grupos do usuário. Continuando sem grupos.');
      }
    }
  };

  const login = async (email: string, password: string, companyId?: string) => {
    try {
      setIsLoading(true);

      console.log('🔍 Tentando fazer login com:', email, 'Empresa:', companyId);
      console.log('🔍 Base URL:', getApiUrl());

      // Removido teste de comunicação para evitar erros desnecessários

      // Enviar username em vez de email para corresponder ao backend
      // Usar caminho completo com /api para garantir que o proxy funcione
      const requestBody: any = { username: email, password };
      if (companyId) {
        requestBody.companyId = companyId;
      }

      // baseURL já é /api (VITE_API_URL) — não repetir /api para evitar edge cases no proxy
      const response = await api.post('/auth/login', requestBody);

      console.log('✅ Resposta do login recebida:', response.status);
      console.log('📦 Dados da resposta:', {
        hasToken: !!response.data?.token,
        hasUser: !!response.data?.user,
        userRole: response.data?.user?.role,
        userRoles: response.data?.user?.roles,
        requiresPasswordChange: response.data?.requiresPasswordChange,
        firstAccessCompleted: response.data?.firstAccessCompleted,
        requires2FA: response.data?.requires2FA,
        requiresLgpdConsent: response.data?.requiresLgpdConsent
      });

      // Obter os roles do backend (array ou string)
      let userRoles: string[] = [];
      if (response.data.user) {
        if (Array.isArray(response.data.user.roles)) {
          userRoles = response.data.user.roles;
        } else if (typeof response.data.user.role === 'string') {
          userRoles = [response.data.user.role];
        }
      }
      // Perfis disponíveis para este CPF/matrícula (o backend envia a lista explícita).
      const availableProfiles: string[] =
        Array.isArray(response.data?.availableProfiles) && response.data.availableProfiles.length > 0
          ? response.data.availableProfiles
          : userRoles;
      const needsProfileSelection = availableProfiles.length > 1;

      // Definir o role principal por prioridade
      const rolePriority: UserRole[] = [
        'SUPER_ADMIN',
        'FLEX_ADMIN',
        'COMPANY_ADMIN',
        'ADMIN',
        'GESTOR',
        'GESTOR_COMERCIAL',
        'COMERCIAL',
        'VENDAS',
        'GESTOR_DE_COMPRAS',
        'COMPRAS',
        'ALMOXARIFE',
        'ALMOXARIFADO',
        'AUXILIAR_DE_ALMOXARIFADO',
        'AUXILIAR_ALMOXARIFADO',
        'GESTOR_DE_MANUTENCAO',
        'ENCARREGADO_DE_MANUTENCAO',
        'ANALISTA_DE_FROTA',
        'ANALISTA_FROTA',
        'MANUTENCAO',
        'MECANICO',
        'AUXILIAR_MECANICO',
        'GESTOR_OPERACIONAL',
        'GESTOR_TRAFEGO',
        'GESTOR_DE_TRAFEGO',
        'ENCARREGADO_DE_TRANSPORTES',
        'ENCARREGADO_TRANSPORTES',
        'ENCARREGADO_DE_TRAFEGO',
        'ENCARREGADO_TRAFEGO',
        'OPERACIONAL',
        'ASSISTENTE_OPERACIONAL',
        'MOTORISTA',
        'GESTOR_FINANCEIRO',
        'FINANCEIRO',
        'ASSISTENTE_FINANCEIRO',
        'RH',
        'ASSISTENCIA_RH',
        'AUXILIAR_DE_RH',
        'SST',
        'SEGURANCA_DO_TRABALHO',
        'DEPARTAMENTO_PESSOAL',
        'AUXILIAR_DE_DEPARTAMENTO_PESSOAL',
        'AUX_DEP',
        'SUPERVISOR',
        'TI_SUPORTE',
        'AUDITOR',
        'PORTARIA',
        'VIGILANTE',
        'AUXI_ADMINISTRATIVO',
        'AUXILIAR_ADMINISTRATIVO',
        'ASSISTENTE_LIMPEZA',
        'LAVADOR',
        'COLABORADOR',
        'EMPLOYEE',
        'CLIENTE',
        'CLIENT_USER',
        'PASSAGEIRO',
      ];
      let userRole: User['role'] = 'COLABORADOR';
      for (const role of rolePriority) {
        if (userRoles.includes(role)) {
          userRole = role as User['role'];
          break;
        }
      }

      // TEMPORARIAMENTE: Não carregar grupos durante o login para evitar loop
      console.log('🔍 Login: Pulando carregamento de grupos para evitar loop');
      const userGroups = [];

      // Gerar permissões combinadas de todas as roles atribuídas
      let combinedPermissions = generatePermissions(userRole);
      if (userRoles.length > 1) {
        for (const r of userRoles) {
          if (r !== userRole) {
            const extraPerms = generatePermissions(r as UserRole);
            combinedPermissions = combinePermissions(combinedPermissions, extraPerms);
          }
        }
      }

      // Log para debug do SUPER_ADMIN
      if (userRole === 'SUPER_ADMIN') {
        console.log('🔴 SUPER_ADMIN detectado!');
        console.log('Permissões combinadas:', combinedPermissions);
      }

      const isDriver = isDriverUser({
        role: userRole,
        roles: userRoles,
        position: response.data.user?.position,
        isDriver: response.data.user?.isDriver,
      });

      const isNonDriverProfile = ['SUPER_ADMIN', 'FLEX_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'GESTOR_OPERACIONAL', 'OPERACIONAL', 'TRAFFIC_MANAGER', 'RH', 'DEPARTAMENTO_PESSOAL', 'FINANCEIRO', 'COMERCIAL', 'MANUTENCAO', 'GESTOR_DE_MANUTENCAO', 'ENCARREGADO_DE_MANUTENCAO', 'MECANICO', 'AUXILIAR_MECANICO', 'ANALISTA_DE_FROTA', 'PORTARIA', 'COLABORADOR', 'VIGILANTE'].includes(userRole);
      const effectiveUserRole = (isDriver && !isNonDriverProfile) ? 'MOTORISTA' : userRole;

      const userData: User = {
        id: response.data.user?.id || '',
        name: response.data.user?.fullName || response.data.user?.name || 'Usuário Teste',
        email: response.data.user?.email || email,
        username: response.data.user?.username || email, // CPF usado no login
        role: effectiveUserRole,
        roles: isDriver && !userRoles.includes('MOTORISTA') ? [...userRoles, 'MOTORISTA'] : userRoles,
        groups: userGroups,
        permissions: combinedPermissions,
        avatar: response.data.user?.avatar,
        department: response.data.user?.department,
        position: response.data.user?.position,
        employeeCode: response.data.user?.employeeCode,
        employeeId: response.data.user?.employeeId || response.data.employeeId,
        firstAccessCompleted: response.data.user?.firstAccessCompleted ?? response.data.firstAccessCompleted ?? false,
        requiresLgpdConsent: response.data?.requiresLgpdConsent === true,
        enabledFunctionalities: response.data?.user?.enabledFunctionalities || {},
        isDriver: isDriver,
        passengerId: response.data.user?.passengerId,
        passengerCategory: response.data.user?.passengerCategory,
        isPcd: response.data.user?.isPcd,
        disabilityType: response.data.user?.disabilityType,
        disabilityDescription: response.data.user?.disabilityDescription,
      };

      // Validar que o ID foi fornecido
      if (!userData.id || userData.id.trim() === '') {
        console.error('❌ ID do usuário não encontrado na resposta do login!');
        throw new Error('ID do usuário não encontrado na resposta do login');
      }

      console.log('✅ ID do usuário obtido:', userData.id);

      // Descarta dados em cache da sessão anterior antes de trocar de tenant.
      clearTenantCache();

      // Mais de um perfil: NÃO carrega a sessão nem persiste token/usuário.
      // Guarda apenas um seleção pendente na sessão; recarregar volta aqui,
      // e só após escolher é que a sessão é efetivamente iniciada.
      if (needsProfileSelection) {
        sessionStorage.setItem('pending_profile_selection', JSON.stringify({
          token: response.data.token,
          refreshToken: response.data.refreshToken,
          user: userData,
          empresa: response.data.empresa,
          profiles: availableProfiles,
          username: email,
        }));
        setPendingToken(response.data.token || null);
        setPendingProfiles(availableProfiles);
        setIsLoading(false);
        console.log('⏸️ Login: múltiplos perfis detectados, aguardando escolha:', availableProfiles);
        return;
      }

      // Salvar token e dados do usuário
      if (response.data.token) {
        localStorage.setItem('token', response.data.token);
        console.log('✅ Token salvo no localStorage:', response.data.token.substring(0, 50) + '...');
      } else {
        console.error('❌ Token não encontrado na resposta do login!');
        throw new Error('Token não encontrado na resposta do login');
      }
      if (response.data.refreshToken) {
        localStorage.setItem('refreshToken', response.data.refreshToken);
      }
      // SEGURANÇA: não usar o access token como refresh token (o backend agora
      // valida typ=refresh no endpoint de renovação)
      localStorage.setItem('user', JSON.stringify(userData));
      if (response.data.empresa) {
        const emp = response.data.empresa;
        const latestBranding = getStoredCompanyBranding(emp.id);
        const empresaData: EmpresaInfo = {
          id: emp.id || '',
          nome: emp.nome || '',
          sigla: emp.sigla,
          logoUrl: emp.logoUrl || latestBranding.logoUrl || undefined,
          iconUrl: emp.iconUrl || latestBranding.iconUrl || undefined,
          temaCor: emp.temaCor,
          branchName: emp.branchName,
          unitName: emp.unitName,
          enabledFeatures: emp.enabledFeatures || []
        };
        setEmpresa(empresaData);
        localStorage.setItem('empresa', JSON.stringify(empresaData));
      } else {
        setEmpresa(null);
        localStorage.removeItem('empresa');
      }

      // Verificar requisitos de acesso ANTES de setar o estado
      const requiresPasswordChange = response.data?.requiresPasswordChange === true || response.data?.user?.requirePasswordChange === true;
      const firstAccessCompleted = response.data?.firstAccessCompleted === true || response.data?.user?.firstAccessCompleted === true;
      const requires2FA = response.data?.requires2FA === true;
      const requiresLgpdConsent = response.data?.requiresLgpdConsent === true;
      const isSuperAdmin = (userRole ?? '').toUpperCase().includes('SUPER_ADMIN');
      const isPendingCredentials = !isSuperAdmin && (requiresPasswordChange || !firstAccessCompleted);

      userData.firstAccessCompleted = firstAccessCompleted;
      userData.requirePasswordChange = requiresPasswordChange;
      userData.requiresPasswordChange = requiresPasswordChange;
      userData.pendingFirstAccess = isPendingCredentials;

      console.log('🔍 Verificando requisitos de acesso:', {
        requiresPasswordChange,
        firstAccessCompleted,
        requires2FA,
        requiresLgpdConsent
      });

      // Definir para onde navegar
      // ORDEM OBRIGATÓRIA: 1) LGPD → 2) Troca de senha → 3) 2FA → 4) Dashboard
      let destination = getDashboardRouteForRole(effectiveUserRole, userData);
      if (!isSuperAdmin && requiresLgpdConsent) {
        // 1º: Aceitar LGPD/Termos
        destination = '/lgpd-consent';
      } else if (!isSuperAdmin && (requiresPasswordChange || !firstAccessCompleted)) {
        // 2º: Trocar senha no primeiro acesso
        destination = '/first-access/change-password';
      } else if (!isSuperAdmin && requires2FA) {
        // 3º: Configurar 2FA
        destination = '/first-access/activate-2fa';
      }

      // ORDEM CRÍTICA: setar user e isLoading=false juntos, navegar depois
      // O React processa os dois setStates no mesmo batch, então quando
      // ProtectedRoute renderizar ele verá user != null e isLoading = false
      setUser(userData);
      setRefreshToken(response.data.token);
      setIsLoading(false);

      console.log('✅ Usuário setado no estado:', userData.name, userData.role, '→', destination);

      // Carregar grupos em background (não bloquear navegação)
      const roleKey = (userData.role ?? '').toUpperCase();
      if (!['COLABORADOR', 'ROLE_COLABORADOR'].includes(roleKey) && userData.id) {
        loadUserGroups(userData.id).catch(err => {
          console.warn('⚠️ Erro ao carregar grupos (não crítico):', err);
        });
      }

      // Navegar após um microtick para garantir que o React processou os setState
      await new Promise(resolve => setTimeout(resolve, 50));

      console.log('🚀 Navegando para:', destination);
      navigate(destination);
    } catch (error: any) {
      console.error('❌ Erro no login:', error);
      console.error('📋 Detalhes do erro:', {
        message: error?.message,
        response: error?.response?.data,
        status: error?.response?.status,
        statusText: error?.response?.statusText,
        config: {
          url: error?.config?.url,
          method: error?.config?.method,
          baseURL: error?.config?.baseURL
        }
      });

      // Propagar erros tratados especificamente pelo formulário de Login
      const respCode = error?.response?.data?.code;
      if (respCode === 'NO_COMPANY_LINKED' || respCode === 'FIRST_ACCESS_REQUIRED' || respCode === 'USER_NOT_REGISTERED' || respCode === 'USER_BLOCKED' || error?.response?.status === 404) {
        throw error;
      }

      // Mensagem de erro mais específica
      let errorMessage = 'Verifique suas credenciais e tente novamente.';

      if (error?.response?.status === 401) {
        errorMessage = error?.response?.data?.message || 'Usuário ou senha incorretos.';
      } else if (error?.response?.status === 403) {
        errorMessage = error?.response?.data?.message || 'Acesso negado. Verifique suas permissões.';
      } else if (error?.response?.status === 500) {
        errorMessage = 'Erro interno do servidor. Tente novamente mais tarde.';
      } else if (error?.response?.status === 522 || (error as any)?.is522Error) {
        errorMessage = 'O servidor está temporariamente indisponível. O servidor de origem não está respondendo. Por favor, tente novamente em alguns instantes. Se o problema persistir, entre em contato com o suporte.';
      } else if (error?.isConnectionError) {
        errorMessage = 'Não foi possível conectar ao servidor. Verifique sua conexão.';
      } else if (!error?.response) {
        errorMessage = 'Erro de conexão. Verifique se o servidor está rodando.';
      }

      toast({
        title: 'Erro ao fazer login',
        description: errorMessage,
        variant: 'destructive',
      });
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    clearTenantCache();
    localStorage.removeItem('token');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
    localStorage.removeItem('empresa');
    setUser(null);
    setEmpresa(null);
    setProfile(null);
    setRefreshToken(null);
    // Navegar apenas durante logout
    navigate('/login');
  };

  const signOut = logout; // Alias para compatibilidade

  const refreshUser = async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token) return;

      // Buscar dados atualizados do usuário
      const response = await api.get('/users/profile');
      if (response.data) {
        const savedUser = localStorage.getItem('user');
        const userData = savedUser ? JSON.parse(savedUser) : {};

        // Aplicar prioridade de roles — garante que SUPER_ADMIN sempre vença ADMIN, etc.
        const rolesFromServer: string[] = (response.data.roles || []).map(
          (r: any) => (typeof r === 'string' ? r : r.name)
        );
        const ROLE_PRIORITY: UserRole[] = [
          'SUPER_ADMIN', 'FLEX_ADMIN', 'COMPANY_ADMIN', 'ADMIN',
          'GESTOR', 'GESTOR_COMERCIAL', 'COMERCIAL', 'VENDAS',
          'GESTOR_DE_COMPRAS', 'COMPRAS', 'ALMOXARIFE', 'ALMOXARIFADO', 'AUXILIAR_DE_ALMOXARIFADO', 'AUXILIAR_ALMOXARIFADO',
          'GESTOR_DE_MANUTENCAO', 'ENCARREGADO_DE_MANUTENCAO', 'ANALISTA_DE_FROTA', 'ANALISTA_FROTA', 'MANUTENCAO', 'MECANICO', 'AUXILIAR_MECANICO',
          'GESTOR_OPERACIONAL', 'GESTOR_TRAFEGO', 'GESTOR_DE_TRAFEGO', 'ENCARREGADO_DE_TRANSPORTES', 'ENCARREGADO_TRANSPORTES', 'ENCARREGADO_DE_TRAFEGO', 'ENCARREGADO_TRAFEGO',
          'OPERACIONAL', 'ASSISTENTE_OPERACIONAL', 'MOTORISTA',
          'GESTOR_FINANCEIRO', 'FINANCEIRO', 'ASSISTENTE_FINANCEIRO',
          'RH', 'ASSISTENCIA_RH', 'AUXILIAR_DE_RH',
          'SST', 'SEGURANCA_DO_TRABALHO',
          'DEPARTAMENTO_PESSOAL', 'AUXILIAR_DE_DEPARTAMENTO_PESSOAL', 'AUX_DEP',
          'SUPERVISOR', 'TI_SUPORTE', 'AUDITOR', 'PORTARIA', 'VIGILANTE',
          'AUXI_ADMINISTRATIVO', 'AUXILIAR_ADMINISTRATIVO',
          'ASSISTENTE_LIMPEZA', 'LAVADOR',
          'COLABORADOR', 'EMPLOYEE', 'CLIENTE', 'CLIENT_USER', 'PASSAGEIRO',
        ];
        let primaryRole: User['role'] = userData.role || 'COLABORADOR';
        if (rolesFromServer.length > 0) {
          for (const p of ROLE_PRIORITY) {
            if (rolesFromServer.includes(p)) {
              primaryRole = p as User['role'];
              break;
            }
          }
        }
        console.log('🔄 refreshUser: roles do servidor:', rolesFromServer, '→ role principal:', primaryRole);

        const position = response.data.position || userData.position;
        const department = response.data.department || userData.department;
        const isDriver = isDriverUser({
          role: primaryRole,
          roles: rolesFromServer,
          position: position,
          isDriver: response.data.isDriver ?? userData.isDriver,
        });

        // Se for motorista e não for perfil administrativo ou operacional, garante a role MOTORISTA
        const isSuperOrAdmin = ['SUPER_ADMIN', 'FLEX_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'GESTOR_OPERACIONAL', 'OPERACIONAL', 'TRAFFIC_MANAGER', 'RH', 'DEPARTAMENTO_PESSOAL', 'FINANCEIRO', 'COMERCIAL', 'MANUTENCAO', 'GESTOR_DE_MANUTENCAO', 'ENCARREGADO_DE_MANUTENCAO', 'MECANICO', 'AUXILIAR_MECANICO', 'ANALISTA_DE_FROTA', 'PORTARIA', 'COLABORADOR', 'VIGILANTE'].includes(primaryRole);
        if (isDriver && !isSuperOrAdmin) {
          primaryRole = 'MOTORISTA';
        }

        const newCompanyId = response.data.companyId !== undefined
          ? response.data.companyId
          : (response.data.company?.id || userData.companyId || null);
        const newCompanyName = response.data.companyName || response.data.company?.name || userData.companyName || '';
        const newClientId = response.data.clientId !== undefined
          ? response.data.clientId
          : (userData.clientId || null);
        const newClientName = response.data.clientName || userData.clientName || '';

        const updatedUser = {
          ...userData,
          id: response.data.id || userData.id,
          name: response.data.name || userData.name,
          username: response.data.username || userData.username,
          email: response.data.email || userData.email,
          whatsapp: response.data.whatsapp || userData.whatsapp,
          active: response.data.active !== undefined ? response.data.active : userData.active,
          roles: rolesFromServer.length > 0 ? rolesFromServer : userData.roles,
          role: primaryRole,
          enabledFunctionalities: response.data.enabledFunctionalities || userData.enabledFunctionalities || {},
          position: position,
          department: department,
          isDriver: isDriver,
          employeeId: response.data.employeeId !== undefined ? response.data.employeeId : userData.employeeId,
          companyId: newCompanyId,
          companyName: newCompanyName,
          clientId: newClientId,
          clientName: newClientName,
          company: response.data.company || (newCompanyId ? { id: newCompanyId, name: newCompanyName } : null),
          firstAccessCompleted: response.data.firstAccessCompleted !== undefined
            ? response.data.firstAccessCompleted
            : userData.firstAccessCompleted,
          requirePasswordChange: response.data.requirePasswordChange !== undefined
            ? response.data.requirePasswordChange
            : userData.requirePasswordChange,
          requiresPasswordChange: response.data.requirePasswordChange !== undefined
            ? response.data.requirePasswordChange
            : userData.requiresPasswordChange,
          pendingFirstAccess: response.data.firstAccessCompleted !== undefined
            ? (!response.data.firstAccessCompleted || !!response.data.requirePasswordChange)
            : userData.pendingFirstAccess,
          requiresLgpdConsent: response.data.requiresLgpdConsent !== undefined
            ? response.data.requiresLgpdConsent
            : userData.requiresLgpdConsent,
          passengerId: response.data.passengerId !== undefined ? response.data.passengerId : userData.passengerId,
          passengerCategory: response.data.passengerCategory !== undefined ? response.data.passengerCategory : userData.passengerCategory,
          isPcd: response.data.isPcd !== undefined ? response.data.isPcd : userData.isPcd,
          disabilityType: response.data.disabilityType !== undefined ? response.data.disabilityType : userData.disabilityType,
          disabilityDescription: response.data.disabilityDescription !== undefined ? response.data.disabilityDescription : userData.disabilityDescription,
        };

        // Atualizar estado da empresa local se houver empresa vinculada ao usuário
        if (newCompanyId) {
          const comp = response.data.company;
          const cleanLogoUrl = (comp?.logoUrl && comp.logoUrl.includes('e9654118-53a8-4dd8-b57c-bc50997f081b')) ? null : (comp?.logoUrl || empresa?.logoUrl || null);
          const currentEmpresaNome = (empresa?.nome && empresa.nome !== 'FluxBus Global') ? empresa.nome : '';
          const resolvedNome = newCompanyName || comp?.name || comp?.nome || currentEmpresaNome || 'FluxBus Transportes';

          const empresaData: EmpresaInfo = {
            id: newCompanyId,
            nome: resolvedNome,
            logoUrl: cleanLogoUrl,
            temaCor: comp?.temaCor || empresa?.temaCor || 'dark',
            branchName: comp?.branchName || empresa?.branchName,
            unitName: comp?.unitName || empresa?.unitName,
            enabledFeatures: comp?.enabledFeatures || empresa?.enabledFeatures || []
          };
          setEmpresa(empresaData);
          localStorage.setItem('empresa', JSON.stringify(empresaData));
        } else if (!isSuperOrAdmin && !userData.companyId) {
          setEmpresa(null);
          localStorage.removeItem('empresa');
        }

        const rolePermissions = generatePermissions(updatedUser.role);
        const userWithPermissions = {
          ...updatedUser,
          permissions: rolePermissions
        };
        setUser(userWithPermissions);
        setProfile(response.data);
        localStorage.setItem('user', JSON.stringify(userWithPermissions));
      }
    } catch (error) {
      console.warn('⚠️ refreshUser: Não foi possível sincronizar perfil em segundo plano com o servidor (usando dados locais da sessão):', error);
    }
  };

  const setFirstAccessCompleted = (completed: boolean) => {
    if (!user) return;
    const updatedUser = {
      ...user,
      firstAccessCompleted: completed,
      requirePasswordChange: !completed,
      requiresPasswordChange: !completed,
      pendingFirstAccess: !completed
    };
    setUser(updatedUser);
    localStorage.setItem('user', JSON.stringify(updatedUser));
  };

  const setRequiresLgpdConsent = (required: boolean) => {
    if (!user) return;
    const updatedUser = { ...user, requiresLgpdConsent: required };
    setUser(updatedUser);
    localStorage.setItem('user', JSON.stringify(updatedUser));
  };

  /** Confirma o perfil escolhido e só então inicia a sessão efetivamente. */
  const selectProfile = async (role: string) => {
    const pendingRaw = sessionStorage.getItem('pending_profile_selection');
    if (!pendingRaw || !pendingToken) throw new Error('Seleção de perfil expirada. Faça login novamente.');
    const pending = JSON.parse(pendingRaw);
    setIsLoading(true);
    try {
      const response = await api.post('/auth/select-profile', {
        role,
        companyId: pending?.empresa?.id,
      }, {
        // A sessão ainda não foi persistida; usamos o token provisório da escolha.
        headers: { Authorization: `Bearer ${pendingToken}` },
      });
      const data = response.data;
      if (!data?.token) throw new Error('O servidor não retornou um token válido');

      localStorage.setItem('token', data.token);
      if (data.refreshToken) localStorage.setItem('refreshToken', data.refreshToken);

      const baseUser: User = pending.user || {};
      const selectedRole = (data?.user?.role || role) as UserRole;
      const selectedRoles: string[] = Array.isArray(data?.user?.roles) ? data.user.roles : (baseUser.roles || []);
      const isDriver = isDriverUser({ role: selectedRole, roles: selectedRoles, position: baseUser.position });
      const updatedUser: User = {
        ...baseUser,
        role: selectedRole,
        roles: selectedRoles,
        permissions: generatePermissions(selectedRole),
        enabledFunctionalities: data?.user?.enabledFunctionalities || baseUser.enabledFunctionalities || {},
        isDriver,
      };
      localStorage.setItem('user', JSON.stringify(updatedUser));

      if (pending.empresa) {
        localStorage.setItem('empresa', JSON.stringify(pending.empresa));
        setEmpresa(pending.empresa);
      }
      setUser(updatedUser);
      setRefreshToken(data.token);
      sessionStorage.removeItem('pending_profile_selection');
      setPendingProfiles([]);
      setPendingToken(null);
      clearTenantCache();
      queryClient.clear();
      setIsLoading(false);

      const route = getDashboardRouteForRole(selectedRole, updatedUser);
      console.log('🚀 Perfil selecionado:', selectedRole, '→', route);
      navigate(route);
    } catch (error: any) {
      setIsLoading(false);
      throw new Error(error?.response?.data?.error || error?.message || 'Falha ao selecionar perfil');
    }
  };

  /** Cancela o login em andamento e volta para a tela de credenciais. */
  const cancelProfileSelection = () => {
    sessionStorage.removeItem('pending_profile_selection');
    setPendingProfiles([]);
    setPendingToken(null);
    setUser(null);
    setEmpresa(null);
    setRefreshToken(null);
    ['token', 'refreshToken', 'user', 'empresa'].forEach(k => localStorage.removeItem(k));
    queryClient.clear();
    navigate('/login', { replace: true });
  };

  const value: AuthContextType = {
    user,
    empresa,
    profile,
    login,
    pendingProfiles,
    selectProfile,
    cancelProfileSelection,
    logout,
    signOut,
    isLoading,
    isAuthenticated: !!user,
    refreshAuthToken: async () => {
      try {
        const response = await api.post('/auth/refresh-token', {
          refreshToken
        });

        const { token: newToken, refreshToken: newRefreshToken, empresa: emp } = response.data;

        localStorage.setItem('token', newToken);
        localStorage.setItem('refreshToken', newRefreshToken);
        if (emp) {
          const empresaData: EmpresaInfo = {
            id: emp.id || '',
            nome: emp.nome || '',
            logoUrl: emp.logoUrl,
            temaCor: emp.temaCor,
            branchName: emp.branchName,
            unitName: emp.unitName,
            enabledFeatures: emp.enabledFeatures || []
          };
          setEmpresa(empresaData);
          localStorage.setItem('empresa', JSON.stringify(empresaData));
        }
        setRefreshToken(newRefreshToken);
      } catch (error) {
        console.error('Error refreshing token:', error);
        logout();
        throw error;
      }
    },
    refreshUser,
    setFirstAccessCompleted,
    setRequiresLgpdConsent,
    hasRole: (role: UserRole | string) => {
      if (!user) return false;
      const normalize = (r: any): string => {
        if (!r) return '';
        const name = typeof r === 'string' ? r : (r.name || r.authority || '');
        return name.replace(/^ROLE_/, '').toUpperCase();
      };
      const targetRole = normalize(role);
      if (normalize(user.role) === targetRole) return true;
      const rolesToMatch = Array.isArray((user as any).roles) ? (user as any).roles : [];
      return rolesToMatch.some((r: any) => normalize(r) === targetRole);
    },
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
