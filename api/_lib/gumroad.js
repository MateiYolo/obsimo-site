// Import des ventes Gumroad (plugin Gate Away). Comme SumUp, Gumroad ne prévient pas : on va chercher les ventes tous
// les matins (cron) ou avec le bouton « Synchroniser Gumroad » du dashboard.
//
// Variables : GUMROAD_ACCESS_TOKEN (Gumroad → Settings → Advanced → Applications → « Generate access token »),
// GUMROAD_SINCE (facultatif, date du premier import, 2026-12-01 par défaut : sortie de Gate Away le 18 déc. 2026).
//
// Montants : l'API renvoie `price` et `gumroad_fee` en centimes de DOLLAR, même pour un produit vendu en euros
// (c'est la monnaie de compta de Gumroad). `formatted_total_price` donne le même prix dans la monnaie du produit
// (« €15 ») : le rapport des deux est le taux que Gumroad a appliqué, on s'en sert pour remettre la commission en euros.
// La TVA est encaissée et reversée par Gumroad : elle n'entre pas dans le CA (comme pour Bandcamp).

import { db, q, recordSale, setStatus, products as loadProducts } from './db.js';
import { byName } from './match.js';

const BASE = 'https://api.gumroad.com/v2';

export const gumroadConfigured = () => !!process.env.GUMROAD_ACCESS_TOKEN;

async function get(path, params = {}) {
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) if (v != null && v !== '') url.searchParams.set(k, v);
  const res = await fetch(url, { headers: { Authorization: `Bearer ${process.env.GUMROAD_ACCESS_TOKEN}` } });
  const body = await res.json().catch(() => null);
  if (!res.ok || body?.success === false) {
    if (res.status === 401) throw new Error('Gumroad refuse le jeton (GUMROAD_ACCESS_TOKEN invalide ou révoqué)');
    throw new Error(`Gumroad ${res.status} : ${(body?.message || JSON.stringify(body) || '').slice(0, 200)}`);
  }
  return body;
}

// « €1,234.50 », « €15 », « 15,50 € » → centimes (1234 50). null si illisible.
export function parseMoney(str) {
  const s = String(str ?? '').replace(/[^\d.,]/g, '');
  if (!/\d/.test(s)) return null;
  const m = s.match(/^(.*?)[.,](\d{1,2})$/); // dernier séparateur suivi de 1 ou 2 chiffres = décimales
  const whole = (m ? m[1] : s).replace(/[.,]/g, '');
  const dec = m ? m[2].padEnd(2, '0') : '00';
  const cents = Number(whole || 0) * 100 + Number(dec);
  return Number.isFinite(cents) ? cents : null;
}

// Statut chez nous ; null = à ignorer (vente gratuite).
export function statusOf(sale) {
  if (sale.paid === false || !(Number(sale.price) > 0)) return null;
  if (sale.refunded || sale.chargedback) return 'refunded';
  if (sale.partially_refunded) return 'partially_refunded';
  return 'paid';
}

