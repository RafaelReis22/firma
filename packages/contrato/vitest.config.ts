import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { name: 'contrato', environment: 'node', include: ['test/**/*.test.ts'] } });
