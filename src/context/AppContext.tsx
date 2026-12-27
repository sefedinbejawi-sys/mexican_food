import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import {
  DEFAULT_SETTINGS,
} from '../data/demoSeed';
import {
  subscribeCategories,
  subscribeProducts,
  subscribePublicMenuCatalog,
  subscribePromotions,
  subscribeSettings,
  subscribeTables,
} from '../services/supabaseService';
import type {
  AdminActor,
  Category,
  DiningTable,
  Language,
  Product,
  ProductExtra,
  ProductIngredient,
  ProductVariant,
  Promotion,
  RestaurantSettings,
  SelectionItem,
} from '../types/restaurant';

export interface TableResolution {
  requestedCode: string;
  status: 'none' | 'loading' | 'active' | 'inactive' | 'invalid';
  table: DiningTable | null;
}

interface AppContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  isRTL: boolean;

  settings: RestaurantSettings;
  categories: Category[];
  products: Product[];
  publicCategories: Category[];
  publicProducts: Product[];
  promotions: Promotion[];
  tables: DiningTable[];
  isDatabaseSeeded: boolean;
  loadingData: boolean;

  // Email/password admin authentication
  authReady: boolean;
  authUser: User | null;
  user: AdminActor | null;
  isAdmin: boolean;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  sendAdminPasswordReset: (email: string) => Promise<void>;
  signOutAdmin: () => Promise<void>;

  // QR Table Context & Local-Only Selection Summary
  activeTableCode: string;
  setActiveTableCode: (code: string) => void;
  resolveTableFromCode: (rawCode: string | null) => TableResolution;
  selection: SelectionItem[];
  addToSelection: (
    product: Product,
    quantity: number,
    variant?: ProductVariant,
    selectedExtras?: ProductExtra[],
    instructions?: string,
    removedIngredients?: ProductIngredient[],
  ) => void;
  updateSelectionQty: (selectionKey: string, delta: number) => void;
  removeFromSelection: (selectionKey: string) => void;
  clearSelection: () => void;
  selectionCount: number;
  selectionSubtotal: number;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

