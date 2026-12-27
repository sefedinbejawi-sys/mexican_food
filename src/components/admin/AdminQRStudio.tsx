import React, { useEffect, useRef, useState } from 'react';

import QRCode from 'qrcode';
import { supabase } from '../../lib/supabase';
import { jsPDF } from 'jspdf';
import { Download, Edit2, ExternalLink, FileText, Plus, Power, Printer, QrCode, RefreshCw, Trash2, X } from 'lucide-react';
import { ADMIN_STRINGS } from '../../i18n/adminTranslations';
import { tText } from '../../i18n/translations';
import { deleteTable, issueTableQrToken, saveTable } from '../../services/supabaseService';
import type { AdminActor, DiningTable, Language, QRType, RestaurantSettings } from '../../types/restaurant';

interface AdminQRStudioProps {
  tables: DiningTable[];
  settings: RestaurantSettings;
  lang: Language;
  user: AdminActor;
  isSeeded: boolean;
}

const MEXICAN_QR_DARK = '#174D35';
const PUBLIC_MENU_ORIGIN = 'https://mexican-food39.myeloued.com';

function safeQrBaseUrl(candidate: string | null | undefined): string {
  if (!candidate) return PUBLIC_MENU_ORIGIN;
  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    if (host === 'admin.mexican-food39.myeloued.com' || host === 'waiter.mexican-food39.myeloued.com') {
      return PUBLIC_MENU_ORIGIN;
    }
    return parsed.origin;
  } catch {
    return PUBLIC_MENU_ORIGIN;
  }
}

function createMexicanQrCanvas(value: string, size: number): HTMLCanvasElement {
  const qr = QRCode.create(value, { errorCorrectionLevel: 'H' });
  const count = qr.modules.size;
  const quiet = 4;
  const total = count + quiet * 2;
  const cell = size / total;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('تعذر إنشاء رمز QR.');
  ctx.fillStyle = '#FFF9EA';
  ctx.fillRect(0, 0, size, size);
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if ((qr.modules.data[row * count + col] & 1) === 0) continue;
      const inFinder = (row < 7 && col < 7) || (row < 7 && col >= count - 7) || (row >= count - 7 && col < 7);
      ctx.fillStyle = MEXICAN_QR_DARK;
      const x = (col + quiet) * cell;
      const y = (row + quiet) * cell;
      const inset = inFinder ? 0 : Math.max(0.08, cell * 0.025);
      const moduleSize = cell - inset * 2;
      const radius = inFinder ? 0 : Math.min(moduleSize * 0.10, cell * 0.08);
      if (typeof ctx.roundRect === 'function') {
        ctx.beginPath();
        ctx.roundRect(x + inset, y + inset, moduleSize, moduleSize, radius);
        ctx.fill();
      } else {
        ctx.fillRect(x, y, Math.ceil(cell + 0.2), Math.ceil(cell + 0.2));
      }
    }
  }
  return canvas;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Responsive QR canvas preview sized cleanly via ResizeObserver so canvases
 * never clip on 320px narrow devices, foldables, or desktop/ultrawide grids.
 */
const ResponsiveQRCanvas: React.FC<{ value: string; code: string; generatingLabel: string }> = ({
  value,
  code,
  generatingLabel,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [boxSize, setBoxSize] = useState(192);
  const [rendered, setRendered] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.floor(entry.contentRect.width);
        if (w > 0) setBoxSize(Math.min(220, Math.max(120, w)));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    try {
      const styled = createMexicanQrCanvas(value, Math.max(120, boxSize - 20));
      if (!cancelled) {
        canvas.width = styled.width;
        canvas.height = styled.height;
        const previewCtx = canvas.getContext('2d');
        previewCtx?.drawImage(styled, 0, 0);
        setRendered(true);
      }
    } catch {
      if (!cancelled) setRendered(false);
    }
    return () => { cancelled = true; };
  }, [value, boxSize]);

  return (
    <div
      ref={containerRef}
      className="relative w-full max-w-[192px] aspect-square rounded-2xl bg-[#FFF9EA] p-2.5 flex items-center justify-center mx-auto border border-[#176B3A]/40"
    >
      <canvas
        ref={canvasRef}
        aria-label={`QR ${code}`}
        className={`max-w-full max-h-full ${rendered ? 'block' : 'hidden'}`}
      />
      {!rendered && <div className="text-xs text-black">{generatingLabel}</div>}
    </div>
  );
};

