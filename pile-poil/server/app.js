// L'API de Pile Poil : Request → Response, sans rien de propre à Deno pour tourner aussi en local (vite.config.js) et
// dans les tests. Règle d'or : un pari ne sort d'ici que vers son auteur, ou vers tous une fois le résultat déclaré.
import { PLACES, accessoire, estGardee } from './accessoires.js';
import { DUREES, dernierJourCorrection, jourParis } from './regles.js';
import { garderobeDe, monstreDe, reveles, vueAccueil, vueClassement, vueRevelation } from './vues.js';

const COOKIE = 'pilepoil';
const MONSTRE = { type: 16, couleur: 6, motif: 6, yeux: 5, bouche: 5, pose: 5 }; // nombre de choix par réglage
const JOURS_SESSION = 180;
const INSCRIPTIONS_PAR_HEURE = 60;

class Refus extends Error { constructor(status, message) { super(message); this.status = status; } }
const refuser = (message, status = 400) => { throw new Refus(status, message); };

const hex = (octets) => [...new Uint8Array(octets)].map((o) => o.toString(16).padStart(2, '0')).join('');
const empreinte = async (texte) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texte)));
const auHasard = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const monstreAuHasard = () => Object.fromEntries(Object.entries(MONSTRE).map(([k, n]) => [k, auHasard(n)])); // les accessoires se gagnent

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
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m) ? m : refuser('Cette adresse mail n’est pas valide.');
};

