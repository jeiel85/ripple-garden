import { App } from '@capacitor/app';
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { Heat } from '../meta/heat.ts';

/** Google Play products. Prices always come from the store; nothing is sold when the store does not list it. */
export const PRODUCTS = { noAds: 'remove_ads', pearls: ['pearls_60', 'pearls_350'] } as const;
export const PEARLS: Record<string, number> = { pearls_60: 60, pearls_350: 350 };
export interface Offer { id: string; price: string }
interface ShopPlugin {
  offers(o: { once: string[]; packs: string[] }): Promise<{ offers: Offer[]; owned: string[] }>;
  buy(o: { id: string }): Promise<{ state: 'done' | 'pending' | 'cancelled'; id: string; token: string }>;
  consume(o: { token: string }): Promise<void>;
  addListener(e: 'purchased', f: (p: { id: string; token: string }) => void): Promise<PluginListenerHandle>;
}
interface AdsPlugin { start(): Promise<void>; addListener(e: 'state', f: (s: { ready: boolean }) => void): Promise<PluginListenerHandle>; rewarded(): Promise<{ earned: boolean }>; privacy(): Promise<{ needed: boolean }>; openPrivacy(): Promise<void> }
const Shop = registerPlugin<ShopPlugin>('Shop'), Ads = registerPlugin<AdsPlugin>('Ads');
export const native = Capacitor.getPlatform() === 'android';
const HeatIn = registerPlugin<{ read(): Promise<{ status: number; room?: number }> }>('Heat');
/** How warm the phone is, or nothing where nobody can say. */
export const heat = async (): Promise<Heat | null> => { if (!native) return null; try { const r = await HeatIn.read(); return { status: r.status, room: r.room ?? NaN }; } catch (e) { console.warn('heat', e); return null; } };
/** Whether this build carries adverts and purchases at all. The plain build and the web do not, and nothing about them is ever drawn there. */
export const earns = native && Capacitor.isPluginAvailable('Ads');

/** Rewarded adverts only: nobody ever sees one they did not ask for. */
export const adverts = {
  can: false, begun: false,
  /** Asks for consent where needed and gets the first advert ready. Never called for people who bought adverts out. */
  start(): void { if (!earns || this.begun) return; this.begun = true; void Ads.addListener('state', (s) => { this.can = s.ready; }); Ads.start().catch((e: unknown) => { console.warn('ads', e); this.begun = false; }); },
  /** True only when the reward was really earned. */
  async watch(): Promise<boolean> { if (!earns) return false; try { return (await Ads.rewarded()).earned; } catch (e) { console.warn('ads', e); return false; } },
  async privacyNeeded(): Promise<boolean> { if (!earns) return false; try { return (await Ads.privacy()).needed; } catch { return false; } },
  openPrivacy(): Promise<void> { return Ads.openPrivacy(); },
};

export const shop = {
  offers: [] as Offer[],
  /** Asks the store what is on sale and what is already owned. */
  async load(): Promise<{ noAds: boolean } | null> {
    if (!earns) return null;
    try { const r = await Shop.offers({ once: [PRODUCTS.noAds], packs: [...PRODUCTS.pearls] }); this.offers = r.offers; return { noAds: r.owned.includes(PRODUCTS.noAds) }; } catch (e) { console.warn('shop', e); this.offers = []; return null; }
  },
  price(id: string): string | null { return this.offers.find((o) => o.id === id)?.price ?? null; },
  buy(id: string): Promise<{ state: 'done' | 'pending' | 'cancelled'; id: string; token: string }> { return Shop.buy({ id }); },
  consume(token: string): Promise<void> { return Shop.consume({ token }); },
  onPurchase(f: (p: { id: string; token: string }) => void): void { if (earns) void Shop.addListener('purchased', f); },
};
export const shell = { onBack(f: () => void): void { if (native) void App.addListener('backButton', f); }, exit(): void { if (native) void App.exitApp(); } };

export function buzz(on: boolean, p: number | number[]): void { if (on && navigator.vibrate) navigator.vibrate(p); }
