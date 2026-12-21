// Calculs du dashboard : tout part des ventes (avec leurs lignes) renvoyées par /api/ventes.
// Montants en centimes. Les mois et les jours sont ceux de Paris.

export const TZ = 'Europe/Paris';

const monthFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit' });
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
export const monthOf = (iso) => monthFmt.format(new Date(iso)).slice(0, 7); // AAAA-MM
export const dayOf = (iso) => dayFmt.format(new Date(iso)); // AAAA-MM-JJ
// la soirée d'un concert : une vente à 1 h du matin compte pour la veille
export const nightOf = (iso) => dayOf(new Date(new Date(iso).getTime() - 8 * 3600e3).toISOString());

// Les séries du graphique, dans l'ordre fixe des couleurs.
export const SERIES = [
  { key: 'shopify', label: 'Site', channels: ['shopify'] },
  { key: 'live', label: 'Concerts', channels: ['sumup', 'cash'] },
  { key: 'bandcamp', label: 'Bandcamp', channels: ['bandcamp'] },
  { key: 'wholesale', label: 'Disquaires', channels: ['wholesale'] },
  { key: 'gumroad', label: 'Gumroad', channels: ['gumroad'] },
  { key: 'other', label: 'Autre', channels: ['other'] },
];
// couleur de chaque série (variables du thème, voir index.css)
export const SERIES_COLOR = { shopify: 'var(--chart-1)', live: 'var(--chart-2)', bandcamp: 'var(--chart-3)', wholesale: 'var(--chart-5)', gumroad: 'var(--chart-6)', other: 'var(--chart-4)' };
export const seriesOf = (channel) => SERIES.find((s) => s.channels.includes(channel))?.key || 'other';

export const CHANNELS = {
  shopify: 'Site (Shopify)',
  sumup: 'Concert (SumUp)',
  cash: 'Concert (espèces)',
  bandcamp: 'Bandcamp',
  wholesale: 'Disquaire',
  gumroad: 'Gumroad (plugin)',
  other: 'Autre',
};

// Sorties de stock sans vente dont le coût de revient est une charge : dons et pertes.
export const GIFT_REASONS = ['gift', 'loss'];
// Dépenses qui soldent le reversement au frère : déjà compté comme charge, elles ne sont pas déduites une 2e fois.
export const PAYOUT_CATEGORY = 'reversement-frere';

const back = (s) => s.status === 'refunded' || s.status === 'cancelled'; // la marchandise est revenue

// Ce qu'une vente rapporte : CA (remboursements déduits), commissions, coût des produits sortis.
export function metrics(s) {
  const gone = !back(s);
  const lines = s.lines || [];
  return {
    revenue: s.status === 'cancelled' ? 0 : s.total_cents - s.refunded_cents,
    fees: s.status === 'cancelled' ? 0 : s.fees_cents,
    cogs: gone ? lines.reduce((t, l) => t + l.qty * (l.unit_cost_cents ?? 0), 0) : 0,
    items: gone ? lines.reduce((t, l) => t + l.qty, 0) : 0,
    unknownCost: gone ? lines.filter((l) => l.unit_cost_cents == null).reduce((t, l) => t + l.qty, 0) : 0,
  };
}

// Les périodes proposées : glissantes (24 h, 7 j), mois en cours, N derniers mois, une année 'AAAA', ou tout.
// (rangeOf sait aussi faire '24h' et '6m', qui ne sont plus proposés : moins de choix, plus lisible)
export const PRESETS = [
  ['7d', '7 derniers jours', '7 j'],
  ['mtd', 'Mois en cours', 'Ce mois'],
  ['12m', '12 derniers mois', '12 mois'],
  ['all', 'Depuis le début', 'Tout'],
];

const hourFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
export const hourOf = (iso) => {
  const p = Object.fromEntries(hourFmt.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}`; // AAAA-MM-JJTHH
};
const addDays = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const addMonths = (month, n) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};
const monthSpan = (from, to) => {
  const out = [];
  for (let k = from, guard = 0; guard < 600; guard++, k = addMonths(k, 1)) {
    out.push(k);
    if (k >= to) break;
  }
  return out;
};
const lastDay = (month) => addDays(`${addMonths(month, 1)}-01`, -1).slice(8);

// Une période → ses tranches (heures, jours ou mois de Paris) et celles de la période d'avant, pour comparer.
// Le graphique a une colonne par tranche ; une vente est dans la période si sa tranche y est.
export function rangeOf(period, sales, now = new Date()) {
  const iso = now.toISOString();
  const day = dayOf(iso);
  const cur = monthOf(iso);
  if (period === '24h') {
    const hours = (from) => [...new Set(Array.from({ length: 24 }, (_, i) => hourOf(new Date(now.getTime() - (from + 23 - i) * 3600e3).toISOString())))];
    return { unit: 'hour', keys: hours(0), prev: hours(24) };
  }
  if (period === '7d') {
    const days = (from) => Array.from({ length: 7 }, (_, i) => addDays(day, i - 6 - from));
    return { unit: 'day', keys: days(0), prev: days(7) };
  }
  if (period === 'mtd') {
    const n = Number(day.slice(8));
    const before = addMonths(cur, -1);
    const upTo = Math.min(n, Number(lastDay(before)));
    return {
      unit: 'day',
      keys: Array.from({ length: n }, (_, i) => `${cur}-${String(i + 1).padStart(2, '0')}`),
      prev: Array.from({ length: upTo }, (_, i) => `${before}-${String(i + 1).padStart(2, '0')}`),
    };
  }
  let keys;
  if (period === 'all') {
    const first = sales.reduce((m, s) => (monthOf(s.occurred_at) < m ? monthOf(s.occurred_at) : m), cur);
    return { unit: 'month', keys: monthSpan(first, cur), prev: null };
  } else if (/^\d{4}$/.test(period)) keys = monthSpan(`${period}-01`, period === cur.slice(0, 4) ? cur : `${period}-12`);
  else keys = monthSpan(addMonths(cur, period === '6m' ? -5 : -11), cur);
  // la période précédente de même durée : les N mois qui précèdent
  return { unit: 'month', keys, prev: keys.map((k) => addMonths(k, -keys.length)) };
}

// Tranche d'une date (ISO ou AAAA-MM-JJ pour les dépenses, qui n'ont pas d'heure).
const keyOf = (unit, v) => {
  const s = String(v);
  if (s.length === 10) return unit === 'month' ? s.slice(0, 7) : unit === 'day' ? s : null;
  return unit === 'hour' ? hourOf(s) : unit === 'day' ? dayOf(s) : monthOf(s);
};

export function inRange(list, unit, keys, dateKey = 'occurred_at') {
  const set = new Set(keys);
  if (unit === 'hour') {
    // une dépense du jour compte pour les 24 dernières heures si son jour en fait partie
    const days = new Set(keys.map((k) => k.slice(0, 10)));
    return list.filter((x) => (String(x[dateKey]).length === 10 ? days.has(x[dateKey]) : set.has(hourOf(x[dateKey]))));
  }
  return list.filter((x) => set.has(keyOf(unit, x[dateKey])));
}

// Coût de revient actuel d'un produit : le sien, sinon la somme de ses composants (comme merch_unit_cost en base).
export function unitCost(p, products) {
  if (!p) return null;
  if (p.cost_cents != null || !p.components?.length) return p.cost_cents ?? null;
  let t = 0;
  for (const c of p.components) {
    const cost = unitCost(products.find((x) => x.id === c.product_id), products);
    if (cost == null) return null;
    t += c.qty * cost;
  }
  return t;
}

// Le résultat d'une période. `royalty` : reversement dû par vente (voir royalties), `gifts` : mouvements de stock de la
// période (seuls les dons et pertes comptent, à leur coût de revient actuel).
export function summary(sales, expenses, { royalty, gifts = [], products = [] } = {}) {
  const t = { revenue: 0, fees: 0, cogs: 0, items: 0, count: 0, unknownCost: 0, royalties: 0 };
  for (const s of sales) {
    if (s.status === 'cancelled') continue;
    const m = metrics(s);
    for (const k of ['revenue', 'fees', 'cogs', 'items', 'unknownCost']) t[k] += m[k];
    t.royalties += royalty?.get(s.id) || 0;
    t.count++;
  }
  t.margin = t.revenue - t.fees - t.cogs;
  t.gifts = gifts
    .filter((m) => GIFT_REASONS.includes(m.reason))
    .reduce((a, m) => a + -m.qty * (unitCost(products.find((p) => p.id === m.product_id), products) ?? 0), 0);
  t.expenses = expenses.filter((e) => e.category !== PAYOUT_CATEGORY).reduce((a, e) => a + e.amount_cents, 0);
  t.result = t.margin - t.expenses - t.gifts - t.royalties;
  return t;
}

// Reversement au frère : royalty_cents par exemplaire vendu au-delà des royalty_after_units premiers (seuil de
// rentabilité du tirage). Les ventes sont comptées dans l'ordre chronologique, précommandes comprises ; un pack compte
// pour chacun de ses composants. Ne comptent pas : les disquaires, les ventes remboursées ou annulées, et les dons
// (qui ne sont pas des ventes). Renvoie le dû par vente (pour une période) et l'état de chaque produit (depuis le début).
// `setting` (merch_settings.royalty) : ce qui était dû au départ (opening_cents) et la date à partir de laquelle les
// ventes rapportent au frère (since) ; le seuil, lui, se compte toujours depuis la première vente.
export function royalties(sales, products, setting = {}) {
  const byId = new Map(products.map((p) => [p.id, p]));
  const since = setting.since || '';
  const rows = new Map();
  const bySale = new Map();
  for (const s of [...sales].sort((a, b) => (a.occurred_at < b.occurred_at ? -1 : 1))) {
    if (back(s) || s.channel === 'wholesale') continue;
    const counts = s.occurred_at >= since;
    let due = 0;
    for (const l of s.lines || []) {
      const p = byId.get(l.product_id);
      if (!p) continue;
      const parts = p.components.length ? p.components.map((c) => [byId.get(c.product_id), c.qty * l.qty]) : [[p, l.qty]];
      for (const [c, n] of parts) {
        if (c?.royalty_cents == null) continue;
        const r = rows.get(c.id) || { product: c, threshold: c.royalty_after_units || 0, units: 0, paidUnits: 0, due: 0 };
        const over = counts ? Math.max(0, r.units + n - Math.max(r.units, r.threshold)) : 0; // exemplaires de cette ligne au-delà du seuil
        r.units += n;
        r.paidUnits += over;
        r.due += over * c.royalty_cents;
        due += over * c.royalty_cents;
        rows.set(c.id, r);
      }
    }
    if (due) bySale.set(s.id, due);
  }
  // les produits à reversement sans aucune vente apparaissent aussi
  for (const p of products) if (p.royalty_cents != null && !rows.has(p.id)) rows.set(p.id, { product: p, threshold: p.royalty_after_units || 0, units: 0, paidUnits: 0, due: 0 });
  const list = [...rows.values()].sort((a, b) => a.product.sort - b.product.sort);
  const opening = setting.opening_cents || 0;
  return { bySale, products: list, opening, since: setting.since, name: setting.name || 'Matei', total: opening + list.reduce((a, r) => a + r.due, 0) };
}

// CA par tranche (heure, jour ou mois), par série.
export function byBucket(sales, unit, keys) {
  const rows = keys.map((key) => ({ key, values: Object.fromEntries(SERIES.map((s) => [s.key, 0])), total: 0, items: 0 }));
  const idx = new Map(rows.map((r, i) => [r.key, i]));
  for (const s of sales) {
    const r = rows[idx.get(keyOf(unit, s.occurred_at))];
    if (!r) continue;
    const m = metrics(s);
    r.values[seriesOf(s.channel)] += m.revenue;
    r.total += m.revenue;
    r.items += m.items;
  }
  return rows;
}

// Remboursement des frais : les premières ventes d'un produit remboursent ce qu'il a coûté à produire
// (investment_cents : le tirage, la SDRM…), ce qui rentre ensuite est du bonus. Un compteur par pressage : le swirl
// (investment_cents = 0, financé par le vert) est en bonus dès la 1re vente. Un pack répartit son prix entre ses composants (share_cents, sinon au
// prorata de leur prix). Compté : le prix des articles vendus, hors port et commissions, ventes remboursées exclues.
// `royaltyDue` : reversement dû au frère par produit, déduit du bonus.
export function payback(sales, products, royaltyDue = {}) {
  const byId = new Map(products.map((p) => [p.id, p]));
  const groups = new Map();
  const groupOf = new Map();
  for (const p of products) {
    if (p.investment_cents == null || p.components.length) continue;
    const g = { id: p.id, product: p, members: [], cost: 0, revenue: 0, units: 0, stock: 0, royalty: 0 };
    g.members.push(p);
    g.cost += p.investment_cents;
    // ventes d'avant le suivi, comptées d'un bloc (ex. vieux tirage de cartes postales)
    if (p.prior) (g.revenue += p.prior.revenue_cents || 0), (g.units += p.prior.units || 0);
    g.stock += p.stock ?? 0;
    g.royalty += royaltyDue[p.id] || 0;
    groups.set(p.id, g);
    groupOf.set(p.id, g);
  }
  const add = (p, revenue, units) => {
    const g = p && groupOf.get(p.id);
    if (g) (g.revenue += revenue), (g.units += units);
  };
  for (const s of sales) {
    if (back(s)) continue;
    for (const l of s.lines || []) {
      const p = byId.get(l.product_id);
      if (!p) continue;
      const revenue = l.qty * l.unit_price_cents;
      if (!p.components.length) {
        add(p, revenue, l.qty);
        continue;
      }
      const weights = p.components.map((c) => c.share_cents ?? (byId.get(c.product_id)?.price_cents || 0) * c.qty);
      const sum = weights.reduce((a, w) => a + w, 0) || 1;
      p.components.forEach((c, i) => add(byId.get(c.product_id), (revenue * weights[i]) / sum, l.qty * c.qty));
    }
  }
  return [...groups.values()]
    .map((g) => {
      const left = Math.max(0, g.cost - g.revenue);
      const price = g.product.price_cents;
      return {
        ...g,
        name: g.product.name,
        revenue: Math.round(g.revenue),
        repaid: left === 0,
        left,
        toSell: left && price ? Math.ceil(left / price) : 0,
        bonus: Math.round(g.revenue - g.cost - g.royalty),
      };
    })
    .sort(byProfit);
}

// Ordre des produits : le plus loin d'être rentable d'abord (bilan = rentré − frais − part du frère, du plus négatif au
// plus positif), puis ceux qui n'ont rien coûté (édition offerte), et les tirages épuisés (archivés) tout en bas.
export function byProfit(a, b) {
  return b.product.active - a.product.active || (a.cost === 0) - (b.cost === 0) || a.bonus - b.bonus || a.product.sort - b.product.sort;
}


// Par produit : quantités, CA des lignes, coût, marge brute. Les articles non associés gardent leur nom.
export function byProduct(sales, products) {
  const map = new Map();
  for (const s of sales) {
    if (back(s)) continue;
    for (const l of s.lines || []) {
      const key = l.product_id || `?${l.label}`;
      const p = products.find((x) => x.id === l.product_id);
      const r = map.get(key) || { key, product: p, name: p?.name || l.label, qty: 0, revenue: 0, cost: 0, unknownCost: 0, channels: {} };
      r.qty += l.qty;
      r.revenue += l.qty * l.unit_price_cents;
      r.cost += l.qty * (l.unit_cost_cents ?? 0);
      if (l.unit_cost_cents == null) r.unknownCost += l.qty;
      r.channels[seriesOf(s.channel)] = (r.channels[seriesOf(s.channel)] || 0) + l.qty;
      map.set(key, r);
    }
  }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue);
}

// Les soirées de concert : ventes en caisse regroupées par concert (ou par soir quand le concert est inconnu).
export function byNight(sales) {
  const map = new Map();
  for (const s of sales) {
    if (!['sumup', 'cash'].includes(s.channel) || s.status === 'cancelled') continue;
    const night = nightOf(s.occurred_at);
    const r = map.get(night) || { night, events: new Set(), ids: [], revenue: 0, items: 0, count: 0, cash: 0 };
    const m = metrics(s);
    if (s.event) r.events.add(s.event);
    r.ids.push(s.id);
    r.revenue += m.revenue;
    r.items += m.items;
    r.count++;
    if (s.channel === 'cash' || s.payment_method === 'cash') r.cash += m.revenue;
    map.set(night, r);
  }
  return [...map.values()].sort((a, b) => (a.night < b.night ? 1 : -1));
}

// Articles arrivés sans produit associé (nom inconnu dans la caisse ou sur Shopify).
export function unmapped(sales) {
  const map = new Map();
  for (const s of sales) {
    for (const l of s.lines || []) {
      if (l.product_id) continue;
      const k = l.label.trim().toLowerCase();
      const r = map.get(k) || { label: l.label, qty: 0, sales: 0 };
      r.qty += l.qty;
      r.sales++;
      map.set(k, r);
    }
  }
  return [...map.values()];
}

// Export comptable : une ligne par article vendu.
export function toCsv(sales, products) {
  const name = (id) => products.find((p) => p.id === id)?.name || '';
  const eur = (c) => (c / 100).toFixed(2).replace('.', ',');
  const rows = [['date', 'canal', 'référence', 'concert', 'statut', 'paiement', 'produit', 'article', 'quantité', 'prix unitaire', 'total ligne', 'coût unitaire', 'total vente', 'frais vente', 'remboursé']];
  for (const s of [...sales].sort((a, b) => (a.occurred_at < b.occurred_at ? -1 : 1))) {
    (s.lines || []).forEach((l, i) => {
      rows.push([
        new Date(s.occurred_at).toLocaleString('fr-FR', { timeZone: TZ }),
        CHANNELS[s.channel] || s.channel,
        s.note || (s.external_id && !s.external_id.startsWith('app-') ? s.external_id : '') || '',
        s.event || '',
        s.status,
        s.payment_method || '',
        name(l.product_id),
        l.label,
        l.qty,
        eur(l.unit_price_cents),
        eur(l.qty * l.unit_price_cents),
        l.unit_cost_cents == null ? '' : eur(l.unit_cost_cents),
        i === 0 ? eur(s.total_cents) : '',
        i === 0 ? eur(s.fees_cents) : '',
        i === 0 ? eur(s.refunded_cents) : '',
      ]);
    });
  }
  return rows.map((r) => r.map((v) => (/[;"\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(';')).join('\n');
}
