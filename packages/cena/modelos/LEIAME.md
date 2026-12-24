# Como os modelos são feitos

Só é preciso para mudar a cena. Para rodar a Firma, os arquivos prontos em `packages/cena/assets/` bastam.

| Script | Faz | Pede |
|---|---|---|
| `luz.sh <módulo> [lado] [amostras]` | Modela, calcula a luz de dia, de noite e das luminárias das mesas e grava em `assets/`. Chama `andar.py`, `luz.py` e `leve.mjs` | Python com `bpy`, `numpy`, `opencv-python` e, se houver, `oidn`; `npm install` feito |
| `lugares.py` | Onde fica quem está livre. Grava `lugares.json` | Python |
| `clipes/fazer.py [pessoa ...]` | Monta as pessoas | Python com `numpy`, `scipy`, `Pillow`, `rectpack`; materiais abaixo |
| `clipes/anim.py [ação ...]` e `clipes/vida.py [ação ...]` | Animações de trabalho e de lazer, ajustadas a cada pessoa | O mesmo |

## Pastas

Mudam por variável de ambiente. O padrão é ao lado dos scripts (ver `pastas.py`).

| Variável | Padrão | Guarda |
|---|---|---|
| `FIRMA_ASSETS` | `../assets` | o que a cena usa |
| `FIRMA_TRABALHO` | `trabalho/` | luz e malhas brutas |
| `FIRMA_MATERIAIS` | `materiais/` | o que se baixa à parte |
| `PYTHON_BPY` | `python3` | o Python que tem o `bpy`, usado pelo `luz.sh` |

## Materiais

Não vão no repositório. Todos são CC0.

- `makehuman/`: a pasta `assets` do pacote npm `ara3d-data` 1.4.0.
- `esqueleto/`: `rig.json` e `pesos.json`, o esqueleto e os pesos do MPFB2, e `base.obj`, a malha de base do MakeHuman.
- `mesh2motion/`: as animações do Mesh2Motion em `.glb`, com os nomes usados em `anim.py` e `vida.py`.
