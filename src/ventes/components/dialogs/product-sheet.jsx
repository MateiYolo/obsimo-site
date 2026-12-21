// Fiche produit, en panneau latéral : prix, coût (et marge unitaire), reversement, noms en caisse, handles Shopify, chiffres de vente.

import { useMemo, useState } from 'react'
import { Plus, Receipt, X } from 'lucide-react'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Field, MoneyInput } from '@/components/field'
import { api } from '@/lib/api'
import { useStore } from '@/lib/store'
import { useUI } from '@/lib/ui'
import { fmt, fromCents, toCents, num, dayLabel } from '@/lib/format'
import { metrics, SERIES, SERIES_COLOR, seriesOf, nightOf } from '@/calc.js'
import { ChannelDot } from '@/components/channel'
import { isDigital } from '@/lib/derived'

const CATEGORIES = ['vinyle', 'merch', 'sauce', 'textile', 'plugin', 'autre']
const EMPTY = { name: '', category: 'merch', price_cents: null, cost_cents: null, investment_cents: null, royalty_cents: null, royalty_after_units: 0, sumup_names: [], shopify_handles: [], components: [], active: true }

// Saisie de plusieurs valeurs : Entrée ou virgule ajoute une étiquette, retour arrière retire la dernière.
function TagInput({ id, value, onChange, placeholder }) {
  const [draft, setDraft] = useState('')
  const add = () => {
    const v = draft.trim().replace(/,$/, '')
    if (v && !value.includes(v)) onChange([...value, v])
    setDraft('')
  }
  return (
    <div className="flex min-h-9 flex-wrap items-center gap-1 rounded-md border border-input px-1.5 py-1 shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 dark:bg-input/30">
      {value.map((v) => (
        <Badge key={v} variant="secondary" className="gap-1 pr-1 font-normal">
          {v}
          <button type="button" onClick={() => onChange(value.filter((x) => x !== v))} className="rounded-sm opacity-60 hover:opacity-100 pointer-coarse:-m-1.5 pointer-coarse:p-1.5" aria-label={`Retirer ${v}`}>
            <X className="size-3" />
          </button>
        </Badge>
      ))}
      <input
        id={id}
        value={draft}
        onChange={(e) => (e.target.value.endsWith(',') ? (setDraft(e.target.value), queueMicrotask(add)) : setDraft(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.preventDefault(), add()
          else if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1))
        }}
        onBlur={add}
        placeholder={value.length ? '' : placeholder}
        className="h-7 min-w-24 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground pointer-coarse:h-9 pointer-coarse:text-base"
      />
    </div>
  )
}

