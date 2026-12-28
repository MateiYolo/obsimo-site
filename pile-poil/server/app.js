// L'API de Pile Poil : Request → Response, sans rien de propre à Deno pour tourner aussi en local (vite.config.js) et
// dans les tests. Règle d'or : un pari ne sort d'ici que vers son auteur, ou vers tous une fois le résultat déclaré.
import { DUREES, classer, dernierJourCorrection, jourParis, noter, saisons, trimestre } from './regles.js';

const COOKIE = 'pilepoil';
const MONSTRE = { type: 7, couleur: 6, motif: 4, yeux: 5, bouche: 5, pose: 5, acc: 5 }; // nombre de choix par réglage
const JOURS_SESSION = 180;

class Refus extends Error { constructor(status, message) { super(message); this.status = status; } }
const refuser = (message, status = 400) => { throw new Refus(status, message); };

const hex = (octets) => [...new Uint8Array(octets)].map((o) => o.toString(16).padStart(2, '0')).join('');
const empreinte = async (texte) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texte)));
const auHasard = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const monstreAuHasard = () => Object.fromEntries(Object.entries(MONSTRE).map(([k, n]) => [k, auHasard(n)]));

/* ---------- Lecture des champs ---------- */

const texte = (v, nom, max = 80, requis = true) => {
  const t = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
  if (requis && !t) refuser(`Il manque ${nom}.`);
  if (t.length > max) refuser(`C’est trop long pour ${nom} (${max} caractères maximum).`);
  return t;
};
const entier = (v, nom, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : refuser(`Vérifie ${nom}.`));
const jour = (v, nom) => (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v) ? v : refuser(`Vérifie ${nom}.`));
const mail = (v) => {
  const m = texte(v, 'l’adresse mail', 200).toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m) ? m : refuser('Cette adresse mail a l’air fausse.');
};

function ficheConcert(b) {
  const cloture = new Date(typeof b.cloture === 'string' ? b.cloture : NaN);
  if (isNaN(cloture)) refuser('Vérifie l’heure de mise en vente.');
  const c = {
    artiste: texte(b.artiste, 'l’artiste'),
    salle: texte(b.salle, 'la salle'),
    ville: texte(b.ville, 'la ville', 80, false),
    date: b.date ? jour(b.date, 'la date du concert') : null,
    jauge: entier(b.jauge, 'la jauge', 1, 200000),
    gros: b.gros === true,
    prevente: b.prevente == null ? null : entier(b.prevente, 'la prévente', 0, 200000),
    cloture,
    releve: jour(b.releve, 'la date du relevé'),
  };
  if (c.releve <= jourParis(cloture)) refuser('Le relevé doit tomber après le jour de la mise en vente.');
  return c;
}

