# Monta uma pessoa num GLB: corpo visível, roupa, tênis, cabelo e olhos numa malha, com um atlas só.
import os, sys, json, struct, io, subprocess, tempfile, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage, sparse
from scipy.spatial import cKDTree
import rectpack
from corpo import *
from glb import m2q
TX=A+'textures/'; ATLAS=1024
def tex(n,modo='RGB',T=None):
    i=Image.open(TX+n).convert(modo); i=i.resize((T,T),Image.BICUBIC) if T and i.size[0]!=T else i; return np.asarray(i).astype(np.float32)/255
def hexa(h): return np.array([int(h[i:i+2],16) for i in(1,3,5)],np.float32)/255
def lum(a): return a[...,:3]@np.array([.299,.587,.114],np.float32)
def uni(v): return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
def px(uv,T): return np.stack([uv[...,0]*T,(1-uv[...,1])*T],-1)
def mascara(tris,T,val=None):
    im=Image.new('I' if val is not None else 'L',(T,T),0); d=ImageDraw.Draw(im)
    for k,t in enumerate(tris): d.polygon([tuple(p) for p in t],fill=int(val[k]) if val is not None else 255,outline=int(val[k]) if val is not None else 255)
    return np.asarray(im)
def comp(T,n):
    g=sparse.coo_matrix((np.ones(len(T)*2),(np.r_[T[:,0],T[:,1]],np.r_[T[:,1],T[:,2]])),(n,n)); return sparse.csgraph.connected_components(g,directed=False)[1]
def normais(P,T):
    n=np.zeros_like(P); c=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]])
    for k in range(3): np.add.at(n,T[:,k],c)
    return uni(n)
def relevo(nm,forca):
    n=nm*2-1; b=ndimage.gaussian_filter(n[...,1],1.2); a=ndimage.gaussian_filter(n[...,0],1.2)
    return np.clip(1+forca*(b*.75-a*.3),.55,1.35)[...,None]
def sola_reta(tu,y,corte,T): # 1 = sola, 2 = cabedal, decidido pixel a pixel pela altura: a borda sai reta
    L=np.zeros((T,T),np.uint8)
    for t,h in zip(tu,y):
        x0,y0=np.maximum(np.floor(t.min(0)).astype(int)-1,0); x1,y1=np.minimum(np.ceil(t.max(0)).astype(int)+2,T); X,Y=np.meshgrid(np.arange(x0,x1),np.arange(y0,y1)); M=np.vstack([t.T,np.ones(3)])
        if X.size==0 or abs(np.linalg.det(M))<1e-6: continue
        b=np.linalg.inv(M)@np.stack([X.ravel(),Y.ravel(),np.ones(X.size)]); ok=(b>-.04).all(0); L[Y.ravel()[ok],X.ravel()[ok]]=np.where(h@b[:,ok]<corte,1,2)
    return L
