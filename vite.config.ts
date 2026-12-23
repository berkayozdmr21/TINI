import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so the build works on GitHub Pages under any repository name.
  base: './',
  // One fixed address for `npm run dev`: http://localhost:5199
  server: { port: 5199 },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 4500, // Rapier ships its WASM inlined; it is lazy-loaded.
  },
});
