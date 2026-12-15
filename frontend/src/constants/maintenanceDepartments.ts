export interface MaintenanceDepartmentOption {
    value: string;
    label: string;
    keywords?: string;
}

export const MAINTENANCE_DEPARTMENTS: MaintenanceDepartmentOption[] = [
    { value: 'Manutenção Mecânica', label: 'Manutenção Mecânica', keywords: 'mecanica motor cambio freios suspensao' },
    { value: 'Manutenção Elétrica', label: 'Manutenção Elétrica', keywords: 'eletrica bateria alternador chicote' },
    { value: 'Limpeza / Higienização', label: 'Limpeza / Higienização', keywords: 'limpeza lavagem higienizacao interna' },
    { value: 'Lanternagem', label: 'Lanternagem', keywords: 'lanternagem funilaria lataria chapeacao' },
    { value: 'Funilaria e Pintura', label: 'Funilaria e Pintura', keywords: 'funilaria pintura retoque' },
    { value: 'Borracharia', label: 'Borracharia', keywords: 'borracharia pneu camara rodizio' },
    { value: 'Ar Condicionado', label: 'Ar Condicionado', keywords: 'ar condicionado climatizacao gas' },
    { value: 'Tapeçaria', label: 'Tapeçaria', keywords: 'tapecaria banco poltrona estofado' },
    { value: 'Suspensão e Freios', label: 'Suspensão e Freios', keywords: 'suspensao freio mola amortecedor' },
    { value: 'Lubrificação / Troca de Óleo', label: 'Lubrificação / Troca de Óleo', keywords: 'lubrificacao oleo filtro graxa' },
    { value: 'Retífica / Motor', label: 'Retífica / Motor', keywords: 'retifica motor cabecote' },
    { value: 'Vidraçaria', label: 'Vidraçaria', keywords: 'vidracaria parabrisa janela vidro' },
    { value: 'Operacional / Manutenção', label: 'Operacional / Manutenção', keywords: 'operacional manutencao oficina' },
    { value: 'Almoxarifado / Estoque', label: 'Almoxarifado / Estoque', keywords: 'almoxarifado estoque pecas' },
];

export const mergeMaintenanceDepartments = (
    apiDepartments: Array<{ id?: string; name?: string }> = []
): MaintenanceDepartmentOption[] => {
    const map = new Map<string, MaintenanceDepartmentOption>();

    for (const dept of MAINTENANCE_DEPARTMENTS) {
        map.set(dept.label.toLowerCase(), dept);
    }

    for (const raw of apiDepartments) {
        const name = (raw?.name || '').trim();
        if (!name) continue;
        const key = name.toLowerCase();
        if (!map.has(key)) {
            map.set(key, { value: name, label: name });
        }
    }

    return Array.from(map.values());
};

/**
 * Somente Administrador, Gestor, Almoxarifado e Auxiliar de Almoxarifado podem dar baixa fisica no estoque.
 * Mecanicos e auxiliares de manutencao apenas criam a requisicao.
 */
export const canDeductStockFromUser = (user: any): boolean => {
    if (!user) return false;
    const rawRoles: string[] = [];

    if (typeof user.role === 'string') rawRoles.push(user.role);
    if (Array.isArray(user.roles)) {
        for (const r of user.roles) {
            if (typeof r === 'string') rawRoles.push(r);
            else if (r && typeof r.name === 'string') rawRoles.push(r.name);
        }
    }
    if (user.positionName && typeof user.positionName === 'string') {
        rawRoles.push(user.positionName);
    }

    const normalized = rawRoles.map((r) => r.trim().toUpperCase());

    const explicitlyBlockedOnly = normalized.length > 0 && normalized.every((r) =>
        r === 'MECANICO' ||
        r === 'AUXILIAR_MECANICO' ||
        r === 'MANUTENCAO' ||
        r === 'MOTORISTA' ||
        r === 'PASSAGEIRO'
    );
    if (explicitlyBlockedOnly) return false;

    return normalized.some((r) =>
        r === 'SUPER_ADMIN' ||
        r === 'ADMIN' ||
        r === 'COMPANY_ADMIN' ||
        r === 'FLEX_ADMIN' ||
        r === 'GESTOR' ||
        r === 'GESTOR_FROTA' ||
        r === 'GESTOR_DE_FROTA' ||
        r === 'GESTOR_DE_COMPRAS' ||
        r === 'GESTOR_COMPRAS' ||
        r === 'GESTOR_RH' ||
        r.includes('ALMOXARIF') ||
        r === 'WAREHOUSE' ||
        r === 'STOCK_MANAGER'
    );
};
