import React, { Suspense } from 'react';
import { StoreProvider } from '@/components/store/StoreProvider';
import { StoreShell } from '@/components/store/StoreShell';
import { DEMO_CATEGORIES, DEMO_CONFIG, DEMO_OFFERS } from '@/lib/demo-data';
import type { Category, Offer, StoreConfig } from '@/lib/types';

async function fetchJson<T>(url: string, fallback: T): Promise<T> {
  try {
    const res = await fetch(url, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const backend = (process.env.BACKEND_URL || 'http://localhost:5000').replace(/\/+$/, '');
  const [cfgRaw, catsRaw, offersRaw] = await Promise.all([
    fetchJson<StoreConfig>(`${backend}/api/config`, DEMO_CONFIG),
    fetchJson<Category[]>(`${backend}/api/categories`, DEMO_CATEGORIES),
    fetchJson<Offer[]>(`${backend}/api/offers/banner`, DEMO_OFFERS),
  ]);
  const rawCfg = cfgRaw && typeof cfgRaw === 'object' ? cfgRaw : DEMO_CONFIG;
  const cfg: StoreConfig = {
    ...rawCfg,
    payments: Array.isArray(rawCfg.payments)
      ? rawCfg.payments.map((p) => ({
          ...p,
          qr: typeof p.qr === 'string' && p.qr.startsWith('data:') ? '' : p.qr || '',
        }))
      : [],
  };
  const cats = Array.isArray(catsRaw) ? catsRaw : DEMO_CATEGORIES;
  const offers = Array.isArray(offersRaw) ? offersRaw : DEMO_OFFERS;

  return (
    <StoreProvider initialCfg={cfg} initialCats={cats} initialOffers={offers}>
      <Suspense fallback={null}>
        <StoreShell>{children}</StoreShell>
      </Suspense>
    </StoreProvider>
  );
}
