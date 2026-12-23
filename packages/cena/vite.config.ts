import { PORTAS } from '@firma/contrato';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Página isolada da cena: toca a fita de exemplo sem servidor e sem a web.
export default defineConfig({
  root: 'dev',
  plugins: [react()],
  server: { host: '127.0.0.1', port: PORTAS.cena, strictPort: true },
});