// Vente Gumroad → vente pour merch_record_sale.
export function saleToRecord(sale, products) {
  const usd = Number(sale.price) || 0; // centimes de dollar, TVA comprise si tax_included_in_price
  const currency = String(sale.currency || '').toLowerCase() || null;
  const local = currency === 'usd' ? usd : parseMoney(sale.formatted_total_price) ?? parseMoney(sale.formatted_display_price);
  const rate = local && usd ? local / usd : 1; // monnaie du produit par dollar
  const conv = (c) => Math.round((Number(c) || 0) * rate);

  const tax = sale.tax_included_in_price ? conv(sale.tax_cents) : 0;
  const total = Math.max(0, (local ?? usd) - tax);
  const status = statusOf(sale);
  const refundable = parseMoney(sale.amount_refundable_in_currency);
  const refunded = status === 'refunded' ? total : status === 'partially_refunded' && refundable != null ? Math.min(total, Math.max(0, (local ?? usd) - refundable)) : 0;
  const product = byName(products, sale.product_name) || byName(products, sale.product_permalink);
  return {
    channel: 'gumroad',
    external_id: sale.id,
    occurred_at: sale.created_at,
    status,
    payment_method: sale.payment_processor === 'paypal' ? 'paypal' : 'card',
    total_cents: total,
    fees_cents: conv(sale.gumroad_fee),
    refunded_cents: refunded,
    event: null,
    note: currency && currency !== 'eur' ? `Montant en ${currency.toUpperCase()}` : null,
    // pas d'e-mail ni de nom d'acheteur ici : ils restent chez Gumroad
    raw: {
      order_id: sale.order_id ?? null,
      product_id: sale.product_id ?? null,
      permalink: sale.product_permalink ?? null,
      currency,
      price_usd_cents: usd,
      fee_usd_cents: Number(sale.gumroad_fee) || 0,
      tax_usd_cents: Number(sale.tax_cents) || 0,
      tax_included: !!sale.tax_included_in_price,
      formatted: sale.formatted_total_price ?? null,
      offer_code: sale.offer_code?.name ?? null,
      affiliate: sale.affiliate?.amount ?? null,
      country: sale.country_iso2 ?? null,
    },
    lines: [{ product_id: product?.id || null, label: sale.product_name || 'Produit Gumroad', qty: 1, unit_price_cents: total }],
  };
}

const day = (d) => d.toISOString().slice(0, 10);

// Synchronise les ventes depuis la dernière vente Gumroad connue (moins 30 jours, pour voir passer les
// remboursements), ou depuis GUMROAD_SINCE au premier passage.
export async function syncGumroad({ since } = {}) {
  const products = await loadProducts();
  const last = await q(
    db().from('merch_sales').select('occurred_at').eq('channel', 'gumroad').order('occurred_at', { ascending: false }).limit(1),
  );
  const from = since
    ? new Date(since)
    : last[0]
      ? new Date(new Date(last[0].occurred_at).getTime() - 30 * 864e5)
      : new Date(process.env.GUMROAD_SINCE || '2026-12-01');
  if (Number.isNaN(from.getTime())) throw new Error('Date de départ invalide');

  const known = new Map(
    (await q(db().from('merch_sales').select('id, external_id, status, refunded_cents').eq('channel', 'gumroad').gte('occurred_at', new Date(from.getTime() - 864e5).toISOString()))).map(
      (s) => [s.external_id, s],
    ),
  );
  const out = { created: 0, updated: 0, skipped: 0, total_cents: 0, since: from.toISOString() };

  // « after » est une date : on prend la veille pour ne rien rater, les doublons sont écartés par external_id
  let pageKey = null;
  for (let page = 0; page < 100; page++) {
    const res = await get('/sales', { after: day(new Date(from.getTime() - 864e5)), page_key: pageKey });
    for (const sale of res.sales || []) {
      const rec = saleToRecord(sale, products);
      const existing = known.get(sale.id);
      if (existing) {
        if (rec.status && rec.status !== 'paid' && (rec.status !== existing.status || rec.refunded_cents !== existing.refunded_cents)) {
          await setStatus(existing.id, rec.status, rec.refunded_cents);
          out.updated++;
        }
        continue;
      }
      if (!rec.status) {
        out.skipped++;
        continue;
      }
      await recordSale(rec);
      known.set(sale.id, { status: rec.status });
      out.created++;
      out.total_cents += rec.total_cents;
    }
    pageKey = res.next_page_key || null;
    if (!pageKey) break;
  }
  return out;
}

// Notification pour un import : « 2 ventes de plugin · 30 € »
export function gumroadMessage(out) {
  const euros = `${(out.total_cents / 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} €`;
  return {
    title: `${out.created} vente${out.created > 1 ? 's' : ''} de plugin · ${euros}`,
    body: 'Gumroad · Gate Away',
    tag: `gumroad-${out.since}`,
    url: '/ventes/#/ventes?canal=gumroad',
  };
}
