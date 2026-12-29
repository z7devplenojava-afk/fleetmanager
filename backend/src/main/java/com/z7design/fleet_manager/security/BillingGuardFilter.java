package com.z7design.fleet_manager.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.z7design.fleet_manager.model.Company;
import com.z7design.fleet_manager.repository.CompanyRepository;
import com.z7design.fleet_manager.tenant.TenantContext;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.lang.NonNull;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Middleware/Guard de Adimplência (Skill: saas-billing-enforcement)
 * Intercepta requisições de empresas com assinatura em atraso além do período de carência
 * ou canceladas, retornando HTTP 402 Payment Required para rotas operacionais.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class BillingGuardFilter extends OncePerRequestFilter {

    private final CompanyRepository companyRepository;
    private final ObjectMapper objectMapper = new ObjectMapper();

    // Cache local em memória (TTL curto ou atualizado via webhook) para não onerar o banco em toda requisição (<15ms)
    private final Map<UUID, CachedSubscriptionStatus> statusCache = new ConcurrentHashMap<>();

    private record CachedSubscriptionStatus(boolean isOverdue, String status, long cachedAt) {}

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        return path.startsWith("/api/auth/") ||
               path.startsWith("/api/v1/auth/") ||
               path.startsWith("/api/webhooks/") ||
               path.startsWith("/api/v1/webhooks/") ||
               path.startsWith("/api/billing/") ||
               path.startsWith("/api/v1/billing/") ||
               path.startsWith("/api/health") ||
               path.startsWith("/api/v1/health") ||
               path.startsWith("/swagger-ui") ||
               path.startsWith("/v3/api-docs") ||
               path.startsWith("/api/public/") ||
               path.startsWith("/api/v1/public/") ||
               path.startsWith("/api/public-leads") ||
               path.startsWith("/api/v1/public-leads") ||
               path.startsWith("/api/chat/") ||
               path.startsWith("/api/v1/chat/") ||
               path.startsWith("/api/chatbot/") ||
               path.startsWith("/api/v1/chatbot/") ||
               path.startsWith("/api/kiosk/public") ||
               path.startsWith("/api/v1/kiosk/public") ||
               path.startsWith("/uploads/") ||
               path.startsWith("/files/") ||
               path.startsWith("/ws") ||
               path.startsWith("/error") ||
               path.equals("/api/users/profile") ||
               path.equals("/api/v1/users/profile") ||
               path.startsWith("/api/companies/subscription") ||
               path.startsWith("/api/v1/companies/subscription") ||
               path.startsWith("/api/companies/my-subscription") ||
               path.startsWith("/api/v1/companies/my-subscription");
    }

    @Override
    protected void doFilterInternal(
            @NonNull HttpServletRequest request,
            @NonNull HttpServletResponse response,
            @NonNull FilterChain filterChain) throws ServletException, IOException {
        // Bloqueio operacional HTTP 402 desativado — libera o fluxo sem exibir tela de Acesso Operacional Suspenso
        filterChain.doFilter(request, response);
    }

    private boolean checkIsOverdueWithCache(UUID companyId) {
        long now = System.currentTimeMillis();
        CachedSubscriptionStatus cached = statusCache.get(companyId);

        // Cache válido por 60 segundos
        if (cached != null && (now - cached.cachedAt() < 60_000)) {
            return cached.isOverdue();
        }

        try {
            Company company = companyRepository.findById(companyId).orElse(null);
            if (company == null) {
                return false;
            }

            boolean suspendedOrInactive = company.getStatus() == Company.CompanyStatus.SUSPENDED
                    || company.getStatus() == Company.CompanyStatus.INACTIVE;
            boolean overdue = suspendedOrInactive || company.isSubscriptionOverdue();
            statusCache.put(companyId, new CachedSubscriptionStatus(overdue, company.getSubscriptionStatus(), now));
            return overdue;
        } catch (Exception e) {
            log.error("Erro ao verificar status de assinatura da empresa {}: {}", companyId, e.getMessage());
            return false;
        }
    }

    public void invalidateCompanyCache(UUID companyId) {
        if (companyId != null) {
            statusCache.remove(companyId);
        }
    }

    private boolean isGlobalAdmin(Authentication auth) {
        return auth.getAuthorities().stream().anyMatch(a -> {
            String role = a.getAuthority().replace("ROLE_", "");
            return "SUPER_ADMIN".equalsIgnoreCase(role) || "FLEX_ADMIN".equalsIgnoreCase(role);
        });
    }
}
