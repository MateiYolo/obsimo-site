import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Même chemin en local, sur Vercel et sur www.obsimo.com/pile-poil : les fichiers sortent dans dist/pile-poil.
  base: '/pile-poil/',
  build: { outDir: 'dist/pile-poil', emptyOutDir: true, chunkSizeWarningLimit: 700 },
});
