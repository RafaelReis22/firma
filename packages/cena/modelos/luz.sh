#!/usr/bin/env bash
# Assa e empacota um módulo. Uso: luz.sh <módulo> (os nomes estão em andar.py) (os nomes estão em andar.py) [lado] [amostras]; sem lado, só refaz o pacote.
# PYTHON_BPY=caminho do Python com bpy. FIRMA_TRABALHO e FIRMA_ASSETS mudam as pastas (ver pastas.py).
set -e; cd "$(dirname "$0")"; PY=${PYTHON_BPY:-python3}
[ -z "$2" ] || "$PY" andar.py "$1" "$2" "$3" 2>&1 | grep -E "^luz|faces|Error|error|Traceback|File|line" | grep -v ERROR
"$PY" luz.py "$1" 2>&1 | grep -E "escala|oidn|rror"
python3 - "$1" <<'PY'
import sys, os, numpy as np, cv2
from pastas import ASSETS, TRABALHO
for s in ('', '-noite', '-mesas'):
    f = TRABALHO + sys.argv[1] + s + '.npy'
    if os.path.exists(f): cv2.imwrite(ASSETS + 'luz-' + sys.argv[1] + s + '.webp', np.load(f)[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, 91])
PY
node leve.mjs "${FIRMA_TRABALHO:-trabalho}/$1.glb" "${FIRMA_ASSETS:-../assets}/$1.glb" 1 2>&1 | grep triâng
