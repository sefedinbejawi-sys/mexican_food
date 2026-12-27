import React from 'react';
import { Plus, Flame, Sparkles } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatDZD, tText, UI_STRINGS } from '../../i18n/translations';
import type { Product } from '../../types/restaurant';
import { ProductVisual } from '../common/ProductVisual';

interface ProductCardProps {
  product: Product;
  categoryName: string;
  onSelect: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, categoryName, onSelect }) => {
  const { lang } = useApp();
  const dict = UI_STRINGS[lang];
  const hasDiscount = product.discountPrice !== null && product.discountPrice > 0 && product.discountPrice < product.price;
  const price = hasDiscount ? product.discountPrice! : product.price;
  const description = tText(product.description, lang);
  const ingredients = product.ingredientOptions || [];

  return (
    <article
      onClick={() => onSelect(product)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(product);
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`${tText(product.name, lang)} — ${formatDZD(price, lang)}`}
      className={`group flex min-w-0 flex-col overflow-hidden rounded-[22px] border border-white/[0.10] bg-gradient-to-b from-[#1b1816] to-[#121110] shadow-[0_14px_34px_rgba(0,0,0,0.30)] transition-[border-color,transform,box-shadow] duration-300 hover:-translate-y-1 hover:border-[#FF6321]/45 hover:shadow-[0_18px_42px_rgba(0,0,0,0.4)] ${!product.isAvailable ? 'opacity-65' : ''}`}
    >
      <div className="relative aspect-[16/10] max-h-56 w-full overflow-hidden bg-[#0B0B0C] sm:aspect-[4/3] sm:max-h-72">
        <ProductVisual
          src={product.imageUrl}
          alt={tText(product.name, lang)}
          categoryId={product.categoryId}
          className="!h-full !w-full object-cover transition-transform duration-500 group-hover:scale-[1.035]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#171719]/65 via-transparent to-black/20" />
        <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
          <span className="max-w-[70%] truncate rounded-full border border-white/15 bg-black/55 px-3 py-1.5 text-[10px] font-extrabold text-white backdrop-blur-md">
            {categoryName}
          </span>
          <div className="flex items-center gap-1.5">
            {product.spicyLevel > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#E54835] px-2.5 py-1.5 text-[10px] font-black text-white shadow-lg">
                <Flame className="h-3 w-3" /> {product.spicyLevel}/3
              </span>
            )}
            {product.isDemo && (
              <span className="inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1.5 text-[10px] font-bold text-[#FFB27D] backdrop-blur-md">
                <Sparkles className="h-3 w-3" /> Demo
              </span>
            )}
          </div>
        </div>
        {!product.isAvailable && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/65">
            <span className="rounded-full border border-white/20 bg-black/60 px-4 py-2 text-sm font-bold text-white">{dict.unavailable}</span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col px-3 pb-3 pt-3 text-start sm:px-4 sm:pb-4">
        <h3 className="font-display text-xl font-black leading-tight text-white transition-colors group-hover:text-[#FF8A50] sm:text-2xl">
          {tText(product.name, lang)}
        </h3>
        {description && (
          <p className="mt-1.5 line-clamp-2 max-w-[38ch] text-[10px] leading-5 text-white/55 sm:text-xs">
            {description}
          </p>
        )}

        {ingredients.length > 0 && (
          <div className="mt-2 flex min-h-6 flex-wrap justify-start gap-1">
            {ingredients.slice(0, 3).map((ingredient) => (
              <span key={ingredient.id} className="rounded-full border border-white/[0.08] bg-black/25 px-2.5 py-1 text-[9px] font-medium text-white/55">
                {tText(ingredient.name, lang)}
              </span>
            ))}
            {ingredients.length > 3 && <span className="self-center text-[9px] text-white/40">+{ingredients.length - 3}</span>}
          </div>
        )}

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-white/[0.08] pt-3">
          <div className="min-w-0 text-start">
            <span className="mb-0.5 block text-[9px] font-bold uppercase tracking-[.16em] text-white/40">
              {lang === 'ar' ? 'السعر' : lang === 'fr' ? 'PRIX' : 'PRICE'}
            </span>
            <div className="flex flex-wrap items-baseline gap-1.5">
              <span className="font-mono-num text-base font-black text-[#F5A623] sm:text-lg">{formatDZD(price, lang)}</span>
              {hasDiscount && <span className="font-mono-num text-[10px] text-white/35 line-through">{formatDZD(product.price, lang)}</span>}
            </div>
          </div>
          <button
            type="button"
            disabled={!product.isAvailable}
            onClick={(event) => { event.stopPropagation(); onSelect(product); }}
            className="inline-flex h-10 w-10 min-h-10 shrink-0 items-center justify-center rounded-xl border border-[#E84A27]/50 bg-[#E84A27]/15 p-0 text-[#F06A3A] shadow-[0_5px_18px_rgba(255,99,33,0.22)] transition-all hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/35"
          >
            <span className="sr-only">{lang === 'ar' ? 'خصص طلبك' : lang === 'fr' ? 'Personnaliser' : 'Customize'}</span>
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>
    </article>
  );
};
