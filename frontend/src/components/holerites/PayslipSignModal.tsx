import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import SignaturePad from '@/components/SignaturePad';
import { holeriteService } from '@/services/holeriteService';
import { useToast } from '@/hooks/use-toast';

interface Props {
  open: boolean;
  onClose: () => void;
  payslipId: string;
  fileName: string;
  signerName?: string;
  onFinished?: () => void;
}

/** Abre o PDF, pergunta se deseja assinar e só permite o download assinado. */
export const PayslipSignModal: React.FC<Props> = ({
  open,
  onClose,
  payslipId,
  fileName,
  signerName,
  onFinished,
}) => {
  const { toast } = useToast();
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [signature, setSignature] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    let url: string | null = null;
    holeriteService
      .downloadHolerite(fileName)
      .then((blob) => {
        url = URL.createObjectURL(blob);
        setPreviewUrl(url);
      })
      .catch(() => {
        toast({ title: 'Erro', description: 'Não foi possível abrir o PDF.', variant: 'destructive' });
      });
    setSignature(null);
    return () => {
      if (url) URL.revokeObjectURL(url);
      setPreviewUrl(null);
    };
  }, [open, fileName, toast]);

  const download = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleSignAndDownload = async () => {
    if (!signature) {
      toast({ title: 'Assinatura pendente', description: 'Desenhe sua assinatura antes de continuar.', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      await holeriteService.signHolerite(payslipId, signature);
      const blob = await holeriteService.downloadSignedHolerite(payslipId);
      download(blob, `holerite_assinado_${fileName}`);
      toast({ title: 'Holerite assinado', description: 'PDF assinado gerado com sucesso.' });
      onFinished?.();
      onClose();
    } catch (error: any) {
      toast({
        title: 'Erro ao assinar',
        description: error?.response?.data?.error || error?.message || 'Tente novamente.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadWithoutSigning = async () => {
    try {
      const blob = await holeriteService.downloadHolerite(fileName);
      download(blob, fileName);
      onClose();
    } catch (error: any) {
      toast({ title: 'Erro ao baixar', description: error?.message, variant: 'destructive' });
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-4xl max-h-[92vh] bg-card border-border flex flex-col">
        <DialogHeader>
          <DialogTitle>Deseja assinar este holerite?</DialogTitle>
          <DialogDescription>
            Você pode assinar digitalmente agora. O download do PDF assinado será liberado após a assinatura.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1 min-h-0">
          <div className="border border-border rounded-lg overflow-hidden bg-white min-h-[420px]">
            {previewUrl ? (
              <iframe src={previewUrl} title="Prévia do holerite" className="w-full h-full min-h-[420px]" />
            ) : (
              <p className="text-sm text-gray-500 p-4">Carregando PDF...</p>
            )}
          </div>

          <div className="space-y-4">
            <div>
              <p className="text-sm font-medium mb-2">Assinatura digital</p>
              <SignaturePad
                onSave={(dataUrl) => setSignature(dataUrl)}
                onClear={() => setSignature(null)}
                signerName={signerName}
                compact
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-3">
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button variant="outline" onClick={handleDownloadWithoutSigning}>
            Baixar sem assinar
          </Button>
          <Button onClick={handleSignAndDownload} disabled={!signature || saving}>
            {saving ? 'Assinando...' : 'Assinar e baixar PDF'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
