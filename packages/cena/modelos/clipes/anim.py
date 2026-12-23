# Leva as animações para as pessoas: rotação de mundo relativa ao descanso, com pernas (e braços, ao digitar) resolvidas por pessoa.
import sys, json, struct, hashlib, os, numpy as np
from glb import *; from corpo import OSSOS, PAI; from quadros import quadros, base; from packs import MATERIAIS
H=MATERIAIS+'mesh2motion/'; ASSENTO=.51; MESA=.75; TECLA=dict(z=.48,y=.768)
u=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
_g=Glb(H+'base.glb'); _W=_g.mundo()[0]; PF={n:_W[i,:3,3] for n,i in _g.nome.items() if n}; FF=quadros(PF,True)
def rx(a): c,s=np.cos(a),np.sin(a); z,o=np.zeros_like(c),np.ones_like(c); return np.stack([o,z,z,z,c,-s,z,s,c],-1).reshape(np.shape(a)+(3,3))
def ry(a): c,s=np.cos(a),np.sin(a); z,o=np.zeros_like(c),np.ones_like(c); return np.stack([c,z,s,z,o,z,-s,z,c],-1).reshape(np.shape(a)+(3,3))
def rz(a): c,s=np.cos(a),np.sin(a); z,o=np.zeros_like(c),np.ones_like(c); return np.stack([c,-s,z,s,c,z,z,z,o],-1).reshape(np.shape(a)+(3,3))
def fonte(arq,fps=15,volta=False,ini=0,fim=None):
    g=Glb(H+arq+'.glb'); D=(fim or g.dur())-ini; n=max(2,round(D*fps)+1); T=np.linspace(0,D,n); W=g.mundo(T+ini)
    R={b:u2(W[:,g.nome[b],:3,:3])@_W[_g.nome[b],:3,:3].T@FF[b] for b in OSSOS}; P={b:W[:,g.nome[b],:3,3] for b in OSSOS}
    return dict(T=T,R=R,P=P,D=D)
def fecha(s):
    n=len(s['T']); w=(np.arange(n)/(n-1))[:,None]; e=0
    for b in OSSOS:
        q=m2q(s['R'][b][0]@s['R'][b][-1].T); q=q*(1 if q[3]>=0 else -1); an=2*np.arccos(min(1,q[3])); e=max(e,np.degrees(an)); ei=q[:3]/max(np.linalg.norm(q[:3]),1e-9); h=w*an/2; s['R'][b]=q2m(np.c_[ei*np.sin(h),np.cos(h)])@s['R'][b]; s['P'][b]=s['P'][b]+w*(s['P'][b][0]-s['P'][b][-1])
    s['sobra']=e; return s
def u2(M): return M/np.linalg.norm(M,axis=-2,keepdims=True)
_W[:,:3,:3]=u2(_W[:,:3,:3])
def pessoa_do_glb(f):
    g=Glb(f); W=g.mundo()[0]; P={b:W[g.nome[b],:3,3] for b in OSSOS}; F={b:W[g.nome[b],:3,:3] for b in OSSOS}
    ch=[]
    for pr in g.j['meshes'][0]['primitives'][:1]: a=pr['attributes']; ch=[g.acc(a[k]) for k in('POSITION','JOINTS_0','WEIGHTS_0')]
    ordem=[g.j['nodes'][i]['name'] for i in g.j['skins'][0]['joints']]; return dict(P=P,F=F,malha=ch,ordem=ordem,id=g.j['nodes'][0]['name'])
def pele_em(p,R,X,i): # LBS num quadro
    v,j,w=p['malha']; o=np.zeros_like(v,dtype=float)
    for k in range(4):
        A=np.stack([R[b][i]@p['F'][b].T for b in p['ordem']]); t=np.stack([X[b][i] for b in p['ordem']])-np.einsum('nij,nj->ni',A,np.stack([p['P'][b] for b in p['ordem']]))
        o+=w[:,k:k+1]*(np.einsum('nij,nj->ni',A[j[:,k].astype(int)],v)+t[j[:,k].astype(int)])
    return o
