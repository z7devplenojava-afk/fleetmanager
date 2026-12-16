import React, { useEffect, useMemo, useState } from 'react';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { companyService } from '@/services/companyService';
import { AlertTriangle, Building2, CheckCircle2, Loader2, ShieldAlert } from 'lucide-react';

export interface ImportCompanyOption {
  id: string;
  name: string;
  cnpj?: string;
  sigla?: string;
}

export interface CnpjMismatchInfo {
  targetCompanyId?: string;
  targetCompanyName?: string;
  targetCompanyCnpj?: string;
  detectedCnpjs: string[];
  pendingRecordsCount?: number;
  message?: string;
}

export const normalizeCnpjDigits = (value?: string | null): string =>
  (value || '').replace(/\D/g, '');

export const formatCnpjMask = (value: string): string => {
  const digits = normalizeCnpjDigits(value).slice(0, 14);
  if (digits.length <= 2) return digits;
  if (digits.length <= 5) return `${digits.slice(0, 2)}.${digits.slice(2)}`;
  if (digits.length <= 8) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5)}`;
  if (digits.length <= 12) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8)}`;
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
};

interface ImportCompanySelectorProps {
  open: boolean;
  selectedCompanyId: string;
  onChangeCompanyId: (companyId: string) => void;
  cnpjInput: string;
  onChangeCnpjInput: (cnpj: string) => void;
  disabled?: boolean;
}

