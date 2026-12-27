import { supabase } from '../lib/supabase';
import { DEFAULT_SETTINGS } from '../data/demoSeed';
import type {
  ActivityLog,
  AdminActor,
  AdminUser,
  Category,
  DiningTable,
  Product,
  Promotion,
  RestaurantSettings,
} from '../types/restaurant';

type Unsubscribe = () => void;
type Row = Record<string, any>;
const ASSETS_BUCKET = 'restaurant-assets';

function fail(error: { message?: string } | null, fallback: string): void {
  if (error) throw new Error(error.message || fallback);
}

function payloadOf<T extends object>(row: Row): Partial<T> {
  return (row.legacy_payload && typeof row.legacy_payload === 'object'
    ? row.legacy_payload
    : {}) as Partial<T>;
}

function mapSettings(row: Row | null): RestaurantSettings | null {
  if (!row) return null;
  return {
    ...DEFAULT_SETTINGS,
    ...payloadOf<RestaurantSettings>(row),
    id: 'default',
  };
}

function mapCategory(row: Row): Category {
  return {
    ...payloadOf<Category>(row),
    id: row.legacy_id || row.slug || row.id,
    slug: row.slug,
    name: row.name,
    description: row.description || { ar: '', fr: '', en: '' },
    imageUrl: row.image_url || '',
    displayOrder: row.display_order ?? 0,
    isActive: row.is_active ?? true,
    isDemo: row.is_demo ?? false,
  } as Category;
}

function mapProduct(row: Row): Product {
  const legacy = payloadOf<Product>(row);
  return {
    ...legacy,
    id: row.legacy_id || row.slug || row.id,
    categoryId: row.category_legacy_id || legacy.categoryId || row.category_id,
    slug: row.slug,
    name: row.name,
    description: row.description || { ar: '', fr: '', en: '' },
    ingredients: row.ingredients || legacy.ingredients || { ar: '', fr: '', en: '' },
    ingredientOptions: row.ingredient_options || legacy.ingredientOptions || [],
    imageUrl: row.image_url || '',
    galleryUrls: row.gallery_urls || [],
    price: Number(row.price || 0),
    discountPrice: row.discount_price === null ? null : Number(row.discount_price),
    prepTimeMinutes: row.prep_time_minutes ?? 15,
    isAvailable: row.is_available ?? true,
    isFeatured: row.is_featured ?? false,
    isDemo: row.is_demo ?? false,
    spicyLevel: row.spicy_level ?? 0,
    variants: row.variants || [],
    extras: row.extras || [],
    displayOrder: row.display_order ?? 0,
  } as Product;
}

function mapPromotion(row: Row): Promotion {
  return {
    ...payloadOf<Promotion>(row),
    id: row.legacy_id || row.id,
    title: row.title,
    subtitle: row.subtitle || { ar: '', fr: '', en: '' },
    badgeText: row.badge_text || { ar: '', fr: '', en: '' },
    discountPercent: Number(row.discount_percent || 0),
    isActive: row.is_active ?? true,
    productId: row.product_legacy_id || null,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
  } as Promotion;
}

function mapTable(row: Row): DiningTable {
  return {
    ...payloadOf<DiningTable>(row),
    id: row.legacy_id || row.id,
    code: row.code || String(row.table_number),
    label: (payloadOf<DiningTable>(row).label as DiningTable['label']) || (typeof row.label === 'string' ? { ar: row.label, fr: row.label, en: row.label } : { ar: '', fr: '', en: '' }),
    zone: row.zone || 'Main Hall',
    seats: row.seats ?? 4,
    qrType: row.qr_type || 'table',
    targetPath: row.target_path || '/menu',
    isActive: row.is_active ?? true,
  } as DiningTable;
}

function watchTable<T>(
  table: string,
  channelName: string,
  load: () => Promise<T[]>,
  onData: (rows: T[]) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  let active = true;
  const refresh = async () => {
    try {
      const rows = await load();
      if (active) onData(rows);
    } catch (error) {
      if (active) onError?.(error);
    }
  };
  void refresh();
  const channel = supabase
    .channel(channelName)
    .on('postgres_changes', { event: '*', schema: 'public', table }, () => void refresh())
    .subscribe((status) => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        onError?.(new Error('تعذر الاتصال بالتحديثات الفورية في Supabase.'));
      }
    });
  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