const SELECTION_STORAGE_KEY = 'mf39_selection_v1';
const LEGACY_CART_KEY = 'mf39_cart_v1';
const LEGACY_LAST_ORDER_KEY = 'mf39_last_order_v1';

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Restore a visitor choice, or infer the preferred browser language.
  const [lang, setLangState] = useState<Language>(() => {
    try { const saved = localStorage.getItem('mf39_language'); if (saved === 'ar' || saved === 'fr' || saved === 'en') return saved; } catch { /* storage unavailable */ }
    const preferred = (navigator.languages?.[0] || navigator.language || 'ar').toLowerCase();
    return preferred.startsWith('fr') ? 'fr' : preferred.startsWith('en') ? 'en' : 'ar';
  });

  const [dbSettings, setDbSettings] = useState<RestaurantSettings | null>(null);
  const [dbCategories, setDbCategories] = useState<Category[]>([]);
  const [dbProducts, setDbProducts] = useState<Product[]>([]);
  const [publicCategories, setPublicCategories] = useState<Category[]>([]);
  const [publicProducts, setPublicProducts] = useState<Product[]>([]);
  const [dbPromotions, setDbPromotions] = useState<Promotion[]>([]);
  const [dbTables, setDbTables] = useState<DiningTable[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [activeTableCode, setActiveTableCode] = useState<string>('');

  const [selection, setSelection] = useState<SelectionItem[]>(() => {
    try {
      localStorage.removeItem(LEGACY_CART_KEY);
      localStorage.removeItem(LEGACY_LAST_ORDER_KEY);
      const raw = localStorage.getItem(SELECTION_STORAGE_KEY);
      if (raw) return JSON.parse(raw) as SelectionItem[];
    } catch {
      // ignore corrupted storage
    }
    return [];
  });

  const setLang = (next: Language) => {
    setLangState(next);
    try { localStorage.setItem('mf39_language', next); } catch { /* storage unavailable */ }
  };

  useEffect(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    try {
      localStorage.setItem(SELECTION_STORAGE_KEY, JSON.stringify(selection));
    } catch {
      // ignore storage quota errors
    }
  }, [selection]);

  // Supabase Auth & server-assigned owner/admin authorization.
  useEffect(() => {
    let mounted = true;
    const applySession = (nextUser: User | null) => {
      if (!mounted) return;
      setAuthUser(nextUser);
      const role = String(nextUser?.app_metadata?.role || '');
      setIsAdmin(Boolean(nextUser?.email_confirmed_at) && ['owner', 'admin'].includes(role));
      setAuthReady(true);
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      applySession(session?.user ?? null);
    });
    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        if (mounted) {
          setAuthUser(null);
          setIsAdmin(false);
          setAuthReady(true);
        }
        return;
      }
      applySession(data.session?.user ?? null);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signInWithEmail = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw error;
    const signedInUser = data.user;
    if (!signedInUser?.email_confirmed_at) {
      await supabase.auth.signOut();
      throw new Error('يجب تأكيد البريد الإلكتروني قبل الدخول إلى لوحة الإدارة.');
    }
    const role = String(signedInUser.app_metadata?.role || '');
    if (!['owner', 'admin'].includes(role)) {
      await supabase.auth.signOut();
      throw new Error('هذا الحساب غير مخوّل لإدارة المطعم.');
    }
  };

  const sendAdminPasswordReset = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/admin`,
    });
    if (error) throw error;
  };

  const signOutAdmin = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  };

  // Supabase real-time catalog & table listeners (public read-only)
  useEffect(() => {
    let settingsDone = false;
    let catsDone = false;
    let prodsDone = false;
    let tablesDone = false;
    let publicMenuDone = false;
    const maybeSettle = () => {
      if (settingsDone && catsDone && prodsDone && tablesDone && publicMenuDone) {
        setLoadingData(false);
      }
    };

    const u1 = subscribeSettings(
      (s) => {
        setDbSettings(s);
        settingsDone = true;
        maybeSettle();
      },
      () => {
        settingsDone = true;
        maybeSettle();
      },
    );
    const u2 = subscribeCategories(
      (c) => {
        setDbCategories(c);
        catsDone = true;
        maybeSettle();
      },
      () => {
        catsDone = true;
        maybeSettle();
      },
    );
    const u3 = subscribeProducts(
      (p) => {
        setDbProducts(p);
        prodsDone = true;
        maybeSettle();
      },
      () => {
        prodsDone = true;
        maybeSettle();
      },
    );
    const u4 = subscribePromotions(setDbPromotions, () => {});
    const u6 = subscribePublicMenuCatalog(
      ({ categories: nextCategories, products: nextProducts }) => {
        setPublicCategories(nextCategories);
        setPublicProducts(nextProducts);
        publicMenuDone = true;
        maybeSettle();
      },
      () => {
        publicMenuDone = true;
        maybeSettle();
      },
    );

    const u5 = subscribeTables(
      (tbls) => {
        setDbTables(tbls);
        tablesDone = true;
        maybeSettle();
      },
      () => {
        tablesDone = true;
        maybeSettle();
      },
    );

    const safetyTimer = setTimeout(() => setLoadingData(false), 3500);

    return () => {
      clearTimeout(safetyTimer);
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
    };
  }, []);

  const isDatabaseSeeded = Boolean(dbSettings);

  // A fresh restaurant starts with an empty catalog. Never expose demo seed data as real menu content.
  const settings = dbSettings || { ...DEFAULT_SETTINGS, demoModeActive: false };
  const categories = dbCategories;
  const products = dbProducts;
  const promotions = dbPromotions;
  const tables = dbTables;

  const resolveTableFromCode = (rawCode: string | null): TableResolution => {
    const clean = (rawCode || '').trim().toUpperCase();
    if (!clean) {
      return { requestedCode: '', status: 'none', table: null };
    }
    if (loadingData) {
      return { requestedCode: clean, status: 'loading', table: null };
    }
    const found = tables.find(
      (t) => t.code.toUpperCase() === clean && t.qrType !== 'takeaway',
    );
    if (!found) {
      return { requestedCode: clean, status: 'invalid', table: null };
    }
    if (!found.isActive) {
      return { requestedCode: clean, status: 'inactive', table: found };
    }
    return { requestedCode: clean, status: 'active', table: found };
  };

  const addToSelection = (
    product: Product,
    quantity: number,
    variant?: ProductVariant,
    selectedExtras: ProductExtra[] = [],
    instructions = '',
    removedIngredients: ProductIngredient[] = [],
  ) => {
    const extrasKey = selectedExtras
      .map((e) => e.id)
      .sort()
      .join(',');
    const removedKey = removedIngredients.map((item) => item.id).sort().join(',');
    const selectionKey = `${product.id}__${variant?.id || 'base'}__${extrasKey}__${removedKey}__${instructions.trim()}`;

    setSelection((prev) => {
      const existing = prev.find((i) => i.selectionKey === selectionKey);
      if (existing) {
        return prev.map((i) =>
          i.selectionKey === selectionKey
            ? { ...i, quantity: Math.min(50, i.quantity + quantity) }
            : i,
        );
      }
      return [
        ...prev,
        {
          selectionKey,
          product,
          quantity,
          variant,
          selectedExtras,
          removedIngredients,
          instructions: instructions.trim(),
        },
      ];
    });
  };

  const updateSelectionQty = (selectionKey: string, delta: number) => {
    setSelection((prev) =>
      prev
        .map((item) =>
          item.selectionKey === selectionKey ? { ...item, quantity: item.quantity + delta } : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };

  const removeFromSelection = (selectionKey: string) => {
    setSelection((prev) => prev.filter((item) => item.selectionKey !== selectionKey));
  };

  const clearSelection = () => setSelection([]);

  const { selectionCount, selectionSubtotal } = useMemo(() => {
    let count = 0;
    let subtotal = 0;
    for (const item of selection) {
      const base =
        item.product.discountPrice !== null &&
        item.product.discountPrice > 0 &&
        item.product.discountPrice < item.product.price
          ? item.product.discountPrice
          : item.product.price;
      const variantDelta = item.variant ? item.variant.priceDelta : 0;
      const extrasSum = item.selectedExtras.reduce((s, e) => s + e.price, 0);
      count += item.quantity;
      subtotal += (base + variantDelta + extrasSum) * item.quantity;
    }
    return { selectionCount: count, selectionSubtotal: subtotal };
  }, [selection]);

  const user: AdminActor | null = authUser
    ? { uid: authUser.id, email: authUser.email || '' }
    : null;

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        isRTL: lang === 'ar',
        settings,
        categories,
        products,
        publicCategories,
        publicProducts,
        promotions,
        tables,
        isDatabaseSeeded,
        loadingData,
        authReady,
        authUser,
        user,
        isAdmin,
        signInWithEmail,
        sendAdminPasswordReset,
        signOutAdmin,
        activeTableCode,
        setActiveTableCode,
        resolveTableFromCode,
        selection,
        addToSelection,
        updateSelectionQty,
        removeFromSelection,
        clearSelection,
        selectionCount,
        selectionSubtotal,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
