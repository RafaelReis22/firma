# Clipes de lazer e academia, no mesmo formato dos outros: um por pessoa. Uso: vida.py [ação ...]
# Mãos e pés são presos ao equipamento; as medidas são relativas a quem faz (x = esquerda, z = frente, chão = 0).
import sys; from anim import *
r=np.radians
def dedos(n,l,F,grau=1.): # punho fechado em volta de um cabo
    de={}; h=F['hand_'+l]
    for d in('index','middle','ring','pinky'):
        ac=0
        for k,a in zip((1,2,3),(62,84,52)): ac+=a*grau; de[f'{d}_0{k}_{l}']=rx(-r(np.full(n,float(ac))))
    for k,a in zip((1,2,3),(12,24,30)): de[f'thumb_0{k}_{l}']=(h.T@F[f'thumb_0{k}_{l}'])@rx(-r(np.full(n,a*grau)))
    return de
def mao(p,l,cabo,y,z,cot,grau=1.): # cabo: ponto que a palma segura; y: rumo dos dedos; z: rumo do dorso
    n=len(cabo); R=basev(np.broadcast_to(y,(n,3)).astype(float),np.broadcast_to(z,(n,3)).astype(float)); return dict(R=R,punho=cabo-R[:,:,1]*.082+R[:,:,2]*.030,dedos=dedos(n,l,p['F'],grau),cotovelo=np.array(cot,float))
def parado(D,n,arq='idle-subtle'): # quadro único repetido
    s=fonte(arq,10); return dict(T=np.linspace(0,D,n),D=D,R={b:np.repeat(s['R'][b][:1],n,0) for b in OSSOS},P={b:np.repeat(s['P'][b][:1],n,0) for b in OSSOS})
def tronco(s,g): # troca o tronco inteiro pelas rotações dadas
    n=len(s['T'])
    for b in('pelvis','spine_01','spine_02','spine_03','neck_01','head'):
        s['R'][b]=g[b]
    for l,q in(('l',1),('r',-1)): s['R']['clavicle_'+l]=g['spine_03']@rz(np.full(n,q*r(2)))
def zerar(s,p): # põe o quadril em z = 0
    return -((s['P']['thigh_l'][0,2]+s['P']['thigh_r'][0,2])/2)
V=lambda *a:np.stack(np.broadcast_arrays(*[np.asarray(x,float) for x in a]),-1)
def correr(p): s=fecha(fonte('jog',20)); return s,aplicar(s,p)
def pedalar(p):
    D=1.0; n=21; s=parado(D,n,'sitting-idle'); w=2*np.pi*s['T']/D; k=lambda a:rx(r(np.full(n,float(a)))+r(1.2)*np.sin(2*w))
    tronco(s,dict(pelvis=k(16),spine_01=k(24),spine_02=k(30),spine_03=k(34),neck_01=k(18),head=k(8)))
    f=(p['P']['thigh_l'][1]-p['P']['foot_l'][1])/(PF['thigh_l'][1]-PF['foot_l'][1])
    for l,ph,q in(('l',0,1),('r',np.pi,-1)): # pedivela de 0,17 m em volta de (0,34 à frente; 0,36 do chão)
        s['P']['foot_'+l]=V(q*.10,.36+.10+.17*np.sin(-w+ph),.34-.10+.17*np.cos(-w+ph))/f; s['P']['foot_'+l][:,1]+=PF['foot_l'][1]-p['P']['foot_l'][1]/f; s['R']['foot_'+l]=rx(r(8)+r(12)*np.sin(-w+ph)); s['R']['ball_'+l]=s['R']['foot_'+l]
        s['P']['calf_'+l]=s['P']['thigh_'+l]+np.array([q*.02,.25,.4])
    quadril=.93; dz=zerar(s,p)
    def faz(dy): return aplicar(s,p,sentado=dict(dy=dy,w=np.ones(n)),desloca=np.full(n,dz/1.),maos={l:mao(p,l,V(np.full(n,q*.20),1.08,.52),(0,-.35,1),(0,1,.35),(q*.35,-1,-.2)) for l,q in(('l',1),('r',-1))})
    _,X=faz(0.); y=(X['thigh_l'][0,1]+X['thigh_r'][0,1])/2; return s,faz(quadril-y)
