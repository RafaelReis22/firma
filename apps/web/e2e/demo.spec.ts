import { expect, test } from '@playwright/test';

// Sem placa de vídeo, compilar a cena ocupa o processador e atrasa a página. O tempo da fita, 2,5 s, é provado em test/fonte-fita.test.ts.
const PRAZO_DA_FAIXA = process.env.CI || process.env.FIRMA_CHROME ? 20_000 : 5000;

test('no computador: capa, faixa e tecla N até o cartão, sem chamar ninguém de fora', async ({ page, baseURL }) => {
  const deFora: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith(new URL(baseURL!).origin) && !/^(blob|data):/.test(r.url())) deFora.push(r.url()); });
  await page.goto('');
  await expect(page.locator('.capa .selo')).toBeVisible();
  await expect(page.locator('.faixa')).toBeVisible({ timeout: PRAZO_DA_FAIXA });
  await page.keyboard.press('n');
  await expect(page.locator('.cartao__nome')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.cartao')).toHaveCount(0);
  expect(deFora).toEqual([]);
});

test('a cena baixa em levas: prédio, quem está presente e, por fim, o lazer', async ({ page }) => {
  const pedidos: string[] = [];
  page.on('request', (r) => { const nome = /assets\/([\w-]+)-[\w-]{8}\.(glb|webp)$/.exec(r.url())?.[1]; if (nome) pedidos.push(nome); });
  await page.goto('');
  await expect(page.locator('.cena canvas')).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => pedidos.includes('academia'), { timeout: 60_000 }).toBe(true);
  const ordem = ['predio', 'caio', 'bruno', 'academia'].map((n) => pedidos.indexOf(n));
  expect(ordem).toEqual([...ordem].sort((a, b) => a - b));
  expect(pedidos).not.toContain('luz-equipe-noite');
});

test.describe('Central', () => {
  test.use({ locale: 'pt-BR' });

  test('abre pela tecla C, acha um agente e sai; o holograma só baixa quando ela abre', async ({ page }) => {
    test.setTimeout(90_000);
    const erros: string[] = [], pedacos: string[] = [];
    page.on('pageerror', (e) => erros.push(String(e)));
    page.on('request', (r) => { if (/assets\/central-[\w-]+\.js$/.test(r.url())) pedacos.push(r.url()); });
    await page.goto('');
    await expect(page.locator('.cena canvas')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.rodape__central')).toBeVisible();
    expect(pedacos).toEqual([]);
    await page.keyboard.press('c');
    const central = page.getByRole('region', { name: 'Central' }), pedido = central.getByRole('textbox');
    await expect(pedido).toBeFocused();
    await expect.poll(() => pedacos.length, { timeout: 20_000 }).toBe(1);
    await pedido.fill('pagina de pagamento');
    await pedido.press('Enter');
    await expect(central.getByRole('status')).toContainText('Página de pagamento:');
    await expect(central.getByRole('button', { name: 'Ir até a mesa' })).toBeVisible();
    await expect(page.locator('.faixa')).toBeVisible({ timeout: PRAZO_DA_FAIXA });
    await page.keyboard.press('Escape');
    await expect(central).toHaveCount(0);
    await expect(page.locator('.rodape__central')).toBeFocused();
    expect(erros).toEqual([]);
  });
});

test.describe('no celular, em inglês', () => {
  test.use({ viewport: { width: 390, height: 844 }, locale: 'en-US', hasTouch: true });

  test('lista viva, convite para o computador, sem 3D e sem rolar de lado', async ({ page }) => {
    await page.goto('');
    await expect(page.getByText('Open it on a computer to walk into the office.')).toBeVisible();
    await expect(page.locator('.linha').first()).toContainText('Build the shopping cart');
    await expect(page.locator('canvas')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await page.getByRole('button', { name: 'Mudar para português' }).tap();
    await expect(page.locator('.linha', { hasText: 'Criar o carrinho de compras' })).toBeVisible();
  });
});