// « Bob Martin <bob@x.fr> », des virgules, des retours à la ligne : on prend les adresses, et on nomme celle qui cloche.
const adresses = (liste) => liste.replace(/"[^"]*"\s*</g, '<').split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean).flatMap((x) => {
  const crochets = x.match(/<([^>]*)>/)?.[1].trim();
  const mots = x.split(/\s+/), arobases = mots.filter((m) => m.includes('@'));
  return (crochets ? [crochets] : arobases.length ? arobases : [x]).map((m) => {
    try { return mail(m); } catch { return refuser(`« ${m.slice(0, 60)} » n’est pas une adresse mail. Personne n’a été ajouté.`); }
  });
});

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
    releve: jour(b.releve, 'le jour du résultat'),
  };
  if (c.releve <= jourParis(cloture)) refuser('Le jour du résultat doit être après la mise en vente.');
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
      select j.id, j.pseudo, j.monstre, j.admin, j.arrivee, s.vu < now() - interval '1 day' as vieux
      from pilepoil.sessions s join pilepoil.joueurs j on j.id = s.joueur
      where s.empreinte = ${cle} and s.vu > now() - make_interval(days => ${JOURS_SESSION}) and j.depart is null`;
    if (moi?.vieux) await sql`update pilepoil.sessions set vu = now() where empreinte = ${cle}`;
    return moi;
  }

  // `qui` : { joueur } ou, pour quelqu'un qui s'inscrit avec le lien, { email }
  async function nouveauCode(qui, minutes) {
    const code = String(auHasard(1e6)).padStart(6, '0');
    await sql`insert into pilepoil.codes (joueur, email, empreinte, expire)
      values (${qui.joueur ?? null}, ${qui.email ?? null}, ${await empreinte((qui.joueur ?? qui.email) + code)}, now() + make_interval(mins => ${minutes}))`;
    return code;
  }

  const secretInvitation = async () => (await sql`select secret from pilepoil.invitation`)[0].secret;

  // Même réponse que l'adresse soit sur la liste ou non. `invitation` dit seulement si le lien est encore bon : avec un
  // vieux lien, un joueur déjà inscrit doit pouvoir se connecter.
  async function demanderCode({ corps }) {
    const email = mail(corps.email);
    if (!envoyer) return { mail: false };
    const invitation = typeof corps.invitation === 'string' ? corps.invitation === (await secretInvitation()) : undefined;
    const [j] = await sql`select id, depart is not null as parti from pilepoil.joueurs where email = ${email}`;
    if (j?.parti && invitation) refuser('Cette adresse a été retirée de l’équipe. Demande à la personne qui gère la billetterie de te remettre.', 403);
    if (j ? !j.parti : invitation) {
      if (!j) {
        await sql`delete from pilepoil.codes where joueur is null and cree < now() - interval '1 day'`;
        // un lien qui a fuité ne doit pas servir à arroser des inconnus de mails
        const [{ n }] = await sql`select count(*)::int as n from pilepoil.codes where joueur is null and cree > now() - interval '1 hour'`;
        if (n >= INSCRIPTIONS_PAR_HEURE) refuser('Trop d’inscriptions d’un coup. Réessaie dans une heure.', 429);
      }
      const qui = j ? { joueur: j.id } : { email };
      const [c] = await sql`
        select count(*) filter (where cree > now() - interval '1 hour')::int as heure, coalesce(max(cree) > now() - interval '20 seconds', false) as recent
        from pilepoil.codes where ${j ? sql`joueur = ${j.id}` : sql`email = ${email}`}`;
      if (!c.recent && c.heure < 6) {
        const code = await nouveauCode(qui, 10);
        await envoyer({ a: email, sujet: `${code} : ton code Pile Poil`, texte: `Ton code de connexion à Pile Poil : ${code}\n\nIl marche pendant 10 minutes. Si tu n’as rien demandé, ignore ce mail.` });
      }
    }
    return { mail: true, invitation };
  }

  async function entrer({ corps }) {
    const email = mail(corps.email);
    const code = String(corps.code ?? '').replace(/\D/g, '');
    const [c] = await sql`
      update pilepoil.codes set essais = essais + 1
      where essais < 5 and expire > now() and id = (
        select max(c.id) from pilepoil.codes c left join pilepoil.joueurs j on j.id = c.joueur
        where c.email = ${email} or (j.email = ${email} and j.depart is null))
      returning id, joueur, empreinte`;
    if (!c || c.empreinte !== (await empreinte((c.joueur ?? email) + code))) refuser('Ce code ne marche pas. Vérifie-le, ou demandes-en un nouveau.');
    const j = hex(crypto.getRandomValues(new Uint8Array(32)));
    const cle = await empreinte(j);
    await sql.begin(async (sql) => {
      // un code ne sert qu'une fois, et plus du tout si le lien d'invitation vient de changer
      const [reste] = await sql`delete from pilepoil.codes where id = ${c.id} returning id`;
      if (!reste) refuser('Ce code ne marche plus. Demandes-en un nouveau.');
      if (!c.joueur) await sql`insert into pilepoil.joueurs ${sql({ email, monstre: sql.json(monstreAuHasard()) })} on conflict (email) do nothing`;
      const [joueur] = await sql`select id from pilepoil.joueurs where email = ${email} and depart is null`;
      if (!joueur) refuser('Cette adresse a été retirée de l’équipe.', 403);
      await sql`delete from pilepoil.codes where joueur = ${joueur.id} or email = ${email}`;
      await sql`insert into pilepoil.sessions (empreinte, joueur) values (${cle}, ${joueur.id})`;
    });
    return { corps: { ok: true }, cookie: cookie(j, 400 * 86400) };
  }

  async function sortir({ req }) {
    const j = jeton(req);
    if (j) await sql`delete from pilepoil.sessions where empreinte = ${await empreinte(j)}`;
    return { corps: { ok: true }, cookie: cookie('', 0) };
  }

  /* ---------- Concerts ---------- */

  const COLONNES = sql`c.id, c.artiste, c.salle, c.ville, c.date::text, c.jauge, c.gros, c.prevente, c.cloture, c.releve::text,
    c.vendus, c.complet, c.duree, c.corrige, c.rouvert is not null as rouvert, c.annule is not null as annule, c.revele is not null as revele, c.cloture > clock_timestamp() as ouvert`;

  const etat = (c) => (c.annule ? 'annule' : c.revele ? 'revele' : c.ouvert ? 'ouvert' : 'ferme');
  const lire = async (id) => (await sql`select ${COLONNES} from pilepoil.concerts c where c.id = ${Number(id)}`)[0] ?? refuser('Ce concert n’existe pas.', 404);

  // Tout le jeu tient en cinq lectures (une quinzaine de joueurs, une centaine de concerts par an).
  async function toutLire(moi) {
    const [concerts, paris, vus, joueurs, gains] = await Promise.all([
      sql`select ${COLONNES} from pilepoil.concerts c order by c.cloture, c.id`,
      sql`select * from pilepoil.paris_valides order by cree`,
      sql`select concert, joueur from pilepoil.vus`,
      sql`select id, pseudo, monstre, arrivee, depart from pilepoil.joueurs order by pseudo`,
      sql`select joueur, accessoire from pilepoil.gains`,
    ]);
    // on ne peut pas vendre plus que la jauge : un pari trop haut est plafonné à la lecture, jamais réécrit. Une jauge mal
    // tapée puis corrigée rend donc à chacun son pari.
    const jauges = new Map(concerts.map((c) => [c.id, c.jauge]));
    return {
      concerts: concerts.map((c) => ({ ...c, etat: etat(c) })),
      paris: paris.map((p) => ({ ...p, montant: Math.min(p.montant, jauges.get(p.concert)) })),
      vus: vus.filter((v) => v.joueur === moi.id).map((v) => v.concert), tousVus: vus, joueurs, gains,
    };
  }

  // la billetterie reçoit le secret du lien : les messages « les paris sont ouverts » servent aussi à s'inscrire
  const accueil = async ({ moi }) => ({ ...vueAccueil(await toutLire(moi), moi, jourParis()), invitation: moi.admin ? await secretInvitation() : undefined });
  const revelation = async ({ moi, id }) => vueRevelation(await toutLire(moi), moi, Number(id), jourParis()) ?? refuser('Le résultat n’est pas encore publié.', 404);
  const classement = async ({ moi, url }) => vueClassement(await toutLire(moi), moi, url.searchParams.get('saison'), jourParis());

  async function parier({ moi, id, corps }) {
    const c = await lire(id);
    const complet = c.gros && corps.complet === true;
    const mini = Math.min(c.prevente ?? 0, c.jauge);
    if (!complet && Number.isInteger(corps.montant) && corps.montant < mini) refuser(`${mini} billets sont déjà vendus en prévente : parie au moins ${mini}.`);
    const montant = complet ? c.jauge : entier(corps.montant, 'ton pari', 0, c.jauge);
    const duree = complet ? (DUREES.includes(corps.duree) ? corps.duree : refuser('Choisis en combien de temps ce sera complet.')) : null;
    // la clôture est vérifiée dans la même requête que l'écriture
    const [fait] = await sql`
      insert into pilepoil.paris (concert, joueur, montant, complet, duree, jauge, prevente)
      select c.id, ${moi.id}, ${montant}, ${complet}, ${duree}, c.jauge, c.prevente from pilepoil.concerts c
      where c.id = ${c.id} and c.annule is null and c.revele is null and clock_timestamp() < c.cloture
      returning id`;
    if (!fait) refuser(c.annule ? 'Ce pari est annulé.' : 'Trop tard, les paris sont fermés.', 409);
    return { ok: true };
  }

  async function marquerVu({ moi, id }) {
    await sql`insert into pilepoil.vus (concert, joueur) select id, ${moi.id} from pilepoil.concerts where id = ${Number(id)} and revele is not null on conflict do nothing`;
    return { ok: true };
  }

  /* ---------- Jeanne ---------- */

  async function creer({ corps }) {
    const c = ficheConcert(corps);
    if (c.cloture <= new Date()) refuser('La mise en vente est déjà passée. Choisis une date plus tard.');
    const [{ id }] = await sql`insert into pilepoil.concerts ${sql(c)} returning id`;
    return { id };
  }

  async function modifier({ id, corps }) {
    const c = ficheConcert(corps);
    await sql.begin(async (sql) => {
      const [avant] = await sql`select cloture, revele, annule from pilepoil.concerts where id = ${Number(id)} for update`;
      if (!avant) refuser('Ce concert n’existe pas.', 404);
      if (avant.annule) refuser('Ce pari est annulé.', 409);
      if (avant.revele) refuser('Le résultat est déjà publié, tu ne peux plus modifier ce concert.', 409);
      // une vente repoussée après la fermeture rouvre les paris : ça se fait, mais au grand jour
      const rouvre = avant.cloture <= new Date() && c.cloture > new Date();
      await sql`update pilepoil.concerts set ${sql(c)}, rouvert = case when ${rouvre} then now() else rouvert end where id = ${Number(id)}`;
    });
    return { ok: true };
  }

  // Une fois le trimestre figé, son classement ne bouge plus : ni chiffre corrigé, ni concert retiré.
  async function verifierTrimestre(moi, id, quoi) {
    const saison = reveles(await toutLire(moi), jourParis()).find((x) => x.id === id).saison;
    if (jourParis() > dernierJourCorrection(saison)) refuser(`Le trimestre est terminé, ${quoi}.`, 409);
  }

  // Même après la publication : un concert d'essai ou une vente annulée ne doit pas rester dans le classement.
  async function annuler({ moi, id }) {
    const c = await lire(id);
    if (c.annule) return { ok: true };
    if (c.revele) await verifierTrimestre(moi, c.id, 'le concert ne peut plus être retiré');
    await sql`update pilepoil.concerts set annule = now() where id = ${c.id} and annule is null`;
    return { ok: true };
  }

  async function declarer({ moi, id, corps }) {
    const c = await lire(id);
    if (c.annule) refuser('Ce pari est annulé.', 409);
    if (c.ouvert) refuser('Les paris sont encore ouverts.', 409);
    const complet = corps.complet === true;
    if (!complet && jourParis() < c.releve) refuser('C’est trop tôt pour rentrer le chiffre.', 409);
    const duree = complet && c.gros ? (DUREES.includes(corps.duree) ? corps.duree : refuser('Choisis en combien de temps c’était complet.')) : null;
    const vendus = complet ? c.jauge : entier(corps.vendus, 'le nombre de billets vendus', 0, 200000);
    if (c.revele) await verifierTrimestre(moi, c.id, 'le chiffre ne peut plus être corrigé');
    await sql`update pilepoil.concerts set vendus = ${vendus}, complet = ${complet}, duree = ${duree},
      corrige = case when revele is null then null else now() end, revele = coalesce(revele, now()) where id = ${c.id}`;
    return { ok: true };
  }

  const listeEquipe = async () => ({
    mail: !!envoyer,
    invitation: await secretInvitation(),
    joueurs: (await sql`select j.id, j.email, j.pseudo, j.admin, j.monstre, j.depart is not null as parti,
      exists (select from pilepoil.sessions s where s.joueur = j.id) as connecte from pilepoil.joueurs j order by j.depart nulls first, j.email`)
      .map((j) => ({ ...j, monstre: monstreDe(j) })),
  });

  // Une ligne ou plusieurs, comme on colle une liste d'adresses. Quelqu'un qui revient retrouve son compte.
  async function ajouter({ corps }) {
    texte(corps.emails, 'l’adresse mail', 5000);
    const mails = [...new Set(adresses(corps.emails))];
    for (const email of mails) {
      await sql`insert into pilepoil.joueurs ${sql({ email, monstre: sql.json(monstreAuHasard()) })}
        on conflict (email) do update set depart = null,
          -- de retour dans le même trimestre (ou retiré par erreur) : ses points sont encore là
          arrivee = case when date_trunc('quarter', joueurs.depart at time zone 'Europe/Paris') = date_trunc('quarter', now() at time zone 'Europe/Paris') then joueurs.arrivee else now() end
        where joueurs.depart is not null`;
    }
    return { ajoutes: mails.length };
  }

  // L'ancien lien ne marche plus, les inscriptions en cours avec lui non plus.
  async function renouveler(sql) {
    await sql`update pilepoil.invitation set secret = default`;
    await sql`delete from pilepoil.codes where joueur is null`;
  }
  async function changerInvitation() {
    await sql.begin(renouveler);
    return { ok: true };
  }

  // Le lien change avec : sinon il suffirait d'une autre adresse mail pour revenir.
  async function retirer({ moi, id }) {
    if (id === moi.id) refuser('Tu ne peux pas te retirer toi-même.');
    await sql.begin(async (sql) => {
      await sql`update pilepoil.joueurs set depart = now() where id = ${id} and depart is null`;
      await sql`delete from pilepoil.sessions where joueur = ${id}`;
      await sql`delete from pilepoil.codes where joueur = ${id}`;
      await renouveler(sql);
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
    return { code: await nouveauCode({ joueur: (j ?? refuser('Cette personne n’est plus sur la liste.', 404)).id }, 24 * 60) };
  }

  async function profil({ moi, corps }) {
    const pseudo = texte(corps.pseudo, 'ton pseudo', 20);
    const [pris] = await sql`select 1 from pilepoil.joueurs where lower(pseudo) = lower(${pseudo}) and id <> ${moi.id}`;
    if (pris) refuser('Ce pseudo est déjà pris.');
    const m = corps.monstre;
    let { monstre } = moi;
    if (m) {
      monstre = Object.fromEntries(Object.entries(MONSTRE).map(([k, n]) => [k, entier(m[k], 'ton monstre', 0, n - 1)]));
      const garde = garderobeDe(await toutLire(moi), moi, jourParis());
      for (const p of PLACES) {
        const id = m[p] ?? null;
        if (id && !(accessoire(id)?.place === p && garde.possede(moi.id, id))) refuser('Cet accessoire n’est pas encore à toi.');
        monstre[p] = id;
      }
    }
    // il entre dans le jeu en choisissant son pseudo : ce qui s'est fermé entre l'invitation et ce jour ne compte pas
    await sql`update pilepoil.joueurs set arrivee = case when pseudo is null then now() else arrivee end, pseudo = ${pseudo}, monstre = ${sql.json(monstre)} where id = ${moi.id}`;
    return { ok: true };
  }

  // Un accessoire fêté est gagné pour de bon. `porter` : il l'enfile tout de suite.
  async function feter({ moi, corps }) {
    const garde = garderobeDe(await toutLire(moi), moi, jourParis());
    const id = garde.nouveaux.find((x) => x === corps.id);
    if (!id) return { ok: true }; // déjà fêté, sur un autre téléphone par exemple
    const a = accessoire(estGardee(id) ? 'couronne' : id);
    await sql`insert into pilepoil.gains (joueur, accessoire) values (${moi.id}, ${id}) on conflict do nothing`;
    if (corps.porter === true) await sql`update pilepoil.joueurs set monstre = ${sql.json({ ...monstreDe(moi), [a.place]: a.id })} where id = ${moi.id}`;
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
    ['POST', 'accessoires', feter],
    ['POST', 'concerts/:n/pari', parier],
    ['GET', 'concerts/:n/revelation', revelation],
    ['POST', 'concerts/:n/vu', marquerVu],
    ['POST', 'concerts', creer, 'admin'],
    ['POST', 'concerts/:n', modifier, 'admin'],
    ['POST', 'concerts/:n/annuler', annuler, 'admin'],
    ['POST', 'concerts/:n/resultat', declarer, 'admin'],
    ['GET', 'equipe', listeEquipe, 'admin'],
    ['POST', 'equipe', ajouter, 'admin'],
    ['POST', 'invitation', changerInvitation, 'admin'],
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
        if (!req.headers.get('content-type')?.includes('application/json')) refuser('Ça n’a pas marché. Recharge la page.', 415);
        corps = await req.json().catch(() => null);
        if (!corps || typeof corps !== 'object') refuser('Ça n’a pas marché. Recharge la page.');
      }
      const r = await route.action({ req, url, moi, corps, id: chemin.match(route.motif)[1] });
      return r.cookie ? repondre(200, r.corps, r.cookie) : repondre(200, r);
    } catch (e) {
      if (e instanceof Refus) return repondre(e.status, { erreur: e.message });
      console.error(e);
      return repondre(500, { erreur: 'Ça n’a pas marché, c’est notre faute. Réessaie dans un instant.' });
    }
  };
}