export const AdminQRStudio: React.FC<AdminQRStudioProps> = ({
  tables,
  settings,
  lang,
  user,
}) => {
  const t = ADMIN_STRINGS[lang].qr;
  const [liveTables, setLiveTables] = useState<DiningTable[]>([]);
  const [tableLoadError, setTableLoadError] = useState<string | null>(null);
  const [tablesLoading, setTablesLoading] = useState(true);

  const refreshTables = async () => {
    setTablesLoading(true);
    const { data, error } = await supabase
      .from('restaurant_tables')
      .select('*')
      .eq('is_active', true)
      .order('table_number', { ascending: true })
      .limit(100);
    if (error) {
      setTableLoadError(error.message);
      setTablesLoading(false);
      return;
    }
    const rows = (data || []).map((row: Record<string, any>) => ({
      id: row.legacy_id || row.id,
      code: row.code || String(row.table_number),
      label: typeof row.label === 'string'
        ? { ar: row.label, fr: row.label, en: row.label }
        : (row.legacy_payload?.label || { ar: '', fr: '', en: '' }),
      zone: row.zone || 'Main Hall',
      seats: row.seats ?? 4,
      qrType: row.qr_type || 'table',
      targetPath: row.target_path || '/menu',
      isActive: row.is_active ?? true,
    })) as DiningTable[];
    setLiveTables(rows);
    setTableLoadError(null);
    setTablesLoading(false);
  };

  useEffect(() => {
    void refreshTables();
    const channel = supabase
      .channel('admin-qr-tables-direct')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'restaurant_tables' }, () => {
        void refreshTables();
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, []);

  const displayTables = liveTables.length > 0 ? liveTables : tables;
  const [baseUrl, setBaseUrl] = useState<string>(() => {
    const saved = localStorage.getItem('mf39_qr_base_url');
    // QR codes must always open the public customer menu, never the admin/waiter app.
    return safeQrBaseUrl(saved);
  });
  const [newCode, setNewCode] = useState('');
  const [newZone, setNewZone] = useState('Main Hall');
  const [newSeats, setNewSeats] = useState(4);
  const [newType, setNewType] = useState<QRType>('table');
  const [creating, setCreating] = useState(false);

  const [editingTable, setEditingTable] = useState<Omit<DiningTable, 'createdAt' | 'updatedAt'> | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [qrTokens, setQrTokens] = useState<Record<string, string>>(() => {
    try {
      const raw = sessionStorage.getItem('mf39_admin_qr_tokens_v1');
      return raw ? JSON.parse(raw) as Record<string, string> : {};
    } catch {
      return {};
    }
  });
  const [issuingTokenFor, setIssuingTokenFor] = useState<string | null>(null);

  const normalizedOrigin = baseUrl.replace(/\/+$/, '');
  const secureTargetPath = (tbl: DiningTable) => qrTokens[tbl.id]
    ? `/menu?table=${encodeURIComponent(tbl.code)}#token=${encodeURIComponent(qrTokens[tbl.id])}`
    : null;
  const secureFullUrl = (tbl: DiningTable) => {
    const path = secureTargetPath(tbl);
    if (!path) throw new Error('أصدر رمز QR الآمن للطاولة أولاً.');
    return `${normalizedOrigin}${path}`;
  };
  const handleIssueQr = async (tbl: DiningTable) => {
    setIssuingTokenFor(tbl.id); setNotice(null);
    try {
      const token = await issueTableQrToken(tbl.code);
      setQrTokens((previous) => ({ ...previous, [tbl.id]: token }));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'تعذر إصدار رمز الطاولة.');
    } finally { setIssuingTokenFor(null); }
  };

  useEffect(() => {
    localStorage.setItem('mf39_qr_base_url', baseUrl);
  }, [baseUrl]);

  // Keep issued QR credentials while navigating between admin tabs or refreshing
  // the same browser tab. Do not rotate credentials automatically: printed QRs
  // must remain valid until an administrator explicitly reissues them.
  useEffect(() => {
    try {
      sessionStorage.setItem('mf39_admin_qr_tokens_v1', JSON.stringify(qrTokens));
    } catch {
      // QR cards remain usable for this mounted session if storage is unavailable.
    }
  }, [qrTokens]);

  useEffect(() => {
    if (!editingTable) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditingTable(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editingTable]);

  const handleCreateTable = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = newCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (cleanCode.length < 2) return;
    setCreating(true);
    setNotice(null);
    try {
      const targetPath = newType === 'restaurant' ? '/menu' : `/menu?table=${cleanCode}`;
      await saveTable(
        {
          id: `table_${cleanCode.toLowerCase()}_${Date.now()}`,
          code: cleanCode,
          label: {
            ar: newType === 'table' ? `طاولة ${cleanCode}` : cleanCode,
            fr: newType === 'table' ? `Table ${cleanCode}` : cleanCode,
            en: newType === 'table' ? `Table ${cleanCode}` : cleanCode,
          },
          zone: newZone.trim() || 'Main Hall',
          seats: Math.max(1, Math.min(30, Number(newSeats) || 4)),
          qrType: newType,
          targetPath,
          isActive: true,
        },
        true,
        user,
      );
      setNewCode('');
      await refreshTables();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Failed to add table');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (tbl: DiningTable) => {
    setNotice(null);
    try {
      await saveTable({ ...tbl, isActive: !tbl.isActive }, false, user);
      await refreshTables();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Failed to update table status');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTable) return;
    const cleanCode = editingTable.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (cleanCode.length < 2) return;
    setSavingEdit(true);
    setNotice(null);
    try {
      const safeType: QRType = editingTable.qrType === 'restaurant' ? 'restaurant' : 'table';
      const targetPath = safeType === 'restaurant' ? '/menu' : `/menu?table=${cleanCode}`;
      await saveTable(
        {
          ...editingTable,
          code: cleanCode,
          qrType: safeType,
          targetPath,
          seats: Math.max(1, Math.min(30, Number(editingTable.seats) || 4)),
        },
        false,
        user,
      );
      setEditingTable(null);
      await refreshTables();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Failed to update table');
    } finally {
      setSavingEdit(false);
    }
  };

  const drawSocialMarks = (ctx: CanvasRenderingContext2D, centers: number[], y: number, radius: number) => {
    const marks = [
      { x: centers[0], color: '#B83B78', type: 'instagram' },
      { x: centers[1], color: '#28599A', type: 'facebook' },
      { x: centers[2], color: '#21845B', type: 'whatsapp' },
    ] as const;
    marks.forEach(({ x, color, type }) => {
      ctx.save();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.fillStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(4, radius * 0.095);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (type === 'instagram') {
        const s = radius * 0.48;
        ctx.beginPath();
        ctx.roundRect(x - s, y - s, s * 2, s * 2, radius * 0.2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, radius * 0.22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + radius * 0.29, y - radius * 0.29, radius * 0.055, 0, Math.PI * 2);
        ctx.fill();
      } else if (type === 'facebook') {
        ctx.font = 'bold ' + (radius * 1.45) + 'px Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('f', x, y + radius * 0.12);
      } else {
        ctx.beginPath();
        ctx.arc(x, y - radius * 0.03, radius * 0.49, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x - radius * 0.34, y + radius * 0.30);
        ctx.lineTo(x - radius * 0.52, y + radius * 0.52);
        ctx.lineTo(x - radius * 0.06, y + radius * 0.43);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x - radius * 0.19, y - radius * 0.2);
        ctx.lineTo(x - radius * 0.04, y + radius * 0.03);
        ctx.lineTo(x + radius * 0.2, y + radius * 0.19);
        ctx.stroke();
      }
      ctx.restore();
    });
  };

  const drawPrintPoster = (tbl: DiningTable, fullUrl: string, size = 900) => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = Math.round(size * 1.42);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('تعذر إنشاء تصميم الطباعة.');
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#F8F3E7';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#14583D';
    ctx.lineWidth = size * 0.012;
    ctx.strokeRect(size * 0.035, size * 0.035, w - size * 0.07, h - size * 0.07);
    ctx.strokeStyle = '#D9CBAE';
    ctx.lineWidth = Math.max(2, size * 0.0025);
    ctx.strokeRect(size * 0.052, size * 0.052, w - size * 0.104, h - size * 0.104);

    ctx.fillStyle = '#14583D';
    ctx.font = 'bold ' + (size * 0.052) + 'px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(settings.restaurantName || 'MEXICAN FOOD 39', w / 2, size * 0.105, w * 0.82);

    ctx.fillStyle = '#B63B32';
    ctx.font = 'bold ' + (size * 0.036) + 'px Arial, sans-serif';
    ctx.fillText(tbl.code + '  ·  ' + tbl.zone, w / 2, size * 0.16, w * 0.82);

    ctx.strokeStyle = '#D8C9A7';
    ctx.lineWidth = Math.max(2, size * 0.003);
    ctx.beginPath();
    ctx.moveTo(size * 0.18, size * 0.205);
    ctx.lineTo(w - size * 0.18, size * 0.205);
    ctx.stroke();

    const qrSize = size * 0.69;
    const qrCanvas = createMexicanQrCanvas(fullUrl, Math.round(qrSize));
    const qrX = (w - qrSize) / 2;
    const qrY = size * 0.235;
    ctx.fillStyle = '#FFFDF6';
    ctx.beginPath();
    ctx.roundRect(qrX - size * 0.018, qrY - size * 0.018, qrSize + size * 0.036, qrSize + size * 0.036, size * 0.025);
    ctx.fill();
    ctx.strokeStyle = '#14583D';
    ctx.lineWidth = size * 0.008;
    ctx.stroke();
    ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

    ctx.fillStyle = '#3F392F';
    ctx.font = (size * 0.032) + 'px Arial, sans-serif';
    ctx.fillText(t.scanCaption, w / 2, size * 1.015, w * 0.84);

    ctx.strokeStyle = '#D8C9A7';
    ctx.lineWidth = Math.max(2, size * 0.003);
    ctx.beginPath();
    ctx.moveTo(size * 0.14, size * 1.075);
    ctx.lineTo(w - size * 0.14, size * 1.075);
    ctx.stroke();

    ctx.fillStyle = '#14583D';
    ctx.font = 'bold ' + (size * 0.027) + 'px Arial, sans-serif';
    ctx.fillText(lang === 'ar' ? 'تابعونا على مواقع التواصل الاجتماعي' : lang === 'fr' ? 'SUIVEZ-NOUS' : 'FOLLOW US', w / 2, size * 1.125);

    drawSocialMarks(ctx, [w * 0.30, w * 0.50, w * 0.70], size * 1.235, size * 0.047);
    return canvas;
  };

  const downloadPng = async (tbl: DiningTable) => {
    const poster = drawPrintPoster(tbl, secureFullUrl(tbl), 1200);
    const link = document.createElement('a');
    link.download = settings.restaurantName.replace(/\s+/g, '_') + '_QR_' + tbl.code + '.png';
    link.href = poster.toDataURL('image/png');
    link.click();
  };

  const downloadSvg = async (tbl: DiningTable) => {
    const fullUrl = secureFullUrl(tbl);
    const qrCanvas = createMexicanQrCanvas(fullUrl, 900);
    const qrImageData = qrCanvas.toDataURL('image/png');
    const label = escapeXml(settings.restaurantName || 'MEXICAN FOOD 39');
    const tableLabel = escapeXml(tbl.code + ' · ' + tbl.zone);
    const caption = escapeXml(t.scanCaption);
    const socialHeading = escapeXml(lang === 'ar' ? 'تابعونا على مواقع التواصل الاجتماعي' : lang === 'fr' ? 'SUIVEZ-NOUS' : 'FOLLOW US');
    const brandedSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 1080" width="760" height="1080">
  <rect width="760" height="1080" fill="#F8F3E7"/>
  <rect x="27" y="27" width="706" height="1026" rx="16" fill="none" stroke="#14583D" stroke-width="9"/>
  <rect x="40" y="40" width="680" height="1000" rx="12" fill="none" stroke="#D9CBAE" stroke-width="2"/>
  <text x="380" y="115" text-anchor="middle" fill="#14583D" font-family="Arial,sans-serif" font-size="40" font-weight="700">${label}</text>
  <text x="380" y="168" text-anchor="middle" fill="#B63B32" font-family="Arial,sans-serif" font-size="27" font-weight="700">${tableLabel}</text>
  <path d="M145 205 H615" stroke="#D8C9A7" stroke-width="3"/>
  <rect x="100" y="235" width="560" height="560" rx="22" fill="#FFFDF6" stroke="#14583D" stroke-width="7"/>
  <image href="${qrImageData}" x="120" y="255" width="520" height="520"/>
  <text x="380" y="835" text-anchor="middle" fill="#3F392F" font-family="Arial,sans-serif" font-size="25">${caption}</text>
  <path d="M105 875 H655" stroke="#D8C9A7" stroke-width="3"/>
  <text x="380" y="920" text-anchor="middle" fill="#14583D" font-family="Arial,sans-serif" font-size="22" font-weight="700">${socialHeading}</text>
  <circle cx="228" cy="985" r="34" fill="#B83B78"/><rect x="210" y="967" width="36" height="36" rx="10" fill="none" stroke="#fff" stroke-width="4"/><circle cx="228" cy="985" r="9" fill="none" stroke="#fff" stroke-width="4"/><circle cx="241" cy="972" r="3" fill="#fff"/>
  <circle cx="380" cy="985" r="34" fill="#28599A"/><text x="380" y="1007" text-anchor="middle" fill="#fff" font-family="Arial,sans-serif" font-size="58" font-weight="700">f</text>
  <circle cx="532" cy="985" r="34" fill="#21845B"/><circle cx="532" cy="983" r="19" fill="none" stroke="#fff" stroke-width="4"/><path d="M518 997 l-8 13 18 -7 M520 974 l8 13 13 8" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
    const blob = new Blob([brandedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = settings.restaurantName.replace(/\s+/g, '_') + '_QR_' + tbl.code + '.svg';
    link.href = url;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportA4PdfSheet = async () => {
    const activeTables = displayTables.filter((tbl) => tbl.isActive);
    if (activeTables.some((tbl) => !qrTokens[tbl.id])) { setNotice('أصدر رمز QR آمن لكل طاولة نشطة قبل تصدير ملف PDF.'); return; }
    if (activeTables.length === 0) {
      setNotice(t.noActiveTablesPdf);
      return;
    }
    setNotice(null);
    const docPdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    activeTables.forEach((tbl, index) => {
      if (index > 0) docPdf.addPage('a4', 'portrait');
      const poster = drawPrintPoster(tbl, secureFullUrl(tbl), 1200);
      docPdf.addImage(poster.toDataURL('image/png'), 'PNG', 0, 0, 210, 297);
    });
    docPdf.save('MEXICAN_FOOD_39_QR_A4_Posters.pdf');
  };

  return (
    <div className="space-y-6">
      {/* Top Controls */}
      <div className="rounded-2xl bg-[#1C1C1C] border border-white/10 p-4 sm:p-5 space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-white">{t.title}</h3>
            <p className="text-xs text-[#BDBDBD] prose-measure">{t.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void exportA4PdfSheet()}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#c49f2d] text-black text-xs font-bold cursor-pointer"
            >
              <FileText className="w-4 h-4 shrink-0" /> {t.exportPdf}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#101010] border border-white/15 text-white text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-4 h-4 shrink-0" /> {t.printSheet}
            </button>
          </div>
        </div>

        {notice && (
          <div className="text-xs text-[#D4AF37] bg-[#D4AF37]/10 border border-[#D4AF37]/30 p-3 rounded-xl">
            {notice}
          </div>
        )}

        {/* Production Base URL Config */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2 border-t border-white/10">
          <label className="text-xs font-semibold text-[#BDBDBD] shrink-0">
            {t.productionDomain}
          </label>
          <input
            type="url"
            dir="ltr"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://mexican-food39.myeloued.com"
            className="flex-1 min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-xs text-white font-mono-num"
          />
          <button
            type="button"
            onClick={() => setBaseUrl(PUBLIC_MENU_ORIGIN)}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-[#101010] border border-white/10 text-xs text-[#BDBDBD] hover:text-white cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" /> {t.resetOrigin}
          </button>
        </div>

        {/* Add Table Form */}
        <form onSubmit={handleCreateTable} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2 border-t border-white/10">
          <input
            required
            value={newCode}
            onChange={(e) => setNewCode(e.target.value)}
            placeholder={t.tableCodePlaceholder}
            className="min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-xs text-white uppercase"
          />
          <input
            value={newZone}
            onChange={(e) => setNewZone(e.target.value)}
            placeholder={t.zonePlaceholder}
            className="min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-xs text-white"
          />
          <input
            type="number"
            min={1}
            max={30}
            value={newSeats}
            onChange={(e) => setNewSeats(Number(e.target.value))}
            placeholder={t.seatsPlaceholder}
            className="min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-xs text-white font-mono-num"
          />
          <select
            value={newType}
            onChange={(e) => setNewType(e.target.value as QRType)}
            className="min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-xs text-white"
          >
            <option value="table">{t.types.table}</option>
            <option value="restaurant">{t.types.restaurant}</option>
          </select>
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#E53935] disabled:opacity-40 text-white text-xs font-semibold sm:col-span-2 lg:col-span-1 cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" /> {t.addQrBtn}
          </button>
        </form>
      </div>

      {/* Registered tables and QR cards */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h4 className="text-base font-bold text-white">{lang === 'ar' ? 'الطاولات ورموز QR' : lang === 'fr' ? 'Tables et codes QR' : 'Tables & QR codes'}</h4>
          <p className="mt-1 text-xs text-[#BDBDBD]">{displayTables.length} {lang === 'ar' ? 'عنصر مسجل' : lang === 'fr' ? 'éléments enregistrés' : 'registered items'}</p>
        </div>
      </div>
      {tableLoadError ? (
        <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
          {lang === 'ar' ? 'تعذر تحميل الطاولات من قاعدة البيانات: ' : lang === 'fr' ? 'Impossible de charger les tables : ' : 'Could not load tables: '}{tableLoadError}
          <button type="button" onClick={() => void refreshTables()} className="ms-2 underline">{lang === 'ar' ? 'إعادة المحاولة' : lang === 'fr' ? 'Réessayer' : 'Retry'}</button>
        </div>
      ) : tablesLoading && displayTables.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#1C1C1C] p-8 text-center text-sm text-[#BDBDBD]">{lang === 'ar' ? 'جارٍ تحميل الطاولات…' : lang === 'fr' ? 'Chargement des tables…' : 'Loading tables…'}</div>
      ) : displayTables.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-[#1C1C1C] p-8 text-center">
          <QrCode className="mx-auto mb-3 h-8 w-8 text-[#D4AF37]" />
          <p className="text-sm font-semibold text-white">{lang === 'ar' ? 'لم يتم العثور على طاولات' : lang === 'fr' ? 'Aucune table trouvée' : 'No tables found'}</p>
          <p className="mt-1 text-xs text-[#BDBDBD]">{lang === 'ar' ? 'أضف طاولة من النموذج أعلاه، وستظهر هنا مباشرة.' : lang === 'fr' ? 'Ajoutez une table avec le formulaire ci-dessus.' : 'Add a table using the form above.'}</p>
        </div>
      ) : (
      <div className="grid w-full min-w-0 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 sm:gap-6 pb-[calc(7.5rem+env(safe-area-inset-bottom))] sm:pb-0">
        {displayTables.map((tbl) => {
          const fullUrl = secureTargetPath(tbl) ? secureFullUrl(tbl) : '';
          return (
            <div
              key={tbl.id}
              className={`w-full min-w-0 scroll-mt-24 rounded-2xl bg-[#1C1C1C] border p-4 sm:p-5 flex flex-col items-center text-center space-y-4 print:border-black print:bg-white print:text-black transition-opacity ${
                tbl.isActive ? 'border-white/10' : 'border-white/5 opacity-60'
              }`}
            >
              <div className="w-full flex items-center justify-between gap-2 text-xs text-[#BDBDBD] no-print">
                <span className="font-semibold text-[#D4AF37] uppercase truncate">
                  {t.types[tbl.qrType] || tbl.qrType}
                </span>
                <span className="shrink-0">
                  {tbl.zone} · {tbl.seats} {t.seatsUnit}
                </span>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-center gap-2">
                  <span className="font-display text-2xl font-bold text-white print:text-black">
                    {tbl.code}
                  </span>
                  <span
                    className={`no-print text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      tbl.isActive
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-[#E53935]/15 text-[#E53935]'
                    }`}
                  >
                    {tbl.isActive ? t.activeLabel : t.inactiveLabel}
                  </span>
                </div>
                <div className="text-xs text-[#BDBDBD] print:text-black">{tText(tbl.label, lang)}</div>
              </div>

              {fullUrl ? <ResponsiveQRCanvas value={fullUrl} code={tbl.code} generatingLabel={t.generating} /> : (
                <div className="w-full max-w-[192px] aspect-square rounded-2xl border border-dashed border-amber-500/40 bg-amber-500/5 flex flex-col items-center justify-center gap-2 p-4">
                  <QrCode className="w-8 h-8 text-amber-300" />
                  <span className="text-xs text-amber-100">QR غير مُفعّل بعد</span>
                </div>
              )}

              {fullUrl ? <a href={secureTargetPath(tbl) || undefined} target="_blank" rel="noreferrer" className="no-print inline-flex items-center justify-center gap-1.5 min-h-[40px] w-full px-3 rounded-xl bg-[#E53935]/15 border border-[#E53935]/40 text-xs font-semibold text-white hover:bg-[#E53935] transition-colors">
                <ExternalLink className="w-3.5 h-3.5 shrink-0" /><span>{t.openMenuBtn}</span>
              </a> : <button type="button" onClick={() => void handleIssueQr(tbl)} disabled={!tbl.isActive || issuingTokenFor === tbl.id} className="no-print w-full min-h-[40px] rounded-xl bg-[#176B3A] disabled:opacity-50 text-xs font-bold text-white">{issuingTokenFor === tbl.id ? 'جارٍ إصدار الرمز…' : 'إصدار QR آمن للطاولة'}</button>}

              <div className="w-full flex flex-wrap items-center justify-center gap-2 pt-2 border-t border-white/10 no-print">
                <button
                  type="button"
                  onClick={() => void downloadPng(tbl)} disabled={!qrTokens[tbl.id]}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-2.5 rounded-xl bg-[#101010] border border-white/15 text-xs font-semibold text-white hover:border-[#D4AF37] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" /> PNG
                </button>
                <button
                  type="button"
                  onClick={() => void downloadSvg(tbl)} disabled={!qrTokens[tbl.id]}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-2.5 rounded-xl bg-[#101010] border border-white/15 text-xs font-semibold text-white hover:border-[#D4AF37] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" /> SVG
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleActive(tbl)}
                  title={tbl.isActive ? t.inactiveLabel : t.activeLabel}
                  aria-label={tbl.isActive ? t.inactiveLabel : t.activeLabel}
                  className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center shrink-0 cursor-pointer ${
                    tbl.isActive
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/25'
                      : 'bg-[#101010] border-white/15 text-[#BDBDBD] hover:text-white'
                  }`}
                >
                  <Power className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingTable({ ...tbl })}
                  title={t.editTable}
                  aria-label={t.editTable}
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-[#101010] border border-white/15 flex items-center justify-center text-[#BDBDBD] hover:text-white shrink-0 cursor-pointer"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void deleteTable(tbl.id, tbl.code, user)}
                  title="Delete"
                  aria-label="Delete table"
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-[#101010] border border-white/15 flex items-center justify-center text-[#BDBDBD] hover:text-[#E53935] shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* Edit Table Modal */}
      {editingTable && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="table-editor-title"
          onClick={() => setEditingTable(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-[#1C1C1C] border border-white/10 p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 id="table-editor-title" className="text-lg font-bold text-white">
                {t.editTable}
              </h4>
              <button
                type="button"
                onClick={() => setEditingTable(null)}
                aria-label="Close"
                className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#BDBDBD] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-[#BDBDBD] mb-1">{t.tableCodePlaceholder}</label>
                <input
                  required
                  value={editingTable.code}
                  onChange={(e) => setEditingTable({ ...editingTable, code: e.target.value })}
                  className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white uppercase"
                />
              </div>
              <div>
                <label className="block text-xs text-[#BDBDBD] mb-1">{t.zonePlaceholder}</label>
                <input
                  value={editingTable.zone}
                  onChange={(e) => setEditingTable({ ...editingTable, zone: e.target.value })}
                  className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#BDBDBD] mb-1">{t.seatsPlaceholder}</label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={editingTable.seats}
                  onChange={(e) => setEditingTable({ ...editingTable, seats: Number(e.target.value) })}
                  className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white font-mono-num"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-[#BDBDBD] mb-1">{t.labelFr}</label>
                <input
                  required
                  value={editingTable.label.fr}
                  onChange={(e) =>
                    setEditingTable({
                      ...editingTable,
                      label: { ...editingTable.label, fr: e.target.value },
                    })
                  }
                  className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#BDBDBD] mb-1">{t.labelEn}</label>
                <input
                  required
                  value={editingTable.label.en}
                  onChange={(e) =>
                    setEditingTable({
                      ...editingTable,
                      label: { ...editingTable.label, en: e.target.value },
                    })
                  }
                  className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#BDBDBD] mb-1">{t.labelAr}</label>
                <input
                  required
                  dir="rtl"
                  value={editingTable.label.ar}
                  onChange={(e) =>
                    setEditingTable({
                      ...editingTable,
                      label: { ...editingTable.label, ar: e.target.value },
                    })
                  }
                  className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <select
                value={editingTable.qrType === 'restaurant' ? 'restaurant' : 'table'}
                onChange={(e) => setEditingTable({ ...editingTable, qrType: e.target.value as QRType })}
                className="min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white"
              >
                <option value="table">{t.types.table}</option>
                <option value="restaurant">{t.types.restaurant}</option>
              </select>

              <label className="inline-flex items-center gap-2 min-h-[44px] text-xs text-[#BDBDBD] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingTable.isActive}
                  onChange={(e) => setEditingTable({ ...editingTable, isActive: e.target.checked })}
                  className="w-4 h-4"
                />
                <span>{t.activeLabel}</span>
              </label>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={savingEdit}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#E53935] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {savingEdit ? t.saving : t.saveTable}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

