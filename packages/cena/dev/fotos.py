# Fotografa a cena isolada. Uso: fotos.py <pasta> <nome>=<endereço depois de ?> ...   Antes: npm run dev:cena. FIRMA_CHROME aponta para outro navegador.
import os, sys, time
from playwright.sync_api import sync_playwright
pasta = sys.argv[1]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('FIRMA_CHROME'), channel=None if os.environ.get('FIRMA_CHROME') else 'chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'])
    for par in sys.argv[2:]:
        nome, _, busca = par.partition('='); espera = 0
        pg = b.new_page(viewport={'width': 1440, 'height': 860}, color_scheme='dark' if 'noite' in busca else 'light')
        pg.on('console', lambda m: print(nome, m.type, m.text[:400]) if m.type in ('error', 'warning') and 'GPU stall' not in m.text else None); pg.on('pageerror', lambda e: print(nome, 'ERRO', str(e)[:600]))
        pg.goto(f'http://127.0.0.1:4763/?{busca}')
        try: pg.wait_for_function("globalThis.__andar && [...document.querySelectorAll('.cena__etiquetas button')].some(e=>e.style.visibility==='visible')", timeout=60000)
        except Exception as e: print(nome, 'não abriu', str(e)[:120])
        time.sleep(4 if 'calmo' in busca else 14); pg.screenshot(path=f'{pasta}/{nome}.png', timeout=90000); print(nome, 'ok'); pg.close()
    b.close()