def ik(a,alvo,l1,l2,polo):
    d=alvo-a; L=np.linalg.norm(d,axis=1,keepdims=True); L2=np.clip(L,abs(l1-l2)+1e-4,(l1+l2)*.9985); e=d/L; x=(l1*l1-l2*l2+L2*L2)/(2*L2); h=np.sqrt(np.maximum(l1*l1-x*x,0)); q=polo-a; q=u(q-(q*e).sum(1,keepdims=True)*e); m=a+e*x+q*h; return m,a+e*L2
def basev(d,s): y=u(d); z=u(s-(s*y).sum(1,keepdims=True)*y); return np.stack([np.cross(y,z),y,z],-1)
FILHO={'upperarm':'lowerarm','lowerarm':'hand','thigh':'calf','calf':'foot'}
def aplicar(s,p,maos=None,sentado=None,desloca=None,gira=None,sobe=None):
    n=len(s['T']); R={b:s['R'][b].copy() for b in OSSOS}; P0=p['P']; X={}
    if gira:
        for b,M in gira.items(): R[b]=M@R[b]
    hs=(s['P']['thigh_l']+s['P']['thigh_r'])/2; h0=(PF['thigh_l']+PF['thigh_r'])/2; q0=(P0['thigh_l']+P0['thigh_r'])/2; k=(q0[1]-P0['foot_l'][1])/(h0[1]-PF['foot_l'][1])
    hc=hs*k; hc[:,1]=P0['foot_l'][1]+(hs[:,1]-PF['foot_l'][1])*k
    if sentado is not None: # 0 em pé .. 1 sentado: corrige a altura do quadril para o assento
        hc[:,1]+=sentado['dy']*sentado['w']
    dz=desloca*k if desloca is not None else 0; hc[:,2]+=dz
    def corpo():
        X['pelvis']=hc-np.einsum('nij,j->ni',R['pelvis'],q0-P0['pelvis'])
        for b in OSSOS:
            a=PAI[b]
            if a: X[b]=X[a]+np.einsum('nij,j->ni',R[a],p['F'][a].T@(P0[b]-P0[a]))
    corpo()
    for l in'lr':
        l1,l2=[np.linalg.norm(P0[a+'_'+l]-P0[b+'_'+l]) for a,b in(('calf','thigh'),('foot','calf'))]
        al=s['P']['foot_'+l]*k; al[:,1]=P0['foot_l'][1]+(s['P']['foot_'+l][:,1]-PF['foot_l'][1])*k; al[:,2]+=dz
        jo=s['P']['calf_'+l]-s['P']['thigh_'+l]+X['thigh_'+l]+(0 if sentado is None else sentado['w'][:,None]*np.array([0,.25,0])); j,t=ik(X['thigh_'+l],al,l1,l2,jo)
        R['thigh_'+l]=basev(j-X['thigh_'+l],R['thigh_'+l][:,:,2]); R['calf_'+l]=basev(t-j,R['calf_'+l][:,:,2])
    if sobe: # levanta o punho para a mão pousar na coxa
        corpo()
        for l in'lr':
            l1,l2=[np.linalg.norm(P0[a+'_'+l]-P0[b+'_'+l]) for a,b in(('lowerarm','upperarm'),('hand','lowerarm'))]; o=X['upperarm_'+l]; d=np.zeros_like(o); d[:,1]=sobe[l]*sentado['w']; q=1 if l=='l' else -1; d[:,0]=q*.01*sentado['w']
            j,t=ik(o,X['hand_'+l]+d,l1,l2,X['lowerarm_'+l]+np.array([q*.10,0,-.05])*sentado['w'][:,None]); R['upperarm_'+l]=basev(j-o,R['upperarm_'+l][:,:,2]); R['lowerarm_'+l]=basev(t-j,R['lowerarm_'+l][:,:,2])
    if maos:
        corpo()
        for l in'lr':
            m=maos[l]; l1,l2=[np.linalg.norm(P0[a+'_'+l]-P0[b+'_'+l]) for a,b in(('lowerarm','upperarm'),('hand','lowerarm'))]; o=X['upperarm_'+l]; j,t=ik(o,m['punho'],l1,l2,o+m['cotovelo']); f,g=j-o,t-j
            z=np.cross(f,g); R['upperarm_'+l]=basev(f,z); R['lowerarm_'+l]=basev(g,z); R['hand_'+l]=m['R']
            for b,M in m['dedos'].items(): R[b]=m['R']@M
    for l in'lr': # divide a torção do punho com o antebraço
        A,B,A0,B0=R['lowerarm_'+l],R['hand_'+l],p['F']['lowerarm_'+l],p['F']['hand_'+l]
        def tor(A,B): v=np.einsum('...ji,...j->...i',A,B[...,:,2]); return np.arctan2(v[...,0],v[...,2])
        t=tor(A,B)-tor(A0,B0); t=(t+np.pi)%(2*np.pi)-np.pi; R['lowerarm_'+l]=A@ry(t*.55)
    corpo(); return R,X
