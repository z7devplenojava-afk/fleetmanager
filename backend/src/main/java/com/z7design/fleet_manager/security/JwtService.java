package com.z7design.fleet_manager.security;

import com.z7design.fleet_manager.config.JwtConfig;
import com.z7design.fleet_manager.model.Company;
import com.z7design.fleet_manager.model.User;
import com.z7design.fleet_manager.service.UserCompanyResolver;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.MalformedJwtException;
import io.jsonwebtoken.SignatureAlgorithm;
import io.jsonwebtoken.security.Keys;
import io.jsonwebtoken.security.SignatureException;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Service;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.security.Key;
import java.util.Date;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;

@Service
public class JwtService {
    private static final Logger log = LoggerFactory.getLogger(JwtService.class);

    private final JwtConfig jwtConfig;
    private final UserCompanyResolver userCompanyResolver;

    public JwtService(JwtConfig jwtConfig, UserCompanyResolver userCompanyResolver) {
        this.jwtConfig = jwtConfig;
        this.userCompanyResolver = userCompanyResolver;
        if (jwtConfig.getSecret() == null || jwtConfig.getSecret().trim().isEmpty()) {
            throw new IllegalStateException("JWT secret não está configurado");
        }
        log.info("JwtService initialized with expiration: {} ms", jwtConfig.getExpiration());
    }

    public static final String CLAIM_EMPRESA_ID = "empresaId";
    public static final String CLAIM_USER_ID = "userId";
    public static final String CLAIM_ROLE = "role";
    public static final String CLAIM_TOKEN_TYPE = "typ";
    public static final String TOKEN_TYPE_ACCESS = "access";
    public static final String TOKEN_TYPE_REFRESH = "refresh";

    public String extractUsername(String token) {
        try {
            String username = extractClaim(token, Claims::getSubject);
            log.debug("Username extraído do token: {}", username);
            return username;
        } catch (ExpiredJwtException | MalformedJwtException | SignatureException e) {
            // Preserva o tipo para que o filtro de segurança responda 401 (TOKEN_INVALID
            // / TOKEN_EXPIRADO) em vez de deixar a exceção virar 500.
            throw e;
        } catch (Exception e) {
            log.error("Erro ao extrair username do token: {}", e.getMessage());
            throw new RuntimeException("Token JWT inválido: " + e.getMessage(), e);
        }
    }

    public UUID extractEmpresaId(String token) {
        try {
            Object claim = extractClaim(token, c -> c.get(CLAIM_EMPRESA_ID));
            if (claim == null) return null;
            if (claim instanceof String) return UUID.fromString((String) claim);
            return null;
        } catch (Exception e) {
            log.debug("EmpresaId não presente no token: {}", e.getMessage());
            return null;
        }
    }

    /** Perfil (role) ativo escolhido pelo usuário no login; nulo em tokens antigos. */
    public String extractRole(String token) {
        try {
            Object claim = extractClaim(token, c -> c.get(CLAIM_ROLE));
            return claim == null ? null : String.valueOf(claim);
        } catch (Exception e) {
            log.debug("Role não presente no token: {}", e.getMessage());
            return null;
        }
    }

    public UUID extractUserId(String token) {
        try {
            Object claim = extractClaim(token, c -> c.get(CLAIM_USER_ID));
            if (claim == null) return null;
            if (claim instanceof String) return UUID.fromString((String) claim);
            return null;
        } catch (Exception e) {
            log.debug("UserId não presente no token: {}", e.getMessage());
            return null;
        }
    }

    public <T> T extractClaim(String token, Function<Claims, T> claimsResolver) {
        try {
            final Claims claims = extractAllClaims(token);
            T result = claimsResolver.apply(claims);
            log.debug("Claim extraído do token: {}", result);
            return result;
        } catch (Exception e) {
            log.error("Erro ao extrair claim do token: {}", e.getMessage());
            throw new RuntimeException("Erro ao extrair claim do token: " + e.getMessage());
        }
    }

