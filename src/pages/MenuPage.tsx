import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, ClipboardList, Facebook, Instagram, LayoutGrid, MessageCircle, Music2, Search, Sparkles, UtensilsCrossed, Clapperboard, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDZD, tText, UI_STRINGS } from '../i18n/translations';
import { OfflineIndicator } from '../components/common/PWAHelpers';
import { MenuHeader } from '../components/menu/MenuHeader';
import { LanguageSwitcher } from '../components/common/LanguageSwitcher';
import { ProductCard } from '../components/menu/ProductCard';
import { ProductReels } from '../components/menu/ProductReels';
import { BrandLogo } from '../components/common/BrandLogo';
import { ProductDetailModal } from '../components/menu/ProductDetailModal';
import { SelectionDrawer } from '../components/menu/SelectionDrawer';
import type { Product } from '../types/restaurant';

function ingredientSearchText(value: Product['ingredients'], lang: 'ar' | 'fr' | 'en'): string {
  if (typeof value === 'string') return value.toLowerCase();
  if (!value) return '';
  const localized = value[lang];
  if (Array.isArray(localized)) return localized.join(' ').toLowerCase();
  return typeof localized === 'string' ? localized.toLowerCase() : '';
}

export const MenuPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const {
    lang,
    settings,
    categories: adminCategories,
    products: adminProducts,
    publicCategories: categories,
    publicProducts: products,
    loadingData,
    setActiveTableCode,
    resolveTableFromCode,
    selectionCount,
    selectionSubtotal,
  } = useApp();

  const dict = UI_STRINGS[lang];

  const [selectedCatId, setSelectedCatId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectionOpen, setSelectionOpen] = useState(false);
  const [menuStarted, setMenuStarted] = useState(false);
  const [menuView, setMenuView] = useState<'grid' | 'reels'>('grid');

  const [tableToken] = useState(() => new URLSearchParams(window.location.hash.replace(/^#/, '')).get('token') || '');
  useEffect(() => {
    if (!tableToken) return;
    const cleanUrl = new URL(window.location.href);
    cleanUrl.hash = '';
    window.history.replaceState(window.history.state, '', `${cleanUrl.pathname}${cleanUrl.search}`);
  }, [tableToken]);

  const tableParam = searchParams.get('table');
  const tableResolution = useMemo(
    () => resolveTableFromCode(tableParam),
    [resolveTableFromCode, tableParam],
  );

  useEffect(() => {
    if (tableResolution.status === 'active' && tableResolution.table) {
      setActiveTableCode(tableResolution.table.code);
    } else {
      setActiveTableCode('');
    }
  }, [tableResolution, setActiveTableCode]);

  const activeCategories = useMemo(
    () => categories.filter((c) => c.isActive).sort((a, b) => a.displayOrder - b.displayOrder),
    [categories],
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products
      .filter((p) => {
        const catActive = activeCategories.some((c) => c.id === p.categoryId);
        if (!catActive) return false;
        if (selectedCatId !== 'all' && p.categoryId !== selectedCatId) return false;
        if (!q) return true;
        return (
          p.name.ar.toLowerCase().includes(q) ||
          p.name.fr.toLowerCase().includes(q) ||
          p.name.en.toLowerCase().includes(q) ||
          p.description.fr.toLowerCase().includes(q) ||
          p.description.en.toLowerCase().includes(q) ||
          ingredientSearchText(p.ingredients, lang).includes(q)
        );
      })
      .sort((a, b) => a.displayOrder - b.displayOrder);
  }, [products, activeCategories, selectedCatId, searchQuery]);

  // Prefer the cover image configured by the admin; use a product photo only as a fallback.
  const welcomeImage = settings.coverImageUrl || products.find((product) => product.imageUrl)?.imageUrl;
  const welcomeCopy = tText(settings.welcomeMessage, lang);

  const getCategoryName = (catId: string) => {
    const c = categories.find((x) => x.id === catId);
    return c ? tText(c.name, lang) : '';
  };

  return (
    <div className="min-h-dvh bg-[#101010] text-white flex flex-col">
      <a
        href="#catalog"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:start-2 focus:z-50 focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-[#F59E0B] focus:text-black focus:font-bold focus:text-sm"
      >
        {dict.skipToMenu}
      </a>

      <OfflineIndicator />
      <MenuHeader onOpenSelection={() => setSelectionOpen(true)} minimal={menuStarted} />

      {!menuStarted && (tableResolution.status === 'active' || tableResolution.status === 'none') ? (
        <section className="mf39-welcome-screen relative isolate flex min-h-[calc(100dvh-4rem)] flex-col justify-end overflow-hidden bg-[#090909]">
          {welcomeImage && <img src={welcomeImage} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover opacity-65" />}
          <div className="absolute inset-0 -z-10 bg-gradient-to-b from-black/65 via-black/30 to-black" />
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_70%_20%,rgba(232,74,39,0.16),transparent_45%)]" />
          <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-between px-6 pb-10 pt-14 sm:px-10">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[10px] font-semibold tracking-[0.18em] text-white/65">
                {tableResolution.status === 'active' ? 'TABLE SERVICE' : 'WELCOME'}
              </span>
              <div className="flex items-center gap-2">
                {tableResolution.status === 'active' && (
                  <span className="rounded-full border border-white/20 bg-black/30 px-4 py-2 text-xs text-white/85 backdrop-blur-md">
                    {lang === 'ar' ? `طاولة ${tableResolution.table?.code || ''}` : `Table ${tableResolution.table?.code || ''}`}
                  </span>
                )}
                <LanguageSwitcher />
              </div>
            </div>
            <div className="max-w-xl pb-6">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#E84A27]/35 bg-[#E84A27]/10 px-4 py-2 text-[11px] font-bold tracking-[0.18em] text-[#E84A27] backdrop-blur-md">
                <Sparkles className="h-4 w-4" />
                {lang === 'ar' ? 'تجربة مذاق مختلفة' : lang === 'fr' ? 'UNE EXPÉRIENCE GOURMANDE' : 'A DIFFERENT TASTE EXPERIENCE'}
              </div>
              <p className="mb-3 text-sm font-semibold tracking-wide text-white/70">
                {lang === 'ar' ? 'أهلاً وسهلاً بك في' : lang === 'fr' ? 'BIENVENUE CHEZ' : 'WELCOME TO'}
              </p>
              <h1 className="mf39-welcome-screen__title font-display text-5xl font-black leading-[1.05] tracking-tight sm:text-7xl">
                <span className="mf39-welcome-screen__title-main">MEXICAN FOOD</span>
                <span className="mf39-welcome-screen__title-number">39</span>
              </h1>
              <p className="mt-5 max-w-md text-base leading-8 text-white/75 sm:text-lg">
                {welcomeCopy || (lang === 'ar'
                  ? 'اكتشف أطباقنا، اختر نكهاتك المفضلة، ودعنا نحضّر لك تجربة تستحق التذوق.'
                  : lang === 'fr'
                    ? 'Découvrez nos plats, composez vos envies et profitez d’un moment plein de saveurs.'
                    : 'Explore our dishes, make them your own, and enjoy a moment full of flavor.')}
              </p>
              <div className="mt-5 flex items-center gap-2.5">
                {settings.instagramUrl && <a href={settings.instagramUrl} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="grid h-10 w-10 place-items-center rounded-full border border-white/20 bg-black/35 text-white/85 backdrop-blur transition hover:border-[#E1306C] hover:text-white"><Instagram className="h-4 w-4" /></a>}
                {settings.facebookUrl && <a href={settings.facebookUrl} target="_blank" rel="noopener noreferrer" aria-label="Facebook" className="grid h-10 w-10 place-items-center rounded-full border border-white/20 bg-black/35 text-white/85 backdrop-blur transition hover:border-[#1877F2] hover:text-white"><Facebook className="h-4 w-4" /></a>}
                {settings.whatsappUrl && <a href={settings.whatsappUrl} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className="grid h-10 w-10 place-items-center rounded-full border border-white/20 bg-black/35 text-white/85 backdrop-blur transition hover:border-[#25D366] hover:text-white"><MessageCircle className="h-4 w-4" /></a>}
                {settings.tiktokUrl && <a href={settings.tiktokUrl} target="_blank" rel="noopener noreferrer" aria-label="TikTok" className="grid h-10 w-10 place-items-center rounded-full border border-white/20 bg-black/35 text-white/85 backdrop-blur transition hover:border-white hover:text-white"><Music2 className="h-4 w-4" /></a>}
              </div>
              <button
                type="button"
                onClick={() => setMenuStarted(true)}
                className="mf39-welcome-screen__button mt-9 flex min-h-[60px] w-full items-center justify-between rounded-2xl bg-[#E84A27] px-6 text-base font-black text-white shadow-[0_12px_40px_rgba(232,74,39,0.2)] transition-transform active:scale-[0.98] sm:max-w-sm"
              >
                <span>{lang === 'ar' ? 'اكتشف قائمة الطعام' : lang === 'fr' ? 'Découvrir le menu' : 'Explore the menu'}</span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-black/10"><ArrowRight className="h-5 w-5" /></span>
              </button>
              <div className="mt-5 flex items-center gap-2 text-xs text-white/50">
                <UtensilsCrossed className="h-4 w-4" />
                {lang === 'ar' ? 'طلبك سيصل إلى فريق المطعم على طاولتك' : lang === 'fr' ? 'Votre commande sera prise en charge à votre table' : 'Your order will be handled by our team at your table'}
              </div>
            </div>
          </div>
        </section>
      ) : (
      <>
      <main className="flex-1 pb-24 sm:pb-16">

        {/* Catalog Section */}
        <section id="catalog" className="container-fluid pt-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-fluid-h2 font-bold tracking-tight text-white">{dict.menuCatalog}</h2>
              <div className="inline-flex shrink-0 rounded-xl border border-white/10 bg-[#171310] p-1" role="group" aria-label={lang === 'ar' ? 'طريقة عرض القائمة' : lang === 'fr' ? 'Affichage du menu' : 'Menu view'}>
                <button type="button" onClick={() => setMenuView('grid')} aria-pressed={menuView === 'grid'} className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition ${menuView === 'grid' ? 'bg-[#E84A27] text-white shadow' : 'text-white/60 hover:text-white'}`}><LayoutGrid className="h-4 w-4" />{lang === 'ar' ? 'شبكة' : lang === 'fr' ? 'Grille' : 'Grid'}</button>
                <button type="button" onClick={() => setMenuView('reels')} aria-pressed={menuView === 'reels'} className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition ${menuView === 'reels' ? 'bg-[#E84A27] text-white shadow' : 'text-white/60 hover:text-white'}`}><Clapperboard className="h-4 w-4" />Reels</button>
              </div>
            </div>

            {/* Search Input */}
            <div className="relative w-full md:w-80 lg:w-96">
              <Search className="w-4 h-4 text-[#BDBDBD] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={dict.searchPlaceholder}
                aria-label={dict.searchPlaceholder}
                className="w-full min-h-[44px] ps-10 pe-11 rounded-xl bg-[#1C1C1C] border border-white/10 text-sm text-white placeholder:text-[#BDBDBD]/60 focus:outline-none focus:border-[#F59E0B]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute top-1/2 -translate-y-1/2 end-0 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#BDBDBD] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Category Filter Tabs */}
          <div
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-4 mb-6 -mx-3.5 px-3.5 sm:mx-0 sm:px-0"
            role="tablist"
            aria-label={dict.menuCatalog}
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedCatId === 'all'}
              onClick={() => setSelectedCatId('all')}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCatId === 'all'
                  ? 'bg-[#E84A27] text-[#101010] shadow-[0_6px_20px_rgba(232,74,39,0.16)]'
                  : 'bg-[#1C1C1C] text-[#BDBDBD] border border-white/10 hover:text-white'
              }`}
            >
              {dict.allCategories}
            </button>
            {activeCategories.map((cat) => {
              const active = selectedCatId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCatId(cat.id)}
                  className={`inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#E84A27] text-[#101010] shadow-[0_6px_20px_rgba(232,74,39,0.16)]'
                      : 'bg-[#1C1C1C] text-[#BDBDBD] border border-white/10 hover:text-white'
                  }`}
                >
                  {cat.imageUrl && (
                    <img
                      src={cat.imageUrl}
                      alt=""
                      className="w-6 h-6 rounded-md object-cover shrink-0"
                    />
                  )}
                  <span>{tText(cat.name, lang)}</span>
                </button>
              );
            })}
          </div>

          {/* Product Grid */}
          {loadingData ? (
            <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3 sm:gap-5">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl bg-[#1C1C1C] border border-white/10 overflow-hidden animate-pulse"
                >
                  <div className="aspect-[4/3] bg-white/5" />
                  <div className="p-5 space-y-3">
                    <div className="h-3 w-24 bg-white/10 rounded" />
                    <div className="h-5 w-44 bg-white/10 rounded" />
                    <div className="h-3 w-full bg-white/5 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="mf39-empty-menu">
              <span className="mf39-empty-menu__mark">MF39</span>
              <p className="mf39-empty-menu__eyebrow">{lang === 'ar' ? 'قريباً على مائدتك' : lang === 'fr' ? 'BIENTÔT À VOTRE TABLE' : 'COMING TO YOUR TABLE'}</p>
              <h3>{lang === 'ar' ? 'قائمتنا قيد التحضير' : lang === 'fr' ? 'Notre menu se prépare' : 'Our menu is being prepared'}</h3>
              <p>{lang === 'ar' ? 'نعمل على تجهيز قائمة المطعم. يمكنك طلب المساعدة من أحد أفراد فريقنا.' : lang === 'fr' ? 'Notre équipe prépare le menu. N’hésitez pas à demander de l’aide à notre équipe.' : 'Our team is preparing the restaurant menu. Please ask a team member if you need help.'}</p>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-2xl bg-[#1C1C1C] border border-white/10 p-8 sm:p-10 text-center space-y-3">
              <p className="text-sm text-[#BDBDBD]">{dict.noProductsMatch}</p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCatId('all');
                  setSearchQuery('');
                }}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E84A27] text-white text-xs font-semibold cursor-pointer"
              >
                {dict.resetFilters}
              </button>
            </div>
          ) : (
            menuView === 'grid' ? (
              <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3 sm:gap-6">
                {filteredProducts.map((product) => (
                  <ProductCard key={product.id} product={product} categoryName={getCategoryName(product.categoryId)} onSelect={setSelectedProduct} />
                ))}
              </div>
            ) : (
              <ProductReels products={filteredProducts.filter((product) => product.isAvailable)} lang={lang} onSelect={setSelectedProduct} />
            )
          )}
        </section>
      </main>

      {/* Mobile Sticky Bottom Selection Pill (safe-area aware) */}
      {selectionCount > 0 && !selectionOpen && !selectedProduct && (
        <div className="sm:hidden fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] inset-x-4 z-40 no-print">
          <button
            type="button"
            onClick={() => setSelectionOpen(true)}
            className="w-full min-h-[48px] px-4 rounded-xl bg-[#E84A27] hover:bg-[#d32f2f] text-white text-sm font-semibold shadow-xl flex items-center justify-between gap-2 cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <ClipboardList className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {dict.selectionBtn} ({selectionCount})
              </span>
            </span>
            <span className="font-mono-num font-bold shrink-0">{formatDZD(selectionSubtotal, lang)}</span>
          </button>
        </div>
      )}

      {/* Footer */}
      <footer className="border-t border-white/10 bg-[#101010] py-8 pb-safe no-print">
        <div className="container-fluid flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#BDBDBD]">
          <div>
            <div className="font-display text-lg font-bold text-white">{settings.restaurantName}</div>
            <p className="mt-1 prose-measure">
              {settings.address}, {settings.city}, {settings.country} · {tText(settings.openingHours, lang)}
            </p>
            <p className="mt-1 text-[#F59E0B]/80">{dict.noOnlineOrderBadge}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2" aria-label="Social media">
              {settings.facebookUrl && <a href={settings.facebookUrl} target="_blank" rel="noopener noreferrer" aria-label="Facebook" title="Facebook" className="w-10 h-10 rounded-full bg-white/5 border border-white/10 inline-flex items-center justify-center text-[#BDBDBD] hover:text-white hover:bg-[#1877F2]/20 hover:border-[#1877F2]/50 transition-all"><Facebook className="w-5 h-5" /></a>}
              {settings.instagramUrl && <a href={settings.instagramUrl} target="_blank" rel="noopener noreferrer" aria-label="Instagram" title="Instagram" className="w-10 h-10 rounded-full bg-white/5 border border-white/10 inline-flex items-center justify-center text-[#BDBDBD] hover:text-white hover:bg-[#E1306C]/20 hover:border-[#E1306C]/50 transition-all"><Instagram className="w-5 h-5" /></a>}
              {settings.whatsappUrl && <a href={settings.whatsappUrl} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" title="WhatsApp" className="w-10 h-10 rounded-full bg-white/5 border border-white/10 inline-flex items-center justify-center text-[#BDBDBD] hover:text-white hover:bg-[#25D366]/20 hover:border-[#25D366]/50 transition-all"><MessageCircle className="w-5 h-5" /></a>}
              {settings.tiktokUrl && <a href={settings.tiktokUrl} target="_blank" rel="noopener noreferrer" aria-label="TikTok" title="TikTok" className="w-10 h-10 rounded-full bg-white/5 border border-white/10 inline-flex items-center justify-center text-[#BDBDBD] hover:text-white hover:bg-white/10 transition-all"><Music2 className="w-5 h-5" /></a>}
            </div>
            <span className="text-[11px]">© {new Date().getFullYear()} {settings.restaurantName}. {dict.footerRights}</span>
          </div>
        </div>
      </footer>

      </>)}\n\n      {/* Modals & Drawers */}
      <ProductDetailModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onAdded={() => setSelectionOpen(true)}
      />
      <SelectionDrawer
        open={selectionOpen}
        onClose={() => setSelectionOpen(false)}
        tableResolution={tableResolution}
        tableToken={tableToken}
      />
    </div>
  );
};