def assento_dy(s,p,i,**k): # quanto subir para a roupa encostar no assento
    n=len(s['T']); w=k.pop('w'); dy=0
    for _ in range(3):
        R,X=aplicar(s,p,sentado=dict(dy=dy,w=w),**k); v=pele_em(p,R,X,i); c=(X['thigh_l'][i]+X['thigh_r'][i])/2; z=(abs(v[:,0]-c[0])<.2)&(abs(v[:,2]-c[2])<.16)&(v[:,1]<c[1]+.05); dy+=ASSENTO-.012-np.percentile(v[z][:,1],3)
    return dy
# ---------- digitar com as duas mãos
FP={}
def digitando(p,T,D):
    FP or FP.update(p['F'])
    rg=np.random.default_rng(11); n=len(T); on=lambda f,ph=0:np.sin(2*np.pi*(f*T/D)+ph); M={}
    for l,s in(('l',1),('r',-1)):
        F=FP; h=F['hand_'+l]; de={}
        yaw,rol=np.radians(12)*s,np.radians(9)*s; R=ry(np.full(n,-yaw)+np.radians(2)*on(2,s))@rx(np.radians(86+1.2*on(3,s*2)))@ry(np.zeros(n)+np.pi)  # Y para a frente, Z (dorso) para cima
        R=R@ry(np.full(n,-rol)); 
        for d,a in(('index',(20,30,18)),('middle',(24,34,20)),('ring',(24,34,20)),('pinky',(18,30,18)),('thumb',(6,8,10))):
            toque=np.zeros(n); t=rg.uniform(0,.5)
            while t<D-.35:
                toque+=np.exp(-((T-t)/.065)**2); t+=rg.exponential({'index':.55,'middle':.7,'ring':.9,'pinky':1.3,'thumb':1.1}[d])+.22
            lado={'index':-3,'middle':0,'ring':3,'pinky':7,'thumb':0}[d]*s; ac=0; C=np.eye(3)
            base0=h.T@F[f'{d}_01_{l}'] if d=='thumb' else np.eye(3)
            for k in(1,2,3):
                if d=='thumb': de[f'{d}_0{k}_{l}']=(h.T@F[f'{d}_0{k}_{l}'])@rx(-np.radians(np.full(n,a[k-1]*.5)+(toque*0 if k==1 else 0)))
                else:
                    ac=ac+np.full(n,a[k-1])+(toque*16 if k==1 else 0)-(3*on(1,ord(d[0])) if k==1 else 0); de[f'{d}_0{k}_{l}']=rz(np.radians(np.full(n,float(-lado))))@rx(-np.radians(ac))
        # ponta do dedo médio na fileira do meio: acha o punho a partir da mão
        P=p['P']; q=h.T@(P['middle_01_'+l]-P['hand_'+l]); v=np.einsum('nij,j->ni',R,q)
        for k in(1,2,3): c=np.linalg.norm(P[f'middle_0{min(k+1,3)}_{l}']-P[f'middle_0{k}_{l}']) if k<3 else .024; v=v+np.einsum('nij,j->ni',R@de[f'middle_0{k}_{l}'].mean(0)[None],np.array([0,c,0]))
        alvo=np.stack([s*.062+.007*on(1,s)+.004*on(3),np.full(n,TECLA['y']+.013)+.0015*on(5,s),np.full(n,TECLA['z']+.004)+.005*on(2,s*2)],1); M[l]=dict(R=R,punho=alvo-v,dedos=de,cotovelo=np.array([s*.42,-1,-.35]))
    return M