# ---------- texturas por peça
def pele(p,V):
    s=p['pele']; t=tex(f'skin_{s}.jpg'); T=t.shape[0]; nu=tex(f'skin_{s}_bare.jpg',T=T)
    m=np.clip(ndimage.gaussian_filter(abs(t-nu).max(2),2)*4,0,1); m[:, :int(T*.62)]=0; m=m[...,None]
    cor=hexa(p['cor_cabelo'])*p.get('raiz',.75); det=lum(t)/np.maximum(ndimage.gaussian_filter(lum(t),20),.02)
    t=nu*(1-m)+cor*np.clip(det,.6,1.4)[...,None]*m
    t=t**p.get('claro',1)*hexa(p.get('tom','#ffffff')); g_=lum(t)[...,None]; t=np.clip(g_+(t-g_)*p.get('sat_pele',1.02),0,1)
    # sobrancelha pintada na pele
    e=peca(item('eyebrows',p['sobrancelha'])['file'],V); te=tex(item('eyebrows',p['sobrancelha'])['material']['diffuse'],'RGBA'); Te=te.shape[0]
    B=V[:13380]; cen=B[F].mean(1); kd=cKDTree(cen); uvp=np.empty((len(e['P']),2))
    for i,q in enumerate(e['P']):
        me=None
        for f in kd.query(q,12)[1]:
            for tri in((0,1,2),(0,2,3)):
                a,b,c=B[F[f][list(tri)]]; u,v,w=b-a,c-a,q-a; n=np.cross(u,v); nn=n@n
                if nn<1e-12: continue
                g=np.cross(u,w)@n/nn; be=np.cross(w,v)@n/nn; bc=np.array([1-g-be,be,g]); bc=np.clip(bc,0,None); bc/=bc.sum(); d=np.linalg.norm(bc@np.array([a,b,c])-q)
                if me is None or d<me[0]: me=(d,bc@UV[FUV[f][list(tri)]])
        uvp[i]=me[1]
    D=px(uvp,T); O=px(e['UV'],Te); cs=hexa(p.get('cor_sobrancelha',p['cor_cabelo']))*.8; al=np.zeros((T,T),np.float32)
    for tv,tu in zip(e['T'],e['TU']):
        d=D[tv]; o=O[tu]; x0,y0=np.floor(d.min(0)).astype(int); x1,y1=np.ceil(d.max(0)).astype(int)+1
        if x1-x0>200 or y1-y0>200: continue
        X,Y=np.meshgrid(np.arange(x0,x1),np.arange(y0,y1)); M=np.array([[*d[k],1] for k in range(3)]).T
        if abs(np.linalg.det(M))<1e-6: continue
        b=np.linalg.inv(M)@np.stack([X.ravel(),Y.ravel(),np.ones(X.size)]); ok=(b>-.02).all(0); s_=(b.T@o)[ok]
        al[Y.ravel()[ok],X.ravel()[ok]]=te[np.clip(s_[:,1].astype(int),0,Te-1),np.clip(s_[:,0].astype(int),0,Te-1),3]
    al=ndimage.gaussian_filter(al,1.0)[...,None]*p.get('forca_sobrancelha',.85); t=t*(1-al)+cs*al
    return np.clip(t,0,1)
def roupa(p,o,pc):
    r=p['roupa']; m=o['material']; t=tex(m['diffuse']); T=t.shape[0]; b=m['diffuse'].rsplit('.',1)[0]; sol=lum(tex(b+'_solid.jpg',T=T))
    nm=tex(m['normal'],T=T) if 'normal' in m else None; s=relevo(nm,r.get('relevo',.55)) if nm is not None else 1
    if r.get('limpa',True):
        def med(a,k): z=np.asarray(Image.fromarray(a).resize((512,512),Image.BOX)); return np.asarray(Image.fromarray(ndimage.median_filter(z,size=k)).resize((T,T),Image.BICUBIC))
        sol=med(sol,19); s=med(s[...,0],15)[...,None] if nm is not None else s
    P=pc['P']; c=comp(pc['T'],len(P)); alt={k:P[c==k][:,1] for k in np.unique(c)}; y=pc['cintura']
    baixo={k for k,v in alt.items() if v.min()<y-1.2 and v.max()<y+2.0}
    lab=np.array([1 if c[a[0]] in baixo else 2 for a in pc['T']]); L=mascara(px(pc['UV'][pc['TU']],T),T,lab)
    L=np.where(L==0,ndimage.grey_dilation(L,size=9),L)
    med=np.median(sol[L==2]) if (L==2).any() else 1; det=ndimage.gaussian_filter(np.clip(sol/med,.5,1.3),.7)[...,None]
    trama=np.random.default_rng(3).normal(0,1,(T,T)); trama=ndimage.gaussian_filter(trama,1.0)[...,None]*r.get('trama',.05)
    topo=hexa(r['cor'])*np.clip(det**r.get('det',1.6)*s*(1+trama),0,1.5)
    if 'listra' in r:
        l=lum(t)[...,None]; q=np.clip((l-l[L==2].min())/(np.percentile(l[L==2],98)-l[L==2].min()+1e-6),0,1); topo=(hexa(r['cor'])*(1-q)+hexa(r['listra'])*q)*s
    if 'calca' in r: # calça lisa
        mb=np.median(sol[L==1]); calca=hexa(r['calca'])*np.clip((sol[...,None]/mb)**2.2*s*(1+trama),0,1.5)
    else: sat=t.max(2)-t.min(2); fio=(sat<.09)&(lum(t)>.55); t=np.where(fio[...,None],np.median(t[(L==1)&~fio],0)*1.25,t); lt=np.maximum(lum(t),.02); gr=ndimage.gaussian_filter(lt,45); alvo_=np.median(lt[L==1]); t=t*((gr/alvo_)**-r.get('uniforme',.65))[...,None]; calca=np.clip(t*hexa(r.get('jeans','#ffffff'))*r.get('luz_jeans',1)*(1+(s-1)*.5),0,1); g=lum(calca)[...,None]; calca=g+(calca-g)*r.get('sat_jeans',.6)
    return np.clip(np.where((L==1)[...,None],calca,topo),0,1),(L,lab)
