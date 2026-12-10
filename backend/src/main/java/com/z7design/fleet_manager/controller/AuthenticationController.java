package com.z7design.fleet_manager.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RestController;

import com.z7design.fleet_manager.dto.AuthenticationRequest;
import com.z7design.fleet_manager.dto.AuthenticationResponse;
import com.z7design.fleet_manager.dto.RegisterRequest;
import com.z7design.fleet_manager.dto.RefreshTokenRequest;
import com.z7design.fleet_manager.dto.SelectProfileRequest;
import com.z7design.fleet_manager.dto.ErrorResponse;
import com.z7design.fleet_manager.service.AuthenticationService;
import com.z7design.fleet_manager.service.LogService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import java.util.Map;
import java.util.Collection;
import java.util.List;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/auth")
@CrossOrigin(origins = "*", allowedHeaders = "*", methods = { RequestMethod.GET, RequestMethod.POST,
        RequestMethod.OPTIONS })
@RequiredArgsConstructor
@Slf4j
@Tag(name = "AutenticaÃ§Ã£o", description = "Endpoints para registro, login e renovaÃ§Ã£o de tokens.")
public class AuthenticationController {

    private final AuthenticationService authenticationService;
    private final LogService logService;

    @Operation(summary = "Realiza o login de um usuÃ¡rio", description = "Autentica um usuÃ¡rio com nome de usuÃ¡rio e senha e retorna tokens de acesso e refresh.")
    @ApiResponses(value = {
            @ApiResponse(responseCode = "200", description = "Login bem-sucedido", content = @Content(mediaType = "application/json", schema = @Schema(implementation = AuthenticationResponse.class), examples = @ExampleObject(value = "{\"token\": \"eyJhbGci...\", \"refreshToken\": \"eyJhbGci...\", \"user\": {\"username\": \"testuser\", \"email\": \"test@example.com\", \"fullName\": \"Test User\", \"role\": \"VIGILANTE\"}}"))),
            @ApiResponse(responseCode = "401", description = "Credenciais invÃ¡lidas", content = @Content(mediaType = "application/json", schema = @Schema(implementation = ErrorResponse.class), examples = @ExampleObject(value = "{\"timestamp\": \"2025-06-17T19:00:00.000\", \"status\": 401, \"error\": \"Unauthorized\", \"message\": \"Invalid username or password.\", \"path\": \"/api/auth/login\"}")))
    })
    @io.swagger.v3.oas.annotations.parameters.RequestBody(description = "Objeto de requisiÃ§Ã£o de autenticaÃ§Ã£o", content = @Content(mediaType = "application/json", schema = @Schema(implementation = AuthenticationRequest.class), examples = @ExampleObject(value = "{\"username\": \"testuser\", \"password\": \"Password123!\"}")))
    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody AuthenticationRequest request) {
        String username = request != null ? request.getUsername() : "unknown";
        log.info("ðŸ” Iniciando processo de login para usuÃ¡rio: {}", username);

        try {
            log.debug("ðŸ” Chamando authenticationService.authenticate para usuÃ¡rio: {}", username);
            AuthenticationResponse response = authenticationService.authenticate(request);
            log.info("âœ… AutenticaÃ§Ã£o bem-sucedida para usuÃ¡rio: {}", username);

            // Log da atividade de login bem-sucedido (nÃ£o deve bloquear o login)
            try {
                logService.logUserActivity(username, "LOGIN",
                        "Login realizado com sucesso via " + username);
                log.debug("âœ… Log de atividade registrado para usuÃ¡rio: {}", username);
            } catch (Exception logError) {
                // Log do erro mas nÃ£o interromper o fluxo
                log.warn("âš ï¸ Erro ao registrar log de atividade (nÃ£o crÃ­tico) para usuÃ¡rio {}: {}",
                        username, logError.getMessage());
                // NÃ£o propagar o erro - o login foi bem-sucedido
            }

            return ResponseEntity.ok(response);
        } catch (org.springframework.security.core.AuthenticationException e) {
            String errorMessage = e.getMessage();

            // Tratamento específico para conta bloqueada pelo Administrador:
            // devolve 403 com código USER_BLOCKED e mensagem orientando procurar o Administrador
            if (errorMessage != null && (errorMessage.contains("bloqueado") || errorMessage.contains("bloqueada"))) {
                return ResponseEntity.status(org.springframework.http.HttpStatus.FORBIDDEN)
                        .body(Map.of(
                                "error", "Forbidden",
                                "message", errorMessage,
                                "code", "USER_BLOCKED"));
            }

            // Tratamento específico para Primeiro Acesso necessário (colaborador cadastrado no RH sem senha)
            if (errorMessage != null && (errorMessage.contains("Primeiro Acesso") || errorMessage.contains("sem senha configurada") || errorMessage.contains("não foi configurada"))) {
                log.warn("ℹ️ Colaborador {} necessita realizar primeiro acesso.", username);
                return ResponseEntity.status(org.springframework.http.HttpStatus.FORBIDDEN)
                        .body(Map.of(
                                "error", "Forbidden",
                                "message", errorMessage,
                                "code", "FIRST_ACCESS_REQUIRED"));
            }

            // Tratamento específico para usuário sem empresa
            if (errorMessage != null && errorMessage.contains("não possui empresa vinculada")) {
                log.warn("⛔ Usuário {} sem empresa vinculada. Retornando 403 específico.", username);
                return ResponseEntity.status(org.springframework.http.HttpStatus.FORBIDDEN)
                        .body(Map.of(
                                "error", "Forbidden",
                                "message", errorMessage,
                                "code", "NO_COMPANY_LINKED"));
            }

            // Tratamento específico para usuário não cadastrado no sistema (solicitar cadastro ao RH)
            if (e instanceof org.springframework.security.core.userdetails.UsernameNotFoundException ||
                    (errorMessage != null && (errorMessage.toLowerCase().contains("usuário não encontrado") || errorMessage.toLowerCase().contains("usuario nao encontrado")))) {
                log.warn("⚠️ Usuário/identificador não cadastrado: {}. Orientando a procurar o RH.", username);
                return ResponseEntity.status(org.springframework.http.HttpStatus.NOT_FOUND)
                        .body(Map.of(
                                "error", "Not Found",
                                "message", "Usuário não cadastrado no sistema. Por favor, solicite o seu cadastro ao setor de Recursos Humanos (RH).",
                                "code", "USER_NOT_REGISTERED"));
            }
            // Conta inativa/desativada (status INACTIVE ou active=false):
            // devolve 403 com código específico para o frontend orientar o usuário,
            // em vez do 401 genérico de "usuário ou senha inválidos".
            if (e instanceof org.springframework.security.authentication.DisabledException
                    || (errorMessage != null && (errorMessage.toLowerCase().contains("inativa")
                            || errorMessage.toLowerCase().contains("desativada")))) {
                log.warn("🚫 Tentativa de login de conta inativa: {}", username);
                return ResponseEntity.status(org.springframework.http.HttpStatus.FORBIDDEN)
                        .body(Map.of(
                                "error", "Forbidden",
                                "message", "Sua conta está inativa. Procure o Administrador do sistema para reativá-la.",
                                "code", "USER_INACTIVE"));
            }

            // ExceÃ§Ãµes de autenticaÃ§Ã£o devem retornar 401, nÃ£o 500
            log.warn("âŒ Tentativa de login falhou para usuÃ¡rio {}: {}", username, e.getMessage());

            // Tentar registrar log de falha (nÃ£o deve bloquear a resposta)
            try {
                logService.logUserActivity(username, "LOGIN_FAILED",
                        "Tentativa de login falhou: " + e.getMessage());
            } catch (Exception logError) {
                log.debug("âš ï¸ Erro ao registrar log de falha (nÃ£o crÃ­tico): {}", logError.getMessage());
            }

            return ResponseEntity.status(org.springframework.http.HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Unauthorized", "message", "Usuário ou senha inválidos."));
        } catch (Exception e) {
            // Log detalhado do erro
            log.error("ðŸ’¥ ERRO ao processar login para usuÃ¡rio {}: {}", username, e.getMessage(), e);

            // Retornar erro 500 como Ãºltimo recurso, mas garantir que seja tratado
            try {
                logService.logUserActivity(username, "LOGIN_FAILED",
                        "Erro ao processar login: " + e.getMessage());
            } catch (Exception logError) {
                log.warn("âš ï¸ Erro ao registrar log de falha (nÃ£o crÃ­tico): {}", logError.getMessage());
            }

            // SEGURANÇA: mensagem genérica — sem message/cause/stack na resposta
            // (information disclosure).
            return ResponseEntity.status(org.springframework.http.HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of(
                            "error", "Internal Server Error",
                            "message", "Erro ao processar login. Tente novamente mais tarde.",
                            "timestamp", java.time.Instant.now().toString()));
        }
    }

    @Operation(summary = "Registra um novo usuÃ¡rio", description = "Cria uma nova conta de usuÃ¡rio com as informaÃ§Ãµes fornecidas e retorna tokens de acesso e refresh.")
    @ApiResponses(value = {
            @ApiResponse(responseCode = "200", description = "Registro bem-sucedido", content = @Content(mediaType = "application/json", schema = @Schema(implementation = AuthenticationResponse.class), examples = @ExampleObject(value = "{\"token\": \"eyJhbGci...\", \"refreshToken\": \"eyJhbGci...\", \"user\": {\"username\": \"newuser\", \"email\": \"new@example.com\", \"fullName\": \"New User\", \"role\": \"VIGILANTE\"}}"))),
            @ApiResponse(responseCode = "400", description = "Dados de registro invÃ¡lidos ou usuÃ¡rio/email existente", content = @Content(mediaType = "application/json", schema = @Schema(implementation = ErrorResponse.class), examples = @ExampleObject(value = "{\"timestamp\": \"2025-06-17T19:00:00.000\", \"status\": 400, \"error\": \"Validation Error\", \"message\": \"One or more fields are invalid.\", \"path\": \"/api/auth/register\", \"details\": {\"password\": \"Password must contain...\"}}")))
    })
    @io.swagger.v3.oas.annotations.parameters.RequestBody(description = "Objeto de requisiÃ§Ã£o de registro de usuÃ¡rio", content = @Content(mediaType = "application/json", schema = @Schema(implementation = RegisterRequest.class), examples = @ExampleObject(value = "{\"username\": \"newuser\", \"password\": \"StrongPass1!\", \"email\": \"new@example.com\", \"fullName\": \"New User\", \"role\": \"VIGILANTE\"}")))
    @PostMapping("/register")
    public ResponseEntity<AuthenticationResponse> register(@RequestBody RegisterRequest request) {
        AuthenticationResponse response = authenticationService.register(request);

        // Log da atividade de registro
        logService.logUserActivity(request.getUsername(), "REGISTER",
                "Novo usuÃ¡rio registrado: " + request.getFullName() + " (" + request.getEmail() + ")");

        return ResponseEntity.ok(response);
    }

    @Operation(summary = "Auto-cadastro público de passageiro", description = "Cria uma conta de passageiro para uso no transporte público ou fretado, aceitando termos da LGPD, PCD e endereço ViaCEP.")
    @PostMapping("/register-passenger")
    public ResponseEntity<?> registerPassenger(@jakarta.validation.Valid @RequestBody com.z7design.fleet_manager.dto.PassengerRegistrationRequestDTO request) {
        log.info("Recebida solicitação de auto-cadastro de passageiro: {} ({})", request.getName(), request.getCpf());
        try {
            AuthenticationResponse response = authenticationService.registerPassenger(request);
            try {
                logService.logUserActivity(request.getUsername(), "REGISTER_PASSENGER",
                        "Auto-cadastro de passageiro realizado: " + request.getName());
            } catch (Exception ignored) {
            }
            return ResponseEntity.ok(response);
        } catch (com.z7design.fleet_manager.exception.BusinessException be) {
            return ResponseEntity.status(org.springframework.http.HttpStatus.BAD_REQUEST)
                    .body(Map.of("message", be.getMessage(), "error", "Bad Request"));
        } catch (Exception ex) {
            log.error("Erro no auto-cadastro de passageiro: {}", ex.getMessage(), ex);
            return ResponseEntity.status(org.springframework.http.HttpStatus.BAD_REQUEST)
                    .body(Map.of("message", ex.getMessage() != null ? ex.getMessage() : "Falha ao realizar cadastro.", "error", "Bad Request"));
        }
    }

    @Operation(summary = "Renova o token de acesso usando um token de refresh", description = "Fornece um token de refresh para obter um novo token de acesso e um novo token de refresh.")
    @ApiResponses(value = {
            @ApiResponse(responseCode = "200", description = "Token renovado com sucesso", content = @Content(mediaType = "application/json", schema = @Schema(implementation = AuthenticationResponse.class), examples = @ExampleObject(value = "{\"token\": \"eyJhbGci...\", \"refreshToken\": \"eyJhbGci...\", \"user\": {\"username\": \"testuser\", \"email\": \"test@example.com\", \"fullName\": \"Test User\", \"role\": \"VIGILANTE\"}}"))),
            @ApiResponse(responseCode = "401", description = "Token de refresh invÃ¡lido ou expirado", content = @Content(mediaType = "application/json", schema = @Schema(implementation = ErrorResponse.class), examples = @ExampleObject(value = "{\"timestamp\": \"2025-06-17T19:00:00.000\", \"status\": 401, \"error\": \"Unauthorized\", \"message\": \"Invalid Refresh Token\", \"path\": \"/api/auth/refresh-token\"}")))
    })
    @io.swagger.v3.oas.annotations.parameters.RequestBody(description = "Objeto de requisiÃ§Ã£o para renovaÃ§Ã£o de token", content = @Content(mediaType = "application/json", schema = @Schema(implementation = RefreshTokenRequest.class), examples = @ExampleObject(value = "{\"refreshToken\": \"eyJhbGci...\"}")))
    @PostMapping("/refresh-token")
    public ResponseEntity<?> refreshToken(@RequestBody RefreshTokenRequest request) {
        try {
            AuthenticationResponse response = authenticationService.refreshToken(request);

            // Log da atividade de refresh token
            if (response.getUser() != null) {
                logService.logUserActivity(response.getUser().getUsername(), "REFRESH_TOKEN",
                        "Token de acesso renovado");
            }

            return ResponseEntity.ok(response);
        } catch (Exception e) {
            log.warn("Falha ao renovar token de acesso via refresh-token: {}", e.getMessage());
            return ResponseEntity.status(org.springframework.http.HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Unauthorized", "message", "Token de refresh inválido ou expirado"));
        }
    }

    @Operation(summary = "Resolve a empresa pelo identificador informado no login",
            description = "Usado apenas para exibir a logomarca da empresa na tela de login.")
    @PostMapping("/resolve-company")
    public ResponseEntity<?> resolveCompany(@RequestBody Map<String, String> body) {
        String identifier = body != null ? body.get("identifier") : null;
        return ResponseEntity.ok(authenticationService.resolveLoginBranding(identifier));
    }

    @Operation(summary = "Seleciona o perfil ativo após login com múltiplos perfis",
            description = "Valida que a role pertence ao usuário e devolve um novo token com o perfil escolhido.")
    @PostMapping("/select-profile")
    public ResponseEntity<?> selectProfile(@RequestBody SelectProfileRequest request) {
        try {
            // O token provisório vem no corpo: a sessão ainda não foi persistida
            // quando o usuário escolhe o perfil.
            AuthenticationResponse response = authenticationService.selectProfile(request);
            return ResponseEntity.ok(response);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            log.error("Erro ao selecionar perfil: {}", e.getMessage(), e);
            return ResponseEntity.status(org.springframework.http.HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Não foi possível selecionar o perfil", "message", e.getMessage()));
        }
    }

    @Operation(summary = "Teste de saÃºde da API", description = "Endpoint simples para testar se a API estÃ¡ funcionando.")
    @ApiResponses(value = {
            @ApiResponse(responseCode = "200", description = "API funcionando", content = @Content(mediaType = "application/json", examples = @ExampleObject(value = "{\"status\": \"ok\", \"message\": \"API is running\"}")))
    })
    @GetMapping("/test/health")
    public ResponseEntity<Object> testHealth() {
        return ResponseEntity.ok(Map.of("status", "ok", "message", "API is running"));
    }

    // SEGURANÇA: Endpoints /test/hash e /test/fix-jose-ramos removidos.
    // Eram públicos (permitAll em /api/auth/**) e permitiam gerar hashes BCrypt
    // e resetar a senha de usuários reais sem autenticação (account takeover).

    @GetMapping("/me")
    public ResponseEntity<Map<String, Object>> getCurrentUser(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return ResponseEntity.status(401).body(Map.of("error", "NÃ£o autenticado"));
        }

        Collection<? extends GrantedAuthority> authorities = authentication.getAuthorities();
        List<String> permissions = authorities.stream()
                .map(GrantedAuthority::getAuthority)
                .collect(Collectors.toList());

        Map<String, Object> userInfo = Map.of(
                "username", authentication.getName(),
                "authenticated", authentication.isAuthenticated(),
                "authorities", permissions,
                "principal", authentication.getPrincipal().toString());

        return ResponseEntity.ok(userInfo);
    }
}