    public String generateToken(User user) {
        return generateToken(new HashMap<>(), user, jwtConfig.getExpiration());
    }

    public String generateToken(Map<String, Object> extraClaims, User user) {
        return generateToken(extraClaims, user, jwtConfig.getExpiration());
    }

    public String generateToken(String subject) {
        return generateToken(new HashMap<>(), subject, jwtConfig.getExpiration());
    }

    public String generateToken(String subject, String role) {
        Map<String, Object> claims = new HashMap<>();
        if (role != null) {
            claims.put("role", role);
        }
        return generateToken(claims, subject, jwtConfig.getExpiration());
    }

    public String generateRefreshToken(User user) {
        return generateRefreshToken(user, null);
    }

    public String generateRefreshToken(User user, String activeRole) {
        // SEGURANÇA: refresh token marcado com typ=refresh e validade própria.
        // O perfil ativo é preservado para que o refresh não reative todas as roles.
        Map<String, Object> claims = new HashMap<>();
        claims.put(CLAIM_TOKEN_TYPE, TOKEN_TYPE_REFRESH);
        if (activeRole != null && !activeRole.isBlank()) {
            claims.put(CLAIM_ROLE, activeRole);
        }
        return generateToken(claims, user, jwtConfig.getRefreshTokenExpiration());
    }

    public String generateToken(
            Map<String, Object> extraClaims,
            User user,
            long expirationTime) {
        try {
            Date now = new Date();
            Date expiryDate = new Date(now.getTime() + expirationTime);

            Map<String, Object> claims = new HashMap<>(extraClaims);
            claims.put(CLAIM_USER_ID, user.getId() != null ? user.getId().toString() : null);
            // Access token marcado explicitamente; refresh sobrescreve com typ=refresh
            claims.putIfAbsent(CLAIM_TOKEN_TYPE, TOKEN_TYPE_ACCESS);
            Company company = userCompanyResolver.resolveCompany(user).orElse(null);
            if (company != null && company.getId() != null) {
                // Perfil/empresa escolhidos no login têm precedência sobre o padrão do usuário.
                claims.putIfAbsent(CLAIM_EMPRESA_ID, company.getId().toString());
            }
            if (user.getRoles() != null && !user.getRoles().isEmpty()) {
                String firstRole = user.getRoles().iterator().next().getName();
                claims.putIfAbsent(CLAIM_ROLE, firstRole);
            }

            log.info("Gerando token para usuário: {}, expira em: {} ({} ms)", user.getUsername(), expiryDate,
                    expirationTime);

            String token = Jwts.builder()
                    .setClaims(claims)
                    .setSubject(user.getUsername())
                    .setIssuedAt(now)
                    .setExpiration(expiryDate)
                    .signWith(getSigningKey(), SignatureAlgorithm.HS512)
                    .compact();

            log.info("Token gerado com sucesso para usuário: {}", user.getUsername());
            return token;
        } catch (Exception e) {
            log.error("Erro ao gerar token: {}", e.getMessage());
            throw new RuntimeException("Erro ao gerar token: " + e.getMessage());
        }
    }

    private String generateToken(
            Map<String, Object> extraClaims,
            String subject,
            long expirationTime) {
        try {
            Date now = new Date();
            Date expiryDate = new Date(now.getTime() + expirationTime);

            log.info("Gerando token para subject: {}, expira em: {} ({} ms)", subject, expiryDate, expirationTime);

            String token = Jwts.builder()
                    .setClaims(extraClaims)
                    .setSubject(subject)
                    .setIssuedAt(now)
                    .setExpiration(expiryDate)
                    .signWith(getSigningKey(), SignatureAlgorithm.HS512)
                    .compact();

            log.info("Token gerado com sucesso para subject: {}", subject);
            return token;
        } catch (Exception e) {
            log.error("Erro ao gerar token (subject): {}", e.getMessage());
            throw new RuntimeException("Erro ao gerar token: " + e.getMessage());
        }
    }