def cabelo(p,o):
    m=o['material']; t=tex(m['diffuse'],'RGBA'); d=tex(m.get('dye',m['diffuse']),'RGBA',t.shape[0])
    l=lum(d) if p.get('fio')!='foto' else lum(t); o_=t[...,3]>.3; ml=ndimage.gaussian_filter(l*o_,25)/np.maximum(ndimage.gaussian_filter(o_.astype(np.float32),25),.05); l=(l/np.maximum(ml,.02))**p.get('fios',1.5)*(ml/np.maximum(np.median(l[o_]),.02))**.5; c=hexa(p['cor_cabelo'])*np.clip(l,.25,p.get('brilho_cabelo',2.0))[...,None]**p.get('contraste_cabelo',.8)
    a=t[...,3:4]; return np.concatenate([np.clip(c,0,1),a],2)
# ---------- malha
def separa(P,W,T,TU,UV_):
    ch=np.stack([T.ravel(),TU.ravel()],1); u,i=np.unique(ch,axis=0,return_inverse=True); return P[u[:,0]],W[u[:,0]],UV_[u[:,1]],i.reshape(-1,3)
def pessoa(p,saida,rel=print):
    V=morfar(p)
    ro=item('outfits',p['roupa']['modelo']); te=item('shoes',p['tenis']['modelo']); ca=item('hair',p['cabelo']) if p.get('cabelo') else None
    J0=juntas(V); pr=peca(ro['file'],V); pr['cintura']=J0['pelvis'][0][1]; pt=peca(te['file'],V)
    apaga=set(pr['apaga'])|set(pt['apaga']); vis=np.ones(len(V),bool); vis[list(apaga)]=False
    if p.get('decote'): # o peito aparece no V da gola: volta a pele, 3 mm para dentro
        yn=J0['neck_01'][0][1]; q=(V[:13380,1]>yn-p['decote'])&(abs(V[:13380,0])<.75)&(V[:13380,2]>J0['neck_01'][0][2]-.2); volta=np.flatnonzero(q&~vis[:13380]); vis[volta]=True; nv=normais(V,np.r_[F[:,:3],F[:,[0,2,3]]]); V=V.copy(); V[volta]-=nv[volta]*.03
    # pele: só o que aparece e sem o interior da boca
    iv=vis[F].any(1); ilha=comp(np.r_[FUV[:,:3],FUV[:,[0,2,3]]],len(UV)); fi=ilha[FUV[:,0]]; fora=set()
    bocas=[k for k in np.unique(fi) if (fi==k).sum()<500 and V[F[fi==k]][...,1].mean()>J0['neck_01'][1][1]]; iv&=~np.isin(fi,bocas)
    pern=PESO[:,[OSSOS.index(b+'_'+l) for b in('thigh','calf','foot','ball') for l in 'lr']+[OSSOS.index('pelvis')]].sum(1); iv&=pern[F].max(1)<.35
    f=F[iv]; fu=FUV[iv]; T=np.r_[f[:,:3],f[:,[0,2,3]]]; TU=np.r_[fu[:,:3],fu[:,[0,2,3]]]
    cab=PESO[:,[OSSOS.index(b) for b in('head','neck_01')]].sum(1); eh=(cab[T].mean(1)>.5)
    N=normais(V,np.r_[F[:,:3],F[:,[0,2,3]]]); tp=pele(p,V); partes=[]
    for nome,sel,den,alvo in(('rosto',eh,1.0,p.get('t_rosto',3700)),('maos',~eh,.5,p.get('t_maos',2300))):
        partes.append(dict(n=nome,P=V,W=PESO,T=T[sel],TU=TU[sel],UV=UV,N=N,tex=np.dstack([tp,np.ones(tp.shape[:2],np.float32)]),d=den,alvo=alvo,g=0,erro=.01))
    tr,(L,lab)=roupa(p,ro,pr); partes.append(dict(n='roupa',**{k:pr[k] for k in('P','W','T','TU','UV')},N=normais(pr['P'],pr['T']),tex=np.dstack([tr,np.ones(tr.shape[:2],np.float32)]),d=p['roupa'].get('d',.42),alvo=p.get('t_roupa',4600),g=0,erro=.01))
    yb=pr['P'][:,1].min(); ok=pt['P'][pt['T']][...,1].max(1)<yb+p['tenis'].get('cano',.45); pt['T'],pt['TU']=pt['T'][ok],pt['TU'][ok]
    tt=tex(te['material']['diffuse'])
    if 'cor' in p['tenis']:
        Tt=tt.shape[0]; tu=px(pt['UV'][pt['TU']],Tt); yt=pt['P'][:,1]; bx=yt.min(); Ls=sola_reta(tu,yt[pt['T']],bx+p['tenis'].get('sola_alt',.30),Tt); l=lum(tt); lm=np.clip(l/np.median(l[Ls==2]),.3,2.2)**.32
        tt=np.where((Ls==2)[...,None],hexa(p['tenis']['cor'])*lm[...,None],hexa(p['tenis'].get('sola','#e9e6df'))*np.clip(lm,.85,1.1)[...,None]); tt=np.clip(tt,0,1)
    partes.append(dict(n='tenis',**{k:pt[k] for k in('P','W','T','TU','UV')},N=normais(pt['P'],pt['T']),tex=np.dstack([tt,np.ones(tt.shape[:2],np.float32)]),d=.42,alvo=p.get('t_tenis',1500),g=0,erro=.02))
    ol=peca('proxies/eyes_low-poly.pack',V); to=tex(item('eyes',p['olhos'])['material']['diffuse']); partes.append(dict(n='olhos',**{k:ol[k] for k in('P','W','T','TU','UV')},N=normais(ol['P'],ol['T']),tex=np.dstack([to,np.ones(to.shape[:2],np.float32)]),d=1.1,alvo=10**6,g=0,erro=.01))
    if ca:
        pc=peca(ca['file'],V); pc['W'][:]=0; pc['W'][:,OSSOS.index('head')]=1
        if p.get('cabelo_solto'): # pontas acompanham o pescoço
            q=np.clip((J0['neck_01'][1][1]-pc['P'][:,1])/1.2,0,1)*.6; pc['W'][:,OSSOS.index('head')]=1-q; pc['W'][:,OSSOS.index('neck_01')]=q
        n=normais(pc['P'],pc['T']); cc=J0['head'][0]+np.array([0,.5,0]); n=uni(n*np.sign((n*(pc['P']-cc)).sum(1,keepdims=True)+1e-9)*.4+uni(pc['P']-cc))
        partes.append(dict(n='cabelo',**{k:pc[k] for k in('P','W','T','TU','UV')},N=n,tex=cabelo(p,ca),d=p.get('d_cabelo',.5),alvo=p.get('t_cabelo',2500),g=1,erro=.05))
    y0=min(q['P'][np.unique(q['T'])][:,1].min() for q in partes)
    # simplificação
    tmp=tempfile.mkdtemp(prefix=f'firma-{p["id"]}-'); L_=[]
    for q in partes:
        P2,W2,U2,T2=separa(q['P'],np.c_[q['W'],q['N']],q['T'],q['TU'],q['UV']); q.update(P=(P2-[0,y0,0])/10,W=W2[:,:-3],N=W2[:,-3:],UV=U2,T=T2)
        q['P'].astype('<f4').tofile(f'{tmp}/{q["n"]}.pos'); np.c_[q['N'],q['UV']].astype('<f4').tofile(f'{tmp}/{q["n"]}.att'); T2.astype('<u4').tofile(f'{tmp}/{q["n"]}.idx'); np.zeros(len(P2),'u1').tofile(f'{tmp}/{q["n"]}.trava')
        L_.append(dict(n=q['n'],alvo=min(q['alvo'],len(T2)),erro=q['erro']))
    json.dump(L_,open(tmp+'/pecas.json','w')); rel(subprocess.run(['node',os.path.join(os.path.dirname(os.path.abspath(__file__)),'simp.mjs'),tmp],capture_output=True,text=True,check=True).stdout.replace('\n','; '))
    for q in partes:
        t=np.fromfile(f'{tmp}/{q["n"]}.sai','<u4').reshape(-1,3).astype(int); u,i=np.unique(t,return_inverse=True); q['T']=i.reshape(-1,3)
        for k in('P','W','N','UV'): q[k]=q[k][u]
    # atlas
    rets=[]
    for a,q in enumerate(partes):
        c=comp(q['T'],len(q['P'])); 
        # vértices no mesmo ponto de UV são a mesma ilha
        _,iu=np.unique(np.round(q['UV'],5),axis=0,return_inverse=True); iu=iu.ravel(); c=comp(iu[q['T']],iu.max()+1)[iu]
        ids=np.unique(c); bb={k:np.r_[q['UV'][c==k].min(0),q['UV'][c==k].max(0)] for k in ids}; pai={k:k for k in ids}
        def ach(k):
            while pai[k]!=k:k=pai[k]
            return k
        mud=True
        while mud:
            mud=False; ks=sorted({ach(k) for k in ids})
            for i,k in enumerate(ks):
                for l in ks[i+1:]:
                    if ach(k)==ach(l): continue
                    A_,B_=bb[k],bb[l]; w=np.minimum(A_[2:],B_[2:])-np.maximum(A_[:2],B_[:2])
                    if (w>0).all() and w.prod()>.5*min((A_[2:]-A_[:2]).prod(),(B_[2:]-B_[:2]).prod()): pai[l]=k; bb[k]=np.r_[np.minimum(A_[:2],B_[:2]),np.maximum(A_[2:],B_[2:])]; mud=True
        c=np.array([ach(k) for k in c]); q['c']=c
        for k in np.unique(c):
            t=q['T'][c[q['T'][:,0]]==k]; 
            if not len(t): continue
            e=lambda X:np.linalg.norm(np.cross(np.c_[X[t[:,1]]-X[t[:,0]],np.zeros((len(t),3-X.shape[1]))],np.c_[X[t[:,2]]-X[t[:,0]],np.zeros((len(t),3-X.shape[1]))]),axis=1).sum()
            es=np.sqrt(e(q['P'])/max(e(q['UV']),1e-9)); es=min(es,3.0) if q['n']!='cabelo' else min(es,p.get('max_cabelo',.7)); rets.append([a,k,bb[k],es*q['d']*1400])
    lo,hi=.1,3; PAD=3
    def tenta(s):
        R=[(int(np.ceil((b[2]-b[0])*d*s))+2*PAD,int(np.ceil((b[3]-b[1])*d*s))+2*PAD) for _,_,b,d in rets]
        for alg in(rectpack.MaxRectsBssf,rectpack.MaxRectsBaf,rectpack.MaxRectsBlsf):
            pk=rectpack.newPacker(rotation=False,pack_algo=alg); [pk.add_rect(w,h,i) for i,(w,h) in enumerate(R)]; pk.add_bin(ATLAS,ATLAS); pk.pack(); l=pk.rect_list()
            if len(l)==len(R): return {i:(x,y,w,h) for _,x,y,w,h,i in l}
    for _ in range(14):
        m=(lo+hi)/2; 
        if tenta(m): lo=m
        else: hi=m
    R=tenta(lo); at=np.zeros((ATLAS,ATLAS,4),np.float32); at[...,3]=1; rel(f'escala do atlas {lo:.2f}, {len(rets)} ilhas')
    for i,(a,k,b,d) in enumerate(rets):
        q=partes[a]; x,y,w,h=R[i]; tx=q['tex']; Tt=tx.shape[0]; sx,sy=(b[2]-b[0])/(w-2*PAD),(b[3]-b[1])/(h-2*PAD)
        caixa=[(b[0]-PAD*sx)*Tt,(1-b[3]-PAD*sy)*Tt,(b[2]+PAD*sx)*Tt,(1-b[1]+PAD*sy)*Tt]; x0,y0_,x1,y1=int(np.floor(caixa[0]))-2,int(np.floor(caixa[1]))-2,int(np.ceil(caixa[2]))+2,int(np.ceil(caixa[3]))+2
        yy=np.clip(np.arange(y0_,y1),0,Tt-1); xx=np.clip(np.arange(x0,x1),0,Tt-1); rec=tx[yy][:,xx].copy()
        t=q['T'][q['c'][q['T'][:,0]]==k]; im=Image.new('L',(rec.shape[1],rec.shape[0]),0); dr=ImageDraw.Draw(im)
        for tri in px(q['UV'][t],Tt)-[x0,y0_]: dr.polygon([tuple(z) for z in tri],fill=255,outline=255)
        m=np.asarray(im)>0
        if q['g']==1: m&=rec[...,3]>.25
        if m.any(): j=ndimage.distance_transform_edt(~m,return_distances=False,return_indices=True); rgb=rec[...,:3][j[0],j[1]]; rec[...,:3]=rgb
        ch=[np.asarray(Image.fromarray(rec[...,z]).resize((w,h),Image.LANCZOS if q['g']==0 else Image.BOX,box=(caixa[0]-x0,caixa[1]-y0_,caixa[2]-x0,caixa[3]-y0_))) for z in range(4)]; at[y:y+h,x:x+w]=np.clip(np.stack(ch,-1),0,1)
        s_=q['c']==k; uv=q['UV'][s_]; q.setdefault('uv',np.zeros((len(q['P']),2)))[s_]=np.stack([x+PAD+(uv[:,0]-b[0])/sx,y+PAD+(b[3]-uv[:,1])/sy],1)/ATLAS
    im=Image.fromarray((at*255+.5).astype('u1'),'RGBA'); im.save(f'{tmp}/atlas.png'); bf=io.BytesIO(); im.save(bf,'WEBP',quality=p.get('q',86),method=6,alpha_quality=80,exact=True)
    J={b:tuple((x-[0,y0,0])/10 for x in J0[b]) for b in OSSOS}; from quadros import quadros
    escreve(saida,p,partes,J,quadros({b:J[b][0] for b in OSSOS}|{'_ponta_'+b:J[b][1] for b in OSSOS}),bf.getvalue()); tris=sum(len(q['T']) for q in partes); P=np.concatenate([q['P'] for q in partes[:5]]); al=partes[0]['P'][:,1].max()
    k=partes[0]; queixo=None
    rel(f"{p['id']}: {tris} triângulos, {sum(len(q['P']) for q in partes)} vértices, textura {len(bf.getvalue())//1024} KB, arquivo {os.path.getsize(saida)//1024} KB, altura {al:.3f}")
    return dict(altura=al,tris=tris,J=J,partes=partes)