// Contenu d'un pack : un produit et une quantité par ligne. Un pack vendu sort ses composants du stock, et son prix
// se répartit entre eux au prorata de leurs prix (reversement au frère, remboursement des frais).
function PackEditor({ value, onChange, products, self }) {
  const choices = products.filter((x) => x.id !== self && !x.components.length && (x.active || value.some((c) => c.product_id === x.id)))
  const setLine = (i, patch) => onChange(value.map((c, j) => (j === i ? { ...c, ...patch } : c)))
  return (
    <div className="rounded-lg border p-3 text-sm">
      <p className="mb-1 text-xs font-medium text-muted-foreground">Contenu du pack</p>
      <p className="mb-3 text-xs text-muted-foreground">Laisse vide si ce n’est pas un pack. Chaque pack vendu sort ces produits du stock.</p>
      <ul className="space-y-2">
        {value.map((c, i) => (
          <li key={i} className="flex items-center gap-2">
            <Select value={c.product_id} onValueChange={(v) => setLine(i, { product_id: v })}>
              <SelectTrigger className="h-8 min-w-0 flex-1 text-[13px]" aria-label="Produit du pack">
                <SelectValue placeholder="Produit" />
              </SelectTrigger>
              <SelectContent>
                {choices.map((x) => (
                  <SelectItem key={x.id} value={x.id}>
                    {x.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input type="number" min="1" inputMode="numeric" value={c.qty} onChange={(e) => setLine(i, { qty: Math.max(1, Number(e.target.value) || 1) })} className="h-8 w-16 text-[13px]" aria-label="Quantité" />
            <Button type="button" variant="ghost" size="icon" className="size-8" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Retirer du pack">
              <X className="size-3.5" />
            </Button>
          </li>
        ))}
      </ul>
      <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => onChange([...value, { product_id: '', qty: 1 }])}>
        <Plus /> Ajouter un produit
      </Button>
    </div>
  )
}

// D'où viennent les ventes d'un produit : une ligne par canal (site, concerts, Bandcamp…) avec une barre de part,
// le détail des concerts soirée par soirée, et les exemplaires partis dans des packs (en plus des totaux).
function Sources({ stats }) {
  const [openNights, setOpenNights] = useState(false)
  const label = (k) => SERIES.find((x) => x.key === k)?.label || k
  return (
    <section className="rounded-lg border p-3 text-sm">
      <p className="mb-2 text-xs font-medium text-muted-foreground">D’où viennent les ventes</p>
      <ul className="space-y-2">
        {stats.sources.map((r) => (
          <li key={r.key}>
            <div className="flex items-center gap-2">
              <ChannelDot series={r.key} />
              {r.key === 'live' && stats.nights.length > 0 ? (
                <button type="button" onClick={() => setOpenNights((o) => !o)} className="flex-1 text-left hover:underline" aria-expanded={openNights}>
                  {label(r.key)} <span className="text-xs text-muted-foreground">· {stats.nights.length} soirée{stats.nights.length > 1 ? 's' : ''} {openNights ? '▴' : '▾'}</span>
                </button>
              ) : (
                <span className="flex-1">{label(r.key)}</span>
              )}
              <span className="num text-muted-foreground">{num.format(r.qty)}</span>
              <span className="num w-20 text-right font-medium">{fmt(r.revenue, true)}</span>
            </div>
            <div className="mt-1 ml-4 h-1 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full" style={{ width: `${stats.qty ? (r.qty / stats.qty) * 100 : 0}%`, background: SERIES_COLOR[r.key] }} />
            </div>
            {r.key === 'live' && openNights && (
              <ul className="mt-2 ml-4 space-y-1 border-l pl-3 text-xs">
                {stats.nights.map((n) => (
                  <li key={n.night} className="flex items-baseline gap-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{n.event || 'Concert sans nom'}</span>
                      <span className="text-muted-foreground">{dayLabel(n.night)}</span>
                    </span>
                    <span className="num text-muted-foreground">{num.format(n.qty)}</span>
                    <span className="num w-16 text-right">{fmt(n.revenue, true)}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      {stats.packTotal > 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          + {num.format(stats.packTotal)} vendu{stats.packTotal > 1 ? 's' : ''} dans des packs ({stats.inPacks.map(([k, n]) => `${num.format(n)} ${k}`).join(', ')}), pas compté{stats.packTotal > 1 ? 's' : ''} ci-dessus.
        </p>
      )}
    </section>
  )
}

// Frais engagés, poste par poste (pressage, SDRM…), avec un bouton vers l'onglet Coûts de la fiche rapide, seul endroit
// où on les modifie : le total et le coût par exemplaire en découlent.
function CostsSummary({ p, items, made, onEdit }) {
  const total = items.length ? items.reduce((a, x) => a + (x.amount_cents || 0), 0) : p.investment_cents
  return (
    <section className="rounded-lg border p-3 text-sm">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">Frais engagés (coûts de production)</p>
        <span className="num font-semibold">{total != null ? fmt(total) : '—'}</span>
      </div>
      {items.length > 0 ? (
        <ul className="space-y-1">
          {items.map((x, i) => (
            <li key={i} className="flex justify-between gap-3 text-[13px]">
              <span className="min-w-0 truncate text-muted-foreground">{x.label || 'Sans nom'}</span>
              <span className="num">{fmt(x.amount_cents)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">{total ? 'Pas encore détaillés poste par poste.' : 'Aucun frais noté pour ce produit.'}</p>
      )}
      {made ? <p className="mt-2 text-xs text-muted-foreground">{num.format(made)} exemplaires fabriqués</p> : null}
      <Button type="button" variant="outline" size="sm" className="mt-3 w-full" onClick={onEdit}>
        <Receipt /> {items.length ? 'Modifier les coûts' : total ? 'Détailler les coûts' : 'Ajouter des coûts'}
      </Button>
    </section>
  )
}

export function ProductSheet({ id, onClose }) {
  const { data: d, run } = useStore()
  const { open } = useUI()
  const p = d.products.find((x) => x.id === id) || EMPTY
  const isNew = !id
  const [form, setForm] = useState({ ...p, price: fromCents(p.price_cents), cost: fromCents(p.cost_cents), investment: fromCents(p.investment_cents), royalty: fromCents(p.royalty_cents), after: String(p.royalty_after_units ?? 0) })
  const [busy, setBusy] = useState(false)
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v?.target ? v.target.value : v }))
  const price = toCents(form.price)
  const cost = toCents(form.cost)
  const unitMargin = price != null && cost != null ? price - cost : null

  const stats = useMemo(() => {
    if (isNew) return null
    let qty = 0
    let revenue = 0
    // d'où viennent les ventes : par série (site, concerts, Bandcamp…), et pour les concerts, par soirée
    const bySeries = new Map()
    const nights = new Map()
    // packs vendus qui contiennent ce produit (comptés à part, pour ne pas changer les totaux)
    const packIds = new Map(d.products.filter((x) => x.components.some((c) => c.product_id === id)).map((x) => [x.id, x.components.find((c) => c.product_id === id).qty]))
    const inPacks = new Map()
    for (const s of d.sales) {
      if (!metrics(s).items) continue
      const key = seriesOf(s.channel)
      for (const l of s.lines) {
        if (l.product_id === id) {
          qty += l.qty
          revenue += l.qty * l.unit_price_cents
          const r = bySeries.get(key) || { key, qty: 0, revenue: 0 }
          r.qty += l.qty
          r.revenue += l.qty * l.unit_price_cents
          bySeries.set(key, r)
          if (key === 'live') {
            const night = nightOf(s.occurred_at)
            const n = nights.get(night) || { night, event: '', qty: 0, revenue: 0 }
            n.event ||= s.event || ''
            n.qty += l.qty
            n.revenue += l.qty * l.unit_price_cents
            nights.set(night, n)
          }
        } else if (packIds.has(l.product_id)) {
          inPacks.set(key, (inPacks.get(key) || 0) + l.qty * packIds.get(l.product_id))
        }
      }
    }
    const sources = SERIES.map((x) => bySeries.get(x.key)).filter(Boolean)
    return {
      qty,
      revenue,
      sources,
      nights: [...nights.values()].sort((a, b) => (a.night < b.night ? 1 : -1)),
      inPacks: SERIES.filter((x) => inPacks.get(x.key)).map((x) => [{ shopify: 'sur le site', live: 'en concert', bandcamp: 'sur Bandcamp', wholesale: 'chez des disquaires' }[x.key] || 'ailleurs', inPacks.get(x.key)]),
      packTotal: [...inPacks.values()].reduce((a, b) => a + b, 0),
    }
  }, [d, id, isNew])

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    try {
      await run(
        () =>
          api('product', {
            id,
            isNew,
            name: form.name,
            category: form.category,
            price_cents: price,
            cost_cents: cost,
            investment_cents: toCents(form.investment),
            royalty_cents: toCents(form.royalty),
            royalty_after_units: Number(form.after) || 0,
            sumup_names: form.sumup_names,
            shopify_handles: form.shopify_handles,
            // a line left without a product is dropped; a share_cents already set on a line is kept
            components: form.components.filter((c) => c.product_id).map((c) => ({ ...c, qty: Math.max(1, Number(c.qty) || 1) })),
            active: form.active,
          }),
        isNew ? 'Produit créé' : 'Produit enregistré',
      )
      onClose()
    } catch {
      setBusy(false)
    }
  }

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-md" onOpenAutoFocus={(e) => !isNew && matchMedia('(pointer: coarse)').matches && e.preventDefault()}>
        <form onSubmit={save} className="flex h-full flex-col" onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === 'Enter' && e.currentTarget.requestSubmit()}>
          <SheetHeader className="border-b p-5">
            <div className="flex items-center gap-2">
              {!isNew && <Badge variant="outline" className="font-normal capitalize text-muted-foreground">{p.components.length ? 'pack' : p.category}</Badge>}
              {!isNew && !p.active && <Badge variant="outline" className="font-normal text-muted-foreground">archivé</Badge>}
            </div>
            <SheetTitle className="text-base">{isNew ? 'Nouveau produit' : p.name}</SheetTitle>
            <SheetDescription className="sr-only">Fiche produit</SheetDescription>
            {stats && (
              <dl className="mt-2 grid grid-cols-3 gap-px overflow-hidden rounded-lg border bg-border text-sm">
                {[
                  ['Vendus (total)', num.format(stats.qty)],
                  ['CA (total)', fmt(stats.revenue, true)],
                  [p.components.length || isDigital(p) ? 'Stock' : 'En stock', p.components.length || isDigital(p) ? '—' : num.format(p.stock)],
                ].map(([k, v]) => (
                  <div key={k} className="bg-background px-3 py-2">
                    <dt className="text-xs text-muted-foreground">{k}</dt>
                    <dd className="num font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </SheetHeader>

          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            {stats && (stats.sources.length > 0 || stats.packTotal > 0) && <Sources stats={stats} />}
            <Field label="Nom">{(fid) => <Input id={fid} value={form.name} onChange={set('name')} required autoFocus={isNew} />}</Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Prix de vente">{(fid) => <MoneyInput id={fid} value={form.price} onChange={set('price')} />}</Field>
              <Field label="Coût de revient">
                {(fid) => <MoneyInput id={fid} value={form.cost} onChange={set('cost')} placeholder={p.components.length ? 'composants' : 'inconnu'} aria-invalid={!p.components.length && cost == null ? true : undefined} />}
              </Field>
            </div>
            <p className="-mt-3 text-xs text-muted-foreground">
              {unitMargin != null ? (
                <>
                  Marge unitaire <span className="num font-medium text-foreground">{fmt(unitMargin)}</span> · {price ? Math.round((unitMargin / price) * 100) : 0} % du prix, avant commission
                </>
              ) : p.components.length ? (
                'Pack : son coût est la somme de ses composants.'
              ) : (
                'Sans coût de revient, la marge de ce produit est surestimée.'
              )}
            </p>
            {!p.components.length && isNew && (
              <Field label="Frais engagés" hint="Ce que la production a coûté en tout (tirage, SDRM…). Tu pourras le détailler poste par poste une fois le produit créé.">
                {(fid) => <MoneyInput id={fid} value={form.investment} onChange={set('investment')} placeholder="aucun" />}
              </Field>
            )}
            {!p.components.length && !isNew && <CostsSummary p={p} items={d.costs?.[id]?.items || []} made={d.costs?.[id]?.made} onEdit={() => open('product-panel', { id, tab: 'costs' })} />}
            {!p.components.length && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Reversement / ex.">{(fid) => <MoneyInput id={fid} value={form.royalty} onChange={set('royalty')} placeholder="aucun" />}</Field>
                <Field label="À partir du">
                  {(fid) => (
                    <div className="relative">
                      <Input id={fid} type="number" min="0" step="1" inputMode="numeric" value={form.after} onChange={set('after')} className="num pr-14" disabled={!form.royalty} />
                      <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-sm text-muted-foreground">vendus</span>
                    </div>
                  )}
                </Field>
              </div>
            )}
            {!p.components.length && toCents(form.royalty) != null && (
              <p className="-mt-3 text-xs text-muted-foreground">
                {fmt(toCents(form.royalty))} au frère par exemplaire vendu au-delà des {num.format(Number(form.after) || 0)} premiers (seuil de rentabilité), hors disquaires et dons. Un pack compte pour ses composants.
              </p>
            )}
            <Field label="Catégorie">
              <Select value={form.category} onValueChange={set('category')}>
                <SelectTrigger className="w-full capitalize">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c} className="capitalize">
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Noms en caisse SumUp" hint="Exactement comme dans la caisse. Entrée pour ajouter.">
              {(fid) => <TagInput id={fid} value={form.sumup_names} onChange={set('sumup_names')} placeholder="ex. Vinyle, T-shirt M" />}
            </Field>
            <Field label="Handles Shopify" hint="La fin de l’URL du produit sur le site.">
              {(fid) => <TagInput id={fid} value={form.shopify_handles} onChange={set('shopify_handles')} placeholder="ex. vinyle-8-days-in-sweden" />}
            </Field>
            <PackEditor value={form.components} onChange={set('components')} products={d.products} self={id} />
            <Label className="flex items-start gap-3 rounded-lg border p-3 font-normal">
              <Checkbox checked={form.active} onCheckedChange={(v) => set('active')(!!v)} className="mt-0.5" />
              <span>
                <span className="block text-sm font-medium">Produit actif</span>
                <span className="text-xs text-muted-foreground">Proposé dans la saisie des ventes et le stock.</span>
              </span>
            </Label>
          </div>

          <SheetFooter className="flex-row justify-end border-t bg-muted/30 px-5 py-3 max-sm:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <Button type="button" variant="ghost" onClick={onClose}>
              Annuler
            </Button>
            <Button type="submit" disabled={busy || !form.name.trim()}>
              {isNew ? 'Créer le produit' : 'Enregistrer'}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}
