package com.z7design.fleet_manager.dto;

import lombok.*;

/** Perfil (role) escolhido pelo usuário após o login com múltiplos perfis. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SelectProfileRequest {
    /** Token provisório retornado pelo login, antes da sessão ser persistida. */
    private String token;
    private String role;
    /** Empresa selecionada no login (opcional; quando ausente usa a empresa padrão do usuário). */
    private java.util.UUID companyId;
}
