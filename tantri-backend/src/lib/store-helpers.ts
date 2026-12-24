import { Offer, Setting } from '../models';
import type { OtpConfig, PaymentMethodConfig, ProductDTO } from '../types';

export const DEFAULT_OTP_CONFIG: OtpConfig = {
  valid_seconds: 600,
  max_attempts: 5,
  resend_wait_seconds: 45,
  codes_per_email_per_day: 6,
  codes_per_ip_per_day: 0,
  signups_per_ip_per_day: 0,
};

const toInt = (v: unknown, fallback: number, min: number, max: number): number => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(Math.round(n), max));
};

export function sanitizeOtpConfig(input: unknown): OtpConfig {
  const b = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  return {
    valid_seconds: toInt(b.valid_seconds, DEFAULT_OTP_CONFIG.valid_seconds, 30, 3600),
    max_attempts: toInt(b.max_attempts, DEFAULT_OTP_CONFIG.max_attempts, 1, 20),
    resend_wait_seconds: toInt(
      b.resend_wait_seconds,
      DEFAULT_OTP_CONFIG.resend_wait_seconds,
      0,
      3600
    ),
    codes_per_email_per_day: toInt(
      b.codes_per_email_per_day,
      DEFAULT_OTP_CONFIG.codes_per_email_per_day,
      0,
      10000
    ),
    codes_per_ip_per_day: toInt(
      b.codes_per_ip_per_day,
      DEFAULT_OTP_CONFIG.codes_per_ip_per_day,
      0,
      100000
    ),
    signups_per_ip_per_day: toInt(
      b.signups_per_ip_per_day,
      DEFAULT_OTP_CONFIG.signups_per_ip_per_day,
      0,
      100000
    ),
  };
}

export async function getOtpConfig(): Promise<OtpConfig> {
  const row = await Setting.findOne({ key: 'otp' }).lean();
  return sanitizeOtpConfig(row?.value);
}

export const DEFAULT_PAYMENTS: PaymentMethodConfig[] = [
  { id: 'cod', enabled: 1, label_en: 'Cash on Delivery', label_bn: 'ক্যাশ অন ডেলিভারি', number: '', qr: '', account_type: '' },
  { id: 'bkash', enabled: 1, label_en: 'bKash Merchant', label_bn: 'বিকাশ মার্চেন্ট', number: '01XXXXXXXXX', qr: '', account_type: 'merchant' },
  { id: 'rocket', enabled: 1, label_en: 'Rocket Merchant', label_bn: 'রকেট মার্চেন্ট', number: '01XXXXXXXXX-X', qr: '', account_type: 'merchant' },
  { id: 'nagad', enabled: 1, label_en: 'Nagad', label_bn: 'নগদ', number: '01XXXXXXXXX', qr: '', account_type: 'merchant' },
  { id: 'bangla_qr', enabled: 1, label_en: 'Bangla QR', label_bn: 'বাংলা কিউআর', number: '', qr: '', account_type: '' },
];

export async function getSetting<T = string>(key: string, fallback: T): Promise<T> {
  const row = await Setting.findOne({ key }).lean();
  return row ? (row.value as T) : fallback;
}

export async function getPayments(): Promise<PaymentMethodConfig[]> {
  const saved = await getSetting<Partial<PaymentMethodConfig>[]>('payments', []);
  const savedById = new Map(
    (Array.isArray(saved) ? saved : []).filter((x) => x?.id).map((x) => [x.id!, x])
  );
  return DEFAULT_PAYMENTS.map((d) => {
    const s = savedById.get(d.id);
    if (!s) return { ...d };
    return {
      ...d,
      enabled: s.enabled ?? d.enabled,
      number: s.number ?? d.number,
      qr: s.qr ?? d.qr,
      account_type: s.account_type ?? d.account_type,
    };
  });
}

export function shapeProduct(
  p: Record<string, unknown> & {
    _id: unknown;
    categoryId?: { _id?: unknown; name?: string; slug?: string } | unknown;
  }
): ProductDTO {
  const catObj =
    p.categoryId && typeof p.categoryId === 'object' && 'name' in p.categoryId
      ? (p.categoryId as { _id?: unknown; name?: string; slug?: string })
      : null;

  return {
    id: String(p._id),
    slug: String(p.slug || ''),
    name: String(p.name || ''),
    name_bn: String(p.nameBn || ''),
    category_id: catObj ? String(catObj._id) : String(p.categoryId || ''),
    category_name: catObj?.name || '',
    category_slug: catObj?.slug || '',
    description: String(p.description || ''),
    description_bn: String(p.descriptionBn || ''),
    price: Number(p.price || 0),
    sale_price: p.salePrice != null ? Number(p.salePrice) : null,
    stock: Number(p.stock || 0),
    sku: String(p.sku || ''),
    images: Array.isArray(p.images) ? (p.images as string[]) : [],
    sizes: Array.isArray(p.sizes) ? (p.sizes as string[]) : [],
    colors: Array.isArray(p.colors) ? (p.colors as string[]) : [],
    material: String(p.material || ''),
    origin: String(p.origin || 'Made in Bangladesh'),
    featured: Boolean(p.featured),
    active: p.active !== false,
    sold: Number(p.sold || 0),
  };
}

export async function calcCoupon(code: string | null | undefined, subtotal: number) {
  if (!code) return { discount: 0, offer: null };
  const o = await Offer.findOne({ code: code.trim().toUpperCase(), active: true });
  if (!o) return { error: 'Invalid coupon code' };
  if (o.expiresAt && o.expiresAt < new Date()) return { error: 'This coupon has expired' };
  if (o.usageLimit && o.used >= o.usageLimit) return { error: 'Coupon usage limit reached' };
  if (subtotal < o.minOrder) return { error: `Minimum order Tk ${o.minOrder} required` };

  let d = o.type === 'percent' ? (subtotal * o.value) / 100 : o.value;
  if (o.maxDiscount) d = Math.min(d, o.maxDiscount);
  return { discount: Math.round(Math.min(d, subtotal)), offer: o };
}

export async function shippingFor(district: string, subtotal: number): Promise<number> {
  const freeOver = Number(await getSetting('free_over', '3000'));
  if (subtotal >= freeOver) return 0;
  const [dhaka, outside] = await Promise.all([
    getSetting('shipping_dhaka', '70'),
    getSetting('shipping_outside', '130'),
  ]);
  return /dhaka/i.test(district) ? Number(dhaka) : Number(outside);
}
