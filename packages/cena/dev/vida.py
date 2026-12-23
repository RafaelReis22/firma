# Acelera a cena isolada para ver quem está livre passear. Uso: vida.py <foto.png> <segundos>   Antes: npm run dev:cena. FIRMA_CHROME aponta para outro navegador.
import os, sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('FIRMA_CHROME'), channel=None if os.environ.get('FIRMA_CHROME') else 'chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'])
    pg = b.new_page(viewport={'width': 1200, 'height': 760}); pg.on('pageerror', lambda e: print('ERRO', str(e)[:600])); pg.on('console', lambda m: print(m.type, m.text[:300]) if m.type == 'error' and '404' not in m.text else None)
    pg.goto('http://127.0.0.1:4763/?t=17&livres=7'); pg.wait_for_function("globalThis.__andar", timeout=60000); pg.wait_for_timeout(1500)
    print(pg.evaluate('''async (s) => { const conta = {}, antes = []; let max = 0; for (let i = 0; i < s / 15; i++) { await new Promise((r) => setTimeout(r, 520)); for (let k = 0; k < 300; k++) { __andar.viver(.05); const r = __andar.resumo(); max = Math.max(max, r.filter((x) => x === 'andando').length); r.forEach((x, n) => { if (antes[n] !== x) { conta[x] = (conta[x] ?? 0) + 1; antes[n] = x; } }); } } return JSON.stringify({ conta, max, agora: __andar.resumo() }); }''', float(sys.argv[2]))); pg.wait_for_timeout(5000); pg.screenshot(path=sys.argv[1], timeout=90000); b.close()
