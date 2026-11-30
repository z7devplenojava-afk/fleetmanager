package com.z7design.fleet_manager.tenant;

import java.util.UUID;

/**
 * Contexto do tenant (empresa) para a requisição atual.
 * Armazena o empresaId extraído do JWT para isolamento de dados.
 *
 * SEGURANÇA: O empresaId deve SEMPRE vir do JWT (via JwtTenantFilter), nunca do cliente.
 * Services devem usar TenantContext.get() para obter o companyId - nunca aceitar do DTO/request.
 */
public final class TenantContext {

    private static final ThreadLocal<UUID> EMPRESA = new ThreadLocal<>();
    private static final ThreadLocal<Boolean> IMPERSONATING = new ThreadLocal<>();
    private static final ThreadLocal<String> ACTIVE_ROLE = new ThreadLocal<>();

    private TenantContext() {
    }

    public static void set(UUID empresaId) {
        EMPRESA.set(empresaId);
    }

    /** SUPER_ADMIN explicitly selected a target company (X-Target-Company-ID). */
    public static void setImpersonating(boolean impersonating) {
        IMPERSONATING.set(impersonating);
    }

    public static boolean isImpersonating() {
        return Boolean.TRUE.equals(IMPERSONATING.get());
    }

    public static void setCurrentTenant(UUID empresaId) {
        set(empresaId);
    }

    public static UUID get() {
        return EMPRESA.get();
    }

    public static UUID getCurrentTenant() {
        return get();
    }

    /** Perfil ativo selecionado no login (motorista, mecânico, administrador, etc.). */
    public static void setActiveRole(String role) {
        ACTIVE_ROLE.set(role);
    }

    public static String getActiveRole() {
        return ACTIVE_ROLE.get();
    }

    public static void clear() {
        EMPRESA.remove();
        IMPERSONATING.remove();
        ACTIVE_ROLE.remove();
    }
}