// --- Supabase subscriptions ---

export function subscribeSettings(
  onData: (settings: RestaurantSettings | null) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  let active = true;
  const refresh = async () => {
    const { data, error } = await supabase
      .from('restaurant_settings')
      .select('id, legacy_payload')
      .eq('id', 1)
      .maybeSingle();
    if (!active) return;
    if (error) onError?.(error);
    else onData(mapSettings(data as Row | null));
  };
  void refresh();
  const channel = supabase
    .channel('mf39-settings')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'restaurant_settings' }, () => void refresh())
    .subscribe();
  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

export function subscribeCategories(
  onData: (categories: Category[]) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  return watchTable('categories', 'mf39-categories', async () => {
    const { data, error } = await supabase.from('categories').select('*').order('display_order').limit(100);
    fail(error, 'تعذر تحميل التصنيفات من Supabase.');
    return (data || []).map((row) => mapCategory(row as Row));
  }, onData, onError);
}

export function subscribeProducts(
  onData: (products: Product[]) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  return watchTable('products', 'mf39-products', async () => {
    const { data, error } = await supabase.from('products').select('*').order('display_order').limit(250);
    fail(error, 'تعذر تحميل المنتجات من Supabase.');
    return (data || []).map((row) => mapProduct(row as Row));
  }, onData, onError);
}

export function subscribePublicMenuCatalog(
  onData: (value: { categories: Category[]; products: Product[] }) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  let active = true;
  const refresh = async () => {
    const { data, error } = await supabase
      .from('menu_catalog')
      .select('*')
      .order('display_order', { ascending: true });
    if (error) {
      if (active) onError?.(error);
      return;
    }
    if (!active) return;
    const rows = (data || []) as Row[];
    const categories = rows.map((row) => mapCategory({
      ...row,
      name: row.category_name,
      description: row.category_description,
      image_url: row.category_image,
      is_active: true,
    }));
    const products = rows.flatMap((row) =>
      ((row.products || []) as Row[]).map((product) =>
        mapProduct({
          ...product,
          category_id: product.category_id || row.id,
          category_legacy_id: product.category_legacy_id || row.slug,
        }),
      ),
    );
    onData({ categories, products });
  };
  void refresh();
  const channel = supabase
    .channel('mf39-public-menu-catalog')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, () => void refresh())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => void refresh())
    .subscribe((status) => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        onError?.(new Error('تعذر الاتصال بالتحديثات الفورية لقائمة الطعام.'));
      }
    });
  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

export function subscribePromotions(
  onData: (promotions: Promotion[]) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  return watchTable('promotions', 'mf39-promotions', async () => {
    const { data, error } = await supabase.from('promotions').select('*').order('created_at', { ascending: false }).limit(50);
    fail(error, 'تعذر تحميل العروض من Supabase.');
    return (data || []).map((row) => mapPromotion(row as Row));
  }, onData, onError);
}

export function subscribeTables(
  onData: (tables: DiningTable[]) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  return watchTable('restaurant_tables', 'mf39-tables', async () => {
    const { data, error } = await supabase.from('restaurant_tables').select('*').eq('is_active', true).neq('qr_type', 'walkin').order('table_number', { ascending: true }).limit(100);
    fail(error, 'تعذر تحميل الطاولات من Supabase.');
    return (data || []).map((row) => mapTable(row as Row));
  }, onData, onError);
}

export function subscribeActivityLogs(
  onData: (logs: ActivityLog[]) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  return watchTable('audit_logs', 'mf39-audit-logs', async () => {
    const { data, error } = await supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(40);
    fail(error, 'تعذر تحميل سجل النشاط.');
    return (data || []).map((row) => {
      const item = row as Row;
      return {
        id: String(item.id),
        actorUid: item.actor_user_id || '',
        actorEmail: item.metadata?.actorEmail || 'admin',
        action: item.action,
        entityType: item.entity_type,
        summary: item.metadata?.summary || item.entity_id || '',
        createdAt: item.created_at,
      } as ActivityLog;
    });
  }, onData, onError);
}

// --- Admin identity ---

export async function listAdmins(): Promise<AdminUser[]> {
  const { data, error } = await supabase.functions.invoke<{ admins: AdminUser[] }>('manage-admins', {
    body: { action: 'list' },
  });
  fail(error, 'تعذر تحميل قائمة مديري المطعم.');
  return data?.admins || [];
}

