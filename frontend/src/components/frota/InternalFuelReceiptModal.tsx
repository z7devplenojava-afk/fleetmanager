import React, { useMemo, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Printer, FileText, Receipt, Scissors } from 'lucide-react';

export interface InternalFuelReceiptData {
  fuelRecordId?: string;
  fuelCode?: string;
  date: string;
  garageName?: string;
  pumpName?: string;
  tankName?: string;
  responsibleName?: string;
  vehiclePlate: string;
  vehicleBrand?: string;
  vehicleModel?: string;
  clientName?: string;
  obraName?: string;
  fuelType: string;
  initialMileage?: number;
  mileage: number;
  liters: number;
  dieselPricePerLiter?: number;
  dieselCost?: number;
  hasArla?: boolean;
  arlaLiters?: number;
  arlaPricePerLiter?: number;
  arlaCost?: number;
  totalCost?: number;
  notes?: string;
  companyName?: string;
  companyCnpj?: string;
}

interface InternalFuelReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: InternalFuelReceiptData | null;
}

const escapeHtml = (value?: string | number | null): string => {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

const formatCurrency = (val: number): string =>
  `R$ ${val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const formatLiters = (val: number, minDecimals = 2): string =>
  `${val.toLocaleString('pt-BR', { minimumFractionDigits: minDecimals, maximumFractionDigits: 2 })} L`;

export const InternalFuelReceiptModal: React.FC<InternalFuelReceiptModalProps> = ({
  isOpen,
  onClose,
  data,
}) => {
  const [printFormat, setPrintFormat] = useState<'A4' | 'THERMAL_80MM'>('A4');

  const receiptCode = useMemo(() => {
    if (!data) return '';
    if (data.fuelCode) return data.fuelCode;
    if (data.fuelRecordId) return data.fuelRecordId.substring(0, 8).toUpperCase();
    return `INT-${Math.floor(100000 + Math.random() * 900000)}`;
  }, [data?.fuelCode, data?.fuelRecordId, data?.vehiclePlate, data?.date]);

  if (!data) return null;

  const kmTraveled =
    data.mileage && data.initialMileage && data.mileage > data.initialMileage
      ? data.mileage - data.initialMileage
      : null;

  const dieselTotal =
    data.dieselCost || (data.dieselPricePerLiter && data.liters ? data.liters * data.dieselPricePerLiter : 0);
  const arlaTotal =
    data.arlaCost || (data.arlaPricePerLiter && data.arlaLiters ? data.arlaLiters * data.arlaPricePerLiter : 0);
  const grandTotal = data.totalCost && data.totalCost > 0 ? data.totalCost : dieselTotal + arlaTotal;

  const formattedDate = data.date
    ? new Date(data.date + (data.date.includes('T') ? '' : 'T12:00:00')).toLocaleDateString('pt-BR')
    : new Date().toLocaleDateString('pt-BR');

  const companyName = data.companyName || 'VIAÇÃO SÃO SILVESTRE S.A.';
  const garageLabel = data.garageName || 'Garagem';
  const pumpTankLabel = `${data.pumpName || 'Bomba Diesel 01'}${data.tankName ? ` (${data.tankName})` : ''}`;
  const fuelLabel = data.fuelType === 'DIESEL' ? 'Óleo Diesel S10' : data.fuelType;
  const hasArlaRow = Boolean(data.hasArla && data.arlaLiters && data.arlaLiters > 0);
  const totalDisplay =
    grandTotal > 0
      ? formatCurrency(grandTotal)
      : formatLiters(data.liters + (data.arlaLiters || 0), 2);

  const buildA4ViaHtml = (viaTitle: string) => `
    <div class="via">
      <div class="via-header">
        <div>
          <div class="company-name">${escapeHtml(companyName)}</div>
          <div class="subtitle">SISTEMA INTEGRADO DE GESTÃO DE FROTAS — FLUXBUS</div>
          <div class="doc-title">COMPROVANTE DE ABASTECIMENTO INTERNO</div>
        </div>
        <div class="header-right">
          <div class="via-badge">${escapeHtml(viaTitle)}</div>
          <div class="code">CÓD: ${escapeHtml(receiptCode)}</div>
          <div class="date">Data: ${escapeHtml(formattedDate)}</div>
        </div>
      </div>

      <div class="info-grid">
        <div><strong>Garagem:</strong> ${escapeHtml(garageLabel)}</div>
        <div><strong>Bomba / Tanque:</strong> ${escapeHtml(pumpTankLabel)}</div>
        <div>
          <strong>Veículo:</strong> <span class="plate">${escapeHtml(data.vehiclePlate)}</span>${
            data.vehicleBrand || data.vehicleModel
              ? ` — ${escapeHtml(`${data.vehicleBrand || ''} ${data.vehicleModel || ''}`.trim())}`
              : ''
          }
        </div>
        <div><strong>Responsável / Motorista:</strong> ${escapeHtml(data.responsibleName || 'Não Informado')}</div>
        <div><strong>Cliente:</strong> ${escapeHtml(data.clientName || '—')}</div>
        <div><strong>Obra / Setor:</strong> ${escapeHtml(data.obraName || '—')}</div>
      </div>

      <div class="km-grid">
        <div>
          <span class="km-label">KM ANTERIOR</span>
          <span class="km-val">${data.initialMileage ? `${data.initialMileage.toLocaleString('pt-BR')} km` : '—'}</span>
        </div>
        <div>
          <span class="km-label">KM ATUAL (ABAST.)</span>
          <span class="km-val km-blue">${data.mileage ? `${data.mileage.toLocaleString('pt-BR')} km` : '—'}</span>
        </div>
        <div>
          <span class="km-label">KM RODADO</span>
          <span class="km-val km-green">${kmTraveled !== null ? `+${kmTraveled.toLocaleString('pt-BR')} km` : '—'}</span>
        </div>
      </div>

      <table class="items-table">
        <thead>
          <tr>
            <th>Item / Combustível</th>
            <th class="num">Qtd (Litros)</th>
            <th class="num">Preço/L (R$)</th>
            <th class="num">Subtotal (R$)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>${escapeHtml(fuelLabel)}</strong></td>
            <td class="num mono"><strong>${escapeHtml(formatLiters(data.liters, 2))}</strong></td>
            <td class="num mono">${data.dieselPricePerLiter ? escapeHtml(formatCurrency(data.dieselPricePerLiter)) : '—'}</td>
            <td class="num mono">${dieselTotal > 0 ? escapeHtml(formatCurrency(dieselTotal)) : '—'}</td>
          </tr>
          ${
            hasArlaRow
              ? `<tr class="arla-row">
                  <td><strong>Aditivo ARLA 32 (Conjugado)</strong></td>
                  <td class="num mono"><strong>${escapeHtml(formatLiters(data.arlaLiters || 0, 1))}</strong></td>
                  <td class="num mono">${data.arlaPricePerLiter ? escapeHtml(formatCurrency(data.arlaPricePerLiter)) : '—'}</td>
                  <td class="num mono">${arlaTotal > 0 ? escapeHtml(formatCurrency(arlaTotal)) : '—'}</td>
                </tr>`
              : ''
          }
          <tr class="total-row">
            <td colspan="3">TOTAL CONSOLIDADO</td>
            <td class="num mono total-val">${escapeHtml(totalDisplay)}</td>
          </tr>
        </tbody>
      </table>

      ${
        data.notes
          ? `<div class="notes"><strong>Obs:</strong> ${escapeHtml(data.notes)}</div>`
          : ''
      }

      <div class="signatures">
        <div class="sig-box">
          <div class="sig-line"></div>
          <div class="sig-title">Abastecedor / Resp. Garagem</div>
          <div class="sig-sub">${escapeHtml(data.responsibleName || 'Visto')}</div>
        </div>
        <div class="sig-box">
          <div class="sig-line"></div>
          <div class="sig-title">Motorista / Condutor</div>
          <div class="sig-sub">${escapeHtml(data.vehiclePlate)}</div>
        </div>
      </div>
    </div>
  `;

  const buildPrintHtml = (format: 'A4' | 'THERMAL_80MM'): string => {
    if (format === 'A4') {
      return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Comprovante de Abastecimento Interno - ${escapeHtml(receiptCode)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 8mm 10mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #111827;
      background: #ffffff;
      font-size: 11px;
      line-height: 1.35;
    }
    .sheet {
      width: 100%;
    }
    .via {
      border: 1px solid #9ca3af;
      border-radius: 6px;
      padding: 12px 14px;
      background: #ffffff;
      page-break-inside: avoid;
    }
    .via-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 1.5px solid #6b7280;
      padding-bottom: 7px;
      margin-bottom: 8px;
      gap: 12px;
    }
    .company-name {
      font-size: 13px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      color: #111827;
    }
    .subtitle {
      font-size: 9px;
      color: #4b5563;
      margin-top: 1px;
    }
    .doc-title {
      font-size: 9.5px;
      font-weight: 600;
      color: #374151;
      margin-top: 1px;
    }
    .header-right {
      text-align: right;
      flex-shrink: 0;
    }
    .via-badge {
      display: inline-block;
      background: #e5e7eb;
      border: 1px solid #9ca3af;
      border-radius: 4px;
      padding: 2px 7px;
      font-size: 9px;
      font-weight: 700;
      text-transform: uppercase;
      color: #1f2937;
    }
    .code {
      font-size: 10px;
      font-weight: 700;
      color: #1f2937;
      margin-top: 4px;
    }
    .date {
      font-size: 9.5px;
      color: #4b5563;
    }
    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 4px 14px;
      background: #f9fafb;
      border: 1px solid #d1d5db;
      border-radius: 4px;
      padding: 7px 10px;
      margin-bottom: 8px;
      font-size: 10.5px;
    }
    .plate {
      font-weight: 700;
      color: #030712;
    }
    .km-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      text-align: center;
      background: #f3f4f6;
      border: 1px solid #9ca3af;
      border-radius: 4px;
      padding: 6px 8px;
      margin-bottom: 8px;
    }
    .km-label {
      display: block;
      font-size: 8.5px;
      color: #4b5563;
      text-transform: uppercase;
      font-weight: 600;
    }
    .km-val {
      display: block;
      font-family: "Courier New", Consolas, monospace;
      font-size: 11px;
      font-weight: 700;
      color: #111827;
      margin-top: 1px;
    }
    .km-blue { color: #1e3a8a; }
    .km-green { color: #065f46; }
    .items-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 8px;
      font-size: 10.5px;
    }
    .items-table th,
    .items-table td {
      border: 1px solid #d1d5db;
      padding: 5px 8px;
    }
    .items-table thead th {
      background: #e5e7eb;
      color: #1f2937;
      font-weight: 700;
      text-align: left;
    }
    .items-table .num {
      text-align: right;
    }
    .mono {
      font-family: "Courier New", Consolas, monospace;
    }
    .arla-row td {
      background: #eff6ff;
      color: #1e3a8a;
    }
    .total-row td {
      background: #f3f4f6;
      border-top: 1.5px solid #6b7280;
      font-weight: 700;
      text-transform: uppercase;
    }
    .total-val {
      font-size: 12px;
      color: #030712;
    }
    .notes {
      background: #f9fafb;
      border: 1px solid #d1d5db;
      border-radius: 4px;
      padding: 5px 8px;
      font-size: 9.5px;
      color: #374151;
      margin-bottom: 8px;
    }
    .signatures {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 28px;
      border-top: 1px solid #d1d5db;
      padding-top: 22px;
      margin-top: 10px;
      text-align: center;
    }
    .sig-line {
      border-bottom: 1px solid #4b5563;
      width: 82%;
      margin: 0 auto 4px auto;
    }
    .sig-title {
      font-size: 9.5px;
      font-weight: 700;
      color: #1f2937;
    }
    .sig-sub {
      font-size: 9px;
      color: #4b5563;
    }
    .cut-line {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 12px 0;
    }
    .cut-line::before {
      content: "";
      border-top: 1.5px dashed #6b7280;
      width: 100%;
    }
    .cut-label {
      position: absolute;
      background: #ffffff;
      padding: 0 10px;
      font-family: "Courier New", Consolas, monospace;
      font-size: 9px;
      color: #4b5563;
      text-transform: uppercase;
      letter-spacing: 0.6px;
    }
  </style>
</head>
<body>
  <div class="sheet">
    ${buildA4ViaHtml('1ª VIA — CONTROLE DA GARAGEM / ALMOXARIFADO')}
    <div class="cut-line">
      <span class="cut-label">✂ DESTACAR AQUI (2 VIAS)</span>
    </div>
    ${buildA4ViaHtml('2ª VIA — MOTORISTA / CONTROLE DE VEÍCULO')}
  </div>
</body>
</html>`;
    }

    // Formato Cupom Térmico 80mm
    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Cupom Abastecimento - ${escapeHtml(receiptCode)}</title>
  <style>
    @page {
      size: 80mm auto;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      width: 80mm;
      margin: 0 auto;
      padding: 3mm 4mm 6mm 4mm;
      background: #ffffff;
      color: #000000;
      font-family: "Courier New", Consolas, monospace;
      font-size: 11px;
      line-height: 1.3;
    }
    .center { text-align: center; }
    .bold { font-weight: 700; }
    .upper { text-transform: uppercase; }
    .sep {
      border-top: 1px dashed #000000;
      margin: 6px 0;
    }
    .row {
      display: flex;
      justify-content: space-between;
      gap: 6px;
      margin-bottom: 2px;
    }
    .row .val {
      text-align: right;
      word-break: break-word;
    }
    .items-head {
      display: flex;
      justify-content: space-between;
      font-weight: 700;
      border-bottom: 1px solid #000000;
      padding-bottom: 3px;
      margin-bottom: 4px;
    }
    .total-line {
      display: flex;
      justify-content: space-between;
      font-weight: 700;
      font-size: 12px;
      border-top: 1px solid #000000;
      padding-top: 4px;
      margin-top: 4px;
    }
    .sig-block {
      margin-top: 22px;
      text-align: center;
    }
    .sig-bar {
      border-bottom: 1px solid #000000;
      width: 80%;
      margin: 0 auto 3px auto;
    }
    .small { font-size: 9.5px; }
    .tiny { font-size: 8.5px; margin-top: 8px; }
  </style>
