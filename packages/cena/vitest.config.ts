import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { name: 'cena', environment: 'node', include: ['test/**/*.test.{ts,tsx}'] } });
