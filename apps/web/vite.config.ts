import { PORTAS } from '@firma/contrato';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => {
  const demo = mode === 'demo';
  const servidor = `http://127.0.0.1:${PORTAS.servidor}`;
  return {
    base: demo ? '/firma/' : '/',
    plugins: [react()],
    // Constante trocada no build: o que fica atrás de !__DEMO__ some do demo público.
    define: { __DEMO__: JSON.stringify(demo) },
    // O pacote leva junto a licença de cada biblioteca incluída. As das fontes estão em public/licencas.txt.
    build: { outDir: demo ? 'dist-demo' : 'dist', license: { fileName: 'licencas-bibliotecas.md' } },
    server: { host: '127.0.0.1', port: PORTAS.web, strictPort: true, proxy: { '/api': servidor, '/entrar': servidor } },
    preview: { host: '127.0.0.1', port: PORTAS.previaDemo, strictPort: true },
  };
});
