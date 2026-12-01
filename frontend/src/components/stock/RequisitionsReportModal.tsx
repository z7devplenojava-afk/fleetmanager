import React, { useMemo, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { MaterialRequisition } from '@/services/materialRequisitionService';
import { useAuth } from '@/contexts/AuthContext';
import {
  Download,
  FileText,
  Printer,
  Package,
  ClipboardList,
  CheckCircle2,
  DollarSign,
} from 'lucide-react';

interface RequisitionsReportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  requisitions: MaterialRequisition[];
  defaultScope?: 'ALL' | 'STANDALONE' | 'WORK_ORDER';
}

const escapeHtml = (val?: string | number | null) =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const formatBRL = (v?: number) =>
  (v ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const formatDateBR = (iso?: string) => {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('pt-BR');
  } catch {
    return iso;
  }
};

export const RequisitionsReportModal: React.FC<RequisitionsReportModalProps> = ({
  open,
  onOpenChange,
  requisitions,
  defaultScope = 'ALL',
}) => {
  const { empresa } = useAuth() as any;

  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [scope, setScope] = useState<'ALL' | 'STANDALONE' | 'WORK_ORDER'>(defaultScope);
  const [statusGroup, setStatusGroup] = useState<'ALL' | 'DELIVERED' | 'PENDING'>('ALL');

  React.useEffect(() => {
    if (open) {
      setScope(defaultScope);
    }
  }, [open, defaultScope]);

  const filtered = useMemo(() => {
    return requisitions.filter((r) => {
      const isStandalone = r.standalone === true || !r.workOrderId;
      if (scope === 'STANDALONE' && !isStandalone) return false;
      if (scope === 'WORK_ORDER' && isStandalone) return false;

      if (statusGroup === 'DELIVERED' && r.status !== 'INSTALLED_COMPLETED') return false;
      if (statusGroup === 'PENDING' && ['INSTALLED_COMPLETED', 'REJECTED', 'CANCELLED'].includes(r.status)) return false;

      if (startDate && r.createdAt) {
        const d = r.createdAt.slice(0, 10);
        if (d < startDate) return false;
      }
      if (endDate && r.createdAt) {
        const d = r.createdAt.slice(0, 10);
        if (d > endDate) return false;
      }
      return true;
    });
  }, [requisitions, scope, statusGroup, startDate, endDate]);

  const summary = useMemo(() => {
    let totalUnits = 0;
    let totalCost = 0;
    let standaloneCount = 0;
    let deliveredCount = 0;

    const byItemMap = new Map<
      string,
      { itemName: string; itemCode: string; unit: string; reqCount: number; totalQty: number; totalCost: number }
    >();

    filtered.forEach((r) => {
      const qty = Number(r.quantity) || 0;
      const cost = Number(r.estimatedTotalCost ?? r.totalAmount ?? 0) || 0;
      totalUnits += qty;
      totalCost += cost;
      if (r.standalone === true || !r.workOrderId) standaloneCount += 1;
      if (r.status === 'INSTALLED_COMPLETED') deliveredCount += 1;

      const key = `${(r.itemCode || '').toLowerCase()}::${(r.itemName || '').toLowerCase()}`;
      const cur = byItemMap.get(key) || {
        itemName: r.itemName || 'Item sem nome',
        itemCode: r.itemCode || '—',
        unit: r.unit || 'UN',
        reqCount: 0,
        totalQty: 0,
        totalCost: 0,
      };
      cur.reqCount += 1;
      cur.totalQty += qty;
      cur.totalCost += cost;
      byItemMap.set(key, cur);
    });

    const groupedItems = Array.from(byItemMap.values()).sort((a, b) => b.totalQty - a.totalQty);
    return {
      totalRequisitions: filtered.length,
      standaloneCount,
      workOrderCount: filtered.length - standaloneCount,
      deliveredCount,
      totalUnits,
      totalCost,
      groupedItems,
    };
  }, [filtered]);

  const scopeLabel =
    scope === 'STANDALONE'
      ? 'Requisições Avulsas (Sem OS)'
      : scope === 'WORK_ORDER'
      ? 'Requisições Vinculadas a OS'
      : 'Todas as Requisições (Avulsas e OS)';

  const handlePrintPdf = () => {
    const companyName = empresa?.nomeFantasia || empresa?.razaoSocial || empresa?.name || 'Almoxarifado & Frota';
    const periodLabel =
      startDate || endDate
        ? `${startDate ? formatDateBR(startDate) : 'Início'} até ${endDate ? formatDateBR(endDate) : 'Hoje'}`
        : 'Todo o período';

    const groupedRowsHtml = summary.groupedItems
      .map(
        (it) => `
        <tr>
          <td>${escapeHtml(it.itemCode)}</td>
          <td><strong>${escapeHtml(it.itemName)}</strong></td>
          <td style="text-align:center">${it.reqCount}</td>
          <td style="text-align:right"><strong>${it.totalQty} ${escapeHtml(it.unit)}</strong></td>
          <td style="text-align:right">${formatBRL(it.totalCost)}</td>
        </tr>`
      )
      .join('');

    const detailRowsHtml = filtered
      .map((r) => {
        const isAvulsa = r.standalone === true || !r.workOrderId;
        const cost = Number(r.estimatedTotalCost ?? r.totalAmount ?? 0) || 0;
        return `
        <tr>
          <td style="font-family:monospace">${escapeHtml(r.requisitionNumber)}</td>
          <td>${formatDateBR(r.createdAt)}</td>
          <td>${isAvulsa ? 'Avulsa' : escapeHtml(r.workOrderNumber || 'OS')}</td>
          <td>${escapeHtml(r.vehiclePlate || 'Geral')}</td>
          <td><strong>${escapeHtml(r.itemName)}</strong>${r.itemCode ? `<br/><small style="color:#555">Cód: ${escapeHtml(r.itemCode)}</small>` : ''}</td>
          <td style="text-align:right">${r.quantity} ${escapeHtml(r.unit || 'UN')}</td>
          <td>${escapeHtml(r.requesterName || '—')}</td>
          <td>${escapeHtml(r.receivedByName || '—')}</td>
          <td>${escapeHtml(r.statusDescription || r.status)}</td>
          <td style="text-align:right">${cost > 0 ? formatBRL(cost) : '—'}</td>
        </tr>`;
      })
      .join('');

    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Relatório de Requisições ao Almoxarifado</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; font-family: Arial, Helvetica, sans-serif; }
    body { color: #111; margin: 0; padding: 0; font-size: 11px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #1e293b; padding-bottom: 8px; margin-bottom: 12px; }
    .header h1 { margin: 0; font-size: 16px; color: #0f172a; }
    .header p { margin: 2px 0 0; font-size: 11px; color: #475569; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
    .kpi { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; background: #f8fafc; }
    .kpi-label { font-size: 10px; text-transform: uppercase; color: #64748b; }
    .kpi-val { font-size: 16px; font-weight: bold; color: #0f172a; margin-top: 2px; }
    h2 { font-size: 13px; margin: 14px 0 6px; color: #0f172a; border-left: 3px solid #d97706; padding-left: 6px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 6px; text-align: left; vertical-align: top; }
    th { background: #1e293b; color: #fff; font-size: 10px; text-transform: uppercase; }
    tr:nth-child(even) td { background: #f8fafc; }
    .footer { margin-top: 12px; font-size: 10px; color: #64748b; display: flex; justify-content: space-between; border-top: 1px solid #cbd5e1; padding-top: 6px; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>${escapeHtml(companyName)}</h1>
      <p><strong>Relatório de Requisições ao Almoxarifado</strong> — ${escapeHtml(scopeLabel)}</p>
    </div>
    <div style="text-align:right">
      <p><strong>Período:</strong> ${escapeHtml(periodLabel)}</p>
      <p><strong>Emitido em:</strong> ${new Date().toLocaleString('pt-BR')}</p>
    </div>
  </div>

  <div class="kpis">
    <div class="kpi">
      <div class="kpi-label">Total de Requisições</div>
      <div class="kpi-val">${summary.totalRequisitions}</div>
      <div style="font-size:10px;color:#475569">${summary.standaloneCount} avulsa(s) · ${summary.workOrderCount} de OS</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Total de Unidades Requisitadas</div>
      <div class="kpi-val">${summary.totalUnits}</div>
      <div style="font-size:10px;color:#475569">${summary.groupedItems.length} item(ns) distinto(s)</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Entregues / Baixadas no Estoque</div>
      <div class="kpi-val">${summary.deliveredCount}</div>
      <div style="font-size:10px;color:#475569">de ${summary.totalRequisitions} requisição(ões)</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Custo Total Estimado</div>
      <div class="kpi-val">${formatBRL(summary.totalCost)}</div>
      <div style="font-size:10px;color:#475569">Baseado no estoque/OC</div>
    </div>
  </div>

  <h2>Resumo Consolidado por Item Requisitado</h2>
  <table>
    <thead>
      <tr>
        <th style="width:14%">Código</th>
        <th>Item / Material</th>
        <th style="width:14%;text-align:center">Nº Requisições</th>
        <th style="width:16%;text-align:right">Quantidade Total</th>
        <th style="width:16%;text-align:right">Custo Estimado</th>
      </tr>
    </thead>
    <tbody>
      ${groupedRowsHtml || '<tr><td colspan="5" style="text-align:center">Nenhum item encontrado</td></tr>'}
    </tbody>
  </table>

  <h2>Detalhamento das Requisições</h2>
  <table>
    <thead>
      <tr>
        <th>Nº Req.</th>
        <th>Data</th>
        <th>Tipo / OS</th>
        <th>Veículo</th>
        <th>Item Requisitado</th>
        <th style="text-align:right">Qtd</th>
        <th>Solicitante</th>
        <th>Recebedor</th>
        <th>Status</th>
        <th style="text-align:right">Custo</th>
      </tr>
    </thead>
    <tbody>
      ${detailRowsHtml || '<tr><td colspan="10" style="text-align:center">Nenhuma requisição no filtro selecionado</td></tr>'}
    </tbody>
  </table>

  <div class="footer">
    <span>FluxBus — Gestão de Frotas & Almoxarifado</span>
    <span>Total: ${summary.totalRequisitions} requisição(ões) · ${summary.totalUnits} unidade(s)</span>
  </div>
</body>
</html>`;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();

    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        setTimeout(() => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 1500);
      }
    }, 300);
  };

  const handleExportCsv = () => {
    const headers = [
      'Numero Requisicao',
      'Data',
      'Tipo',
      'OS',
      'Veiculo',
      'Item',
      'Codigo',
      'Quantidade',
      'Unidade',
      'Urgencia',
      'Solicitante',
      'Recebedor',
      'Status',
      'Justificativa',
      'Custo Estimado (R$)',
    ];
    const rows = filtered.map((r) => {
      const isAvulsa = r.standalone === true || !r.workOrderId;
      const cost = Number(r.estimatedTotalCost ?? r.totalAmount ?? 0) || 0;
      return [
        r.requisitionNumber || '',
        formatDateBR(r.createdAt),
        isAvulsa ? 'Avulsa' : 'Ordem de Servico',
        r.workOrderNumber || '',
        r.vehiclePlate || '',
        r.itemName || '',
        r.itemCode || '',
        String(r.quantity ?? 0),
        r.unit || 'UN',
        r.urgency || 'NORMAL',
        r.requesterName || '',
        r.receivedByName || '',
        r.statusDescription || r.status || '',
        (r.justification || '').replace(/[\r\n]+/g, ' '),
        cost.toFixed(2).replace('.', ','),
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(';');
    });

    const csv = '\uFEFF' + [headers.join(';'), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `relatorio-requisicoes-almoxarifado-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-seguranca-graphite border border-gray-600 text-seguranca-lightgray max-w-4xl max-h-[92vh] overflow-y-auto shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold flex items-center gap-2 text-white">
            <FileText className="h-5 w-5 text-seguranca-yellow" />
            Relatório de Requisições ao Almoxarifado
          </DialogTitle>
          <DialogDescription className="text-gray-400 text-xs">
            Acompanhe quantas requisições foram feitas, quais itens foram solicitados/baixados e exporte em PDF ou Excel (CSV).
          </DialogDescription>
        </DialogHeader>

        {/* Filtros do Relatório */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-3 rounded-lg bg-seguranca-black/60 border border-gray-700">
          <div>
            <Label className="text-xs text-gray-300 mb-1 block">Data Inicial</Label>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="bg-seguranca-graphite border-gray-600 text-xs text-white"
            />
          </div>
          <div>
            <Label className="text-xs text-gray-300 mb-1 block">Data Final</Label>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="bg-seguranca-graphite border-gray-600 text-xs text-white"
            />
          </div>
          <div>
            <Label className="text-xs text-gray-300 mb-1 block">Tipo de Requisição</Label>
            <Select value={scope} onValueChange={(v: any) => setScope(v)}>
              <SelectTrigger className="bg-seguranca-graphite border-gray-600 text-xs text-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-seguranca-graphite border-gray-600 text-white">
                <SelectItem value="ALL">Todas (Avulsas + OS)</SelectItem>
                <SelectItem value="STANDALONE">Somente Avulsas (Sem OS)</SelectItem>
                <SelectItem value="WORK_ORDER">Somente com OS</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-gray-300 mb-1 block">Situação</Label>
            <Select value={statusGroup} onValueChange={(v: any) => setStatusGroup(v)}>
              <SelectTrigger className="bg-seguranca-graphite border-gray-600 text-xs text-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-seguranca-graphite border-gray-600 text-white">
                <SelectItem value="ALL">Todos os Status</SelectItem>
                <SelectItem value="DELIVERED">Entregues / Baixadas</SelectItem>
                <SelectItem value="PENDING">Em Aberto / Pendentes</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* KPIs do Relatório */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="p-3 rounded-lg bg-seguranca-black/70 border border-gray-700">
            <div className="text-[11px] text-gray-400 flex items-center gap-1.5">
              <ClipboardList className="h-3.5 w-3.5 text-seguranca-yellow" />
              Total de Requisições
            </div>
            <div className="text-2xl font-bold text-white mt-1">{summary.totalRequisitions}</div>
            <div className="text-[11px] text-gray-400">
              {summary.standaloneCount} avulsa(s) · {summary.workOrderCount} OS
            </div>
          </div>
          <div className="p-3 rounded-lg bg-seguranca-black/70 border border-gray-700">
            <div className="text-[11px] text-gray-400 flex items-center gap-1.5">
              <Package className="h-3.5 w-3.5 text-blue-400" />
              Unidades Requisitadas
            </div>
            <div className="text-2xl font-bold text-blue-400 mt-1">{summary.totalUnits}</div>
            <div className="text-[11px] text-gray-400">{summary.groupedItems.length} item(ns) distinto(s)</div>
          </div>
          <div className="p-3 rounded-lg bg-seguranca-black/70 border border-gray-700">
            <div className="text-[11px] text-gray-400 flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              Baixadas no Estoque
            </div>
            <div className="text-2xl font-bold text-emerald-400 mt-1">{summary.deliveredCount}</div>
            <div className="text-[11px] text-gray-400">Entregas concluídas</div>
          </div>
          <div className="p-3 rounded-lg bg-seguranca-black/70 border border-gray-700">
            <div className="text-[11px] text-gray-400 flex items-center gap-1.5">
              <DollarSign className="h-3.5 w-3.5 text-amber-400" />
              Custo Estimado
            </div>
            <div className="text-xl font-bold text-amber-300 mt-1">{formatBRL(summary.totalCost)}</div>
            <div className="text-[11px] text-gray-400">Total no período</div>
          </div>
        </div>

        {/* Tabela consolidada por Item */}
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-seguranca-yellow">
            Itens Requisitados (Consolidado)
          </h4>
          <div className="bg-seguranca-black border border-gray-700 rounded-lg overflow-x-auto max-h-56">
            <table className="w-full text-xs">
              <thead className="bg-seguranca-graphite/90 text-gray-400 sticky top-0">
                <tr>
                  <th className="p-2.5 text-left">Código</th>
                  <th className="p-2.5 text-left">Item / Material</th>
                  <th className="p-2.5 text-center">Nº Requisições</th>
                  <th className="p-2.5 text-right">Qtd Total</th>
                  <th className="p-2.5 text-right">Custo Estimado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {summary.groupedItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-gray-400">
                      Nenhuma requisição encontrada para os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  summary.groupedItems.map((it, idx) => (
                    <tr key={`${it.itemCode}-${idx}`} className="hover:bg-seguranca-graphite/40">
                      <td className="p-2.5 font-mono text-gray-400">{it.itemCode}</td>
                      <td className="p-2.5 font-medium text-white">{it.itemName}</td>
                      <td className="p-2.5 text-center">
                        <Badge variant="outline" className="border-gray-600 text-gray-200">
                          {it.reqCount}
                        </Badge>
                      </td>
                      <td className="p-2.5 text-right font-semibold text-emerald-400">
                        {it.totalQty} {it.unit}
                      </td>
                      <td className="p-2.5 text-right text-amber-300">{formatBRL(it.totalCost)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Prévia das Requisições */}
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-300">
            Lista Detalhada ({filtered.length} registro(s))
          </h4>
          <div className="bg-seguranca-black border border-gray-700 rounded-lg overflow-x-auto max-h-60">
            <table className="w-full text-xs">
              <thead className="bg-seguranca-graphite/90 text-gray-400 sticky top-0">
                <tr>
                  <th className="p-2 text-left">Nº Req</th>
                  <th className="p-2 text-left">Data</th>
                  <th className="p-2 text-left">Tipo / OS</th>
                  <th className="p-2 text-left">Veículo</th>
                  <th className="p-2 text-left">Item</th>
                  <th className="p-2 text-right">Qtd</th>
                  <th className="p-2 text-left">Solicitante</th>
                  <th className="p-2 text-left">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-gray-400">
                      Sem registros no período.
                    </td>
                  </tr>
                ) : (
                  filtered.map((r) => {
                    const isAvulsa = r.standalone === true || !r.workOrderId;
                    return (
                      <tr key={r.id} className="hover:bg-seguranca-graphite/40">
                        <td className="p-2 font-mono text-white">{r.requisitionNumber}</td>
                        <td className="p-2 text-gray-400">{formatDateBR(r.createdAt)}</td>
                        <td className="p-2">
                          {isAvulsa ? (
                            <Badge className="bg-emerald-600/20 text-emerald-300 border border-emerald-500/40 text-[10px]">
                              Avulsa
                            </Badge>
                          ) : (
                            <span className="font-mono text-amber-300">{r.workOrderNumber || 'OS'}</span>
                          )}
                        </td>
                        <td className="p-2 text-gray-300">{r.vehiclePlate || 'Geral'}</td>
                        <td className="p-2 font-medium text-white">{r.itemName}</td>
                        <td className="p-2 text-right text-emerald-400 font-semibold">
                          {r.quantity} {r.unit || 'UN'}
                        </td>
                        <td className="p-2 text-gray-300">{r.requesterName || '—'}</td>
                        <td className="p-2 text-gray-300">{r.statusDescription || r.status}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <DialogFooter className="gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="border-gray-600 text-gray-300 hover:bg-seguranca-black"
          >
            Fechar
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="border-emerald-500/60 text-emerald-300 hover:bg-emerald-500/15"
          >
            <Download className="h-4 w-4 mr-1.5" />
            Exportar Excel (CSV)
          </Button>
          <Button
            type="button"
            onClick={handlePrintPdf}
            disabled={filtered.length === 0}
            className="bg-seguranca-yellow text-black hover:bg-yellow-500 font-semibold"
          >
            <Printer className="h-4 w-4 mr-1.5" />
            Imprimir / Salvar PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default RequisitionsReportModal;