def acoes():
    A={}; on=lambda T,D,f,ph=0:np.sin(2*np.pi*(f*T/D)+ph)
    def dig(p):
        s=fonte('sitting-idle',20); D=4.0; n=49; T=np.linspace(0,D,n); s=dict(T=T,D=D,R={b:np.repeat(s['R'][b][:1],n,0) for b in OSSOS},P={b:np.repeat(s['P'][b][:1],n,0) for b in OSSOS})
        s['P']['foot_l'][:,2]+=.03; s['P']['foot_r'][:,2]-=.05
        g={}; r=np.radians; e=on
        # tronco quase reto, olhar no monitor, respiração leve
        for b,a in(('pelvis',2),('spine_01',3),('spine_02',5),('spine_03',7),('neck_01',10),('head',5)): g[b]=ry(r(1.2 if b in('neck_01','head') else .5)*e(T,D,1,.7))@rx(r(np.full(n,float(a))+(.7 if 'spine' in b else 1.1)*e(T,D,1 if 'spine' in b else 2,.4)))
        for b in g: s['R'][b]=np.tile(np.eye(3),(n,1,1))
        for l,q in(('l',1),('r',-1)): s['R']['clavicle_'+l]=g['spine_03']@ry(np.full(n,-q*r(5)))@rz(np.full(n,q*r(2)))
        k=dict(gira=g,w=np.ones(n)); hc=(s['P']['thigh_l'][-1,2]+s['P']['thigh_r'][-1,2])/2; k['desloca']=-hc; dy=assento_dy(s,p,0,**k); k.pop('w'); return s,aplicar(s,p,maos=digitando(p,T,D),sentado=dict(dy=dy,w=np.ones(n)),**k)
    A['digitando']=dig
    def pe(arq,fps=12,ini=0,fim=None):
        return lambda p:(lambda s:(s,aplicar(s,p)))(fecha(fonte(arq,fps,ini=ini,fim=fim)))
    def senta(arq,fps=12,quando=None):
        def f(p):
            s=fonte(arq,fps); s=fecha(s) if quando is None else s; y=(s['P']['thigh_l'][:,1]+s['P']['thigh_r'][:,1])/2; z=(s['P']['thigh_l'][:,2]+s['P']['thigh_r'][:,2])/2; i={None:0,'fim':-1,'ini':0}[quando]; i=len(y)-1 if i==-1 else i
            w=np.ones(len(y)) if quando is None else np.clip((y.max()-y)/(y.max()-y[i]),0,1); w=w*w*(3-2*w); k=dict(desloca=-z[i]); dy=assento_dy(s,p,i,w=w,**k); sd=dict(dy=dy,w=w)
            if 'talking' in arq: return s,aplicar(s,p,sentado=sd,**k)
            sb=dict(l=0.,r=0.)
            for _ in range(3): # superfície da coxa embaixo da mão, no quadro sentado
                R,X=aplicar(s,p,sentado=sd,sobe=sb,**k); v=pele_em(p,R,X,i); dono=np.array(p['ordem'])[p['malha'][1][np.arange(len(v)),p['malha'][2].argmax(1)].astype(int)]
                for l in'lr':
                    cx=v[np.isin(dono,['thigh_'+l,'pelvis','calf_'+l])]; mv=v[np.array([str(o).endswith('_'+l) and str(o)[:3] in('han','ind','mid','rin','pin','thu') for o in dono])]; fal=[]
                    for q in mv[::9]:
                        z=np.hypot(cx[:,0]-q[0],cx[:,2]-q[2])<.03
                        if z.any(): fal.append(cx[z][:,1].max()-q[1])
                    if fal: sb[l]=np.clip(sb[l]+np.percentile(fal,92)+.002,-.05,.2)
            return s,aplicar(s,p,sentado=sd,sobe=sb,**k)
        return f
    A['em-pe']=pe('idle-subtle',10); A['andar']=pe('walk-relaxed',20); A['sentado']=senta('sitting-idle',10); A['acenar']=pe('help-one-arm',15); A['ouvindo']=pe('idle-listening',10); A['em-pe-falando']=pe('idle-talking',12)
    A['sentar']=senta('sitting-enter',18,'fim'); A['levantar']=senta('sitting-exit',18,'ini'); A['sentado-falando']=senta('sitting-talking',12); A['telefone']=pe('idle-talkingphone',10); A['andar-carregando']=pe('walk-carry',18)
    return A