</head>
<body>
  <div class="center">
    <div class="bold upper" style="font-size:12px;">${escapeHtml(companyName)}</div>
    <div class="small">GESTÃO INTEGRADA DE FROTAS</div>
    <div class="bold small" style="margin-top:4px;">*** RECIBO DE ABASTECIMENTO ***</div>
    <div class="small">CÓD: ${escapeHtml(receiptCode)}</div>
    <div class="small">DATA: ${escapeHtml(formattedDate)}</div>
  </div>

  <div class="sep"></div>

  <div class="row"><span>GARAGEM:</span><span class="val bold">${escapeHtml(garageLabel)}</span></div>
  <div class="row"><span>BOMBA:</span><span class="val">${escapeHtml(data.pumpName || 'Bomba 01')}</span></div>
  ${data.tankName ? `<div class="row"><span>TANQUE:</span><span class="val">${escapeHtml(data.tankName)}</span></div>` : ''}
  <div class="row"><span>VEÍCULO:</span><span class="val bold">${escapeHtml(data.vehiclePlate)}</span></div>
  <div class="row"><span>CONDUTOR:</span><span class="val">${escapeHtml(data.responsibleName || 'N/I')}</span></div>
  ${data.clientName ? `<div class="row"><span>CLIENTE:</span><span class="val">${escapeHtml(data.clientName)}</span></div>` : ''}
  ${data.obraName ? `<div class="row"><span>OBRA/SETOR:</span><span class="val">${escapeHtml(data.obraName)}</span></div>` : ''}

  <div class="sep"></div>

  <div class="row small">
    <span>KM ANT: ${data.initialMileage ? data.initialMileage.toLocaleString('pt-BR') : '—'}</span>
    <span>KM ATUAL: ${data.mileage ? data.mileage.toLocaleString('pt-BR') : '—'}</span>
  </div>
  ${kmTraveled !== null ? `<div class="small bold">KM RODADO: +${kmTraveled.toLocaleString('pt-BR')} km</div>` : ''}

  <div class="sep"></div>

  <div class="items-head">
    <span>ITEM</span>
    <span>QTD</span>
    <span>TOTAL</span>
  </div>
  <div class="row">
    <span>${escapeHtml(fuelLabel)}</span>
    <span>${escapeHtml(formatLiters(data.liters, 2))}</span>
    <span>${dieselTotal > 0 ? escapeHtml(formatCurrency(dieselTotal)) : '—'}</span>
  </div>
  ${
    hasArlaRow
      ? `<div class="row">
          <span>ARLA 32</span>
          <span>${escapeHtml(formatLiters(data.arlaLiters || 0, 1))}</span>
          <span>${arlaTotal > 0 ? escapeHtml(formatCurrency(arlaTotal)) : '—'}</span>
        </div>`
      : ''
  }
  <div class="total-line">
    <span>TOTAL:</span>
    <span>${escapeHtml(totalDisplay)}</span>
  </div>

  ${data.notes ? `<div class="sep"></div><div class="small">OBS: ${escapeHtml(data.notes)}</div>` : ''}

  <div class="sep"></div>

  <div class="sig-block">
    <div class="sig-bar"></div>
    <div class="small">VISTO ABASTECEDOR</div>
  </div>
  <div class="sig-block">
    <div class="sig-bar"></div>
    <div class="small">VISTO MOTORISTA (${escapeHtml(data.vehiclePlate)})</div>
  </div>
  <div class="center tiny">FluxBus Fleet Management</div>