export function creerApp({ sql, envoyer = null, securise = true }) {
  /* ---------- Session ---------- */

  const cookie = (valeur, age) => `${COOKIE}=${valeur}; Path=/pile-poil; HttpOnly; SameSite=Lax; Max-Age=${age}${securise ? '; Secure' : ''}`;
  const jeton = (req) => (req.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);

  async function quiEstLa(req) {
    const j = jeton(req);
    if (!j) return null;
    const cle = await empreinte(j);
    const [moi] = await sql`
      select j.id, j.pseudo, j.monstre, j.admin, s.vu < now() - interval '1 day' as vieux
      from pilepoil.sessions s join pilepoil.joueurs j on j.id = s.joueur
      where s.empreinte = ${cle} and s.vu > now() - make_interval(days => ${JOURS_SESSION}) and j.depart is null`;
    if (moi?.vieux) await sql`update pilepoil.sessions set vu = now() where empreinte = ${cle}`;
    return moi;
  }

  async function nouveauCode(joueur, minutes) {
    const code = String(auHasard(1e6)).padStart(6, '0');
    await sql`insert into pilepoil.codes (joueur, empreinte, expire)
      values (${joueur}, ${await empreinte(joueur + code)}, now() + make_interval(mins => ${minutes}))`;
    return code;
  }

  // Même réponse que l'adresse soit sur la liste ou non.
  async function demanderCode({ corps }) {
    const email = mail(corps.email);
    if (!envoyer) return { mail: false };
    const [j] = await sql`
      select j.id, count(c.id) filter (where c.cree > now() - interval '1 hour')::int as heure, coalesce(max(c.cree) > now() - interval '20 seconds', false) as recent
      from pilepoil.joueurs j left join pilepoil.codes c on c.joueur = j.id
      where j.email = ${email} and j.depart is null group by j.id`;
    if (j && !j.recent && j.heure < 6) {
      const code = await nouveauCode(j.id, 10);
      await envoyer({ a: email, sujet: `${code} : ton code Pile Poil`, texte: `Ton code pour entrer dans Pile Poil : ${code}\n\nIl marche pendant 10 minutes. Si tu n’as rien demandé, ignore ce mail.` });
    }
    return { mail: true };
  }

  async function entrer({ corps }) {
    const email = mail(corps.email);
    const code = String(corps.code ?? '').replace(/\D/g, '');
    const [c] = await sql`
      update pilepoil.codes set essais = essais + 1
      where essais < 5 and expire > now() and id = (
        select max(c.id) from pilepoil.codes c join pilepoil.joueurs j on j.id = c.joueur where j.email = ${email} and j.depart is null)
      returning joueur, empreinte`;
    if (!c || c.empreinte !== (await empreinte(c.joueur + code))) refuser('Ce code ne marche pas. Vérifie-le, ou demandes-en un nouveau.');
    const j = hex(crypto.getRandomValues(new Uint8Array(32)));
    await sql`delete from pilepoil.codes where joueur = ${c.joueur}`;
    await sql`insert into pilepoil.sessions (empreinte, joueur) values (${await empreinte(j)}, ${c.joueur})`;
    return { corps: { ok: true }, cookie: cookie(j, 400 * 86400) };
  }

  async function sortir({ req }) {
    const j = jeton(req);
    if (j) await sql`delete from pilepoil.sessions where empreinte = ${await empreinte(j)}`;
    return { corps: { ok: true }, cookie: cookie('', 0) };
  }

  /* ---------- Concerts ---------- */

  const COLONNES = sql`c.id, c.artiste, c.salle, c.ville, c.date::text, c.jauge, c.gros, c.prevente, c.cloture, c.releve::text,
    c.vendus, c.complet, c.duree, c.corrige, c.annule is not null as annule, c.revele is not null as revele, c.cloture > clock_timestamp() as ouvert`;

  const etat = (c) => (c.annule ? 'annule' : c.revele ? 'revele' : c.ouvert ? 'ouvert' : 'ferme');
  const fiche = (c) => ({
    id: c.id, artiste: c.artiste, salle: c.salle, ville: c.ville, date: c.date, jauge: c.jauge, gros: c.gros,
    prevente: c.prevente, palette: (c.id - 1) % 4, cloture: c.cloture, releve: c.releve,
  });
  const lire = async (id) => (await sql`select ${COLONNES} from pilepoil.concerts c where c.id = ${Number(id)}`)[0] ?? refuser('Ce concert n’existe pas.', 404);
  const equipe = () => sql`select id, pseudo, monstre, arrivee, depart from pilepoil.joueurs order by pseudo`;
  const carte = (j) => ({ id: j.id, pseudo: j.pseudo || 'Sans nom', monstre: j.monstre });

  async function accueil({ moi }) {
    const [concerts, paris, vus, joueurs] = await Promise.all([
      sql`select ${COLONNES} from pilepoil.concerts c order by c.cloture`,
      sql`select * from pilepoil.paris_valides order by cree`,
      sql`select concert from pilepoil.vus where joueur = ${moi.id}`,
      equipe(),
    ]);
    const vu = new Set(vus.map((v) => v.concert));
    const qui = new Map(joueurs.map((j) => [j.id, carte(j)]));
    return {
      moi: { ...carte(moi), pseudo: moi.pseudo, admin: moi.admin },
      equipe: joueurs.filter((j) => !j.depart).length,
      concerts: concerts.map((c) => {
        const les = paris.filter((p) => p.concert === c.id);
        const mien = les.find((p) => p.joueur === moi.id);
        const vuParMoi = c.revele && vu.has(c.id);
        return {
          ...fiche(c), etat: etat(c), vu: vuParMoi, corrige: vuParMoi && !!c.corrige,
          resultat: vuParMoi ? { vendus: c.vendus, complet: c.complet, duree: c.duree } : null,
          parieurs: les.map((p) => qui.get(p.joueur)),
          monPari: mien ? { montant: mien.montant, complet: mien.complet, duree: mien.duree } : null,
          jaugeChangee: !!mien && etat(c) === 'ouvert' && mien.jauge !== c.jauge,
        };
      }),
    };
  }

  async function parier({ moi, id, corps }) {
    const c = await lire(id);
    const complet = c.gros && corps.complet === true;
    const montant = complet ? c.jauge : entier(corps.montant, 'ton pari', 0, c.jauge);
    const duree = complet ? (DUREES.includes(corps.duree) ? corps.duree : refuser('Complet, oui, mais en combien de temps ?')) : null;
    // la clôture est vérifiée dans la même requête que l'écriture
    const [fait] = await sql`
      insert into pilepoil.paris (concert, joueur, montant, complet, duree, jauge)
      select c.id, ${moi.id}, ${montant}, ${complet}, ${duree}, c.jauge from pilepoil.concerts c
      where c.id = ${c.id} and c.annule is null and c.revele is null and clock_timestamp() < c.cloture
      returning id`;
    if (!fait) refuser(c.annule ? 'Ce pari est annulé.' : 'Trop tard, les paris sont fermés.', 409);
    return { ok: true };
  }

  /* ---------- Résultats et classement ---------- */

  // Concerts révélés, notés, avec la saison de chacun.
  async function reveles() {
    const [concerts, paris] = await Promise.all([
      sql`select ${COLONNES} from pilepoil.concerts c where c.revele is not null and c.annule is null order by c.releve, c.id`,
      sql`select p.* from pilepoil.paris_valides p join pilepoil.concerts c on c.id = p.concert where c.revele is not null and c.annule is null`,
    ]);
    const saison = saisons(concerts.map((c) => c.releve), jourParis());
    return concerts.map((c) => ({ ...c, saison: saison(trimestre(c.releve)), notes: noter(paris.filter((p) => p.concert === c.id), c) }));
  }

  async function revelation({ moi, id }) {
    const [tous, joueurs, vus] = await Promise.all([reveles(), equipe(), sql`select concert from pilepoil.vus where joueur = ${moi.id}`]);
    const c = tous.find((x) => x.id === Number(id)) ?? refuser('Le résultat n’est pas encore tombé.', 404);
    const vu = new Set(vus.map((v) => v.concert));
    // avant / après : seulement avec ce que ce joueur a déjà vu, pour ne pas dévoiler un autre concert
    const base = tous.filter((x) => x.saison === c.saison && x.id !== c.id && vu.has(x.id));
    const rangs = Object.fromEntries(classer(joueurs, base).map((l) => [l.joueur, l.rang]));
    const apres = Object.fromEntries(classer(joueurs, [...base, c]).map((l) => [l.joueur, l]));
    return {
      concert: fiche(c), vendus: c.vendus, complet: c.complet, duree: c.duree, corrige: !!c.corrige, moiId: moi.id, rumeurs: [],
      joueurs: c.notes.map((n) => ({
        ...carte(joueurs.find((j) => j.id === n.joueur)), pari: n.montant, complet: n.complet, duree: n.duree,
        points: n.points, bonus: n.bonus, gagnant: n.gagnant, plantade: n.plantade,
        rangAvant: rangs[n.joueur] ?? null, rangApres: apres[n.joueur]?.rang ?? null, moyenne: apres[n.joueur]?.moyenne ?? null,
      })),
    };
  }

  async function marquerVu({ moi, id }) {
    await sql`insert into pilepoil.vus (concert, joueur) select id, ${moi.id} from pilepoil.concerts where id = ${Number(id)} and revele is not null on conflict do nothing`;
    return { ok: true };
  }

  async function classement({ moi, url }) {
    const [tous, joueurs, vus] = await Promise.all([reveles(), equipe(), sql`select concert from pilepoil.vus where joueur = ${moi.id}`]);
    const vu = new Set(vus.map((v) => v.concert));
    const courante = trimestre(jourParis());
    const liste = [...new Set([courante, ...tous.map((c) => c.saison)])].sort().reverse();
    const saison = liste.includes(url.searchParams.get('saison')) ? url.searchParams.get('saison') : courante;
    const concerts = tous.filter((c) => c.saison === saison);
    const vusIci = concerts.filter((c) => vu.has(c.id));
    return {
      saison, saisons: liste, concerts: vusIci.length, aVoir: concerts.length - vusIci.length,
      lignes: classer(joueurs, vusIci).map((l) => ({ ...l, joueur: carte(joueurs.find((j) => j.id === l.joueur)) })),
    };
  }

  /* ---------- Jeanne ---------- */

  async function creer({ corps }) {
    const c = ficheConcert(corps);
    if (c.cloture <= new Date()) refuser('La mise en vente est déjà passée : personne n’aurait le temps de parier.');
    const [{ id }] = await sql`insert into pilepoil.concerts ${sql(c)} returning id`;
    return { id };
  }

  async function modifier({ id, corps }) {
    const c = ficheConcert(corps);
    await sql.begin(async (sql) => {
      const [avant] = await sql`select jauge, cloture > now() as ouvert, revele, annule from pilepoil.concerts where id = ${Number(id)} for update`;
      if (!avant) refuser('Ce concert n’existe pas.', 404);
      if (avant.annule) refuser('Ce pari est annulé.', 409);
      if (avant.revele) refuser('Le résultat est déjà tombé, la fiche ne bouge plus.', 409);
      await sql`update pilepoil.concerts set ${sql(c)} where id = ${Number(id)}`;
      // on ne peut pas vendre plus que la jauge : les paris encore ouverts redescendent avec elle
      if (avant.ouvert && c.jauge < avant.jauge) await sql`update pilepoil.paris set montant = ${c.jauge} where concert = ${Number(id)} and montant > ${c.jauge}`;
    });
    return { ok: true };
  }

  async function annuler({ id }) {
    const [fait] = await sql`update pilepoil.concerts set annule = now() where id = ${Number(id)} and annule is null and revele is null returning id`;
    if (!fait) refuser('Le résultat est déjà tombé : les points restent.', 409);
    return { ok: true };
  }

  async function declarer({ id, corps }) {
    const c = await lire(id);
    if (c.annule) refuser('Ce pari est annulé.', 409);
    if (c.ouvert) refuser('Les paris sont encore ouverts.', 409);
    const complet = corps.complet === true;
    if (!complet && jourParis() < c.releve) refuser('Le relevé n’est pas encore arrivé.', 409);
    const duree = complet && c.gros ? (DUREES.includes(corps.duree) ? corps.duree : refuser('Complet en combien de temps ?')) : null;
    const vendus = complet ? c.jauge : entier(corps.vendus, 'le nombre de billets vendus', 0, 200000);
    if (c.revele) {
      const saison = (await reveles()).find((x) => x.id === c.id).saison;
      if (jourParis() > dernierJourCorrection(saison)) refuser('Ce trimestre est figé, le chiffre ne peut plus changer.', 409);
    }
    await sql`update pilepoil.concerts set vendus = ${vendus}, complet = ${complet}, duree = ${duree},
      corrige = case when revele is null then null else now() end, revele = coalesce(revele, now()) where id = ${c.id}`;
    return { ok: true };
  }

  const listeEquipe = async () => ({
    mail: !!envoyer,
    joueurs: await sql`select j.id, j.email, j.pseudo, j.admin, j.depart is not null as parti,
      exists (select from pilepoil.sessions s where s.joueur = j.id) as connecte from pilepoil.joueurs j order by j.depart nulls first, j.email`,
  });

  // Une ligne ou plusieurs, comme on colle une liste d'adresses. Quelqu'un qui revient retrouve son compte.
  async function ajouter({ corps }) {
    const mails = [...new Set(texte(corps.emails, 'l’adresse mail', 5000).split(/[\s,;]+/).filter(Boolean).map(mail))];
    for (const email of mails) {
      await sql`insert into pilepoil.joueurs ${sql({ email, monstre: sql.json(monstreAuHasard()) })}
        on conflict (email) do update set depart = null, arrivee = now() where joueurs.depart is not null`;
    }
    return { ajoutes: mails.length };
  }

  async function retirer({ moi, id }) {
    if (id === moi.id) refuser('Tu ne peux pas te retirer toi-même.');
    await sql.begin(async (sql) => {
      await sql`update pilepoil.joueurs set depart = now() where id = ${id} and depart is null`;
      await sql`delete from pilepoil.sessions where joueur = ${id}`;
      await sql`delete from pilepoil.codes where joueur = ${id}`;
    });
    return { ok: true };
  }

  async function changerAdmin({ moi, id, corps }) {
    if (id === moi.id) refuser('Tu ne peux pas changer tes propres droits.');
    await sql`update pilepoil.joueurs set admin = ${corps.admin === true} where id = ${id}`;
    return { ok: true };
  }

  // Secours tant que l'envoi de mails n'est pas branché. Ensuite c'est fermé : un code donné à la main permettrait
  // d'entrer à la place de quelqu'un, donc de voir son pari.
  async function codeALaMain({ id }) {
    if (envoyer) refuser('Les codes partent par mail.', 409);
    const [j] = await sql`select id from pilepoil.joueurs where id = ${id} and depart is null`;
    return { code: await nouveauCode((j ?? refuser('Cette personne n’est plus sur la liste.', 404)).id, 24 * 60) };
  }

  async function profil({ moi, corps }) {
    const pseudo = texte(corps.pseudo, 'ton pseudo', 20);
    const [pris] = await sql`select 1 from pilepoil.joueurs where lower(pseudo) = lower(${pseudo}) and id <> ${moi.id}`;
    if (pris) refuser('Ce pseudo est déjà pris.');
    const m = corps.monstre;
    const monstre = m ? Object.fromEntries(Object.entries(MONSTRE).map(([k, n]) => [k, entier(m[k], 'ton monstre', 0, n - 1)])) : moi.monstre;
    await sql`update pilepoil.joueurs set pseudo = ${pseudo}, monstre = ${sql.json(monstre)} where id = ${moi.id}`;
    return { ok: true };
  }

  /* ---------- Routes : [méthode, chemin, action, accès] ---------- */

  const ROUTES = [
    ['POST', 'connexion', demanderCode, 'public'],
    ['POST', 'code', entrer, 'public'],
    ['POST', 'sortie', sortir, 'public'],
    ['GET', 'accueil', accueil],
    ['GET', 'classement', classement],
    ['POST', 'profil', profil],
    ['POST', 'concerts/:n/pari', parier],
    ['GET', 'concerts/:n/revelation', revelation],
    ['POST', 'concerts/:n/vu', marquerVu],
    ['POST', 'concerts', creer, 'admin'],
    ['POST', 'concerts/:n', modifier, 'admin'],
    ['POST', 'concerts/:n/annuler', annuler, 'admin'],
    ['POST', 'concerts/:n/resultat', declarer, 'admin'],
    ['GET', 'equipe', listeEquipe, 'admin'],
    ['POST', 'equipe', ajouter, 'admin'],
    ['POST', 'equipe/:u/retirer', retirer, 'admin'],
    ['POST', 'equipe/:u/admin', changerAdmin, 'admin'],
    ['POST', 'equipe/:u/code', codeALaMain, 'admin'],
  ].map(([methode, chemin, action, acces]) => ({
    methode, action, acces,
    motif: new RegExp(`^${chemin.replace(':n', '(\\d{1,9})').replace(':u', '([0-9a-f-]{36})')}$`),
  }));

  return async (req) => {
    const repondre = (status, corps, c) => new Response(JSON.stringify(corps), {
      status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...(c && { 'Set-Cookie': c }) },
    });
    try {
      const url = new URL(req.url);
      const chemin = url.pathname.replace(/^.*?\/pile-poil(\/api)?\//, '').replace(/\/$/, '');
      const route = ROUTES.find((r) => r.methode === req.method && r.motif.test(chemin)) ?? refuser('Cette page n’existe pas.', 404);
      const moi = route.acces === 'public' ? null : (await quiEstLa(req)) ?? refuser('Reconnecte-toi.', 401);
      if (route.acces === 'admin' && !moi.admin) refuser('C’est réservé à la billetterie.', 403);
      let corps = {};
      if (req.method === 'POST') {
        if (!req.headers.get('content-type')?.includes('application/json')) refuser('Requête illisible.', 415);
        corps = await req.json().catch(() => null);
        if (!corps || typeof corps !== 'object') refuser('Requête illisible.');
      }
      const r = await route.action({ req, url, moi, corps, id: chemin.match(route.motif)[1] });
      return r.cookie ? repondre(200, r.corps, r.cookie) : repondre(200, r);
    } catch (e) {
      if (e instanceof Refus) return repondre(e.status, { erreur: e.message });
      console.error(e);
      return repondre(500, { erreur: 'Ça a coincé de notre côté. Réessaie dans un instant.' });
    }
  };
}