# ---------- grava uma ação para todas as pessoas, dividindo as trilhas iguais
def grava(f,nome,lista):
    b=bytearray(); j=dict(asset=dict(version='2.0',generator='Firma'),scene=0,scenes=[dict(nodes=[0])],bufferViews=[dict(buffer=0,byteLength=0)],accessors=[],animations=[]); mapa={}
    def ac(a,ct,tp,norm=False,mm=False):
        k=hashlib.md5(a.tobytes()+tp.encode()).hexdigest()
        if k not in mapa:
            while len(b)%4: b.append(0)
            d=dict(bufferView=0,byteOffset=len(b),componentType=ct,count=len(a),type=tp); norm and d.update(normalized=True); mm and d.update(min=[float(a.min())],max=[float(a.max())]); b.extend(a.tobytes()); j['accessors'].append(d); mapa[k]=len(j['accessors'])-1
        return mapa[k]
    nos=[dict(name='root',children=[1])]; ix={o:i+1 for i,o in enumerate(OSSOS)}
    for o in OSSOS: nos.append(dict(name=o)); PAI[o] and nos[ix[PAI[o]]].setdefault('children',[]).append(ix[o])
    j['nodes']=nos
    for p,(s,(R,X)) in lista:
        an=dict(name=f'{nome}-{p["id"]}',samplers=[],channels=[]); T=s['T'].astype('<f4'); t=ac(T,5126,'SCALAR',mm=True)
        def tr(o,cam,v,ct,tp,norm,tol):
            if abs(v-v[0]).max()<=tol: v=v[:1]; ti=ac(np.zeros(1,'<f4'),5126,'SCALAR',mm=True)
            else: ti=t
            an['samplers'].append(dict(input=ti,output=ac(v,ct,tp,norm))); an['channels'].append(dict(sampler=len(an['samplers'])-1,target=dict(node=ix[o],path=cam)))
        for o in OSSOS:
            L=np.einsum('nji,njk->nik',R[PAI[o]],R[o]) if PAI[o] else R[o]; q=m2q(L)
            for i in range(1,len(q)):
                if q[i]@q[i-1]<0: q[i]*=-1
            tr(o,'rotation',np.round(q*32767).astype('<i2'),5122,'VEC4',True,24)
        tr('pelvis','translation',np.round(X['pelvis'],4).astype('<f4'),5126,'VEC3',False,2e-4); j['animations'].append(an)
    while len(b)%4: b.append(0)
    j['bufferViews'][0]['byteLength']=len(b); j['buffers']=[dict(byteLength=len(b))]; js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*(-len(js)%4)
    open(f,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(js)+len(b))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(b),b'BIN\0')+bytes(b)); print(nome,f'{lista[0][1][0]["D"]:.2f}s',len(j['accessors']),'trilhas',os.path.getsize(f)//1024,'KB')
if __name__=='__main__':
    from gente import G; from pastas import ASSETS as S
    ps=[pessoa_do_glb(S+g['id']+'.glb') for g in G]; A=acoes()
    for n,f in A.items():
        if len(sys.argv)>1 and n not in sys.argv[1:]: continue
        grava(S+f'{n}.glb',n,[(p,f(p)) for p in ps])
