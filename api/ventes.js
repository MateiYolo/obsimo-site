// API du dashboard /ventes. Une seule fonction, l'action dans ?a=… ; tout est réservé aux personnes connectées
// (mot de passe DASHBOARD_PASSWORD), sauf la connexion elle-même.

import { checkPassword, sessionCookie, logoutCookie, isLoggedIn } from './_lib/auth.js';
import { db, q, products as loadProducts, setting, feeFor, recordSale, setStatus } from './_lib/db.js';
import { adminConfigured, ordersSince, syncOrder, pushStock } from './_lib/shopify.js';
import { sumupConfigured, syncSumup, sumupMessage } from './_lib/sumup.js';
import { gumroadConfigured, syncGumroad, gumroadMessage } from './_lib/gumroad.js';
import { applyPatches } from './_lib/patches.js';
import { norm } from './_lib/match.js';
import { vapid, subscribe, unsubscribe, subscribers, notify, saleMessage } from './_lib/push.js';

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
  });

const CHANNELS = ['shopify', 'sumup', 'bandcamp', 'cash', 'other', 'wholesale'];
const MOVES = ['initial', 'restock', 'adjust', 'gift', 'loss'];
const int = (v) => (v === '' || v === null || v === undefined ? null : Math.round(Number(v)));

async function stockMap() {
  const rows = await q(db().from('merch_stock').select('*'));
  return Object.fromEntries(rows.map((r) => [r.product_id, r.qty]));
}

// Les articles ignorés (pas du merch) disparaissent des ventes renvoyées au dashboard : une vente qui n'en contient
// que ça disparaît, une vente mélangée perd leur montant (et la part de commission qui va avec). Rien n'est effacé
// en base : retirer l'article de la liste le fait revenir partout.
function withoutIgnored(sales, ignored) {
  if (!ignored.length) return sales;
  const skip = new Set(ignored.map(norm));
  const out = [];
  for (const s of sales) {
    const lines = s.lines || [];
    const gone = lines.filter((l) => !l.product_id && skip.has(norm(l.label)));
    if (!gone.length) {
      out.push(s);
      continue;
    }
    if (gone.length === lines.length) continue;
    const cut = gone.reduce((a, l) => a + l.qty * l.unit_price_cents, 0);
    const total = Math.max(0, s.total_cents - cut);
    out.push({ ...s, lines: lines.filter((l) => !gone.includes(l)), total_cents: total, fees_cents: s.total_cents ? Math.round((s.fees_cents * total) / s.total_cents) : s.fees_cents });
  }
  return out;
}