def rosca(sentada):
    def f(p):
        D=3.2; n=33; s=parado(D,n,'sitting-idle' if sentada else 'idle-subtle'); t=s['T']/D; c=.5-.5*np.cos(2*np.pi*t); c=c*c*(3-2*c); k=lambda a,b=0:rx(r(a+b*c)); tronco(s,dict(pelvis=k(2,-1),spine_01=k(3,-2),spine_02=k(4,-3),spine_03=k(5,-4),neck_01=k(6,-2),head=k(4)))
        kw={}; 
        if sentada: kw=dict(desloca=np.full(n,zerar(s,p))); dy=assento_dy(s,p,0,w=np.ones(n),**kw); kw['sentado']=dict(dy=dy,w=np.ones(n))
        _,X=aplicar(s,p,**kw); m={}
        for l,q in(('l',1),('r',-1)):
            o=X['upperarm_'+l]; L=np.linalg.norm(p['P']['lowerarm_'+l]-p['P']['upperarm_'+l]); A=np.linalg.norm(p['P']['hand_'+l]-p['P']['lowerarm_'+l]); cot=o+V(q*.035,-L*np.cos(r(6)+r(14)*c),L*np.sin(r(2)+r(18)*c)); an=r(14)+r(118)*c # do braço esticado até perto do ombro
            pu=cot+(A+.0)*V(q*.02,-np.cos(an),np.sin(an)); y=pu-cot; y=u(y); z=np.cross(y,np.array([1.,0,0])) # palma para cima: dorso para baixo e para a frente
            R=basev(y,z); m[l]=dict(R=R,punho=pu,dedos=dedos(n,l,p['F']),cotovelo=np.array([q*.12,-1,-.25]))
        return s,aplicar(s,p,maos=m,**kw)
    return f
def alongar(p): # mãos dadas no alto, inclina para um lado e para o outro
    D=8.0; n=49; s=parado(D,n); t=s['T']/D; a=np.sin(2*np.pi*t); a=np.sign(a)*np.abs(a)**.6; k=lambda g:rz(r(-g*a)); f=(p['P']['thigh_l'][1]-p['P']['foot_l'][1])/(PF['thigh_l'][1]-PF['foot_l'][1])
    tronco(s,dict(pelvis=k(2),spine_01=k(7),spine_02=k(14),spine_03=k(21),neck_01=k(22),head=k(24)))
    for l,q in(('l',1),('r',-1)): s['P']['foot_'+l][:,0]=q*.20/f; s['P']['calf_'+l][:,0]=q*.16/f
    for b in('thigh_l','thigh_r'): s['P'][b]=s['P'][b]+V(-.05*a,-.02+0*a,0*a)
    _,X=aplicar(s,p); o=(X['upperarm_l']+X['upperarm_r'])/2; up=np.einsum('nij,j->ni',k(24),np.array([0,1.,0])); lado=np.einsum('nij,j->ni',k(24),np.array([1.,0,0])); m={}
    for l,q in(('l',1),('r',-1)): m[l]=mao(p,l,o+up*.60+lado*q*.035+np.array([0,0,.03]),0,0,(0,0,0),.75) if False else dict(R=basev(up*.8-lado*q*.6,lado*q*.8+up*.6),punho=o+up*.535+lado*q*.060+np.array([0,0,.02]),dedos=dedos(n,l,p['F'],.55),cotovelo=np.array([q*1.0,.35,-.1]))
    return s,aplicar(s,p,maos=m)
def pebolim(p): # manoplas a 0,895 do chão, 0,44 à frente e 0,297 para cada lado
    D=4.0; n=61; s=parado(D,n); T=s['T']; on=lambda f,ph=0:np.sin(2*np.pi*(f*T/D)+ph); k=lambda a,g=0:rx(r(np.full(n,float(a)))+r(1.5)*on(2,.4))@ry(r(g)*on(1,1.)); f=(p['P']['thigh_l'][1]-p['P']['foot_l'][1])/(PF['thigh_l'][1]-PF['foot_l'][1])
    tronco(s,dict(pelvis=k(14,2),spine_01=k(20,3),spine_02=k(26,4),spine_03=k(30,5),neck_01=k(36,7),head=k(38,9)))
    for l,q in(('l',1),('r',-1)): s['P']['foot_'+l]=s['P']['foot_'+l]+np.array([q*.07,0,.06 if q>0 else -.10])/f
    for b in('thigh_l','thigh_r','calf_l','calf_r'): s['P'][b]=s['P'][b]+V(.025*on(1),np.full(n,-.045),np.full(n,-.02))/f
    m={}
    for l,q in(('l',1),('r',-1)):
        vai=.035*on(2,q)+.022*on(5,q*2); giro=r(20)*on(3,q)+r(55)*np.exp(-((T-(1.1 if q>0 else 2.9))/.10)**2); cabo=V(np.full(n,q*.297),.895,.44+vai); y=V(np.full(n,-q*.62),-.45+.5*np.sin(giro),.55); z=V(np.full(n,q*.25),np.cos(giro),.35+0*T); m[l]=mao(p,l,cabo,y,z,(q*.9,-.55,-.35),.92)
    return s,aplicar(s,p,maos=m)
B=dict(correr=correr,pedalar=pedalar,halter=rosca(True),barra=rosca(False),alongar=alongar,pebolim=pebolim)
if __name__=='__main__':
    from gente import G; from pastas import ASSETS as S; ps=[pessoa_do_glb(S+g['id']+'.glb') for g in G]
    for nome,f in B.items():
        if len(sys.argv)>1 and nome not in sys.argv[1:]: continue
        grava(S+f'{nome}.glb',nome,[(p,f(p)) for p in ps])