export async function addAdminUser(
  admin: Omit<AdminUser, 'createdAt'>,
  _actor: AdminActor,
): Promise<void> {
  const { error } = await supabase.functions.invoke('manage-admins', {
    body: {
      action: 'grant',
      uid: admin.uid,
      email: admin.email,
      displayName: admin.displayName,
    },
  });
  fail(error, 'تعذر منح صلاحية الإدارة. تأكد من إنشاء الحساب وتأكيد بريده أولاً.');
}

export async function removeAdminUser(uid: string, _email: string, _actor: AdminActor): Promise<void> {
  const { error } = await supabase.functions.invoke('manage-admins', {
    body: { action: 'revoke', uid },
  });
  fail(error, 'تعذر إلغاء صلاحية المدير.');
}

export async function logAdminActivity(
  actor: AdminActor,
  action: string,
  entityType: string,
  summary: string,
): Promise<void> {
  const { error } = await supabase.from('audit_logs').insert({
    actor_user_id: actor.uid,
    action: action.slice(0, 64),
    entity_type: entityType.slice(0, 64),
    entity_id: null,
    metadata: { actorEmail: actor.email || 'admin', summary: summary.slice(0, 300) },
  });
  fail(error, 'تعذر تسجيل النشاط الإداري.');
}

function normalizeSlug(raw: string, fallbackName: string, fallbackId: string): string {
  const clean = (value: string) => value.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
  const candidates = [raw, fallbackName, fallbackId].map(clean);
  return candidates.find((value) => value.length >= 2)?.slice(0, 64) || `item-${Date.now()}`;
}

// --- Settings ---

export async function saveSettings(
  settings: Omit<RestaurantSettings, 'id' | 'updatedAt' | 'seededAt'>,
  actor: AdminActor,
): Promise<void> {
  const { error } = await supabase.from('restaurant_settings').upsert({
    id: 1,
    restaurant_name: { ar: settings.restaurantName, fr: settings.restaurantName, en: settings.restaurantName },
    slogan: settings.tagline,
    phone: settings.phoneNumber || null,
    whatsapp: settings.whatsappNumber || null,
    address: { ar: settings.address, fr: settings.address, en: settings.address },
    social_links: {
      instagram: settings.instagramUrl,
      facebook: settings.facebookUrl,
      whatsapp: settings.whatsappUrl,
      tiktok: settings.tiktokUrl,
    },
    currency_code: settings.currency,
    is_open: true,
    legacy_payload: settings,
  }, { onConflict: 'id' });
  fail(error, 'تعذر حفظ إعدادات المطعم.');
  await logAdminActivity(actor, 'UPDATE_SETTINGS', 'restaurant_settings', 'Updated restaurant settings');
}

// --- Categories ---

export async function saveCategory(
  category: Omit<Category, 'createdAt' | 'updatedAt'>,
  _isNew: boolean,
  actor: AdminActor,
): Promise<void> {
  const name = {
    ar: category.name.ar.trim() || category.name.fr.trim() || category.name.en.trim(),
    fr: category.name.fr.trim() || category.name.ar.trim() || category.name.en.trim(),
    en: category.name.en.trim() || category.name.fr.trim() || category.name.ar.trim(),
  };
  const row = {
    legacy_id: category.id,
    slug: normalizeSlug(category.slug, name.en || name.fr, category.id),
    name,
    description: category.description,
    image_url: category.imageUrl || null,
    display_order: Math.max(0, Math.min(500, Math.round(category.displayOrder))),
    is_active: category.isActive,
    is_demo: category.isDemo,
    legacy_payload: { ...category, name },
  };
  const { error } = await supabase.from('categories').upsert(row, { onConflict: 'legacy_id' });
  fail(error, 'تعذر حفظ التصنيف.');
  await logAdminActivity(actor, 'SAVE_CATEGORY', 'categories', name.en || name.fr || name.ar);
}

export async function deleteCategory(categoryId: string, name: string, actor: AdminActor): Promise<void> {
  const { error } = await supabase.from('categories').delete().eq('legacy_id', categoryId);
  fail(error, 'تعذر حذف التصنيف. تأكد من عدم ارتباط منتجات به.');
  await logAdminActivity(actor, 'DELETE_CATEGORY', 'categories', name || categoryId);
}