export const ImportCompanySelector: React.FC<ImportCompanySelectorProps> = ({
  open,
  selectedCompanyId,
  onChangeCompanyId,
  cnpjInput,
  onChangeCnpjInput,
  disabled = false,
}) => {
  const { user, currentCompany } = useAuth();
  const [companies, setCompanies] = useState<ImportCompanyOption[]>([]);
  const [loading, setLoading] = useState(false);

  const isGlobalAdmin = useMemo(() => {
    const roles: string[] = [];
    if (typeof (user as any)?.role === 'string') roles.push((user as any).role);
    if (Array.isArray((user as any)?.roles)) {
      for (const r of (user as any).roles) {
        roles.push(typeof r === 'string' ? r : r?.name || '');
      }
    }
    return roles.some((r) => {
      const norm = r.trim().toUpperCase().replace(/^ROLE_/, '');
      return norm === 'SUPER_ADMIN' || norm === 'FLEX_ADMIN';
    });
  }, [user]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    companyService
      .getAllCompanies()
      .then((list) => {
        if (cancelled) return;
        const safeList: ImportCompanyOption[] = (Array.isArray(list) ? list : []).map((c: any) => ({
          id: c.id,
          name: c.name,
          cnpj: c.cnpj,
          sigla: c.sigla,
        }));
        if (safeList.length === 0 && (currentCompany?.id || user?.companyId)) {
          safeList.push({
            id: currentCompany?.id || (user?.companyId as string),
            name: currentCompany?.name || (user as any)?.companyName || 'Empresa Ativa',
            cnpj: currentCompany?.cnpj,
            sigla: currentCompany?.sigla,
          });
        }
        setCompanies(safeList);

        const defaultId =
          (selectedCompanyId && safeList.some((c) => c.id === selectedCompanyId) ? selectedCompanyId : '') ||
          (currentCompany?.id && safeList.some((c) => c.id === currentCompany.id) ? currentCompany.id : '') ||
          (user?.companyId && safeList.some((c) => c.id === user.companyId) ? String(user.companyId) : '') ||
          safeList[0]?.id ||
          '';

        if (defaultId && defaultId !== selectedCompanyId) {
          onChangeCompanyId(defaultId);
        }
        const matched = safeList.find((c) => c.id === defaultId);
        if (matched?.cnpj && !cnpjInput) {
          onChangeCnpjInput(formatCnpjMask(matched.cnpj));
        }
      })
      .catch(() => {
        if (cancelled) return;
        if (currentCompany?.id || user?.companyId) {
          const fallbackId = currentCompany?.id || String(user?.companyId);
          setCompanies([
            {
              id: fallbackId,
              name: currentCompany?.name || (user as any)?.companyName || 'Empresa Ativa',
              cnpj: currentCompany?.cnpj,
              sigla: currentCompany?.sigla,
            },
          ]);
          if (!selectedCompanyId) onChangeCompanyId(fallbackId);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  const selectedCompany = useMemo(
    () => companies.find((c) => c.id === selectedCompanyId) || null,
    [companies, selectedCompanyId]
  );

  const canChooseMultiple = isGlobalAdmin || companies.length > 1;
  const typedDigits = normalizeCnpjDigits(cnpjInput);

  const cnpjLookupMatch = useMemo(() => {
    if (typedDigits.length !== 14) return null;
    return companies.find((c) => normalizeCnpjDigits(c.cnpj) === typedDigits) || null;
  }, [companies, typedDigits]);

  const handleSelectCompany = (nextId: string) => {
    onChangeCompanyId(nextId);
    const comp = companies.find((c) => c.id === nextId);
    if (comp?.cnpj) {
      onChangeCnpjInput(formatCnpjMask(comp.cnpj));
    } else {
      onChangeCnpjInput('');
    }
  };

  const handleCnpjChange = (raw: string) => {
    const masked = formatCnpjMask(raw);
    onChangeCnpjInput(masked);
    const digits = normalizeCnpjDigits(masked);
    if (digits.length === 14) {
      const match = companies.find((c) => normalizeCnpjDigits(c.cnpj) === digits);
      if (match) {
        onChangeCompanyId(match.id);
      }
    }
  };

  const unauthorizedTypedCnpj =
    typedDigits.length === 14 &&
    !cnpjLookupMatch &&
    !isGlobalAdmin &&
    Boolean(selectedCompany);

  return (
    <div className="p-3.5 rounded-lg bg-zinc-950/70 border border-zinc-800 space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-zinc-200 flex items-center gap-1.5">
          <Building2 className="w-4 h-4 text-sky-400" />
          Empresa / CNPJ de Destino
        </span>
        {loading ? (
          <span className="text-[11px] text-zinc-400 flex items-center gap-1">
            <Loader2 className="w-3 h-3 animate-spin" /> Carregando empresas...
          </span>
        ) : canChooseMultiple ? (
          <Badge variant="outline" className="text-[10px] border-sky-500/40 text-sky-300">
            {companies.length} empresa(s) disponíve(is)
          </Badge>
        ) : (
          <Badge variant="outline" className="text-[10px] border-emerald-500/40 text-emerald-300">
            Isolado na sua empresa
          </Badge>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <Label className="text-[11px] text-zinc-400 mb-1 block">
            {canChooseMultiple ? 'Selecionar Empresa para Importar/Atualizar *' : 'Empresa de Destino'}
          </Label>
          {canChooseMultiple ? (
            <Select value={selectedCompanyId} onValueChange={handleSelectCompany} disabled={disabled || loading}>
              <SelectTrigger className="bg-zinc-900 border-zinc-700 text-zinc-100 text-xs h-9">
                <SelectValue placeholder="Escolha a empresa de destino..." />
              </SelectTrigger>
              <SelectContent className="bg-zinc-900 border-zinc-700 text-zinc-100 z-[10060]">
                {companies.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name} {c.cnpj ? `— ${c.cnpj}` : '(Sem CNPJ)'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <div className="h-9 px-3 rounded-md bg-zinc-900 border border-zinc-700 flex items-center justify-between text-xs text-zinc-100">
              <span className="truncate font-medium">
                {selectedCompany?.name || currentCompany?.name || 'Empresa Ativa'}
              </span>
            </div>
          )}
        </div>

        <div>
          <Label className="text-[11px] text-zinc-400 mb-1 block">
            {canChooseMultiple ? 'Ou informar CNPJ da empresa' : 'CNPJ Cadastrado da Empresa'}
          </Label>
          <Input
            value={cnpjInput}
            onChange={(e) => handleCnpjChange(e.target.value)}
            placeholder="00.000.000/0000-00"
            maxLength={18}
            disabled={disabled || !canChooseMultiple}
            className={`bg-zinc-900 border-zinc-700 text-zinc-100 font-mono text-xs h-9 ${
              !canChooseMultiple ? 'opacity-80 cursor-not-allowed' : ''
            }`}
          />
        </div>
      </div>

      {selectedCompany && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400 bg-zinc-900/70 px-2.5 py-1.5 rounded border border-zinc-800">
          <span>
            Destino ativo: <strong className="text-zinc-200">{selectedCompany.name}</strong>
          </span>
          <span className="font-mono text-zinc-300">
            CNPJ: {selectedCompany.cnpj || 'Não cadastrado'}
          </span>
        </div>
      )}

      {typedDigits.length === 14 && cnpjLookupMatch && (
        <div className="flex items-center gap-1.5 text-[11px] text-emerald-300">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          Empresa localizada pelo CNPJ: <strong>{cnpjLookupMatch.name}</strong>
        </div>
      )}

      {typedDigits.length === 14 && !cnpjLookupMatch && (
        <div className="flex items-start gap-1.5 text-[11px] text-amber-300">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            {unauthorizedTypedCnpj || !canChooseMultiple
              ? 'Este CNPJ não pertence à empresa vinculada ao seu usuário.'
              : 'CNPJ não encontrado entre as empresas cadastradas no sistema.'}
          </span>
        </div>
      )}
    </div>
  );
};

interface CnpjMismatchConfirmationCardProps {
  info: CnpjMismatchInfo;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const CnpjMismatchConfirmationCard: React.FC<CnpjMismatchConfirmationCardProps> = ({
  info,
  loading = false,
  onCancel,
  onConfirm,
}) => {
  return (
    <div className="p-4 rounded-lg bg-amber-950/50 border border-amber-500/60 space-y-3 text-xs">
      <div className="flex items-start gap-2.5">
        <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1.5">
          <div className="text-sm font-bold text-amber-200">
            CNPJ do arquivo é diferente do CNPJ da empresa selecionada!
          </div>
          <p className="text-zinc-200 leading-relaxed">
            O arquivo enviado contém o CNPJ{' '}
            <strong className="font-mono text-amber-300">
              {info.detectedCnpjs.join(', ')}
            </strong>
            , que é diferente do CNPJ cadastrado para a empresa selecionada{' '}
            <strong className="text-white">{info.targetCompanyName}</strong>{' '}
            (<span className="font-mono text-zinc-300">{info.targetCompanyCnpj || 'sem CNPJ cadastrado'}</span>).
          </p>
          <p className="text-amber-200/90 font-medium">
            Tem certeza que deseja continuar? Ao concordar, os{' '}
            <strong>{info.pendingRecordsCount || 'novos'}</strong> registro(s) encontrado(s) passarão a fazer parte da base de funcionários de{' '}
            <strong className="underline">{info.targetCompanyName}</strong>.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onCancel}
          disabled={loading}
          className="border-zinc-600 text-zinc-200 hover:bg-zinc-800 text-xs"
        >
          Não, alterar empresa / cancelar
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={onConfirm}
          disabled={loading}
          className="bg-amber-600 hover:bg-amber-500 text-white font-semibold text-xs"
        >
          {loading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
              Importando...
            </>
          ) : (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
              Sim, tenho certeza e importar
            </>
          )}
        </Button>
      </div>
    </div>
  );
};
