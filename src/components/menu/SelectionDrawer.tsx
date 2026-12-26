import React, { useEffect, useState } from 'react';
import { ClipboardList, HandPlatter, Minus, Plus, QrCode, Trash2, X } from 'lucide-react';
import { useApp, type TableResolution } from '../../context/AppContext';
import { formatDZD, tText, UI_STRINGS } from '../../i18n/translations';
import { CustomerOrderReview } from './CustomerOrderReview';

interface SelectionDrawerProps {
  open: boolean;
  onClose: () => void;
  tableResolution: TableResolution;
  tableToken: string;
}

export const SelectionDrawer: React.FC<SelectionDrawerProps> = ({
  open,
  onClose,
  tableResolution,
  tableToken,
}) => {
  const {
    lang,
    selection,
    updateSelectionQty,
    removeFromSelection,
    clearSelection,
    selectionCount,
    selectionSubtotal,
  } = useApp();

  const dict = UI_STRINGS[lang];
  const [reviewing, setReviewing] = useState(false);
  const canSubmitOnline = tableResolution.status === 'active' && Boolean(tableToken);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="selection-drawer-title"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-md h-dvh bg-[#141414] border-s border-white/10 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="px-4 sm:px-5 py-3.5 pt-safe border-b border-white/10 flex items-center justify-between bg-[#101010] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <ClipboardList className="w-5 h-5 text-[#E53935] shrink-0" />
            <h2 id="selection-drawer-title" className="font-display text-2xl font-bold text-white truncate">
              {dict.selectionSummaryTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#BDBDBD] hover:text-white hover:bg-white/5 shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {reviewing && canSubmitOnline ? (
            <CustomerOrderReview
              lang={lang}
              items={selection}
              tableLabel={tableResolution.table ? `${tableResolution.table.code} · ${tText(tableResolution.table.label, lang)}` : "—"}
              tableToken={tableToken}
              onOrderSubmitted={() => { clearSelection(); setReviewing(false); onClose(); }}
              onBack={() => setReviewing(false)}
            />
          ) : (<>
          {/* Active Table Banner */}
          {tableResolution.status === 'none' && (
            <div className="rounded-xl bg-[#176B3A]/10 border border-[#176B3A]/40 px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-emerald-200">
              <HandPlatter className="w-4 h-4 shrink-0" />
              <span>{lang === 'ar' ? 'هذه قائمة اختياراتك فقط. اعرضها على النادل لإتمام الطلب داخل المطعم.' : lang === 'fr' ? 'Votre sélection uniquement. Montrez-la au serveur pour finaliser sur place.' : 'Your selection only. Show it to the waiter to place the order in person.'}</span>
            </div>
          )}
          {tableResolution.status === 'active' && tableResolution.table && (
            <div className="rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/40 px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-[#D4AF37]">
              <QrCode className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {dict.tableBanner}:{' '}
                <strong className="font-mono-num text-white">{tableResolution.table.code}</strong>
                {' · '}
                {tText(tableResolution.table.label, lang)}
              </span>
            </div>
          )}

          {selection.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-[#1C1C1C] border border-white/10 flex items-center justify-center mx-auto text-[#BDBDBD]">
                <ClipboardList className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-white">{dict.emptySelectionTitle}</h3>
              <p className="text-sm text-[#BDBDBD] max-w-xs mx-auto">{dict.emptySelectionDesc}</p>
              <button
                type="button"
                onClick={onClose}
                className="mt-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E53935] text-white text-sm font-semibold cursor-pointer"
              >
                {dict.browseDishes}
              </button>
            </div>
          ) : (
            <>
              {/* Selected Items */}
              <div className="space-y-3">
                {selection.map((item) => {
                  const base =
                    item.product.discountPrice !== null &&
                    item.product.discountPrice > 0 &&
                    item.product.discountPrice < item.product.price
                      ? item.product.discountPrice
                      : item.product.price;
                  const vDelta = item.variant ? item.variant.priceDelta : 0;
                  const exSum = item.selectedExtras.reduce((s, e) => s + e.price, 0);
                  const lineTotal = (base + vDelta + exSum) * item.quantity;

                  return (
                    <div
                      key={item.selectionKey}
                      className="rounded-2xl bg-[#1C1C1C] border border-white/10 p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-white">
                            {tText(item.product.name, lang)}
                          </h4>
                          {item.variant && (
                            <p className="text-xs text-[#D4AF37]">
                              {tText(item.variant.name, lang)}
                            </p>
                          )}
                          {item.removedIngredients && item.removedIngredients.length > 0 && (
                            <p className="text-xs text-[#E7A09E] mt-0.5">
                              {lang === 'ar' ? 'بدون: ' : lang === 'fr' ? 'Sans : ' : 'Without: '}
                              {item.removedIngredients.map((ingredient) => tText(ingredient.name, lang)).join(', ')}
                            </p>
                          )}
                          {item.selectedExtras.length > 0 && (
                            <p className="text-xs text-[#BDBDBD] mt-0.5">
                              + {item.selectedExtras.map((e) => tText(e.name, lang)).join(', ')}
                            </p>
                          )}
                          {item.instructions && (
                            <p className="text-xs text-[#BDBDBD]/80 italic mt-0.5">
                              “{item.instructions}”
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromSelection(item.selectionKey)}
                          className="min-w-[44px] min-h-[44px] -mt-1.5 -me-1.5 rounded-xl flex items-center justify-center text-[#BDBDBD] hover:text-[#E53935] shrink-0 cursor-pointer"
                          aria-label="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/8">
                        <div className="inline-flex items-center rounded-xl bg-[#101010] border border-white/10">
                          <button
                            type="button"
                            onClick={() => updateSelectionQty(item.selectionKey, -1)}
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-white hover:bg-white/10 rounded-s-xl cursor-pointer"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-mono-num w-8 text-center text-xs font-bold">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateSelectionQty(item.selectionKey, 1)}
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-white hover:bg-white/10 rounded-e-xl cursor-pointer"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <span className="font-mono-num text-sm font-bold text-white whitespace-nowrap">
                          {formatDZD(lineTotal, lang)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Manual Waiter Instruction Banner */}
              <div className="rounded-2xl bg-[#18211D] border border-[#35483D] p-4 space-y-2 shadow-[0_8px_24px_rgba(0,0,0,0.16)]">
                <div className="flex items-center gap-2 text-sm font-bold text-[#DCE8DF]">
                  <HandPlatter className="w-5 h-5 shrink-0 text-[#8DB69A]" />
                  <span>{dict.waiterInstructionTitle}</span>
                </div>
                <p className="text-xs text-[#BDBDBD] leading-relaxed">
                  {dict.waiterInstructionBody}
                </p>
              </div>
            </>
          )}
          </>)}
        </div>

        {/* Customer selection footer */}
        {selection.length > 0 && !reviewing && (
          <div className="p-4 sm:p-5 pb-safe bg-[#101010] border-t border-white/10 space-y-3 shrink-0">
            <div className="flex items-center justify-between text-xs text-[#BDBDBD]">
              <span>{dict.itemsCountLabel}</span>
              <span className="font-mono-num font-semibold text-white">{selectionCount}</span>
            </div>

            <div className="flex justify-between text-base font-bold text-white pt-1.5 border-t border-white/10">
              <span>{dict.estimatedTotal}</span>
              <span className="font-mono-num text-[#F3E8D0]">{formatDZD(selectionSubtotal, lang)}</span>
            </div>

            {canSubmitOnline ? (
              <button
                type="button"
                onClick={() => setReviewing(true)}
                className="w-full min-h-[48px] rounded-xl bg-[#176B3A] hover:bg-[#145A31] text-white text-sm font-bold cursor-pointer"
              >
                {lang === 'ar' ? 'مراجعة وتأكيد الطلب' : lang === 'fr' ? 'Vérifier et confirmer' : 'Review and confirm order'}
              </button>
            ) : tableResolution.status === 'none' ? (
              <div className="rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 py-3 text-center text-xs leading-6 text-[#F3E8D0]">
                {lang === 'ar' ? 'لا يمكن إرسال الطلب من هذا الرابط. اعرض اختياراتك على النادل ليقوم بتسجيلها.' : lang === 'fr' ? 'La commande ne peut pas être envoyée depuis ce lien. Montrez votre sélection au serveur.' : 'Orders cannot be sent from this link. Show your selection to the waiter.'}
              </div>
            ) : null}
            {tableResolution.status !== 'active' && tableResolution.status !== 'none' && (
              <p className="text-[11px] text-amber-200/80 text-center">
                {lang === 'ar' ? 'تعذر تحديد مكان الطلب. حدّث الصفحة وحاول مجدداً.' : lang === 'fr' ? 'Impossible de déterminer le lieu de la commande. Actualisez la page.' : 'Unable to determine the order location. Refresh and try again.'}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={clearSelection}
                className="min-h-[44px] px-3 rounded-xl bg-[#1C1C1C] hover:bg-white/10 border border-white/15 text-[#BDBDBD] hover:text-white text-xs font-semibold cursor-pointer"
              >
                {dict.clearSelection}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-3 rounded-xl bg-[#E53935] hover:bg-[#d32f2f] text-white text-xs font-semibold cursor-pointer"
              >
                {dict.browseDishes}
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};