    public boolean isTokenValid(String token, UserDetails userDetails) {
        return isTokenValid(token, userDetails, TOKEN_TYPE_ACCESS);
    }

    /**
     * SEGURANÇA: valida o token e o seu tipo (access vs refresh).
     * Um refresh token NÃO pode ser usado como access token e vice-versa.
     */
    public boolean isTokenValid(String token, UserDetails userDetails, String expectedType) {
        try {
            final String username = extractUsername(token);
            boolean isExpired = isTokenExpired(token);
            boolean isUsernameValid = username.equals(userDetails.getUsername());

            String tokenType = extractClaim(token, c -> (String) c.get(CLAIM_TOKEN_TYPE));
            boolean typeMatches = expectedType.equals(tokenType);

            log.info("Validação do token para usuário {}: username válido: {}, token expirado: {}, tipo: {}",
                    username, isUsernameValid, isExpired, tokenType);

            return isUsernameValid && !isExpired && typeMatches;
        } catch (Exception e) {
            log.error("Erro ao validar token: {}", e.getMessage());
            return false;
        }
    }

    private boolean isTokenExpired(String token) {
        Date expiration = extractExpiration(token);
        boolean isExpired = expiration.before(new Date());
        log.info("Verificação de expiração do token: data de expiração: {}, está expirado: {}",
                expiration, isExpired);
        return isExpired;
    }

    private Date extractExpiration(String token) {
        return extractClaim(token, Claims::getExpiration);
    }

    private Claims extractAllClaims(String token) {
        try {
            Claims claims = Jwts.parserBuilder()
                    .setSigningKey(getSigningKey())
                    .build()
                    .parseClaimsJws(token)
                    .getBody();
            log.debug("Claims extraídos do token: {}", claims);
            return claims;
        } catch (ExpiredJwtException e) {
            log.warn("Token JWT expirado: {}", e.getMessage());
            throw e;
        } catch (Exception e) {
            log.error("Erro ao analisar token JWT: {}", e.getMessage());
            throw new RuntimeException("Erro ao analisar token JWT: " + e.getMessage(), e);
        }
    }

    private Key getSigningKey() {
        try {
            if (jwtConfig.getSecret() == null || jwtConfig.getSecret().trim().isEmpty()) {
                log.error("❌ Chave secreta JWT não está configurada (null ou vazia)");
                throw new IllegalStateException("Chave secreta JWT não está configurada");
            }
            String secret = jwtConfig.getSecret().trim();
            byte[] keyBytes = secret.getBytes(java.nio.charset.StandardCharsets.UTF_8);

            log.info("🔑 Configurando chave JWT: tamanho = {} bytes", keyBytes.length);

            // HS512 requer pelo menos 64 bytes (512 bits) - aplica SHA-512 key stretching se menor
            if (keyBytes.length < 64) {
                log.info("🔑 Chave JWT menor que 64 bytes ({} bytes). Aplicando SHA-512 key stretching para HS512.", keyBytes.length);
                try {
                    java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-512");
                    keyBytes = md.digest(keyBytes);
                } catch (Exception e) {
                    byte[] padded = new byte[64];
                    System.arraycopy(keyBytes, 0, padded, 0, Math.min(keyBytes.length, 64));
                    keyBytes = padded;
                }
            }

            log.debug("✅ Criando chave de assinatura JWT com {} bytes", keyBytes.length);
            return Keys.hmacShaKeyFor(keyBytes);
        } catch (IllegalStateException e) {
            log.error("❌ Erro de configuração na chave de assinatura: {}", e.getMessage());
            throw e;
        } catch (Exception e) {
            log.error("❌ Erro ao criar chave de assinatura: {}", e.getMessage(), e);
            throw new RuntimeException("Erro ao criar chave de assinatura: " + e.getMessage(), e);
        }
    }
}
