# Lê os pacotes de corpo, roupa e cabelo do MakeHuman (pacote npm ara3d-data, pasta assets).
import gzip, json, struct, numpy as np
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from pastas import MATERIAIS
A=MATERIAIS+'makehuman/'
def ler(f):
    d=gzip.decompress(open(A+f,'rb').read()); assert d[:4]==b'MHP1'
    n=struct.unpack('<I',d[4:8])[0]; h=json.loads(d[8:8+n]); b=8+n; b=(b+3)&~3
    T={'Uint32Array':'<u4','Int32Array':'<i4','Float32Array':'<f4','Uint16Array':'<u2','Int16Array':'<i2','Uint8Array':'u1','Int8Array':'i1'}
    r={}
    for a in h['arrays']: r[a['name']]=np.frombuffer(d,T[a['type']],a['length'],b+a['offset'])
    return h['meta'],r
