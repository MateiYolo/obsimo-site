# Pile Poil

Le jeu de paris d'Ovastand, sur `www.obsimo.com/pile-poil` : combien de billets vendus à J+7 ? Le plus proche gagne.
App à part du site (son `package.json`, son projet Vercel) : une erreur ici ne peut pas casser www.obsimo.com, qui ne
fait que relayer le chemin `/pile-poil`.

```bash
cd pile-poil && npm install
npm run dev      # http://localhost:5173/pile-poil/demo : la salle et la révélation, sans serveur
npm test
```

- `server/regles.js` : points, classement, trimestres, date du relevé
- `src/salle/` : le pari et la révélation (contrat dans `src/salle/README.md`)
- `src/palettes.js` : les 4 palettes d'encres, une par concert à tour de rôle
