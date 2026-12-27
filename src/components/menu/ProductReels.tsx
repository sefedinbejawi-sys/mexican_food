import React from 'react';
import { Flame, Plus, ChevronUp, ChevronDown } from 'lucide-react';
import { formatDZD, tText } from '../../i18n/translations';
import { ProductVisual } from '../common/ProductVisual';
import type { Language, Product } from '../../types/restaurant';
import './ProductReels.css';

interface Props {
  products: Product[];
  lang: Language;
  onSelect: (product: Product) => void;
}

export const ProductReels: React.FC<Props> = ({ products, lang, onSelect }) => {
  if (!products.length) return null;
  return (
    <section className="mf39-reels-feed" aria-label={lang === 'ar' ? 'عرض الأطباق بأسلوب ريلز' : 'Reels menu'}>
      <div className="mf39-reels-hint" aria-hidden="true">
        <span>{lang === 'ar' ? 'اسحب للأعلى لاكتشاف الأطباق' : lang === 'fr' ? 'Faites défiler pour découvrir les plats' : 'Swipe to discover dishes'}</span>
        <span className="mf39-reels-hint__arrows"><ChevronUp /><ChevronDown /></span>
      </div>
      <div className="mf39-reels-viewport">
        {products.map((product, index) => (
          <article key={product.id} className="mf39-reels-feed__card group relative isolate">
            <button type="button" onClick={() => onSelect(product)} disabled={!product.isAvailable} aria-label={`${lang === 'ar' ? 'اختر طبق' : lang === 'fr' ? 'Choisir le plat' : 'Choose dish'}: ${tText(product.name, lang)}`} className="absolute inset-0 z-0 h-full w-full cursor-pointer disabled:cursor-not-allowed" >
              <ProductVisual src={product.imageUrl} alt={tText(product.name, lang)} categoryId={product.categoryId} className="!h-full !w-full" />
            </button>
            <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-black via-black/45 to-black/5" />
            <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between p-4">
              <span className="rounded-full border border-white/20 bg-black/45 px-3 py-1.5 text-[11px] font-bold text-white/85 backdrop-blur">{String(index + 1).padStart(2, '0')} / {String(products.length).padStart(2, '0')}</span>
              {product.spicyLevel > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-[#A63D2B]/90 px-3 py-1.5 text-xs font-bold text-white"><Flame className="h-3.5 w-3.5" />{product.spicyLevel}/3</span>}
            </div>
            <div className="absolute inset-x-0 bottom-0 z-20 p-5 sm:p-7">
              <p className="mb-2 text-[10px] font-bold tracking-[.18em] text-[#F1C66D]">{lang === 'ar' ? 'من قائمة المطعم' : lang === 'fr' ? 'À LA CARTE' : 'ON THE MENU'}</p>
              <h3 className="line-clamp-2 text-3xl font-black leading-tight text-white sm:text-4xl">{tText(product.name, lang)}</h3>
              <p className="mt-2 line-clamp-3 text-sm leading-6 text-white/75">{tText(product.description, lang)}</p>
              <div className="mt-4 flex items-center justify-between gap-3">
                <strong className="font-mono-num text-xl font-black text-[#F1C66D]">{formatDZD(product.discountPrice && product.discountPrice > 0 && product.discountPrice < product.price ? product.discountPrice : product.price, lang)}</strong>
                <button type="button" onClick={() => onSelect(product)} disabled={!product.isAvailable} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#E84A27] px-5 font-bold text-white shadow-lg transition active:scale-95 disabled:opacity-40">
                  <Plus className="h-5 w-5" />{lang === 'ar' ? 'خصص الطبق' : lang === 'fr' ? 'Personnaliser' : 'Customize'}
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
};
