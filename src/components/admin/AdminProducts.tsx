import React, { useEffect, useMemo, useState } from 'react';
import { Edit2, Plus, Trash2, Upload, X } from 'lucide-react';
import { ADMIN_STRINGS } from '../../i18n/adminTranslations';
import { formatDZD, tText } from '../../i18n/translations';
import { deleteProduct, saveProduct, translateProductContent, uploadImageAsset } from '../../services/supabaseService';
import type { AdminActor, Category, Language, Product, ProductExtra, ProductIngredient, ProductVariant } from '../../types/restaurant';
import { ProductVisual } from '../common/ProductVisual';

function ingredientField(value: Product['ingredients'], language: Language): string {
  if (typeof value === 'string') return value;
  const localized = value?.[language];
  return Array.isArray(localized) ? localized.join(', ') : localized || '';
}

interface AdminProductsProps {
  products: Product[];
  categories: Category[];
  lang: Language;
  user: AdminActor;
  isSeeded: boolean;
}

export const AdminProducts: React.FC<AdminProductsProps> = ({
  products,
  categories,
  lang,
  user,
}) => {
  const t = ADMIN_STRINGS[lang].products;
  const [filterCat, setFilterCat] = useState('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Omit<Product, 'createdAt' | 'updatedAt'> | null>(null);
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => {
        if (filterCat !== 'all' && p.categoryId !== filterCat) return false;
        if (!q) return true;
        return (
          p.name.en.toLowerCase().includes(q) ||
          p.name.fr.toLowerCase().includes(q) ||
          p.name.ar.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.displayOrder - b.displayOrder);
  }, [products, filterCat, search]);

  const openCreate = () => {
    setIsNew(true);
    setErr(null);
    setEditing({
      id: `prod_${Date.now()}`,
      categoryId: categories[0]?.id || 'cat_burgers',
      slug: '',
      name: { ar: '', fr: '', en: '' },
      description: { ar: '', fr: '', en: '' },
      ingredients: { ar: '', fr: '', en: '' },
      ingredientOptions: [],
      imageUrl: '',
      galleryUrls: [],
      price: 700,
      discountPrice: null,
      prepTimeMinutes: 12,
      isAvailable: true,
      isFeatured: false,
      isDemo: false,
      spicyLevel: 0,
      variants: [],
      extras: [],
      displayOrder: products.length + 1,
    });
  };

  const openEdit = (prod: Product) => {
    setIsNew(false);
    setErr(null);
    setEditing({
      ...prod,
      ingredients: prod.ingredients || { ar: '', fr: '', en: '' },
      ingredientOptions: prod.ingredientOptions || [],
    });
  };

  const handleUploadImage = async (file: File) => {
    if (!editing) return;
    setUploading(true);
    setErr(null);
    try {
      const url = await uploadImageAsset(file, 'products');
      setEditing({
        ...editing,
        imageUrl: url,
        galleryUrls: url ? [url, ...editing.galleryUrls.filter((u) => u !== url)].slice(0, 6) : editing.galleryUrls,
      });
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
      const translated = await translateProductContent(editing);
      await saveProduct(translated, isNew, user);
      setEditing(null);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to save product');
    } finally {
      setSaving(false);
    }
  };

  const toggleProductField = async (prod: Product, patch: Partial<Product>) => {
    setErr(null);
    try {
      await saveProduct({ ...prod, ...patch }, false, user);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to update product');
    }
  };

  const handleDeleteProduct = async (prod: Product) => {
    setErr(null);
    try {
      await deleteProduct(prod.id, prod.name.en || prod.name.fr, user);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to delete product');
    }
  };

  const addVariant = () => {
    if (!editing) return;
    const next: ProductVariant = {
      id: `v_${Date.now()}`,
      name: { ar: 'كبير', fr: 'Grand', en: 'Large' },
      priceDelta: 200,
    };
    setEditing({ ...editing, variants: [...editing.variants, next] });
  };

  const addIngredient = () => {
    if (!editing) return;
    const next: ProductIngredient = {
      id: `ing_${Date.now()}`,
      name: { ar: 'مكوّن جديد', fr: 'Nouvel ingrédient', en: 'New ingredient' },
      removable: true,
    };
    setEditing({ ...editing, ingredientOptions: [...(editing.ingredientOptions || []), next] });
  };

  const addExtra = () => {
    if (!editing) return;
    const next: ProductExtra = {
      id: `ex_${Date.now()}`,
      name: { ar: 'جبن إضافي', fr: 'Supplément Fromage', en: 'Extra Cheese' },
      price: 100,
      type: 'extra',
    };
    setEditing({ ...editing, extras: [...editing.extras, next] });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="flex flex-col min-[460px]:flex-row items-stretch min-[460px]:items-center gap-3 w-full sm:w-auto">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchPlaceholder}
            className="min-h-[44px] rounded-xl bg-[#1C1C1C] border border-white/10 px-3.5 text-sm text-white w-full sm:w-64"
          />
          <select
            value={filterCat}
            onChange={(e) => setFilterCat(e.target.value)}
            aria-label={t.allCategories}
            className="min-h-[44px] rounded-xl bg-[#1C1C1C] border border-white/10 px-3 text-sm text-white w-full min-[460px]:w-auto"
          >
            <option value="all">{t.allCategories}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {tText(c.name, lang)}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#E53935] hover:bg-[#d32f2f] text-white text-xs font-semibold shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" /> {t.addBtn}
        </button>
      </div>

      {err && !editing && (
        <div className="text-xs text-[#E53935] bg-[#E53935]/10 border border-[#E53935]/30 p-3 rounded-xl">
          {err}
        </div>
      )}

      {/* Mobile Stacked Product Cards (<md) */}
      <div className="md:hidden grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {filtered.map((prod) => {
          const cat = categories.find((c) => c.id === prod.categoryId);
          return (
            <div
              key={prod.id}
              className="rounded-2xl bg-[#1C1C1C] border border-white/10 p-4 space-y-3"
            >
              <div className="flex items-start gap-3">
                <div className="w-14 h-14 rounded-xl overflow-hidden bg-[#101010] border border-white/10 shrink-0">
                  <ProductVisual src={prod.imageUrl} alt={tText(prod.name, lang)} categoryId={prod.categoryId} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-white text-sm leading-snug">
                    {tText(prod.name, lang)}
                    {prod.isDemo && <span className="ms-1.5 text-xs font-normal text-[#D4AF37]">{t.demoTag}</span>}
                  </div>
                  <div className="text-xs text-[#BDBDBD] mt-0.5 truncate">
                    {cat ? tText(cat.name, lang) : prod.categoryId}
                  </div>
                  <div className="flex items-baseline gap-2 mt-1 font-mono-num">
                    <span className="text-sm font-bold text-white">{formatDZD(prod.price, lang)}</span>
                    {prod.discountPrice && (
                      <span className="text-xs text-[#E53935]">
                        {t.promoPrefix} {formatDZD(prod.discountPrice, lang)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-white/10">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void toggleProductField(prod, { isAvailable: !prod.isAvailable })}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold cursor-pointer ${
                      prod.isAvailable
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-white/5 text-[#BDBDBD]'
                    }`}
                  >
                    {prod.isAvailable ? t.inStock : t.soldOut}
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleProductField(prod, { isFeatured: !prod.isFeatured })}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold cursor-pointer ${
                      prod.isFeatured ? 'bg-[#D4AF37]/20 text-[#D4AF37]' : 'bg-white/5 text-[#BDBDBD]'
                    }`}
                  >
                    {prod.isFeatured ? t.featured : t.standard}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(prod)}
                    className="min-w-[44px] min-h-[44px] rounded-xl bg-[#101010] border border-white/10 flex items-center justify-center text-[#BDBDBD] hover:text-white cursor-pointer"
                    aria-label={t.modalEdit}
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteProduct(prod)}
                    className="min-w-[44px] min-h-[44px] rounded-xl bg-[#101010] border border-white/10 flex items-center justify-center text-[#BDBDBD] hover:text-[#E53935] cursor-pointer"
                    aria-label={t.remove}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Tablet Landscape & Desktop Table (md+) */}
      <div className="hidden md:block rounded-2xl bg-[#1C1C1C] border border-white/10 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-white/10 text-xs text-[#BDBDBD]">
              <th className="text-start px-5 py-3.5 font-medium">{t.colProduct}</th>
              <th className="text-start px-4 py-3.5 font-medium">{t.colCategory}</th>
              <th className="text-end px-4 py-3.5 font-medium">{t.colPrice}</th>
              <th className="text-center px-4 py-3.5 font-medium">{t.colAvailable}</th>
              <th className="text-center px-4 py-3.5 font-medium">{t.colFeatured}</th>
              <th className="text-end px-5 py-3.5 font-medium">{t.colActions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/8">
            {filtered.map((prod) => {
              const cat = categories.find((c) => c.id === prod.categoryId);
              return (
                <tr key={prod.id} className="hover:bg-white/[0.02]">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl overflow-hidden bg-[#101010] border border-white/10 shrink-0">
                        <ProductVisual src={prod.imageUrl} alt={tText(prod.name, lang)} categoryId={prod.categoryId} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-white">
                          {tText(prod.name, lang)}
                          {prod.isDemo && (
                            <span className="ms-2 text-xs font-normal text-[#D4AF37]">{t.demoTag}</span>
                          )}
                        </div>
                        <div className="text-xs text-[#BDBDBD] truncate max-w-xs">
                          {prod.name.fr} · {prod.name.en} · {prod.name.ar}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-[#BDBDBD]">
                    {cat ? tText(cat.name, lang) : prod.categoryId}
                  </td>
                  <td className="px-4 py-3.5 text-end font-mono-num whitespace-nowrap">
                    <div className="font-bold text-white">{formatDZD(prod.price, lang)}</div>
                    {prod.discountPrice && (
                      <div className="text-xs text-[#E53935]">
                        {t.promoPrefix} {formatDZD(prod.discountPrice, lang)}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-center">
                    <button
                      type="button"
                      onClick={() => void toggleProductField(prod, { isAvailable: !prod.isAvailable })}
                      className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        prod.isAvailable
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-white/5 text-[#BDBDBD]'
                      }`}
                    >
                      {prod.isAvailable ? t.inStock : t.soldOut}
                    </button>
                  </td>
                  <td className="px-4 py-3.5 text-center">
                    <button
                      type="button"
                      onClick={() => void toggleProductField(prod, { isFeatured: !prod.isFeatured })}
                      className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        prod.isFeatured ? 'bg-[#D4AF37]/20 text-[#D4AF37]' : 'bg-white/5 text-[#BDBDBD]'
                      }`}
                    >
                      {prod.isFeatured ? t.featured : t.standard}
                    </button>
                  </td>
                  <td className="px-5 py-3.5 text-end">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEdit(prod)}
                        className="min-w-[44px] min-h-[44px] rounded-xl bg-[#101010] border border-white/10 flex items-center justify-center text-[#BDBDBD] hover:text-white cursor-pointer"
                        aria-label={t.modalEdit}
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteProduct(prod)}
                        className="min-w-[44px] min-h-[44px] rounded-xl bg-[#101010] border border-white/10 flex items-center justify-center text-[#BDBDBD] hover:text-[#E53935] cursor-pointer"
                        aria-label={t.remove}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Product Editor Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-editor-title"
          onClick={() => setEditing(null)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#1C1C1C] border border-white/10 p-4 sm:p-6 space-y-5"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 id="product-editor-title" className="text-xl font-bold text-white">
                {isNew ? t.modalNew : t.modalEdit}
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

            <div className="space-y-3 rounded-xl border border-[#D4AF37]/25 bg-[#D4AF37]/5 p-3">
              <div className="text-xs font-semibold text-[#D4AF37]">اكتب بالعربية فقط — ستُترجم النصوص تلقائياً إلى الفرنسية والإنجليزية</div>
              <div><label className="mb-1 block text-xs text-[#BDBDBD]">اسم الوجبة بالعربية</label><input required dir="rtl" value={editing.name.ar} onChange={(e) => setEditing({ ...editing, name: { ar: e.target.value, fr: '', en: '' } })} placeholder="مثال: تاكو الدجاج" className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white" /></div>
              <div><label className="mb-1 block text-xs text-[#BDBDBD]">وصف الوجبة بالعربية</label><textarea required dir="rtl" rows={3} value={editing.description.ar} onChange={(e) => setEditing({ ...editing, description: { ar: e.target.value, fr: '', en: '' } })} placeholder="اكتب وصف الوجبة..." className="w-full rounded-xl bg-[#101010] border border-white/10 px-3 py-3 text-sm text-white" /></div>
              <div><label className="mb-1 block text-xs text-[#BDBDBD]">المكونات بالعربية (افصل بينها بفاصلة)</label><textarea dir="rtl" rows={2} value={ingredientField(editing.ingredients, 'ar')} onChange={(e) => setEditing({ ...editing, ingredients: { ar: e.target.value, fr: '', en: '' } })} placeholder="دجاج، خس، طماطم، جبن، صلصة..." className="w-full rounded-xl bg-[#101010] border border-white/10 px-3 py-3 text-sm text-white" /></div>
            </div>

            <div className="grid grid-cols-1 min-[380px]:grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs text-[#BDBDBD] mb-1">{t.category}</label>
                <select
                  value={editing.categoryId}
                  onChange={(e) => setEditing({ ...editing, categoryId: e.target.value })}
                  className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-2.5 text-sm text-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {tText(c.name, lang)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#BDBDBD] mb-1">{t.priceLabel}</label>
                <input
                  type="number"
                  required
                  min={0}
                  value={editing.price}
                  onChange={(e) => setEditing({ ...editing, price: Number(e.target.value) })}
                  className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs text-[#BDBDBD] mb-1">{t.discountLabel}</label>
                <input
                  type="number"
                  min={0}
                  value={editing.discountPrice ?? ''}
                  onChange={(e) =>
                    setEditing({ ...editing, discountPrice: e.target.value ? Number(e.target.value) : null })
                  }
                  placeholder={t.optional}
                  className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs text-[#BDBDBD] mb-1">{t.prepMin}</label>
                <input
                  type="number"
                  min={1}
                  max={240}
                  value={editing.prepTimeMinutes}
                  onChange={(e) => setEditing({ ...editing, prepTimeMinutes: Number(e.target.value) })}
                  className="w-full min-h-[44px] rounded-xl bg-[#101010] border border-white/10 px-3 text-sm text-white font-mono-num"
                />
              </div>
            </div>

            {/* Image Upload, Preview & Built-in Presets */}
            <div className="space-y-2">
              <label className="block text-xs text-[#BDBDBD]">{t.photoLabel}</label>
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-3">
                <div className="w-16 h-16 rounded-xl overflow-hidden bg-[#101010] border border-white/10 shrink-0">
                  <ProductVisual
                    src={editing.imageUrl}
                    alt={tText(editing.name, lang) || 'Product'}
                    categoryId={editing.categoryId}
                  />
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
            </div>

            {/* Structured ingredients with customer removal permissions */}
            <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#101010]/40 p-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-white">مكوّنات قابلة للتخصيص</p>
                  <p className="text-[11px] text-[#BDBDBD]">حدد المكونات التي يسمح للزبون بحذفها من الطبق.</p>
                </div>
                <button type="button" onClick={addIngredient} className="min-h-[40px] px-3 rounded-lg text-xs text-[#D4AF37] border border-[#D4AF37]/30">إضافة مكوّن</button>
              </div>
              {(editing.ingredientOptions || []).map((ingredient, i) => (
                <div key={ingredient.id} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_auto_auto] gap-2 items-center">
                  <input value={ingredient.name.fr} onChange={(e) => {
                    const list = [...(editing.ingredientOptions || [])];
                    list[i] = { ...ingredient, name: { ...ingredient.name, fr: e.target.value } };
                    setEditing({ ...editing, ingredientOptions: list });
                  }} placeholder="FR" className="min-h-[40px] rounded-lg bg-[#101010] border border-white/10 px-2.5 text-xs text-white" />
                  <input value={ingredient.name.en} onChange={(e) => {
                    const list = [...(editing.ingredientOptions || [])];
                    list[i] = { ...ingredient, name: { ...ingredient.name, en: e.target.value } };
                    setEditing({ ...editing, ingredientOptions: list });
                  }} placeholder="EN" className="min-h-[40px] rounded-lg bg-[#101010] border border-white/10 px-2.5 text-xs text-white" />
                  <input dir="rtl" value={ingredient.name.ar} onChange={(e) => {
                    const list = [...(editing.ingredientOptions || [])];
                    list[i] = { ...ingredient, name: { ...ingredient.name, ar: e.target.value } };
                    setEditing({ ...editing, ingredientOptions: list });
                  }} placeholder="AR" className="min-h-[40px] rounded-lg bg-[#101010] border border-white/10 px-2.5 text-xs text-white" />
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-[#BDBDBD] whitespace-nowrap">
                    <input type="checkbox" checked={ingredient.removable} onChange={(e) => {
                      const list = [...(editing.ingredientOptions || [])];
                      list[i] = { ...ingredient, removable: e.target.checked };
                      setEditing({ ...editing, ingredientOptions: list });
                    }} />
                    قابل للحذف
                  </label>
                  <button type="button" onClick={() => setEditing({ ...editing, ingredientOptions: (editing.ingredientOptions || []).filter((_, idx) => idx !== i) })} className="min-h-[40px] px-2 text-xs text-[#E53935]">حذف</button>
                </div>
              ))}
            </div>

            {/* Variants */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">{t.sizesVariants}</span>
                <button
                  type="button"
                  onClick={addVariant}
                  className="min-h-[44px] px-2 text-xs text-[#D4AF37] hover:underline cursor-pointer"
                >
                  {t.addSize}
                </button>
              </div>
              {editing.variants.map((v, i) => (
                <div key={v.id} className="grid grid-cols-1 min-[380px]:grid-cols-2 sm:grid-cols-5 gap-2 items-center p-2.5 sm:p-0 rounded-xl bg-[#101010]/40 sm:bg-transparent">
                  <input
                    value={v.name.fr}
                    onChange={(e) => {
                      const copy = [...editing.variants];
                      copy[i] = { ...v, name: { ...v.name, fr: e.target.value } };
                      setEditing({ ...editing, variants: copy });
                    }}
                    placeholder="FR"
                    className="min-h-[44px] rounded-lg bg-[#101010] border border-white/10 px-2.5 text-xs text-white"
                  />
                  <input
                    value={v.name.en}
                    onChange={(e) => {
                      const copy = [...editing.variants];
                      copy[i] = { ...v, name: { ...v.name, en: e.target.value } };
                      setEditing({ ...editing, variants: copy });
                    }}
                    placeholder="EN"
                    className="min-h-[44px] rounded-lg bg-[#101010] border border-white/10 px-2.5 text-xs text-white"
                  />
                  <input
                    dir="rtl"
                    value={v.name.ar}
                    onChange={(e) => {
                      const copy = [...editing.variants];
                      copy[i] = { ...v, name: { ...v.name, ar: e.target.value } };
                      setEditing({ ...editing, variants: copy });
                    }}
                    placeholder="AR"
                    className="min-h-[44px] rounded-lg bg-[#101010] border border-white/10 px-2.5 text-xs text-white"
                  />
                  <input
                    type="number"
                    value={v.priceDelta}
                    onChange={(e) => {
                      const copy = [...editing.variants];
                      copy[i] = { ...v, priceDelta: Number(e.target.value) };
                      setEditing({ ...editing, variants: copy });
                    }}
                    placeholder="+DA"
                    className="min-h-[44px] rounded-lg bg-[#101010] border border-white/10 px-2.5 text-xs text-white font-mono-num"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setEditing({ ...editing, variants: editing.variants.filter((_, idx) => idx !== i) })
                    }
                    className="min-h-[44px] px-2 text-xs text-[#E53935] text-start cursor-pointer"
                  >
                    {t.remove}
                  </button>
                </div>
              ))}
            </div>

            {/* Extras */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">{t.extrasSauces}</span>
                <button
                  type="button"
                  onClick={addExtra}
                  className="min-h-[44px] px-2 text-xs text-[#D4AF37] hover:underline cursor-pointer"
                >
                  {t.addExtra}
                </button>
              </div>
              {editing.extras.map((ex, i) => (
                <div key={ex.id} className="grid grid-cols-1 min-[380px]:grid-cols-2 sm:grid-cols-5 gap-2 items-center p-2.5 sm:p-0 rounded-xl bg-[#101010]/40 sm:bg-transparent">
                  <input
                    value={ex.name.fr}
                    onChange={(e) => {
                      const copy = [...editing.extras];
                      copy[i] = { ...ex, name: { ...ex.name, fr: e.target.value } };
                      setEditing({ ...editing, extras: copy });
                    }}
                    placeholder="FR"
                    className="min-h-[44px] rounded-lg bg-[#101010] border border-white/10 px-2.5 text-xs text-white"
                  />
                  <input
                    value={ex.name.en}
                    onChange={(e) => {
                      const copy = [...editing.extras];
                      copy[i] = { ...ex, name: { ...ex.name, en: e.target.value } };
                      setEditing({ ...editing, extras: copy });
                    }}
                    placeholder="EN"
                    className="min-h-[44px] rounded-lg bg-[#101010] border border-white/10 px-2.5 text-xs text-white"
                  />
                  <input
                    dir="rtl"
                    value={ex.name.ar}
                    onChange={(e) => {
                      const copy = [...editing.extras];
                      copy[i] = { ...ex, name: { ...ex.name, ar: e.target.value } };
                      setEditing({ ...editing, extras: copy });
                    }}
                    placeholder="AR"
                    className="min-h-[44px] rounded-lg bg-[#101010] border border-white/10 px-2.5 text-xs text-white"
                  />
                  <input
                    type="number"
                    value={ex.price}
                    onChange={(e) => {
                      const copy = [...editing.extras];
                      copy[i] = { ...ex, price: Number(e.target.value) };
                      setEditing({ ...editing, extras: copy });
                    }}
                    placeholder="DA"
                    className="min-h-[44px] rounded-lg bg-[#101010] border border-white/10 px-2.5 text-xs text-white font-mono-num"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setEditing({ ...editing, extras: editing.extras.filter((_, idx) => idx !== i) })
                    }
                    className="min-h-[44px] px-2 text-xs text-[#E53935] text-start cursor-pointer"
                  >
                    {t.remove}
                  </button>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-white/10">
              <div className="flex flex-wrap items-center gap-4 text-xs text-[#BDBDBD]">
                <label className="inline-flex items-center gap-2 min-h-[44px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.isDemo}
                    onChange={(e) => setEditing({ ...editing, isDemo: e.target.checked })}
                    className="w-4 h-4"
                  />
                  <span>{t.demoItem}</span>
                </label>
                <label className="inline-flex items-center gap-2 min-h-[44px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.isFeatured}
                    onChange={(e) => setEditing({ ...editing, isFeatured: e.target.checked })}
                    className="w-4 h-4"
                  />
                  <span>{t.featuredCheck}</span>
                </label>
              </div>
              <button
                type="submit"
                disabled={saving || uploading}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#E53935] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {saving ? t.saving : t.saveProduct}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
