import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Edit2, Plus, Trash2, Upload, X } from 'lucide-react';
import { GENERATED_IMAGES } from '../../data/demoSeed';
import { ADMIN_STRINGS } from '../../i18n/adminTranslations';
import { tText } from '../../i18n/translations';
import { deleteCategory, saveCategory, uploadImageAsset } from '../../services/supabaseService';
import type { AdminActor, Category, Language } from '../../types/restaurant';
import { ProductVisual } from '../common/ProductVisual';

interface AdminCategoriesProps {
  categories: Category[];
  lang: Language;
  user: AdminActor;
  isSeeded: boolean;
}

const EMPTY_CATEGORY: Omit<Category, 'createdAt' | 'updatedAt'> = {
  id: '',
  slug: '',
  name: { ar: '', fr: '', en: '' },
  description: { ar: '', fr: '', en: '' },
  imageUrl: GENERATED_IMAGES.burger,
  displayOrder: 1,
  isActive: true,
  isDemo: false,
};

export const AdminCategories: React.FC<AdminCategoriesProps> = ({
  categories,
  lang,
  user,
}) => {
  const t = ADMIN_STRINGS[lang].categories;
  const [editing, setEditing] = useState<Omit<Category, 'createdAt' | 'updatedAt'> | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditing(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing]);

  const sorted = [...categories].sort((a, b) => a.displayOrder - b.displayOrder);

  const openCreate = () => {
    setIsNew(true);
    setErr(null);
    setEditing({
      ...EMPTY_CATEGORY,
      id: `cat_${Date.now()}`,
      displayOrder: sorted.length + 1,
    });
  };

  const openEdit = (cat: Category) => {
    setIsNew(false);
    setErr(null);
    setEditing({ ...cat });
  };

  const handleUploadImage = async (file: File) => {
    if (!editing) return;
    setUploading(true);
    setErr(null);
    try {
      const url = await uploadImageAsset(file, 'categories');
      setEditing({ ...editing, imageUrl: url });
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setErr(null);
    try {
      await saveCategory(editing, isNew, user);
      setEditing(null);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to save category');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (cat: Category) => {
    setErr(null);
    try {
      await saveCategory({ ...cat, isActive: !cat.isActive }, false, user);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to update category');
    }
  };

  const moveOrder = async (idx: number, delta: -1 | 1) => {
    const swapIdx = idx + delta;
    if (swapIdx < 0 || swapIdx >= sorted.length) return;
    setErr(null);
    try {
      const a = sorted[idx];
      const b = sorted[swapIdx];
      await saveCategory({ ...a, displayOrder: b.displayOrder }, false, user);
      await saveCategory({ ...b, displayOrder: a.displayOrder }, false, user);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to reorder category');
    }
  };

  const handleDelete = async (cat: Category) => {
    setErr(null);
    try {
      await deleteCategory(cat.id, cat.name.en || cat.name.fr, user);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to delete category');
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
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#E53935] hover:bg-[#d32f2f] text-white text-xs font-semibold shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" /> {t.addBtn}
        </button>
      </div>

      {err && !editing && (
        <div className="text-xs text-[#E53935] bg-[#E53935]/10 border border-[#E53935]/30 p-3 rounded-xl">
          {err}
        </div>
      )}

      <div className="rounded-2xl bg-[#1C1C1C] border border-white/10 divide-y divide-white/10">
        {sorted.map((cat, idx) => (
          <div key={cat.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="font-mono-num text-xs text-[#BDBDBD] w-6 shrink-0">{cat.displayOrder}</span>
              <div className="w-11 h-11 rounded-xl overflow-hidden bg-[#101010] border border-white/10 shrink-0">
                <ProductVisual src={cat.imageUrl} alt={tText(cat.name, lang)} categoryId={cat.id} />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-bold text-white text-sm">{tText(cat.name, lang)}</span>
                  <span className="text-xs text-[#BDBDBD] truncate max-w-full">
                    / {cat.name.fr} / {cat.name.en} / {cat.name.ar}
                  </span>
                  {cat.isDemo && <span className="text-xs text-[#D4AF37]">{t.demoTag}</span>}
                </div>
                <div className="text-xs text-[#BDBDBD] truncate max-w-md">
                  {tText(cat.description, lang)}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => moveOrder(idx, -1)}
                className="min-w-[44px] min-h-[44px] rounded-xl bg-[#101010] border border-white/10 flex items-center justify-center text-[#BDBDBD] hover:text-white disabled:opacity-30 cursor-pointer"
                aria-label="Move up"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={idx === sorted.length - 1}
                onClick={() => moveOrder(idx, 1)}
                className="min-w-[44px] min-h-[44px] rounded-xl bg-[#101010] border border-white/10 flex items-center justify-center text-[#BDBDBD] hover:text-white disabled:opacity-30 cursor-pointer"
                aria-label="Move down"
              >
                <ArrowDown className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => toggleActive(cat)}
                className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  cat.isActive
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    : 'bg-white/5 text-[#BDBDBD] border border-white/10'
                }`}
              >
                {cat.isActive ? t.active : t.hidden}
              </button>
              <button
                type="button"
                onClick={() => openEdit(cat)}
                className="min-w-[104px] min-h-[48px] rounded-xl bg-[#F5A623] border border-[#F5A623] inline-flex items-center justify-center gap-2 px-3 text-[#171412] shadow-sm hover:bg-[#FFC04D] cursor-pointer"
                aria-label="Edit"
              >
                <Edit2 className="h-5 w-5" /><span className="text-sm font-extrabold">{lang === 'ar' ? 'تعديل' : t.modalEdit}</span>
              </button>
              <button
                type="button"
                onClick={() => handleDelete(cat)}
                className="min-w-[104px] min-h-[48px] rounded-xl bg-[#C9362B] border border-[#C9362B] inline-flex items-center justify-center gap-2 px-3 text-white shadow-sm hover:bg-[#E04438] cursor-pointer"
                aria-label="Delete"
              >
                <Trash2 className="h-5 w-5" /><span className="text-sm font-extrabold">{lang === 'ar' ? 'حذف' : t.remove}</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="category-modal-title"
          onClick={() => setEditing(null)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-[#1C1C1C] border border-white/10 p-5 sm:p-6 space-y-4 max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 id="category-modal-title" className="text-lg font-bold text-white">
                {isNew ? t.modalCreate : t.modalEdit}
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-[#BDBDBD] mb-1">{t.nameFr}</label>
                <input
                  required
                  value={editing.name.fr}
                  onChange={(e) => setEditing({ ...editing, name: { ...editing.name, fr: e.target.value } })}
                  className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#BDBDBD] mb-1">{t.nameEn}</label>
                <input
                  required
                  value={editing.name.en}
                  onChange={(e) => setEditing({ ...editing, name: { ...editing.name, en: e.target.value } })}
                  className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#BDBDBD] mb-1">{t.nameAr}</label>
                <input
                  required
                  dir="rtl"
                  value={editing.name.ar}
                  onChange={(e) => setEditing({ ...editing, name: { ...editing.name, ar: e.target.value } })}
                  className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#BDBDBD] mb-1">{t.slug}</label>
                <input
                  value={editing.slug}
                  onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                  placeholder="burgers"
                  className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#BDBDBD] mb-1">{t.displayOrder}</label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={editing.displayOrder}
                  onChange={(e) => setEditing({ ...editing, displayOrder: Number(e.target.value) })}
                  className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white font-mono-num"
                />
              </div>
            </div>

            {/* Category Photo Upload & Preview */}
            <div className="space-y-2">
              <label className="block text-xs text-[#BDBDBD]">{t.photoLabel}</label>
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-3">
                <div className="w-16 h-16 rounded-xl overflow-hidden bg-[#101010] border border-white/10 shrink-0">
                  <ProductVisual src={editing.imageUrl} alt={tText(editing.name, lang) || 'Category'} categoryId={editing.id} />
                </div>
                <div className="flex-1 min-w-0 flex flex-wrap items-center gap-2">
                  <input
                    dir="ltr"
                    value={editing.imageUrl}
                    onChange={(e) => setEditing({ ...editing, imageUrl: e.target.value })}
                    placeholder="https://... or /src/assets/images/..."
                    className="flex-1 min-w-[140px] min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-xs text-white"
                  />
                  <label className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-[#D4AF37] text-black text-xs font-bold cursor-pointer hover:bg-[#c49f2d]">
                    <Upload className="w-4 h-4 shrink-0" />
                    <span>{uploading ? t.uploading : t.upload}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleUploadImage(file);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {Object.entries(GENERATED_IMAGES).map(([key, url]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setEditing({ ...editing, imageUrl: url })}
                    className={`min-h-[36px] px-3 py-1 rounded-lg text-xs border cursor-pointer ${
                      editing.imageUrl === url
                        ? 'border-[#D4AF37] text-[#D4AF37]'
                        : 'border-white/10 text-[#BDBDBD]'
                    }`}
                  >
                    {key}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs text-[#BDBDBD]">{t.descriptionsLabel}</label>
              <input
                value={editing.description.fr}
                onChange={(e) => setEditing({ ...editing, description: { ...editing.description, fr: e.target.value } })}
                placeholder="Description FR"
                className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white"
              />
              <input
                value={editing.description.en}
                onChange={(e) => setEditing({ ...editing, description: { ...editing.description, en: e.target.value } })}
                placeholder="Description EN"
                className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white"
              />
              <input
                dir="rtl"
                value={editing.description.ar}
                onChange={(e) => setEditing({ ...editing, description: { ...editing.description, ar: e.target.value } })}
                placeholder="الوصف بالعربية"
                className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <label className="inline-flex items-center gap-2 min-h-[44px] text-xs text-[#BDBDBD] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.isDemo}
                  onChange={(e) => setEditing({ ...editing, isDemo: e.target.checked })}
                  className="w-4 h-4"
                />
                <span>{t.markDemo}</span>
              </label>
              <button
                type="submit"
                disabled={saving || uploading}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#F5A623] text-[#171412] text-sm font-bold cursor-pointer hover:bg-[#FFC04D] disabled:opacity-60"
              >
                {saving ? t.saving : t.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
