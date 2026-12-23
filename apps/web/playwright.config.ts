import { PORTAS } from '@firma/contrato';
import { defineConfig } from '@playwright/test';

const chrome = process.env.FIRMA_CHROME;
const semPlaca = Boolean(process.env.CI ?? chrome);
const endereco = `http://127.0.0.1:${PORTAS.previaDemo}/firma/`;

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: endereco,
    // Sem placa, cada ponto da tela custa processador: uma tela menor trava menos a página.
    ...(semPlaca ? { viewport: { width: 1000, height: 600 } } : {}),
    // No Mac usa o Chrome instalado. Na CI, o Chromium do Playwright com WebGL por software.
    // FIRMA_CHROME aponta para outro executável, quando o Chrome não está no lugar padrão.
    ...(semPlaca || chrome ? {} : { channel: 'chrome' }),
    launchOptions: { ...(chrome ? { executablePath: chrome } : {}), args: semPlaca ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [] },
  },
  webServer: { command: 'npm run build:demo && npm run previa:demo', url: endereco, reuseExistingServer: !process.env.CI, timeout: 120_000 },
});