</body>
</html>`;
  };

  const handlePrint = () => {
    const html = buildPrintHtml(printFormat);

    // Impressão via iframe oculto dedicado: isola o layout de impressão do modal Radix,
    // aplica @page correto (A4 ou 80mm) e nunca é bloqueada por bloqueador de pop-ups.
    const existingFrame = document.getElementById('fluxbus-fuel-receipt-print-frame');
    if (existingFrame) {
      existingFrame.remove();
    }

    const iframe = document.createElement('iframe');
    iframe.id = 'fluxbus-fuel-receipt-print-frame';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const frameDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!frameDoc || !iframe.contentWindow) {
      iframe.remove();
      return;
    }

    frameDoc.open();
    frameDoc.write(html);
    frameDoc.close();

    const triggerPrint = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        setTimeout(() => {
          iframe.remove();
        }, 1500);
      }
    };

    if (iframe.contentWindow.document.readyState === 'complete') {
      setTimeout(triggerPrint, 120);
    } else {
      iframe.onload = () => setTimeout(triggerPrint, 120);
    }
  };

  const renderReceiptContent = (viaTitle: string) => (
    <div className="receipt-via border border-gray-300 rounded p-4 bg-white text-black text-xs leading-relaxed">
      {/* Cabeçalho */}
      <div className="flex justify-between items-start gap-3 border-b border-gray-400 pb-2 mb-2">
        <div>
          <h2 className="font-bold text-sm tracking-wide text-gray-900 uppercase">
            {companyName}
          </h2>
          <p className="text-[10px] text-gray-600">SISTEMA INTEGRADO DE GESTÃO DE FROTAS — FLUXBUS</p>
          <p className="text-[10px] text-gray-500 font-medium">COMPROVANTE DE ABASTECIMENTO INTERNO</p>
        </div>
        <div className="text-right shrink-0">
          <span className="inline-block bg-gray-200 border border-gray-400 font-bold px-2 py-0.5 rounded text-[10px] uppercase text-gray-800">
            {viaTitle}
          </span>
          <p className="text-[10px] text-gray-700 font-semibold mt-1">
            CÓD: {receiptCode}
          </p>
          <p className="text-[10px] text-gray-500">Data: {formattedDate}</p>
        </div>
      </div>

      {/* Grid de Informações Básicas */}
      <div className="grid grid-cols-2 gap-2 mb-2 text-[11px] bg-gray-50 p-2 rounded border border-gray-200">
        <div>
          <span className="font-semibold text-gray-700">Garagem: </span>
          <span className="text-gray-900">{garageLabel}</span>
        </div>
        <div>
          <span className="font-semibold text-gray-700">Bomba / Tanque: </span>
          <span className="text-gray-900">{pumpTankLabel}</span>
        </div>
        <div>
          <span className="font-semibold text-gray-700">Veículo: </span>
          <span className="font-bold text-gray-950">{data.vehiclePlate}</span>
          {(data.vehicleBrand || data.vehicleModel) && (
            <span className="text-gray-600"> — {data.vehicleBrand} {data.vehicleModel}</span>
          )}
        </div>
        <div>
          <span className="font-semibold text-gray-700">Responsável / Motorista: </span>
          <span className="text-gray-900 font-medium">{data.responsibleName || 'Não Informado'}</span>
        </div>
        <div>
          <span className="font-semibold text-gray-700">Cliente: </span>
          <span className="text-gray-900">{data.clientName || '—'}</span>
        </div>
        <div>
          <span className="font-semibold text-gray-700">Obra / Setor: </span>
          <span className="text-gray-900">{data.obraName || '—'}</span>
        </div>
      </div>

      {/* Tabela de Odômetro */}
      <div className="grid grid-cols-3 gap-2 mb-2 text-center bg-gray-100 p-1.5 rounded border border-gray-300 font-mono text-[11px]">
        <div>
          <span className="text-[10px] text-gray-500 block uppercase font-sans">KM Anterior</span>
          <span className="font-bold text-gray-800">
            {data.initialMileage ? `${data.initialMileage.toLocaleString('pt-BR')} km` : '—'}
          </span>
        </div>
        <div>
          <span className="text-[10px] text-gray-500 block uppercase font-sans">KM Atual (Abast.)</span>
          <span className="font-bold text-blue-900">
            {data.mileage ? `${data.mileage.toLocaleString('pt-BR')} km` : '—'}
          </span>
        </div>
        <div>
          <span className="text-[10px] text-gray-500 block uppercase font-sans">KM Rodado</span>
          <span className="font-bold text-emerald-800">
            {kmTraveled !== null ? `+${kmTraveled.toLocaleString('pt-BR')} km` : '—'}
          </span>
        </div>
      </div>

      {/* Detalhamento dos Itens Abastecidos */}
      <table className="w-full text-left border-collapse border border-gray-300 mb-2 text-[11px]">
        <thead>
          <tr className="bg-gray-200 text-gray-800 font-bold border-b border-gray-300">
            <th className="p-1.5 border-r border-gray-300">Item / Combustível</th>
            <th className="p-1.5 text-right border-r border-gray-300">Qtd (Litros)</th>
            <th className="p-1.5 text-right border-r border-gray-300">Preço/L (R$)</th>
            <th className="p-1.5 text-right">Subtotal (R$)</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-gray-200">
            <td className="p-1.5 border-r border-gray-200 font-medium">
              {fuelLabel}
            </td>
            <td className="p-1.5 text-right border-r border-gray-200 font-semibold font-mono">
              {formatLiters(data.liters, 2)}
            </td>
            <td className="p-1.5 text-right border-r border-gray-200 font-mono">
              {data.dieselPricePerLiter ? formatCurrency(data.dieselPricePerLiter) : '—'}
            </td>
            <td className="p-1.5 text-right font-mono font-medium">
              {dieselTotal > 0 ? formatCurrency(dieselTotal) : '—'}
            </td>
          </tr>
          {hasArlaRow ? (
            <tr className="border-b border-gray-200 bg-blue-50/40">
              <td className="p-1.5 border-r border-gray-200 font-medium text-blue-900">
                Aditivo ARLA 32 (Conjugado)
              </td>
              <td className="p-1.5 text-right border-r border-gray-200 font-semibold text-blue-900 font-mono">
                {formatLiters(data.arlaLiters || 0, 1)}
              </td>
              <td className="p-1.5 text-right border-r border-gray-200 font-mono">
                {data.arlaPricePerLiter ? formatCurrency(data.arlaPricePerLiter) : '—'}
              </td>
              <td className="p-1.5 text-right font-mono font-medium text-blue-900">
                {arlaTotal > 0 ? formatCurrency(arlaTotal) : '—'}
              </td>
            </tr>
          ) : null}
          <tr className="bg-gray-100 font-bold border-t border-gray-400">
            <td className="p-1.5 uppercase" colSpan={3}>
              Total Consolidado
            </td>
            <td className="p-1.5 text-right font-mono text-sm text-gray-950">
              {totalDisplay}
            </td>
          </tr>
        </tbody>
      </table>

      {data.notes && (
        <div className="mb-3 text-[10px] text-gray-600 bg-gray-50 p-1.5 rounded border border-gray-200">
          <span className="font-semibold text-gray-700">Obs: </span>
          {data.notes}
        </div>
      )}

      {/* Linhas de Assinatura */}
      <div className="grid grid-cols-2 gap-6 mt-4 pt-6 border-t border-gray-300 text-center text-[10px]">
        <div>
          <div className="border-b border-gray-500 w-4/5 mx-auto mb-1"></div>
          <p className="font-semibold text-gray-800">Abastecedor / Resp. Garagem</p>
          <p className="text-gray-500">{data.responsibleName || 'Visto'}</p>
        </div>
        <div>
          <div className="border-b border-gray-500 w-4/5 mx-auto mb-1"></div>
          <p className="font-semibold text-gray-800">Motorista / Condutor</p>
          <p className="text-gray-500">{data.vehiclePlate}</p>
        </div>
      </div>
    </div>
  );

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-gray-950 border-gray-800 text-white">
        {/* Header com Ações (pr-12 evita sobreposição com o botão X padrão do Dialog) */}
        <DialogHeader className="p-4 pr-12 border-b border-gray-800 bg-gray-900/80 flex-none flex flex-row flex-wrap items-center justify-between gap-3">
          <DialogTitle className="text-base font-bold flex items-center gap-2 text-white">
            <Receipt className="h-5 w-5 text-emerald-400" />
            Comprovante de Abastecimento Interno
          </DialogTitle>
          <div className="flex items-center flex-wrap gap-2">
            {/* Seletor de Formato */}
            <div className="flex items-center bg-gray-800 p-0.5 rounded-lg border border-gray-700">
              <Button
                type="button"
                size="sm"
                variant={printFormat === 'A4' ? 'secondary' : 'ghost'}
                onClick={() => setPrintFormat('A4')}
                className={`h-7 px-2.5 text-xs font-medium gap-1.5 ${
                  printFormat === 'A4' ? 'bg-emerald-600 text-white hover:bg-emerald-500' : 'text-gray-300'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                Folha A4 (2 Vias)
              </Button>
              <Button
                type="button"
                size="sm"
                variant={printFormat === 'THERMAL_80MM' ? 'secondary' : 'ghost'}
                onClick={() => setPrintFormat('THERMAL_80MM')}
                className={`h-7 px-2.5 text-xs font-medium gap-1.5 ${
                  printFormat === 'THERMAL_80MM' ? 'bg-emerald-600 text-white hover:bg-emerald-500' : 'text-gray-300'
                }`}
              >
                <Receipt className="h-3.5 w-3.5" />
                Cupom 80mm
              </Button>
            </div>

            {/* Botão Imprimir */}
            <Button
              type="button"
              onClick={handlePrint}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs h-8 px-3 gap-2 shadow-lg shadow-emerald-950/40"
            >
              <Printer className="h-4 w-4" />
              Imprimir
            </Button>
          </div>
        </DialogHeader>

        {/* Corpo do Documento (items-start + h-fit evita recorte do fundo branco no scroll) */}
        <div className="flex-1 min-h-0 overflow-y-auto p-6 bg-gray-900/50 flex justify-center items-start">
          {printFormat === 'A4' ? (
            /* Modelo A4 (2 Vias Destacáveis) */
            <div className="w-full max-w-2xl h-fit bg-white rounded-lg shadow-xl p-6 space-y-6">
              {/* 1ª VIA: CONTROLE GARAGEM */}
              {renderReceiptContent('1ª VIA — CONTROLE DA GARAGEM / ALMOXARIFADO')}

              {/* Linha Tracejada de Corte */}
              <div className="relative py-2 flex items-center justify-center">
                <div className="border-t-2 border-dashed border-gray-400 w-full"></div>
                <div className="absolute bg-white px-3 flex items-center gap-1.5 text-gray-500 text-[10px] uppercase font-mono tracking-wider">
                  <Scissors className="h-3.5 w-3.5" />
                  Destacar aqui (2 Vias)
                </div>
              </div>

              {/* 2ª VIA: MOTORISTA */}
              {renderReceiptContent('2ª VIA — MOTORISTA / CONTROLE DE VEÍCULO')}
            </div>
          ) : (
            /* Modelo Cupom Térmico 80mm */
            <div className="w-[320px] h-fit bg-white text-black p-4 font-mono text-[11px] leading-tight shadow-xl rounded">
              <div className="text-center pb-2 mb-2 border-b border-dashed border-gray-400">
                <p className="font-bold text-xs uppercase">{companyName}</p>
                <p className="text-[10px]">GESTÃO INTEGRADA DE FROTAS</p>
                <p className="text-[10px] font-bold mt-1">*** RECIBO DE ABASTECIMENTO ***</p>
                <p className="text-[9px] text-gray-600">CÓD: {receiptCode}</p>
                <p className="text-[9px] text-gray-600">DATA: {formattedDate}</p>
              </div>

              <div className="space-y-1 mb-2 border-b border-dashed border-gray-400 pb-2">
                <div className="flex justify-between gap-2">
                  <span>GARAGEM:</span>
                  <span className="font-bold text-right">{garageLabel}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>BOMBA/TANQUE:</span>
                  <span className="text-right">{pumpTankLabel}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>VEÍCULO:</span>
                  <span className="font-bold text-xs">{data.vehiclePlate}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>CONDUTOR:</span>
                  <span className="truncate max-w-[170px] text-right">{data.responsibleName || 'N/I'}</span>
                </div>
                {data.clientName && (
                  <div className="flex justify-between gap-2">
                    <span>CLIENTE:</span>
                    <span className="truncate max-w-[170px] text-right">{data.clientName}</span>
                  </div>
                )}
                {data.obraName && (
                  <div className="flex justify-between gap-2">
                    <span>OBRA/SETOR:</span>
                    <span className="truncate max-w-[170px] text-right">{data.obraName}</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-1 mb-2 border-b border-dashed border-gray-400 pb-2 text-[10px]">
                <div>KM ANT: {data.initialMileage?.toLocaleString('pt-BR') || '—'}</div>
                <div className="text-right">KM ATUAL: {data.mileage?.toLocaleString('pt-BR') || '—'}</div>
                {kmTraveled !== null && (
                  <div className="col-span-2 font-bold">
                    KM RODADO: +{kmTraveled.toLocaleString('pt-BR')} km
                  </div>
                )}
              </div>

              <div className="mb-2 border-b border-dashed border-gray-400 pb-2">
                <div className="flex justify-between font-bold border-b border-gray-300 pb-1 mb-1">
                  <span>ITEM</span>
                  <span>QTD</span>
                  <span>TOTAL</span>
                </div>
                <div className="flex justify-between">
                  <span>{fuelLabel}</span>
                  <span>{formatLiters(data.liters, 2)}</span>
                  <span>{dieselTotal > 0 ? formatCurrency(dieselTotal) : '—'}</span>
                </div>
                {hasArlaRow ? (
                  <div className="flex justify-between text-blue-900">
                    <span>ARLA 32</span>
                    <span>{formatLiters(data.arlaLiters || 0, 1)}</span>
                    <span>{arlaTotal > 0 ? formatCurrency(arlaTotal) : '—'}</span>
                  </div>
                ) : null}
                <div className="flex justify-between font-bold text-xs pt-1 mt-1 border-t border-gray-400">
                  <span>TOTAL:</span>
                  <span>{totalDisplay}</span>
                </div>
              </div>

              {data.notes && (
                <div className="mb-2 pb-2 border-b border-dashed border-gray-400 text-[9px] text-gray-700">
                  OBS: {data.notes}
                </div>
              )}

              <div className="text-center pt-4 space-y-5">
                <div>
                  <div className="border-b border-gray-500 w-3/4 mx-auto mb-1"></div>
                  <p className="text-[9px]">VISTO ABASTECEDOR</p>
                </div>
                <div>
                  <div className="border-b border-gray-500 w-3/4 mx-auto mb-1"></div>
                  <p className="text-[9px]">VISTO MOTORISTA ({data.vehiclePlate})</p>
                </div>
                <p className="text-[8px] text-gray-500 pt-1">FluxBus Fleet Management</p>
              </div>
            </div>
          )}
        </div>

        {/* Rodapé com botão de Fechar */}
        <div className="p-3 border-t border-gray-800 bg-gray-950 flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="border-gray-700 text-gray-300 hover:text-white"
          >
            Fechar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default InternalFuelReceiptModal;