def escreve(f,p,partes,J,Fr,img):
    j=dict(asset=dict(version='2.0',generator='Firma'),extensionsUsed=['EXT_texture_webp','KHR_mesh_quantization'],extensionsRequired=['EXT_texture_webp','KHR_mesh_quantization'],scene=0,scenes=[dict(nodes=[0])],bufferViews=[],accessors=[]); b=bytearray()
    def bv(d,alvo=None,stride=None):
        while len(b)%4: b.append(0)
        v=dict(buffer=0,byteOffset=len(b),byteLength=len(d)); alvo and v.update(target=alvo); stride and v.update(byteStride=stride); b.extend(d); j['bufferViews'].append(v); return len(j['bufferViews'])-1
    def ac(a,ct,tp,alvo=34962,norm=False,stride=None,mm=False):
        d=dict(bufferView=bv(a.tobytes(),alvo,stride),componentType=ct,count=len(a),type=tp); norm and d.update(normalized=True); mm and d.update(min=[float(x) for x in a.min(0)],max=[float(x) for x in a.max(0)]); j['accessors'].append(d); return len(j['accessors'])-1
    nos=[dict(name=p['id'],children=[1,2]),dict(name='corpo',mesh=0,skin=0),dict(name='root',children=[])]; ix={'root':2}
    for o in OSSOS: ix[o]=len(nos); nos.append(dict(name=o))
    ib=np.tile(np.eye(4),(len(OSSOS),1,1))
    for k,o in enumerate(OSSOS):
        pa=PAI[o]; R=Fr[o]; h=J[o][0]; Rp=Fr[pa] if pa else np.eye(3); hp=J[pa][0] if pa else np.zeros(3)
        nos[ix[o]].update(translation=[float(x) for x in Rp.T@(h-hp)],rotation=[float(x) for x in m2q(Rp.T@R)]); nos[ix[pa] if pa else 2].setdefault('children',[]).append(ix[o]); ib[k,:3,:3]=R.T; ib[k,:3,3]=-R.T@h
    prim=[]
    for g in(0,1):
        qs=[q for q in partes if q['g']==g]
        if not qs: continue
        o=np.cumsum([0]+[len(q['P']) for q in qs]); P=np.concatenate([q['P'] for q in qs]).astype('<f4'); N=np.concatenate([q['N'] for q in qs]); U=np.concatenate([q['uv'] for q in qs]); W=np.concatenate([q['W'] for q in qs]); T=np.concatenate([q['T']+o[i] for i,q in enumerate(qs)])
        s=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,s,1); w/=w.sum(1,keepdims=True); wi=np.floor(w*255).astype(int); wi[:,0]+=255-wi.sum(1); s=np.where(wi>0,s,0)
        n4=np.zeros((len(P),4),'i1'); n4[:,:3]=np.round(uni(N)*127)
        prim.append(dict(attributes=dict(POSITION=ac(P,5126,'VEC3',mm=True),NORMAL=ac(n4,5120,'VEC3',norm=True,stride=4),TEXCOORD_0=ac(np.round(np.clip(U,0,1)*65535).astype('<u2'),5123,'VEC2',norm=True),JOINTS_0=ac(s.astype('u1'),5121,'VEC4'),WEIGHTS_0=ac(wi.astype('u1'),5121,'VEC4',norm=True)),indices=ac(T.astype('<u2').ravel(),5123,'SCALAR',34963),material=g))
    j['meshes']=[dict(name='corpo',primitives=prim)]; j['nodes']=nos
    j['skins']=[dict(name='esqueleto',joints=[ix[o] for o in OSSOS],skeleton=2,inverseBindMatrices=ac(np.swapaxes(ib,1,2).astype('<f4').reshape(-1,16),5126,'MAT4',None))]
    j['images']=[dict(name='atlas',mimeType='image/webp',bufferView=bv(img))]; j['samplers']=[dict(magFilter=9729,minFilter=9987,wrapS=33071,wrapT=33071)]; j['textures']=[dict(sampler=0,extensions=dict(EXT_texture_webp=dict(source=0)))]
    j['materials']=[dict(name='pele-e-roupa',pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicFactor=0,roughnessFactor=.82))]
    if len(prim)>1: j['materials'].append(dict(name='cabelo',alphaMode='MASK',alphaCutoff=.4,doubleSided=True,pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicFactor=0,roughnessFactor=.88)))
    while len(b)%4: b.append(0)
    j['buffers']=[dict(byteLength=len(b))]; js=json.dumps(j,separators=(',',':'),ensure_ascii=False).encode(); js+=b' '*(-len(js)%4)
    open(f,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(js)+len(b))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(b),b'BIN\0')+bytes(b))
