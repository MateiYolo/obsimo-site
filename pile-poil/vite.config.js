import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// En local : l'API de server/app.js tourne dans Vite, sur la base DATABASE_URL (.env.local). Les codes de connexion
// s'affichent dans le terminal au lieu de partir par mail.
const api = {
  name: 'api-locale',
  apply: 'serve',
  async configureServer(server) {
    const base = process.env.DATABASE_URL || loadEnv('development', process.cwd(), '').DATABASE_URL;
    if (!base) return server.config.logger.warn('Pas de DATABASE_URL : seule la démo, /pile-poil/demo, marche.');
    const { default: postgres } = await import('postgres');
    const { creerApp } = await import('./server/app.js');
    const envoyer = async ({ a, sujet }) => server.config.logger.info(`mail à ${a} : ${sujet}`);
    const app = creerApp({ sql: postgres(base), envoyer, securise: false });
    server.middlewares.use('/pile-poil/api/', async (req, res) => {
      const morceaux = [];
      for await (const m of req) morceaux.push(m);
      const r = await app(new Request(new URL(req.originalUrl, `http://${req.headers.host}`), { method: req.method, headers: req.headers, body: morceaux.length ? Buffer.concat(morceaux) : undefined }));
      res.writeHead(r.status, Object.fromEntries(r.headers));
      res.end(await r.text());
    });
  },
};

// L'empreinte de tout ce qui change l'allure d'un monstre : les portraits gardés dans le navigateur s'y fient (src/album.js).
const dessin = createHash('sha256');
for (const f of ['package-lock.json', 'src/palettes.js', ...readdirSync('src/salle', { recursive: true }).filter((f) => /\.(js|bin)$/.test(f)).sort().map((f) => `src/salle/${f}`)]) dessin.update(readFileSync(f));

export default defineConfig({
  define: { __DESSIN__: JSON.stringify(dessin.digest('hex').slice(0, 12)) },
  plugins: [react(), api],
  // Même chemin en local, sur Vercel et sur www.obsimo.com/pile-poil : les fichiers sortent dans dist/pile-poil.
  base: '/pile-poil/',
  build: { outDir: 'dist/pile-poil', emptyOutDir: true, chunkSizeWarningLimit: 700 },
});
