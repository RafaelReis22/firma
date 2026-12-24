# <módulo>.exr -> <módulo>.npy (sRGB de 8 bits, com a escala em andar.json). Tira o ruído com OIDN quando dá. Uso: luz.py <módulo>
import bpy, numpy as np, json, sys, os
from pastas import AQUI, ASSETS, TRABALHO
MOD=sys.argv[1]
D=TRABALHO
def limpa(suf):
    i=bpy.data.images.load(D+MOD+suf+'.exr'); w,h=i.size; a=np.empty(w*h*4,'f4'); i.pixels.foreach_get(a); a=a.reshape(h,w,4)[::-1,:,:3].copy(); bruto=a.copy()
    for _ in range(9): # estica a borda de cada pedaço para o vazio, sem invadir o vizinho
        vazio=a.max(2)<=0; soma=np.zeros_like(a); n=np.zeros((h,w),'f4')
        for d in ((0,1),(0,-1),(1,1),(1,-1)): v=np.roll(a,d[1],d[0]); m=v.max(2)>0; soma+=v; n+=m
        k=vazio&(n>0); a[k]=soma[k]/n[k][:,None]
    try:
        import oidn
        d=oidn.NewDevice(); oidn.CommitDevice(d); f=oidn.NewFilter(d,'RTLightmap'); o=np.zeros_like(a)
        oidn.SetSharedFilterImage(f,'color',a,oidn.FORMAT_FLOAT3,w,h); oidn.SetSharedFilterImage(f,'output',o,oidn.FORMAT_FLOAT3,w,h); oidn.CommitFilter(f); oidn.ExecuteFilter(f)
        print('oidn erro:',oidn.GetDeviceError(d)); a=o if o.max()>0 else a
    except Exception as e: print('sem oidn:',repr(e)[:200])
    esc=float(np.percentile(bruto[bruto.max(2)>0],99.7)); x=np.clip(a/esc,0,1); s=np.where(x<=.0031308,x*12.92,1.055*x**(1/2.4)-.055)
    np.save(D+MOD+suf+'.npy',(s*255+.5).astype('u1')); print(MOD+suf,w,h,'escala',round(esc,3),'mediana',round(float(np.median(bruto[bruto.max(2)>0])),3)); return round(esc,4)
A=ASSETS+'andar.json'; j=json.load(open(D+MOD+'.json')); j.pop('linhas',None); j.pop('teto',None); j['escala']=limpa('')
if os.path.exists(D+MOD+'-noite.exr'): j['escalaNoite']=limpa('-noite')
if j['postos'] and os.path.exists(D+MOD+'-mesas.exr'): j['escalaMesas']=limpa('-mesas')
tudo=json.load(open(A)) if os.path.exists(A) else {}; tudo[MOD]=j; tudo['lugares']=json.load(open(AQUI+'lugares.json')); json.dump(tudo,open(A,'w'),separators=(',',':'))