// --- Image storage ---

async function compressImage(file: File, maxDimension: number): Promise<Blob> {
  const source = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('تعذرت قراءة الصورة.'));
    reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error('ملف الصورة غير صالح.'));
    element.src = source;
  });
  const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('تعذر تجهيز الصورة للرفع.');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('تعذر ضغط الصورة.')), 'image/webp', 0.82);
  });
}

export async function uploadImageAsset(
  file: File,
  folder: 'products' | 'categories' | 'branding' = 'products',
): Promise<string> {
  const blob = await compressImage(file, folder === 'branding' ? 1200 : 1000);
  if (blob.size > 5 * 1024 * 1024) throw new Error('حجم الصورة بعد الضغط يتجاوز 5 ميغابايت.');
  const extension = 'webp';
  const path = `${folder}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from(ASSETS_BUCKET).upload(path, blob, {
    contentType: 'image/webp',
    cacheControl: '31536000',
    upsert: false,
  });
  fail(error, 'تعذر رفع الصورة إلى Supabase Storage.');
  const { data } = supabase.storage.from(ASSETS_BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

// --- Products ---

export async function saveProduct(
  product: Omit<Product, 'createdAt' | 'updatedAt'>,
  _isNew: boolean,
  actor: AdminActor,
): Promise<void> {
  // Admin category values can be slugs (e.g. "demo-pizza"), legacy IDs,
  // or UUIDs depending on the source record. Never compare a slug to a UUID column.
  const categoryValue = String(product.categoryId || '').trim();
  let category: { id: string } | null = null;
  if (categoryValue) {
    const slugLookup = await supabase
      .from('categories').select('id').eq('slug', categoryValue).maybeSingle();
    fail(slugLookup.error, 'تعذر التحقق من تصنيف المنتج.');
    category = slugLookup.data;
  }
  if (!category && categoryValue) {
    const legacyLookup = await supabase
      .from('categories').select('id').eq('legacy_id', categoryValue).maybeSingle();
    fail(legacyLookup.error, 'تعذر التحقق من تصنيف المنتج.');
    category = legacyLookup.data;
  }
  if (!category && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(categoryValue)) {
    const uuidLookup = await supabase
      .from('categories').select('id').eq('id', categoryValue).maybeSingle();
    fail(uuidLookup.error, 'تعذر التحقق من تصنيف المنتج.');
    category = uuidLookup.data;
  }
  if (!category) throw new Error('التصنيف المحدد غير موجود في قاعدة البيانات.');

  const name = {
    ar: product.name.ar.trim() || product.name.fr.trim() || product.name.en.trim(),
    fr: product.name.fr.trim() || product.name.ar.trim() || product.name.en.trim(),
    en: product.name.en.trim() || product.name.fr.trim() || product.name.ar.trim(),
  };
  const row = {
    legacy_id: product.id,
    category_id: category.id,
    category_legacy_id: product.categoryId,
    slug: normalizeSlug(product.slug, name.en || name.fr, product.id),
    name,
    description: product.description,
    image_url: product.imageUrl || null,
    gallery_urls: product.galleryUrls.filter(Boolean).slice(0, 6),
    price: Number(product.price),
    discount_price: product.discountPrice && product.discountPrice > 0 ? Number(product.discountPrice) : null,
    prep_time_minutes: Math.max(1, Math.min(240, Math.round(product.prepTimeMinutes))),
    is_available: product.isAvailable,
    is_published: true,
    is_featured: product.isFeatured,
    is_demo: product.isDemo,
    spicy_level: Math.max(0, Math.min(3, Math.round(product.spicyLevel))),
    display_order: Math.max(0, Math.min(1000, Math.round(product.displayOrder))),
    ingredients: product.ingredients || {},
    ingredient_options: (product.ingredientOptions || []).slice(0, 30),
    variants: (product.variants || []).slice(0, 12),
    extras: (product.extras || []).slice(0, 20),
    legacy_payload: product,
  };
  // Existing SQL-seeded products may have NULL legacy_id. Their mapped
  // application ID is the current slug, so resolve the real UUID before writing.
  const existingBySlug = await supabase
    .from('products').select('id').eq('slug', row.slug).maybeSingle();
  fail(existingBySlug.error, 'تعذر التحقق من المنتج الحالي.');
  const existingByLegacyId = !existingBySlug.data
    ? await supabase.from('products').select('id').eq('legacy_id', product.id).maybeSingle()
    : null;
  if (existingByLegacyId) fail(existingByLegacyId.error, 'تعذر التحقق من المنتج الحالي.');

  const existingId = existingBySlug.data?.id || existingByLegacyId?.data?.id;
  const write = existingId
    ? await supabase.from('products').update(row).eq('id', existingId)
    : await supabase.from('products').insert(row);
  fail(write.error, 'تعذر حفظ المنتج في Supabase.');
  await logAdminActivity(actor, 'SAVE_PRODUCT', 'products', name.en || name.fr || name.ar);
}

export async function deleteProduct(productId: string, name: string, actor: AdminActor): Promise<void> {
  const { error } = await supabase.from('products').delete().eq('legacy_id', productId);
  fail(error, 'تعذر حذف المنتج.');
  await logAdminActivity(actor, 'DELETE_PRODUCT', 'products', name || productId);
}

// --- Promotions ---

export async function savePromotion(
  promotion: Omit<Promotion, 'createdAt' | 'updatedAt'>,
  _isNew: boolean,
  actor: AdminActor,
): Promise<void> {
  const row = {
    legacy_id: promotion.id,
    title: promotion.title,
    subtitle: promotion.subtitle,
    badge_text: promotion.badgeText,
    discount_percent: Number(promotion.discountPercent),
    is_active: promotion.isActive,
    product_legacy_id: promotion.productId || null,
    starts_at: promotion.startsAt || null,
    ends_at: promotion.endsAt || null,
    legacy_payload: promotion,
  };
  const { error } = await supabase.from('promotions').upsert(row, { onConflict: 'legacy_id' });
  fail(error, 'تعذر حفظ العرض.');
  await logAdminActivity(actor, 'SAVE_PROMOTION', 'promotions', promotion.title.en || promotion.title.fr || promotion.title.ar);
}

export async function deletePromotion(id: string, title: string, actor: AdminActor): Promise<void> {
  const { error } = await supabase.from('promotions').delete().eq('legacy_id', id);
  fail(error, 'تعذر حذف العرض.');
  await logAdminActivity(actor, 'DELETE_PROMOTION', 'promotions', title || id);
}

// --- Secure dine-in orders and table QR credentials ---

export async function issueTableQrToken(tableCode: string): Promise<string> {
  const { data: table, error: lookupError } = await supabase.from('restaurant_tables').select('id').eq('code', tableCode).eq('is_active', true).single();
  fail(lookupError, 'تعذر العثور على الطاولة النشطة.');
  if (!table?.id) throw new Error('الطاولة غير موجودة.');
  const { data, error } = await supabase.rpc('rotate_table_qr_token', { p_table_id: table.id });
  fail(error, 'تعذر إصدار رمز QR آمن للطاولة.');
  if (typeof data !== 'string' || data.length < 32) throw new Error('استجابة رمز QR غير صالحة.');
  return data;
}

export async function submitDineInOrder(tableToken: string, items: import('../types/restaurant').SelectionItem[], idempotencyKey: string): Promise<{ orderId: string; orderNumber: number; status: string; total: number; replayed: boolean }> {
  if (!tableToken || tableToken.length < 32) throw new Error('امسح رمز QR الأصلي للطاولة قبل تأكيد الطلب.');
  const payload = items.map((item) => ({
    productId: item.product.id, quantity: item.quantity, variantId: item.variant?.id || null,
    extraIds: item.selectedExtras.map((extra) => extra.id),
    removedIngredients: (item.removedIngredients || []).map((ingredient) => ({ name: ingredient.name })),
    note: item.instructions.slice(0, 200),
  }));
  const { data, error } = await supabase.rpc('submit_dine_in_order', {
    p_table_token: tableToken, p_items: payload, p_idempotency_key: idempotencyKey, p_customer_note: null,
  });
  fail(error, 'تعذر إرسال الطلب. تحقق من اتصالك برمز الطاولة وحاول مجدداً.');
  if (!data || typeof data.orderId !== 'string' || !Number.isFinite(Number(data.orderNumber))) throw new Error('لم تصل استجابة تأكيد صالحة من الخادم.');
  return data;
}

// --- Dining tables & QR ---

export async function saveTable(
  table: Omit<DiningTable, 'createdAt' | 'updatedAt'>,
  _isNew: boolean,
  actor: AdminActor,
): Promise<void> {
  const code = table.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const tableNumber = Number(code.replace(/\D/g, '')) || (table.qrType === 'restaurant' ? 500 : 1);
  const row = {
    legacy_id: table.id,
    table_number: tableNumber,
    code,
    label: typeof table.label === 'string' ? table.label : (table.label.ar || table.label.fr || table.label.en || code),
    zone: table.zone.trim().slice(0, 64) || 'Main Hall',
    seats: Math.max(1, Math.min(30, Math.round(table.seats))),
    qr_type: table.qrType,
    target_path: table.qrType === 'restaurant' ? '/menu' : `/menu?table=${code}`,
    is_active: table.isActive,
    legacy_payload: table,
  };
  const { error } = await supabase.from('restaurant_tables').upsert(row, { onConflict: 'legacy_id' });
  fail(error, 'تعذر حفظ الطاولة.');
  await logAdminActivity(actor, 'SAVE_TABLE', 'restaurant_tables', code);
}

export async function deleteTable(id: string, code: string, actor: AdminActor): Promise<void> {
  const { error } = await supabase.from('restaurant_tables').delete().eq('legacy_id', id);
  fail(error, 'تعذر حذف الطاولة.');
  await logAdminActivity(actor, 'DELETE_TABLE', 'restaurant_tables', code || id);
}

// --- Legacy local PIN compatibility (not an authentication mechanism) ---

export const DEFAULT_ADMIN_PIN = '';
export const ADMIN_PIN_STORAGE_KEY = 'mf39_admin_pin_v1';

export function getLocalAdminPin(): string {
  try { return localStorage.getItem(ADMIN_PIN_STORAGE_KEY) || ''; } catch { return ''; }
}

export function setLocalAdminPin(nextPin: string): void {
  try {
    if (nextPin.trim()) localStorage.setItem(ADMIN_PIN_STORAGE_KEY, nextPin.trim());
    else localStorage.removeItem(ADMIN_PIN_STORAGE_KEY);
  } catch { /* storage may be unavailable */ }
}

export async function fetchAdminAccessCode(): Promise<string | null> {
  return null;
}

export async function saveAdminAccessCode(_accessCode: string, _actor: AdminActor): Promise<void> {
  throw new Error('تم إلغاء رمز PIN المحلي. حماية الإدارة تتم حصرياً عبر Supabase Auth.');
}

export async function changeAdminEmail(nextEmail: string, currentPassword: string): Promise<void> {
  const { data, error: userError } = await supabase.auth.getUser();
  fail(userError, 'تعذر التحقق من جلسة الإدارة.');
  const currentEmail = data.user?.email;
  if (!currentEmail || !data.user?.email_confirmed_at) {
    throw new Error('يجب تسجيل الدخول ببريد إلكتروني مؤكد قبل تغييره.');
  }
  const { error: reauthError } = await supabase.auth.signInWithPassword({
    email: currentEmail,
    password: currentPassword,
  });
  fail(reauthError, 'كلمة المرور الحالية غير صحيحة.');
  const { error: updateError } = await supabase.auth.updateUser({ email: nextEmail });
  fail(updateError, 'تعذر إرسال رابط تأكيد البريد الجديد.');
}


export interface DineInOrderStatus {
  orderNumber: number;
  status: 'new' | 'waiter_notified' | 'taken' | 'preparing' | 'served' | 'cancelled';
  total: number;
  createdAt: string;
  items: Array<{ name: Record<string, string>; quantity: number; lineTotal: number; note: string | null }>;
}

export async function getDineInOrderStatus(tableToken: string, orderNumber: number): Promise<DineInOrderStatus> {
  if (!tableToken || tableToken.length < 32) throw new Error('رمز QR للطاولة غير صالح.');
  const { data, error } = await supabase.rpc('get_dine_in_order_status', {
    p_table_token: tableToken,
    p_order_number: orderNumber,
  });
  fail(error, 'تعذر جلب حالة الطلب.');
  if (!data || Number(data.orderNumber) !== orderNumber || !Array.isArray(data.items)) {
    throw new Error('استجابة حالة الطلب غير صالحة.');
  }
  return data as DineInOrderStatus;
}
