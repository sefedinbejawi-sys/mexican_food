import React, { useEffect, useState } from 'react';
import { Edit2, Plus, Trash2, X } from 'lucide-react';
import { ADMIN_STRINGS } from '../../i18n/adminTranslations';
import { tText } from '../../i18n/translations';
import { deletePromotion, savePromotion } from '../../services/supabaseService';
import type { AdminActor, Language, Product, Promotion } from '../../types/restaurant';

interface AdminPromotionsProps {
  promotions: Promotion[];
  products: Product[];
  lang: Language;
  user: AdminActor;
  isSeeded: boolean;
}

export const AdminPromotions: React.FC<AdminPromotionsProps> = ({
  promotions,
  products,
  lang,
  user,
}) => {
  const t = ADMIN_STRINGS[lang].promotions;
  const [editing, setEditing] = useState<Omit<Promotion, 'createdAt' | 'updatedAt'> | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditing(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing]);

  const openCreate = () => {
    setIsNew(true);
    setErr(null);
    setEditing({
      id: `promo_${Date.now()}`,
      title: { ar: '', fr: '', en: '' },
      subtitle: { ar: '', fr: '', en: '' },
      badgeText: { ar: 'عرض', fr: 'Promo', en: 'Deal' },
      discountPercent: 10,
      isActive: true,
      productId: products[0]?.id || null,
      startsAt: null,
      endsAt: null,
    });
  };

  const openEdit = (promo: Promotion) => {
    setIsNew(false);
    setErr(null);
    setEditing({ ...promo });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setErr(null);
    try {
      await savePromotion(editing, isNew, user);
      setEditing(null);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to save promotion');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-lg font-bold text-white">{t.title}</h3>
          <p className="text-xs text-[#BDBDBD] prose-measure">{t.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#E53935] text-white text-xs font-semibold shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" /> {t.newOffer}
        </button>
      </div>

      {err && !editing && (
        <div className="text-xs text-[#E53935] bg-[#E53935]/10 border border-[#E53935]/30 p-3 rounded-xl">
          {err}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
        {promotions.map((promo) => (
          <div
            key={promo.id}
            className="rounded-2xl bg-[#1C1C1C] border border-white/10 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
          >
            <div className="min-w-0">
              <span className="text-xs font-semibold text-[#D4AF37]">
                {tText(promo.badgeText, lang)} · -{promo.discountPercent}%
              </span>
              <h4 className="text-base font-bold text-white mt-1 truncate">{tText(promo.title, lang)}</h4>
              <p className="text-xs text-[#BDBDBD] mt-1 prose-measure">{tText(promo.subtitle, lang)}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  setErr(null);
                  try {
                    await savePromotion({ ...promo, isActive: !promo.isActive }, false, user);
                  } catch (error) {
                    setErr(error instanceof Error ? error.message : 'Failed to update promotion');
                  }
                }}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                  promo.isActive
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-white/5 text-[#BDBDBD]'
                }`}
              >
                {promo.isActive ? t.active : t.paused}
              </button>
              <button
                type="button"
                onClick={() => openEdit(promo)}
                className="min-w-[104px] min-h-[48px] rounded-xl bg-[#F5A623] border border-[#F5A623] inline-flex items-center justify-center gap-2 px-3 text-[#171412] shadow-sm hover:bg-[#FFC04D] cursor-pointer"
                aria-label={t.modalEdit}
              >
                <Edit2 className="h-5 w-5" /><span className="text-sm font-extrabold">{lang === 'ar' ? 'تعديل' : t.modalEdit}</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  setErr(null);
                  try {
                    await deletePromotion(promo.id, promo.title.en || promo.title.fr, user);
                  } catch (error) {
                    setErr(error instanceof Error ? error.message : 'Failed to delete promotion');
                  }
                }}
                className="min-w-[104px] min-h-[48px] rounded-xl bg-[#C9362B] border border-[#C9362B] inline-flex items-center justify-center gap-2 px-3 text-white shadow-sm hover:bg-[#E04438] cursor-pointer"
                aria-label="Delete promotion"
              >
                <Trash2 className="h-5 w-5" /><span className="text-sm font-extrabold">{lang === 'ar' ? 'حذف' : t.remove}</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="promo-modal-title"
          onClick={() => setEditing(null)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#1C1C1C] border border-white/10 p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 id="promo-modal-title" className="text-lg font-bold text-white">
                {isNew ? t.modalTitle : t.modalEdit}
              </h4>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close"
                className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#BDBDBD] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {err && <div className="text-xs text-[#E53935] bg-[#E53935]/10 p-3 rounded-xl">{err}</div>}
            <div className="space-y-2">
              <input
                required
                placeholder={t.titleFr}
                value={editing.title.fr}
                onChange={(e) => setEditing({ ...editing, title: { ...editing.title, fr: e.target.value } })}
                className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white"
              />
              <input
                required
                placeholder={t.titleEn}
                value={editing.title.en}
                onChange={(e) => setEditing({ ...editing, title: { ...editing.title, en: e.target.value } })}
                className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white"
              />
              <input
                required
                dir="rtl"
                placeholder={t.titleAr}
                value={editing.title.ar}
                onChange={(e) => setEditing({ ...editing, title: { ...editing.title, ar: e.target.value } })}
                className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white"
              />
            </div>
            <div className="space-y-2">
              <input
                required
                placeholder={t.subtitleFr}
                value={editing.subtitle.fr}
                onChange={(e) => setEditing({ ...editing, subtitle: { ...editing.subtitle, fr: e.target.value } })}
                className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white"
              />
              <input
                required
                placeholder={t.subtitleEn}
                value={editing.subtitle.en}
                onChange={(e) => setEditing({ ...editing, subtitle: { ...editing.subtitle, en: e.target.value } })}
                className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white"
              />
              <input
                required
                dir="rtl"
                placeholder={t.subtitleAr}
                value={editing.subtitle.ar}
                onChange={(e) => setEditing({ ...editing, subtitle: { ...editing.subtitle, ar: e.target.value } })}
                className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#BDBDBD] mb-1">{t.discountPercent}</label>
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={editing.discountPercent}
                  onChange={(e) => setEditing({ ...editing, discountPercent: Number(e.target.value) })}
                  className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs text-[#BDBDBD] mb-1">{t.linkedProduct}</label>
                <select
                  value={editing.productId || ''}
                  onChange={(e) => setEditing({ ...editing, productId: e.target.value || null })}
                  className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white"
                >
                  <option value="">{t.none}</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {tText(p.name, lang)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#F5A623] text-[#171412] text-sm font-bold cursor-pointer hover:bg-[#FFC04D]"
              >
                {saving ? t.saving : t.saveOffer}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
