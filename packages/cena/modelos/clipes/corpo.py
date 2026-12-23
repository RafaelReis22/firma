# Monta corpo + roupas + esqueleto do MakeHuman em numpy. Unidade de trabalho: metro, Y para cima, frente +Z.
import json, functools, itertools, numpy as np
from packs import ler, A, MATERIAIS
AQ=MATERIAIS+'esqueleto/'
_m,_t=ler('targets.pack'); _bm,_b=ler('base.pack')
BASE=_b['positions'].reshape(-1,3).astype(float); F=_b['faceVerts'].reshape(-1,4).astype(int); FUV=_b['faceUVs'].reshape(-1,4).astype(int); UV=_b['uvs'].reshape(-1,2).astype(float)
CAT=json.load(open(A+'catalog.json')); RIG=json.load(open(AQ+'rig.json')); OSSOS=[k for k in RIG if k!='Root']
def _ordem():
    o=[]; r=list(OSSOS)
    while r:
        for b in list(r):
            if RIG[b]['parent'] in ('Root',)+tuple(o): o.append(b); r.remove(b)
    return o
OSSOS=_ordem(); PAI={b:(RIG[b]['parent'] if RIG[b]['parent']!='Root' else None) for b in OSSOS}
CUBO={}
g=None
for l in open(AQ+'base.obj'):
    if l.startswith('g '): g=l.split()[1]
    elif l.startswith('f ') and g and g.startswith('joint'): CUBO.setdefault(g,set()).update(int(p.split('/')[0])-1 for p in l.split()[1:])
CUBO={k:sorted(v) for k,v in CUBO.items()}
PESO=np.zeros((len(BASE),len(OSSOS)))
for n,l in json.load(open(AQ+'pesos.json'))['weights'].items():
    if n in OSSOS:
        for v,w in l: PESO[v,OSSOS.index(n)]=w
PESO/=np.maximum(PESO.sum(1,keepdims=True),1e-9)
@functools.lru_cache(None)
def alvo(n):
    o,c,s=_m['targets'][n]; i=np.cumsum(_t['idx'][o:o+c].astype(np.int64)); d=[]
    for e in 'xyz':
        v=(_t[e+'hi'][o:o+c].astype(np.int64)<<8)|_t[e+'lo'][o:o+c]; d.append(((np.cumsum(v)&65535).astype(np.uint16)).view(np.int16)*s)
    return i,np.stack(d,1)
def _faixa(v,a,b,c): # min/average/max
    M=max(0,v*2-1); m=max(0,1-v*2); return {a:m,b:1-M-m,c:M}
def morfar(p):
    V=BASE.copy(); s=p['sexo']; al={}
    def ad(n,w):
        if w and n in _m['targets']: al[n]=al.get(n,0)+w
    velho=max(0,p['idade']*2-1); ida={'young':1-velho,'old':velho}
    mus=_faixa(p.get('musculo',.5),'minmuscle','averagemuscle','maxmuscle'); pes=_faixa(p.get('peso',.5),'minweight','averageweight','maxweight'); alt=_faixa(p.get('altura',.5),'minheight',None,'maxheight'); pro=_faixa(p.get('proporcao',.5),'uncommonproportions',None,'idealproportions')
    sx={'male':s,'female':1-s}
    for g,gw in sx.items():
        for a,aw in ida.items():
            for r,rw in p['etnia'].items(): ad(f'macrodetails/{r}-{g}-{a}',gw*aw*rw)
            for m,mw in mus.items():
                for w,ww in pes.items():
                    k=gw*aw*mw*ww; ad(f'macrodetails/universal-{g}-{a}-{m}-{w}',k)
                    for h,hw in alt.items(): h and ad(f'macrodetails/height/{g}-{a}-{m}-{w}-{h}',k*hw)
                    for h,hw in pro.items(): h and ad(f'macrodetails/proportions/{g}-{a}-{m}-{w}-{h}',k*hw)
                    if g=='female':
                        for c,cw in _faixa(p.get('busto',.45),'mincup','averagecup','maxcup').items():
                            for f,fw in _faixa(.6,'minfirmness','averagefirmness','maxfirmness').items(): ad(f'breast/{g}-{a}-{m}-{w}-{c}-{f}',k*cw*fw)
    for n,w in p.get('detalhes',{}).items():
        for q in ([n] if n in _m['targets'] else [n.replace('/','/l-',1),n.replace('/','/r-',1)]):
            assert q in _m['targets'],q
            ad(q,w)
    for n,w in al.items():
        i,d=alvo(n); np.add.at(V,i,d*w)
    return V
def peca(arq,V):
    m,r=ler(arq); R=r['refs'].reshape(-1,3).astype(int); W=r['weights'].reshape(-1,3).astype(float); O=r['offsets'].reshape(-1,3).astype(float)
    s=np.array([abs(V[a,k]-V[b,k])/q for k,(a,b,q) in enumerate(m['scale'])])
    P=(V[R]*W[...,None]).sum(1)+O*s; pw=(PESO[R]*np.clip(W,0,None)[...,None]).sum(1); pw/=np.maximum(pw.sum(1,keepdims=True),1e-9)
    fs=r['faceSizes']; assert (fs==4).all() or True
    q=[];u=[];o=0
    fv,fu=r['faceVerts'].astype(int),r['faceUVs'].astype(int)
    for n in fs.astype(int): q.append(fv[o:o+n]);u.append(fu[o:o+n]);o+=n
    T=[];TU=[]
    for a,b in zip(q,u):
        for k in range(1,len(a)-1): T.append((a[0],a[k],a[k+1]));TU.append((b[0],b[k],b[k+1]))
    return dict(P=P,W=pw,T=np.array(T),TU=np.array(TU),UV=r['uvs'].reshape(-1,2).astype(float),apaga=r['deleteVerts'].astype(int),meta=m)
def item(tipo,i): return next(o for o in CAT[tipo] if o['id']==i)
def juntas(V):
    c={k:V[v].mean(0) for k,v in CUBO.items()}
    return {b:(c[RIG[b]['head']['cube_name']],c[RIG[b]['tail']['cube_name']]) for b in OSSOS}
if __name__=='__main__':
    for g,n in ((1,'homem'),(0,'mulher')):
        for h in (0,.5,1):
            V=morfar(dict(sexo=g,idade=.5,altura=h,etnia={'caucasian':1})); B=V[:13380]; J=juntas(V); y0=B[:,1].min(); H=(B[:,1].max()-y0)/10
            cab=(B[:,1].max()-V[np.unique(F[(PESO[F,OSSOS.index('head')]>.9).all(1)]),1].min())/10
            print(n,h,'altura',round(H,3),'quadril',round((J['thigh_l'][0][1]-y0)/10,3),'joelho',round((J['calf_l'][0][1]-y0)/10,3),'ombro',round((J['upperarm_l'][0][1]-y0)/10,3),'braço',[round(np.linalg.norm(J[b][1]-J[b][0])/10,3) for b in('upperarm_l','lowerarm_l','thigh_l','calf_l')],'queixo',round(cab,3))
    print({b:np.round(J[b][1]-J[b][0],2) for b in('upperarm_l','lowerarm_l','thigh_l','calf_l','hand_l')})
