# Pubs vidéo Gate Away

Vidéos verticales (1080×1920, ~15 s) faites avec Remotion. Le son est calculé par le moteur de la démo web
(`public/gateaway/index.html`), donc le avant/après est celui de la démo. Dossier indépendant du site.
**Lire [BEST_PRACTICES.md](BEST_PRACTICES.md) avant de créer ou modifier une pub.**

```bash
cd ads && npm install
npm run studio            # aperçu en direct
npm run render            # toutes les pubs, dans ads/out/
npm run render -- flat-a  # une seule
```

Il faut `ffmpeg`. `REMOTION_BROWSER` peut pointer vers un Chrome Headless Shell déjà installé.

- **Textes, accroches, structure** : `src/ads.js`. Une pub = un concept × une accroche.
- **Nouvelle prod** : fichiers dans `ads/prods/` (ignoré par git, le repo est public), puis une ligne dans `SONG` et,
  pour un nouveau rythme, dans `LOOPS`.
- **Image** : `src/Ad.jsx`.

## État

Les concepts actuels (`flat`, `five`, `mute`) sont des brouillons faits avant l'étude : la marque arrive trop tard,
l'interface du plugin n'est pas montrée et il n'y a personne à l'image. À refaire selon la structure de l'étude.
