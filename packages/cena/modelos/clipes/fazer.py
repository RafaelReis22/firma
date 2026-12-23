# Monta as pessoas. Uso: python3 fazer.py [caio ana ...]
import sys; from gente import G; from montar import pessoa; from pastas import ASSETS as S
for p in G:
    if len(sys.argv)<2 or p['id'] in sys.argv[1:]: pessoa(p,S+p['id']+'.glb')
