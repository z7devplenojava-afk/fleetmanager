import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import {
  userFunctionalityService,
  UserFunctionality,
} from '@/services/userFunctionalityService';

interface Props {
  open: boolean;
  onClose: () => void;
  userId: string;
  userName: string;
  onSaved?: () => void;
}

/** Habilita/desabilita funcionalidades da área do usuário (padrão: todas ativas). */
export const UserFunctionalitiesModal: React.FC<Props> = ({
  open,
  onClose,
  userId,
  userName,
  onSaved,
}) => {
  const { toast } = useToast();
  const [items, setItems] = useState<UserFunctionality[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    userFunctionalityService
      .list(userId)
      .then(setItems)
      .catch((error: any) =>
        toast({
          title: 'Erro ao carregar funcionalidades',
          description: error?.response?.data?.error || error?.message,
          variant: 'destructive',
        })
      )
      .finally(() => setLoading(false));
  }, [open, userId, toast]);

  const toggle = (id: string, enabled: boolean) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, enabled } : item)));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const enabled: Record<string, boolean> = {};
      items.forEach((item) => {
        enabled[item.id] = item.enabled;
      });
      const updated = await userFunctionalityService.update(userId, enabled);
      setItems(updated);
      toast({ title: 'Funcionalidades atualizadas', description: `Configuração de ${userName} salva.` });
      onSaved?.();
      onClose();
    } catch (error: any) {
      toast({
        title: 'Erro ao salvar',
        description: error?.response?.data?.error || error?.message,
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const categories = Array.from(new Set(items.map((i) => i.category || 'Geral')));

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto bg-card border-border">
        <DialogHeader>
          <DialogTitle>Funcionalidades de {userName}</DialogTitle>
          <DialogDescription>
            Por padrão todas as funcionalidades do perfil vêm habilitadas. Desmarque as que este usuário não deve ver.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <p className="text-sm text-muted-foreground py-6">Carregando funcionalidades...</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6">
            Nenhuma funcionalidade cadastrada para os perfis deste usuário.
          </p>
        ) : (
          <div className="space-y-5 py-2">
            {categories.map((category) => (
              <div key={category}>
                <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground mb-2">
                  {category}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {items
                    .filter((item) => (item.category || 'Geral') === category)
                    .map((item) => (
                      <label
                        key={item.id}
                        className="flex items-start gap-3 rounded-lg border border-border p-3 cursor-pointer hover:bg-muted/40"
                      >
                        <Checkbox
                          checked={item.enabled}
                          onCheckedChange={(value) => toggle(item.id, Boolean(value))}
                        />
                        <span className="flex flex-col">
                          <span className="text-sm font-medium">{item.name}</span>
                          {item.description && (
                            <span className="text-xs text-muted-foreground">{item.description}</span>
                          )}
                        </span>
                      </label>
                    ))}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-3">
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button onClick={handleSave} disabled={loading || saving}>
            {saving ? 'Salvando...' : 'Salvar funcionalidades'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
