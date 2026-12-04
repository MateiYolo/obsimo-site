// Page publique obsimo.com/stonks : le rapport « très sérieux » des ventes du vinyle 8 Days in Sweden pour Téo et Tim.
// Public (pas de mot de passe), donc seulement des totaux : nombres, sources, soirées, frais de production, stock.
// Aucun nom de client, aucune commande, aucun montant par vente. Mis en cache 5 min.

import { db, q, products as loadProducts, setting } from './_lib/db.js';

const ID = '8-days-in-sweden';
const LIVE = ['sumup', 'cash'];
const sourceOf = (ch) => (ch === 'shopify' ? 'site' : ch === 'bandcamp' ? 'bandcamp' : LIVE.includes(ch) ? 'live' : 'other');
// une vente à 1 h du matin compte pour la soirée de la veille (comme le dashboard)
const nightOf = (iso) => new Date(new Date(iso).getTime() - 8 * 3600e3).toISOString().slice(0, 10);
const dayOf = (iso) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });

export async function report() {
  const products = await loadProducts();
  const vinyl = products.find((p) => p.id === ID);
  if (!vinyl) throw new Error('Produit introuvable');
  // les packs qui contiennent le vinyle : il compte pour sa part du prix du pack (share_cents), sinon le prix du vinyle
  const packs = new Map(
    products
      .filter((p) => (p.components || []).some((c) => c.product_id === ID))
      .map((p) => {
        const c = p.components.find((x) => x.product_id === ID);
        return [p.id, { qty: c.qty || 1, share: c.share_cents ?? vinyl.price_cents }];
      }),
  );
  const ids = [ID, ...packs.keys()];

  const [lines, moves, costs, shares] = await Promise.all([
    q(
      db()
        .from('merch_sale_lines')
        .select('product_id, qty, unit_price_cents, sale:merch_sales!inner(channel, occurred_at, status, event)')
        .in('product_id', ids)
        .limit(5000),
    ),
    q(db().from('merch_stock_movements').select('qty, reason').eq('product_id', ID)),
    setting('costs'),
    setting('shares'),
  ]);

  const days = {};
  const sources = { site: 0, live: 0, bandcamp: 0, other: 0 };
  const nights = {};
  let sold = 0;
  let inPacks = 0;
  let revenue = 0;
  for (const l of lines) {
    const s = l.sale;
    if (!s || s.status === 'cancelled' || s.status === 'refunded') continue;
    const pack = packs.get(l.product_id);
    const n = pack ? l.qty * pack.qty : l.qty;
    revenue += pack ? l.qty * pack.share : l.qty * l.unit_price_cents;
    sold += n;
    if (pack) inPacks += n;
    const src = sourceOf(s.channel);
    sources[src] += n;
    const day = src === 'live' ? nightOf(s.occurred_at) : dayOf(s.occurred_at);
    days[day] = (days[day] || 0) + n;
    if (src === 'live') {
      const k = nightOf(s.occurred_at);
      const e = nights[k] || (nights[k] = { date: k, event: '', qty: 0 });
      e.event ||= (s.event || '').trim();
      e.qty += n;
    }
  }

  const made = moves.filter((m) => m.reason === 'initial' || m.reason === 'restock').reduce((a, m) => a + m.qty, 0);
  const stock = moves.reduce((a, m) => a + m.qty, 0);
  const gifts = -moves.filter((m) => m.reason === 'gift').reduce((a, m) => a + m.qty, 0);
  const items = (costs?.[ID]?.items || []).map((i) => ({ label: i.label, cents: i.amount_cents }));
  const investment = vinyl.investment_cents ?? items.reduce((a, i) => a + i.cents, 0);
  let cum = 0;
  const timeline = Object.keys(days)
    .sort()
    .map((d) => ({ date: d, qty: days[d], total: (cum += days[d]) }));

  return {
    updated_at: new Date().toISOString(),
    price_cents: vinyl.price_cents,
    made: made || costs?.[ID]?.made || null,
    sold,
    in_packs: inPacks,
    gifts,
    stock,
    revenue_cents: revenue,
    investment_cents: investment,
    costs: items,
    sources,
    nights: Object.values(nights).sort((a, b) => (a.date < b.date ? 1 : -1)),
    timeline,
    share: shares?.[ID] ? { label_pct: shares[ID].label_pct, partners: shares[ID].partners } : null,
  };
}

export async function GET() {
  try {
    return Response.json(await report(), { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } });
  } catch (e) {
    console.error('stonks', e);
    return Response.json({ error: 'Indisponible pour le moment' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}
