import React, { useEffect, useState } from 'react';
import { Clock, Flame, ListChecks, Minus, Plus, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatDZD, tText, UI_STRINGS } from '../../i18n/translations';
import type { Product, ProductExtra, ProductIngredient, ProductVariant } from '../../types/restaurant';
import { ProductVisual } from '../common/ProductVisual';

interface ProductDetailModalProps {
  product: Product | null;
  onClose: () => void;
  onAdded: () => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  onClose,
  onAdded,
}) => {
  const { lang, addToSelection } = useApp();
  const dict = UI_STRINGS[lang];

  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | undefined>(undefined);
  const [selectedExtras, setSelectedExtras] = useState<ProductExtra[]>([]);
  const [removedIngredients, setRemovedIngredients] = useState<ProductIngredient[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [instructions, setInstructions] = useState('');

  useEffect(() => {
    if (!product) return;
    setSelectedImageIdx(0);
    setSelectedVariant(product.variants?.[0]);
    setSelectedExtras([]);
    setRemovedIngredients([]);
    setQuantity(1);
    setInstructions('');
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [product, onClose]);

  if (!product) return null;

  const images =
    product.galleryUrls && product.galleryUrls.length > 0
      ? product.galleryUrls
      : product.imageUrl
        ? [product.imageUrl]
        : [];

  const basePrice =
    product.discountPrice !== null && product.discountPrice > 0 && product.discountPrice < product.price
      ? product.discountPrice
      : product.price;

  const variantDelta = selectedVariant ? selectedVariant.priceDelta : 0;
  const extrasSum = selectedExtras.reduce((sum, e) => sum + e.price, 0);
  const unitTotal = basePrice + variantDelta + extrasSum;
  const grandTotal = unitTotal * quantity;
  const ingredientData = product.ingredients;
  const ingredientNames = ingredientData && typeof ingredientData === 'object' && !Array.isArray(ingredientData)
    ? ingredientData as Partial<Record<'ar' | 'fr' | 'en', string[]>>
    : null;
  const localizedIngredientNames = ingredientNames?.[lang] || ingredientNames?.fr || ingredientNames?.en || ingredientNames?.ar || [];
  const ingredientsText = typeof ingredientData === 'string'
    ? ingredientData.trim()
    : ingredientData && !Array.isArray(ingredientData) && typeof ingredientData === 'object' && !ingredientNames
      ? tText(ingredientData as any, lang).trim()
      : '';
  const displayIngredients: ProductIngredient[] = product.ingredientOptions?.length
    ? product.ingredientOptions
    : localizedIngredientNames.map((name, index) => ({
        id: `ingredient-${index}-${name}`,
        name: {
          ar: ingredientNames?.ar?.[index] || name,
          fr: ingredientNames?.fr?.[index] || name,
          en: ingredientNames?.en?.[index] || name,
        },
        removable: true,
      }));

  const toggleIngredient = (ingredient: ProductIngredient) => {
    if (!ingredient.removable) return;
    setRemovedIngredients((prev) => prev.some((item) => item.id === ingredient.id)
      ? prev.filter((item) => item.id !== ingredient.id)
      : [...prev, ingredient]);
  };

  const toggleExtra = (extra: ProductExtra) => {
    setSelectedExtras((prev) =>
      prev.some((e) => e.id === extra.id) ? prev.filter((e) => e.id !== extra.id) : [...prev, extra],
    );
  };

  const handleAdd = () => {
    if (!product.isAvailable) return;
    addToSelection(product, quantity, selectedVariant, selectedExtras, instructions, removedIngredients);
    onAdded();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-[#090909]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
      onClick={onClose}
    >
      <div
        className="relative w-full h-[100dvh] sm:h-[96dvh] sm:max-w-2xl bg-[#090909] sm:border sm:border-white/10 sm:rounded-[30px] overflow-hidden shadow-[0_-18px_70px_rgba(0,0,0,0.55)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Product photography: dedicated upper stage keeps the full dish visible on phones */}
        <div className="absolute inset-0 bg-[#090909]">
          <div className={`absolute inset-x-0 top-0 ${images.length ? "h-[42dvh] sm:h-[48dvh]" : "h-[24dvh] sm:h-[28dvh]"} overflow-hidden bg-[#090909]`}>
            {images.length > 0 ? (
              <>
                <ProductVisual
                  src={images[selectedImageIdx]}
                  alt=""
                  categoryId={product.categoryId}
                  className="absolute inset-0 !h-full !w-full !object-cover blur-2xl scale-110 opacity-40"
                />
                <div className="absolute inset-0 bg-black/15" />
                <ProductVisual
                  src={images[selectedImageIdx]}
                  alt={tText(product.name, lang)}
                  categoryId={product.categoryId}
                  className="absolute inset-0 z-[1] !h-full !w-full !object-contain px-3 pt-20 pb-3"
                />
              </>
            ) : (
              <div className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(ellipse_at_center,rgba(232,74,39,.13),transparent_65%)]">
                <div className="rounded-2xl border border-white/10 bg-black/30 px-5 py-3 text-center backdrop-blur">
                  <span className="block text-xs font-bold tracking-[.2em] text-[#D4AF37]">MEXICAN FOOD 39</span>
                  <span className="mt-1 block text-xs text-white/55">{lang === 'ar' ? 'تفاصيل المنتج' : lang === 'fr' ? 'Détails du produit' : 'Product details'}</span>
                </div>
              </div>
            )}
            <div className="absolute inset-0 z-[2] pointer-events-none bg-gradient-to-b from-black/45 via-transparent to-black/10" />
          </div>
          <div className={`absolute inset-x-0 ${images.length ? "top-[40dvh] sm:top-[46dvh]" : "top-[22dvh] sm:top-[26dvh]"} bottom-0 z-[2] pointer-events-none bg-gradient-to-b from-transparent via-[#090909]/45 to-[#090909]`} />
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[3] h-32 bg-gradient-to-b from-black/45 to-transparent" />
          <div className="absolute top-[max(1rem,env(safe-area-inset-top))] inset-x-4 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="relative z-[4] min-w-[48px] min-h-[48px] rounded-full border border-white/25 bg-black/45 hover:bg-black/70 backdrop-blur-xl text-white flex items-center justify-center shadow-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <span className="rounded-full border border-white/20 bg-black/35 px-4 py-2 text-[10px] font-black tracking-[0.24em] text-white/90 backdrop-blur-xl">
              MEXICAN FOOD 39
            </span>
          </div>
          <div className="hidden">
            <span className="inline-flex rounded-full border border-[#D7FF45]/40 bg-black/35 px-3 py-1.5 text-[10px] font-bold tracking-widest text-[#D4AF37] backdrop-blur-md">
              {lang === 'ar' ? 'اختيار الشيف' : lang === 'fr' ? 'SÉLECTION DU CHEF' : "CHEF'S PICK"}
            </span>
          </div>
          {images.length > 1 && (
            <div className="absolute top-1/2 start-4 -translate-y-1/2 flex flex-col gap-2">
              {images.map((imgUrl, idx) => (
                <button
                  key={`${imgUrl}_${idx}`}
                  type="button"
                  onClick={() => setSelectedImageIdx(idx)}
                  aria-label={`Photo ${idx + 1}`}
                  className={`w-12 h-12 rounded-xl overflow-hidden border-2 shadow-lg transition-all cursor-pointer ${
                    idx === selectedImageIdx ? 'border-[#D7FF45] scale-105' : 'border-white/35 opacity-75'
                  }`}
                >
                  <img src={imgUrl} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Scrollable Details */}
        <div className={`absolute inset-x-0 ${images.length ? "top-[40dvh] sm:top-[46dvh]" : "top-[22dvh] sm:top-[26dvh]"} bottom-[max(88px,calc(72px+env(safe-area-inset-bottom)))] z-10 overflow-y-auto overscroll-contain rounded-t-[30px] border-t border-white/15 bg-[#101010]/94 px-5 pb-6 pt-4 shadow-[0_-18px_60px_rgba(0,0,0,0.5)] backdrop-blur-2xl sm:bottom-[96px] sm:mx-auto sm:max-w-2xl sm:rounded-[28px] sm:border space-y-4 sm:space-y-5`}>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#BDBDBD] mb-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] border border-white/[0.08] px-3 py-1.5 font-mono-num">
                <Clock className="w-3.5 h-3.5 text-[#D4AF37]" />
                {product.prepTimeMinutes} {dict.minutes}
              </span>
              {product.spicyLevel > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[#E53935] font-medium">
                    <Flame className="w-3.5 h-3.5" />
                    {dict.spicy} ({product.spicyLevel}/3)
                  </span>
                </>
              )}
              {product.isDemo && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="rounded-full border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 py-1 text-[#D4AF37]">Demo Item</span>
                </>
              )}
            </div>
            <div className="flex flex-row items-start justify-between gap-3">
              <h2 id="product-modal-title" className="font-display min-w-0 flex-1 text-[clamp(1.35rem,5.5vw,2.25rem)] font-black leading-[1.2] tracking-tight text-white">
                {tText(product.name, lang)}
              </h2>
              <div className="flex items-baseline gap-2 shrink-0 rounded-xl bg-transparent border border-[#D4AF37]/25 px-3 py-2">
                <div className="font-mono-num text-base sm:text-lg font-bold text-[#D4AF37]">
                  {formatDZD(basePrice, lang)}
                </div>
                {product.discountPrice !== null && product.discountPrice > 0 && product.discountPrice < product.price && (
                  <div className="font-mono-num text-xs text-[#BDBDBD] line-through">
                    {formatDZD(product.price, lang)}
                  </div>
                )}
              </div>
            </div>
            <p className="text-sm sm:text-base text-[#BDBDBD] mt-1 leading-7 prose-measure">
              {tText(product.description, lang)}
            </p>

            {(displayIngredients.length > 0 || ingredientsText) && (
              <div className="mt-4 rounded-[20px] bg-[#171615] border border-white/[0.09] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D4AF37]">
                    <ListChecks className="w-3.5 h-3.5 shrink-0" />
                    <span>{dict.ingredientsLabel}</span>
                  </div>
                  {displayIngredients.length > 0 && (
                    <span className="text-[10px] text-white/45">
                      {lang === 'ar' ? 'اضغط لإزالة مكوّن' : lang === 'fr' ? 'Touchez pour retirer' : 'Tap to remove'}
                    </span>
                  )}
                </div>
                {displayIngredients.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {displayIngredients.map((ingredient) => {
                      const removed = removedIngredients.some((item) => item.id === ingredient.id);
                      return (
                        <button key={ingredient.id} type="button" disabled={!ingredient.removable}
                          aria-pressed={removed} onClick={() => toggleIngredient(ingredient)}
                          className={`min-h-[42px] px-3.5 rounded-full border text-xs font-semibold transition-all ${removed ? 'border-[#E53935]/70 bg-[#E53935]/15 text-[#F0A5A2] line-through' : 'border-white/10 bg-[#101010] text-white/85'} ${ingredient.removable ? 'cursor-pointer active:scale-95 hover:border-[#D7FF45]/60' : 'cursor-default opacity-80'}`}>
                          {tText(ingredient.name, lang)}{ingredient.removable ? (removed ? '  ×' : '  +') : ''}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-white/70 leading-7">{ingredientsText}</p>
                )}
              </div>
            )}
          </div>

          {/* Variants / Sizes */}
          {product.variants && product.variants.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-white mb-2.5">{dict.sizeOrVariant}</h3>
              <div className="grid grid-cols-2 gap-2.5">
                {product.variants.map((variant) => {
                  const active = selectedVariant?.id === variant.id;
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedVariant(variant)}
                      className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        active
                          ? 'border-[#E53935] bg-[#E53935]/15 text-white font-semibold'
                          : 'border-white/10 bg-[#141414] text-[#BDBDBD] hover:border-white/25'
                      }`}
                    >
                      <span className="truncate">{tText(variant.name, lang)}</span>
                      <span className="font-mono-num text-xs text-[#D4AF37] shrink-0">
                        {variant.priceDelta > 0 ? `+${formatDZD(variant.priceDelta, lang)}` : '—'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Sauces and extras — grouped like the reference ordering flow */}
          {(['sauce', 'extra'] as const).map((kind) => {
            const choices = (product.extras || []).filter((item) => item.type === kind);
            const selectedCount = choices.filter((item) => selectedExtras.some((selected) => selected.id === item.id)).length;
            const heading = kind === 'sauce'
              ? (lang === 'ar' ? 'اختر صلصاتك المفضلة' : lang === 'fr' ? 'Choisissez vos sauces' : 'Choose your sauces')
              : (lang === 'ar' ? 'أضف لمستك الخاصة' : lang === 'fr' ? 'Personnalisez avec des suppléments' : 'Make it yours with extras');
            return (
              <div key={kind}>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <h3 className="text-sm font-semibold text-white">{heading}</h3>
                  {choices.length > 0 && (
                    <span className="text-[10px] text-white/45">
                      {selectedCount} / {choices.length}
                    </span>
                  )}
                </div>
                {choices.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {choices.map((choice) => {
                      const checked = selectedExtras.some((item) => item.id === choice.id);
                      return (
                        <button
                          key={choice.id}
                          type="button"
                          aria-pressed={checked}
                          onClick={() => toggleExtra(choice)}
                          className={`min-h-[54px] px-4 py-3 rounded-2xl border text-sm flex items-center justify-between gap-3 transition-all cursor-pointer ${
                            checked
                              ? 'border-[#D4AF37]/70 bg-[#D4AF37]/10 text-white font-semibold shadow-[0_0_18px_rgba(212,175,55,0.08)]'
                              : 'border-white/10 bg-[#141414] text-[#BDBDBD] hover:border-white/25'
                          }`}
                        >
                          <span className="min-w-0 text-start leading-5">{tText(choice.name, lang)}</span>
                          <span className="flex items-center gap-2 shrink-0">
                            <span className="font-mono-num text-xs font-bold text-[#D7FF45]">
                              {choice.price > 0 ? `+${formatDZD(choice.price, lang)}` : (lang === 'ar' ? 'مجاني' : lang === 'fr' ? 'Gratuit' : 'Free')}
                            </span>
                            <span className={`w-5 h-5 rounded-full border flex items-center justify-center text-[11px] ${
                              checked ? 'bg-[#D4AF37] border-[#D4AF37] text-black' : 'border-white/25 text-transparent'
                            }`}>✓</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-white/10 bg-white/[0.03] px-4 py-3 text-xs leading-6 text-white/45">
                    {lang === 'ar'
                      ? (kind === 'sauce' ? 'لا توجد صلصات مضافة لهذا الطبق بعد.' : 'لا توجد إضافات متاحة لهذا الطبق بعد.')
                      : lang === 'fr'
                        ? (kind === 'sauce' ? 'Aucune sauce configurée pour ce plat.' : 'Aucun supplément configuré pour ce plat.')
                        : (kind === 'sauce' ? 'No sauces configured for this dish yet.' : 'No extras configured for this dish yet.')}
                  </p>
                )}
              </div>
            );
          })}

          {/* Special Notes for Waiter */}
          <div>
            <label htmlFor="item-instructions" className="block text-sm font-semibold text-white mb-2">
              {lang === 'ar' ? 'أضف لمستك الخاصة' : lang === 'fr' ? 'Votre touche personnelle' : 'Make it your own'}
            </label>
            <div className="overflow-hidden rounded-[22px] border border-[#D4AF37]/25 bg-[linear-gradient(145deg,rgba(212,175,55,.10),rgba(232,74,39,.07)_48%,rgba(20,20,20,.96))] p-4 shadow-[0_14px_34px_rgba(0,0,0,.22)] sm:p-5">
              <div className="mb-3 flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 text-lg">✍️</span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#F4D58A]">{lang === 'ar' ? 'كيف تحب أن نحضّر طبقك؟' : lang === 'fr' ? 'Comment souhaitez-vous votre plat ?' : 'How would you like your dish?'}</p>
                  <p className="mt-1 text-xs leading-5 text-white/55">{lang === 'ar' ? 'اكتب تعليماتك أو لمستك الخاصة، وسيطّلع عليها النادل.' : lang === 'fr' ? 'Écrivez vos préférences, le serveur les verra.' : 'Write your preferences or instructions for the waiter.'}</p>
                </div>
              </div>
              <textarea
                id="item-instructions"
                rows={3}
                maxLength={300}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value.slice(0, 300))}
                placeholder={lang === 'ar' ? 'مثال: الصلصة على الجانب، دون بصل، أريدها حارة...' : lang === 'fr' ? 'Ex. : sauce à part, sans oignons, bien épicé...' : 'E.g. sauce on the side, no onions, extra spicy...'}
                className="min-h-[104px] w-full resize-y rounded-2xl border border-white/10 bg-[#090909]/70 px-4 py-3.5 text-sm leading-7 text-white placeholder:text-white/35 outline-none transition focus:border-[#D4AF37]/70 focus:ring-2 focus:ring-[#D4AF37]/10"
              />
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="text-[11px] text-white/45">{lang === 'ar' ? 'اختياري · لا يؤثر على السعر' : lang === 'fr' ? 'Facultatif · sans effet sur le prix' : 'Optional · does not affect the price'}</span>
                <span className="font-mono-num text-[11px] text-[#D4AF37]">{instructions.length}/300</span>
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Bottom Add Bar */}
        <div className="absolute inset-x-0 bottom-0 z-20 px-4 py-3 sm:p-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-[#090909]/95 backdrop-blur-2xl border-t border-white/[0.10] flex items-center justify-between gap-2.5 sm:gap-3 shrink-0">
          <div className="inline-flex items-center rounded-xl bg-white/[0.06] border border-white/[0.10] p-1 shrink-0">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-white hover:bg-white/10 cursor-pointer"
              aria-label="Decrease quantity"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="font-mono-num w-8 text-center text-sm font-bold text-white">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(50, q + 1))}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-white hover:bg-white/10 cursor-pointer"
              aria-label="Increase quantity"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            disabled={!product.isAvailable}
            onClick={handleAdd}
            className="flex-1 min-w-0 min-h-[50px] px-3 sm:px-4 py-3 rounded-xl bg-gradient-to-r from-[#F04438] to-[#D92D20] hover:bg-[#d32f2f] disabled:bg-white/10 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all shadow-[0_7px_22px_rgba(229,57,53,0.22)] active:scale-[0.98] cursor-pointer"
          >
            <span className="text-center leading-tight">{dict.addToSelection}</span>
            <span className="font-mono-num shrink-0">· {formatDZD(grandTotal, lang)}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