const actions = {
  // tout ce que le dashboard affiche, en un appel (quelques milliers de lignes au plus)
  async data() {
    await applyPatches(); // corrections de données en attente (une seule fois chacune)
    const [products, stock, rawSales, movements, expenses, fees, royalty, synchros, costs, push, shares, ignored] = await Promise.all([
      loadProducts(),
      stockMap(),
      q(
        db()
          .from('merch_sales')
          .select('id, channel, external_id, occurred_at, status, payment_method, total_cents, shipping_cents, fees_cents, refunded_cents, event, note, lines:merch_sale_lines(id, product_id, label, qty, unit_price_cents, unit_cost_cents)')
          .order('occurred_at', { ascending: false })
          .limit(5000),
      ),
      q(db().from('merch_stock_movements').select('id, product_id, qty, reason, occurred_at, note').is('sale_id', null).order('occurred_at', { ascending: false }).limit(500)),
      q(db().from('merch_expenses').select('*').order('occurred_at', { ascending: false })),
      setting('fees'),
      setting('royalty'),
      setting('synchros'),
      setting('costs'),
      subscribers(),
      setting('shares'),
      setting('ignored'),
    ]);
    const sales = withoutIgnored(rawSales, ignored || []);
    return {
      // prior : ventes d'avant le suivi, comptées d'un bloc (merch_settings.costs)
      products: products.map((p) => ({ ...p, stock: stock[p.id] ?? 0, prior: costs?.[p.id]?.prior || null })),
      sales,
      movements,
      expenses,
      fees,
      royalty: royalty || {},
      synchros: synchros || [],
      costs: costs || {},
      push,
      shares: shares || {},
      ignored: ignored || [],
      integrations: {
        shopifyWebhook: !!process.env.SHOPIFY_WEBHOOK_SECRET,
        shopifyAdmin: adminConfigured(),
        sumup: sumupConfigured(),
        gumroad: gumroadConfigured(),
      },
    };
  },

  // vente saisie à la main (Bandcamp, espèces, disquaire, correction)
  async sale(b) {
    const channel = CHANNELS.includes(b.channel) ? b.channel : 'other';
    const lines = (b.lines || [])
      .map((l) => ({ product_id: l.product_id || null, label: String(l.label || ''), qty: int(l.qty), unit_price_cents: int(l.unit_price_cents) }))
      .filter((l) => l.qty > 0 && l.unit_price_cents !== null && (l.product_id || l.label));
    if (!lines.length) throw new Error('Aucun article');
    const products = await loadProducts();
    for (const l of lines) l.label ||= products.find((p) => p.id === l.product_id)?.name || 'Article';
    const subtotal = lines.reduce((s, l) => s + l.qty * l.unit_price_cents, 0);
    const total = int(b.total_cents) ?? subtotal + (int(b.shipping_cents) || 0);
    const fees = int(b.fees_cents) ?? feeFor(await setting('fees'), channel, total);
    // saisie depuis l'appli : un identifiant par vente, pour qu'un renvoi (réseau capricieux) ne la compte pas deux fois
    const clientId = /^[\w-]{8,64}$/.test(String(b.client_id || '')) ? `app-${b.client_id}` : null;
    const id = await recordSale({
      channel,
      external_id: clientId,
      occurred_at: b.occurred_at || new Date().toISOString(),
      payment_method: b.payment_method || null,
      total_cents: total,
      shipping_cents: int(b.shipping_cents) || 0,
      fees_cents: fees,
      event: b.event || null,
      note: b.note || null,
      lines,
    });
    // prévient les autres téléphones (pas celui qui vient de saisir)
    await notify(saleMessage({ channel, total_cents: total, note: b.note, lines, external_id: clientId }), { exceptDevice: b.device });
    return { id };
  },

  async 'sale-status'(b) {
    if (!['refunded', 'cancelled', 'partially_refunded'].includes(b.status)) throw new Error('Statut inconnu');
    await setStatus(b.id, b.status, int(b.refunded_cents));
    return { ok: true };
  },

  async 'sale-update'(b) {
    const patch = {};
    if ('event' in b) patch.event = b.event || null;
    if ('note' in b) patch.note = b.note || null;
    if ('fees_cents' in b) patch.fees_cents = int(b.fees_cents) || 0;
    await q(db().from('merch_sales').update(patch).eq('id', b.id));
    return { ok: true };
  },

  // renomme le concert d'une soirée : toutes ses ventes en caisse prennent le même nom
  async 'night-rename'(b) {
    const ids = (b.ids || []).filter(Boolean);
    if (!ids.length) throw new Error('Aucune vente');
    await q(db().from('merch_sales').update({ event: String(b.event || '').trim() || null }).in('id', ids).in('channel', ['sumup', 'cash']));
    return { ok: true };
  },

  // supprime une vente et ses mouvements de stock (erreur de saisie) ; une vente importée reviendrait au prochain import
  async 'sale-delete'(b) {
    await q(db().from('merch_sales').delete().eq('id', b.id));
    return { ok: true };
  },

  // mouvement de stock hors vente : stock de départ, réassort, inventaire, cadeau, casse
  async movement(b) {
    if (!MOVES.includes(b.reason)) throw new Error('Motif inconnu');
    let qty = int(b.qty);
    if (b.absolute) qty -= (await stockMap())[b.product_id] ?? 0; // inventaire : « il en reste N », on enregistre l'écart
    else if (['gift', 'loss'].includes(b.reason)) qty = -Math.abs(qty);
    else if (b.reason === 'restock') qty = Math.abs(qty);
    if (!qty) throw new Error('Quantité nulle');
    await q(
      db().from('merch_stock_movements').insert({ product_id: b.product_id, qty, reason: b.reason, note: b.note || null, occurred_at: b.occurred_at || new Date().toISOString() }),
    );
    return { ok: true };
  },

  async 'movement-delete'(b) {
    await q(db().from('merch_stock_movements').delete().eq('id', b.id).is('sale_id', null));
    return { ok: true };
  },

  async product(b) {
    const row = {
      name: String(b.name || '').trim(),
      category: b.category || 'merch',
      price_cents: int(b.price_cents),
      cost_cents: int(b.cost_cents),
      investment_cents: int(b.investment_cents),
      royalty_cents: int(b.royalty_cents),
      royalty_after_units: Math.max(0, int(b.royalty_after_units) || 0),
      sumup_names: (b.sumup_names || []).map((s) => String(s).trim()).filter(Boolean),
      shopify_handles: (b.shopify_handles || []).map((s) => String(s).trim()).filter(Boolean),
      components: b.components || [],
      active: b.active !== false,
    };
    if (!row.name) throw new Error('Nom manquant');
    if (b.isNew) {
      const id = String(b.id || row.name)
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      await q(db().from('merch_products').insert({ ...row, id, sort: int(b.sort) ?? 100 }));
      return { id };
    }
    await q(db().from('merch_products').update(row).eq('id', b.id));
    return { id: b.id };
  },

  // article qui n'est pas du merch (boissons, billets…) : on le sort des chiffres, sans rien effacer. on=false le rétablit.
  async ignore(b) {
    const label = String(b.label || '').trim();
    if (!label) throw new Error('Article manquant');
    const cur = ((await setting('ignored')) || []).filter((x) => norm(x) !== norm(label));
    const value = b.on === false ? cur : [...cur, label];
    await q(db().from('merch_settings').upsert({ key: 'ignored', value }));
    return { ok: true };
  },

  // associe un article inconnu (nom SumUp / Shopify) à un produit, pour toutes ses ventes passées et futures
  async assign(b) {
    const n = await q(db().rpc('merch_assign_label', { lbl: b.label, pid: b.product_id }));
    return { lines: n };
  },

  async expense(b) {
    const row = { occurred_at: b.occurred_at, label: String(b.label || '').trim(), amount_cents: int(b.amount_cents), category: b.category || 'autre', note: b.note || null };
    if (!row.label || !row.amount_cents) throw new Error('Libellé et montant requis');
    await q(db().from('merch_expenses').insert(row));
    return { ok: true };
  },

  async 'expense-delete'(b) {
    await q(db().from('merch_expenses').delete().eq('id', b.id));
    return { ok: true };
  },

  // reversement au frère : son prénom et ce qui lui était dû au départ ; les ventes comptent à partir de `since` (fixé une fois)
  async royalty(b) {
    const cur = (await setting('royalty')) || {};
    const value = { ...cur, name: String(b.name || cur.name || '').trim() || 'Matei', opening_cents: int(b.opening_cents) || 0, since: cur.since || new Date().toISOString() };
    await q(db().from('merch_settings').upsert({ key: 'royalty', value }));
    return { ok: true };
  },

  // synchro (pub, série…) : ce qui en revient au frère, saisi directement, avec une description. Hors comptes du merch.
  async synchro(b) {
    const list = (await setting('synchros')) || [];
    const row = {
      id: b.id || crypto.randomUUID(),
      date: String(b.date || new Date().toISOString().slice(0, 10)).slice(0, 10),
      label: String(b.label || '').trim(),
      due_cents: int(b.due_cents),
    };
    if (!row.label || !row.due_cents) throw new Error('Description et montant requis');
    const next = [...list.filter((x) => x.id !== row.id), row].sort((a, z) => (a.date < z.date ? 1 : -1));
    await q(db().from('merch_settings').upsert({ key: 'synchros', value: next }));
    return { id: row.id };
  },

  async 'synchro-delete'(b) {
    const list = (await setting('synchros')) || [];
    await q(db().from('merch_settings').upsert({ key: 'synchros', value: list.filter((x) => x.id !== b.id) }));
    return { ok: true };
  },

  // détail de ce qu'un produit a coûté (postes + exemplaires fabriqués) : met à jour ses frais engagés (la somme)
  // et, si on sait combien ont été fabriqués, son coût de revient par exemplaire (les ventes passées gardent l'ancien)
  async costs(b) {
    const items = (b.items || [])
      .map((x) => ({ label: String(x.label || '').trim(), amount_cents: int(x.amount_cents) }))
      .filter((x) => x.label || x.amount_cents);
    if (items.some((x) => x.amount_cents == null || x.amount_cents < 0)) throw new Error('Un montant manque');
    const made = int(b.made) > 0 ? int(b.made) : null;
    const all = (await setting('costs')) || {};
    all[b.product_id] = { ...all[b.product_id], items, made }; // garde les ventes d'avant le suivi (prior)
    await q(db().from('merch_settings').upsert({ key: 'costs', value: all }));
    const total = items.reduce((a, x) => a + x.amount_cents, 0);
    const patch = {};
    if (items.length) patch.investment_cents = total;
    if (items.length && made) patch.cost_cents = Math.round(total / made);
    if ('price_cents' in b && int(b.price_cents) != null) patch.price_cents = int(b.price_cents);
    if (Object.keys(patch).length) await q(db().from('merch_products').update(patch).eq('id', b.product_id));
    return { ok: true };
  },

  async fees(b) {
    await q(db().from('merch_settings').upsert({ key: 'fees', value: b.fees }));
    return { ok: true };
  },

  async 'sync-sumup'(b) {
    if (!sumupConfigured()) throw new Error('SUMUP_API_KEY n’est pas configurée');
    const out = await syncSumup({ since: b.since });
    if (out.created) await notify(sumupMessage(out), { exceptDevice: b.device });
    return out;
  },

  async 'sync-gumroad'(b) {
    if (!gumroadConfigured()) throw new Error('GUMROAD_ACCESS_TOKEN n’est pas configurée');
    const out = await syncGumroad({ since: b.since });
    if (out.created) await notify(gumroadMessage(out), { exceptDevice: b.device });
    return out;
  },

  // tirage partagé (8 Days avec Téo et Tim) : leurs vinyles leur ont été remis ; sort leur part du stock
  async 'share-handed'(b) {
    const all = (await setting('shares')) || {};
    const cfg = all[b.product_id];
    if (!cfg) throw new Error('Pas de partage pour ce produit');
    if (cfg.handed_at) throw new Error('Déjà noté');
    const qty = int(b.qty);
    if (!(qty > 0)) throw new Error('Quantité invalide');
    await q(db().from('merch_stock_movements').insert({ product_id: b.product_id, qty: -qty, reason: 'adjust', note: `Part de ${cfg.partners.join(' et ')}` }));
    all[b.product_id] = { ...cfg, handed_at: new Date().toISOString(), handed_units: qty };
    await q(db().from('merch_settings').upsert({ key: 'shares', value: all }));
    return { ok: true };
  },

  // notifications de vente sur ce téléphone
  async 'push-key'() {
    return { publicKey: (await vapid()).publicKey };
  },
  async 'push-subscribe'(b) {
    await subscribe(b.subscription, b.device, b.name);
    return { ok: true };
  },
  async 'push-unsubscribe'(b) {
    await unsubscribe(b.device, b.endpoint);
    return { ok: true };
  },
  async 'push-test'(b) {
    const n = await notify({ title: 'Ça marche 🎉', body: 'Tu seras prévenu à chaque vente.', tag: 'test', url: '/ventes/' }, { only: b.device });
    return { sent: n };
  },

  // import de l'historique Shopify (les nouvelles commandes arrivent par le webhook)
  async 'sync-shopify'(b) {
    if (!adminConfigured()) throw new Error('Accès Admin Shopify non configuré');
    const [products, fees] = await Promise.all([loadProducts(), setting('fees')]);
    const out = { created: 0, updated: 0, unchanged: 0, pending: 0, test: 0 };
    for await (const order of ordersSince(b.since || '2024-01-01')) out[await syncOrder(order, products, fees)]++;
    return out;
  },

  async 'push-stock'() {
    if (!adminConfigured()) throw new Error('Accès Admin Shopify non configuré');
    return pushStock(await loadProducts(), await stockMap());
  },
};

export async function POST(request) {
  const action = new URL(request.url).searchParams.get('a');
  const body = await request.json().catch(() => ({}));

  if (action === 'login') {
    try {
      if (!checkPassword(body.password || '')) {
        await new Promise((r) => setTimeout(r, 800)); // freine les essais en série
        return json({ error: 'Mot de passe incorrect' }, 401);
      }
    } catch (e) {
      return json({ error: e.message }, 500);
    }
    return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie() });
  }
  if (action === 'logout') return json({ ok: true }, 200, { 'Set-Cookie': logoutCookie() });
  if (!isLoggedIn(request)) return json({ error: 'Non connecté' }, 401);

  const fn = actions[action];
  if (!fn || action === 'data') return json({ error: 'Action inconnue' }, 404);
  try {
    return json(await fn(body));
  } catch (e) {
    console.error(action, e);
    return json({ error: e.message }, 400);
  }
}

export async function GET(request) {
  if (!isLoggedIn(request)) return json({ error: 'Non connecté' }, 401);
  try {
    return json(await actions.data());
  } catch (e) {
    console.error('data', e);
    return json({ error: e.message }, 500);
  }
}
