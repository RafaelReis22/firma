# Onde os scripts leem e gravam. Cada pasta muda por variável de ambiente; sem ela, vale o caminho ao lado deste arquivo.
import os
AQUI = os.path.join(os.path.dirname(os.path.abspath(__file__)), '')
def pasta(variavel, padrao): return os.path.join(os.path.abspath(os.environ.get(variavel) or os.path.join(AQUI, padrao)), '')
TRABALHO = pasta('FIRMA_TRABALHO', 'trabalho')      # luz calculada e malhas brutas
MATERIAIS = pasta('FIRMA_MATERIAIS', 'materiais')   # MakeHuman e Mesh2Motion, baixados à parte
ASSETS = pasta('FIRMA_ASSETS', '../assets')         # o que a cena usa
for p in (TRABALHO, ASSETS): os.makedirs(p, exist_ok=True)
