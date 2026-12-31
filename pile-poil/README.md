# Pile Poil

Le jeu de paris d'Ovastand, sur `www.obsimo.com/pile-poil` : combien de billets vendus à J+7 ? Le plus proche gagne.
App à part du site (son `package.json`, son projet Vercel) : une erreur ici ne peut pas casser www.obsimo.com, qui ne
fait que relayer le chemin `/pile-poil`.

```bash
cd pile-poil && npm install
npm run dev      # http://localhost:5173/pile-poil/demo : tout le jeu, sans serveur ni compte
npm test         # TEST_DATABASE_URL=postgres://… (base jetable !) pour tester aussi le serveur
```

Pour jouer en local : une base Postgres avec les migrations `supabase/migrations/*_pile_poil*.sql`, son adresse dans
`.env.local` (`DATABASE_URL=`), une ligne dans `pilepoil.joueurs` avec `admin = true`. Les codes de connexion s'affichent
dans le terminal.

- `src/ecrans/` : les écrans (React) ; `Billetterie.jsx` est l’espace de Jeanne, `Fiche.jsx` la création d’un concert
- `server/app.js` : l'API, `server/index.ts` : son enveloppe Supabase
- `src/jeu.js` : quoi faire ensuite, verdicts, liens et textes à partager ; `src/Tete.jsx` : les monstres hors de la salle
- `src/demo/` : le jeu entier dans le navigateur avec une équipe inventée ; `/pile-poil/demo/salle` pour la 3D seule
- `server/vues.js` : ce que chaque joueur a le droit de voir (partagé avec la démo)
- `server/regles.js` : points, classement, trimestres, date du relevé
- `server/accessoires.js` : les accessoires des monstres et comment on les gagne
- `src/rideau.js` : l'écran de chargement (dessiné dans `index.html`) ; `src/album.js` : les portraits gardés d'une visite à l'autre
- `src/salle/` : le pari et la révélation (contrat dans `src/salle/README.md`)
- `src/palettes.js` : les 4 palettes d'encres, une par concert à tour de rôle

## En ligne

- **Pages** : projet Vercel `obsimo-pile-poil` (dossier racine `pile-poil`). Le `vercel.json` du site relaie
  `/pile-poil` vers lui, et le sien relaie `/pile-poil/api` vers l'Edge Function.
- **API** : Edge Function `pile-poil` du projet Supabase « Obsimo », `verify_jwt = false` (la connexion est gérée dans
  `app.js`). Elle ne suit pas les déploiements Vercel : après un changement dans `server/`, redéployer `index.ts` et
  `deno.json`, en remplaçant `./app.js` et `./mail.js` par leur adresse `raw.githubusercontent.com` au commit voulu (le
  code est embarqué au déploiement).
- **Base** : schéma `pilepoil`, absent de l'API REST de Supabase. Rien n'est lisible sans passer par l'Edge Function.
- **Mails** : secrets `RESEND_API_KEY` et `MAIL_DE` de l'Edge Function (domaine à vérifier chez Resend). Sans eux, les
  codes de connexion se prennent dans Billetterie → L'équipe.

**S'inscrire** : le site est public, il faut donc un lien avec un secret (`?i=…`, table `pilepoil.invitation`). Jeanne l'envoie
depuis Billetterie → L'équipe, et il est aussi dans les liens de paris ouverts qu'elle copie. Le compte se crée quand le code reçu par
mail est rentré. Retirer quelqu'un change le secret, et son adresse ne peut plus s'inscrire seule.

Un pari ne sort du serveur que vers son auteur, jusqu'à ce que le résultat soit déclaré. Les scores ne sont pas stockés :
ils se recalculent à partir des paris et du chiffre. Les accessoires aussi : `pilepoil.gains` ne note que ceux déjà fêtés,
pour les garder si un chiffre est corrigé. La couronne fait exception, elle suit le premier du trimestre. Chacun ne voit sur
les autres que ce que les révélations qu'il a regardées lui ont appris.
