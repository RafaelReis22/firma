# Módulos do andar: modela, assa a luz num mapa só e exporta o GLB.
# Uso: python andar.py <equipe-ilha|equipe-bancada|equipe-duplas|cantos|direcao|reuniao|predio|convivencia|academia|oficina|recepcao|terreno|anexo> <lado do mapa> <amostras>
# Pede o Python com o pacote bpy (o Blender como biblioteca). Grava em FIRMA_TRABALHO (ver pastas.py).
# Cada módulo sai com duas luzes: dia (<módulo>.exr) e noite (<módulo>-noite.exr).
# Medidas em metros, z para cima. Cada posto tem a origem no centro da mesa; quem senta fica em x = +0,60 olhando para -x.
import bpy, bmesh, math, json, sys, time, random, addon_utils
import numpy as np
from mathutils import Matrix, Vector
from pastas import TRABALHO
MOD, LADO, AMOSTRAS = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); SAIDA = TRABALHO
bpy.ops.wm.read_factory_settings(use_empty=True)
for a in ("cycles", "io_scene_gltf2"): addon_utils.enable(a, default_set=True)
S = bpy.context.scene; S.render.engine = 'CYCLES'; random.seed(4)
L, P, A = 9.0, 7.0, 3.0
# cor usada só para a luz rebater; a cor final é do navegador
CORES = dict(parede=(.06,.066,.085), piso=(.17,.17,.18), carvalho=(.20,.13,.08), noz=(.12,.075,.05), preto=(.03,.03,.035), metal=(.35,.36,.38), tecido=(.16,.17,.19), estofado=(.12,.20,.36), couro=(.24,.12,.06), tapete=(.35,.36,.38), feltro=(.06,.065,.075),
             branco=(.30,.31,.33), papel=(.78,.74,.64), folha=(.07,.20,.06), barro=(.55,.25,.14), terra=(.05,.03,.02), livroA=(.62,.13,.08), livroB=(.08,.17,.36), livroC=(.80,.62,.20), teclas=(.12,.12,.13), led=(.1,.1,.1), lampada=(.8,.8,.7), cimento=(.22,.22,.24), asfalto=(.16,.165,.18), calcada=(.60,.59,.56), grama=(.20,.27,.12), volume=(.72,.71,.68), volumeB=(.60,.58,.54), faixa=(.80,.80,.78), janelaA=(.12,.15,.19), janelaB=(.12,.15,.19), grafite=(.055,.06,.075), concreto=(.30,.30,.31), papelao=(.52,.37,.22), azul=(.05,.14,.50), fita=(.1,.1,.1), escuro=(.09,.06,.045), quadro=(.55,.55,.55), tela=(.01,.01,.01), vidro=(.8,.8,.8))
M = {}
for n, c in CORES.items():
    x = M[n] = bpy.data.materials.new(n); x.use_nodes = True; b = x.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = .7
NOMES = list(CORES)

# ---------- formas: tudo vai para listas por grupo e vira uma malha só
G, linhas, T, grupo = {}, {}, Matrix(), 'sala'
class em: # muda de lugar por um trecho: with em(x,y,z,giro)
    def __init__(s, x=0, y=0, z=0, giro=0, inclina=0): s.m = Matrix.Translation((x,y,z)) @ Matrix.Rotation(math.radians(giro),4,'Z') @ Matrix.Rotation(math.radians(inclina),4,'Y')
    def __enter__(s): global T; s.a = T; T = T @ s.m
    def __exit__(s, *e): global T; T = s.a
MADEIRA = ('carvalho','noz')
def guarda(vs, fs, mat, liso=False, uv=None, fio=None, g=None):
    """vs em coordenadas locais; uv=None projeta como caixa. liso: False, True ou lista por face."""
    d = G.setdefault(g or grupo, dict(v=[], f=[], m=[], s=[], uv=[])); base = len(d['v'])
    V = [Vector(v) for v in vs]; d['v'] += [tuple(T @ v) for v in V]
    ou, ov = (random.uniform(-1.4,1.4), random.uniform(-1.4,1.4)) if mat in MADEIRA else (0,0)
    for i, f in enumerate(fs):
        d['f'].append([base+j for j in f]); d['m'].append(NOMES.index(mat)); d['s'].append(liso[i] if isinstance(liso, list) else liso)
        if uv: cs = [uv[i][k] for k in range(len(f))]
        else:
            n = (V[f[1]]-V[f[0]]).cross(V[f[2]]-V[f[1]]); a = max(range(3), key=lambda k: abs(n[k])); e = [k for k in range(3) if k != a]
            if fio is not None and fio in e: e = [k for k in e if k != fio] + [fio] # o veio da madeira corre em v
            cs = [(V[j][e[0]]+ou, V[j][e[1]]+ov) for j in f]
        k = min(1, 7.9/max(max(abs(u), abs(v), 1e-6) for u, v in cs)); d['uv'] += [(u*k/16+.5, v*k/16+.5) for u, v in cs] # o mapa cobre 16 m; face maior estica
def caixa(c, d, m, ch=0.0, giro=0, inclina=0, linha=True, seg=2):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector((v.co.x*d[0], v.co.y*d[1], v.co.z*d[2]))
    if ch: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(ch, min(d)*.49), segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
    bm.normal_update(); bm.verts.index_update()
    if linha and not inclina and grupo != 'oculto':
        e = T.to_euler(); o = T @ Vector(c); g = round(math.degrees(e.z)+giro, 1); r = [[round(v,3) for v in o], [round(v,3) for v in d]]; linhas.setdefault(grupo, []).append(r+[g] if g else r)
    with em(*c, giro, inclina): guarda([v.co for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], m, [max(map(abs, f.normal)) < .999 for f in bm.faces], fio=max(range(3), key=lambda k: d[k]))
    bm.free()
def cil(c, r, h, m, r2=None, lados=20, eixo='z', tampa=True):
    r2 = r if r2 is None else r2; R = {'z': Matrix(), 'x': Matrix.Rotation(math.pi/2,4,'Y'), 'y': Matrix.Rotation(-math.pi/2,4,'X')}[eixo]; an = [i*2*math.pi/lados for i in range(lados)]
    a = [R @ Vector((math.cos(t)*r, math.sin(t)*r, -h/2)) for t in an]; b = [R @ Vector((math.cos(t)*r2, math.sin(t)*r2, h/2)) for t in an]
    with em(*c):
        guarda(a+b, [[i, (i+1)%lados, lados+(i+1)%lados, lados+i] for i in range(lados)], m, True)
        if tampa: guarda(a, [list(range(lados))[::-1]], m); guarda(b, [list(range(lados))], m)
def bola(c, r, m, esc=(1,1,1), sub=2):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r); bm.verts.index_update()
    with em(*c): guarda([(v.co.x*esc[0], v.co.y*esc[1], v.co.z*esc[2]) for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], m, True)
    bm.free()
def tubo(pts, r, m, lados=6, passos=5, curvo=True):
    p = [Vector(q) for q in pts]
    if curvo and len(p) > 2:
        e = [p[0]*2-p[1]] + p + [p[-1]*2-p[-2]]; q = []
        for i in range(1, len(e)-2):
            for k in range(passos):
                t = k/passos; q.append(.5*((2*e[i]) + (e[i+1]-e[i-1])*t + (2*e[i-1]-5*e[i]+4*e[i+1]-e[i+2])*t*t + (3*e[i]-e[i-1]-3*e[i+1]+e[i+2])*t**3))
        p = q + [p[-1]]
    vs, n = [], None
    for i, c in enumerate(p):
        d = (p[min(i+1,len(p)-1)]-p[max(i-1,0)]).normalized(); n = d.orthogonal().normalized() if n is None else (n-d*n.dot(d)).normalized(); b = d.cross(n)
        vs += [c+(n*math.cos(k*2*math.pi/lados)+b*math.sin(k*2*math.pi/lados))*r for k in range(lados)]
    fs = [[i*lados+k, i*lados+(k+1)%lados, (i+1)*lados+(k+1)%lados, (i+1)*lados+k] for i in range(len(p)-1) for k in range(lados)]
    guarda(vs, fs, m, True); guarda(vs[:lados], [list(range(lados))[::-1]], m); guarda(vs[-lados:], [list(range(lados))], m)
def placa(c, dx, dy, h, r, m, ch=.006, n=6): # tampo de cantos arredondados
    def anel(e, z): return [(sx*(dx/2-r)+math.cos(a)*(r-e), sy*(dy/2-r)+math.sin(a)*(r-e), z) for sx, sy, a0 in ((1,1,0),(-1,1,90),(-1,-1,180),(1,-1,270)) for a in [math.radians(a0+90*i/n) for i in range(n+1)]]
    k = 4*(n+1); vs = anel(ch,-h/2)+anel(0,-h/2+ch)+anel(0,h/2-ch)+anel(ch,h/2); f = max((0,1), key=lambda i: (dx,dy)[i])
    linhas.setdefault(grupo, []).append([[round(v,3) for v in T @ Vector(c)], [dx,dy,h]])
    with em(*c): guarda(vs, [[j*k+i, j*k+(i+1)%k, (j+1)*k+(i+1)%k, (j+1)*k+i] for j in range(3) for i in range(k)], m, True, fio=f); guarda(vs[3*k:], [list(range(k))], m, fio=f); guarda(vs[:k], [list(range(k))[::-1]], m, fio=f)
def face(nome, mat, c, w, h, giro=0, inclina=0, curva=0): # superfície com desenho próprio: olha para +x, u cresce para +y
    n = 12 if curva else 1; vs, fs, uv = [], [], []
    for i in range(n+1):
        s = (i/n-.5)*w; x = curva*s*s; vs += [(x,s,-h/2),(x,s,h/2)]
    for i in range(n): fs.append([2*i,2*i+2,2*i+3,2*i+1]); uv.append([(x*16-8, y*16-8) for x, y in ((i/n,0),((i+1)/n,0),((i+1)/n,1),(i/n,1))])
    with em(*c, giro, inclina): guarda(vs, fs, mat, uv=uv, g=nome)
def desenho(nome, c, w, h, giro=0): face('q_'+nome, 'quadro', c, w, h, giro)

# ---------- peças de escritório
def livros(x0, x1, y, z, hmax=.29, cores=('livroA','livroB','livroC','branco','branco','tecido')):
    x = x0
    while x < x1:
        e, h, d = random.uniform(.018,.045), random.uniform(hmax*.66,hmax), random.uniform(.15,.2); caixa((x+e/2,y,z+h/2), (e*.94,d,h), random.choice(cores), .002, linha=False, seg=1); x += e
def folha_(o, az, sobe, comp, larg):
    vs = []
    for i in range(5):
        t = i/4; r = comp*(t-.10*t*t); z = comp*(math.sin(sobe)*t-.42*t*t); w = larg*math.sin(math.pi*min(1, .06+.94*t**.85))**.75 if 0 < i < 4 else .004
        for s in (-1,0,1): vs.append((o[0]+math.cos(az)*r*math.cos(sobe)-math.sin(az)*s*w, o[1]+math.sin(az)*r*math.cos(sobe)+math.cos(az)*s*w, o[2]+z+abs(s)*w*.28))
    guarda(vs, [[i*3+k, i*3+3+k, i*3+4+k, i*3+1+k] for i in range(4) for k in range(2)], 'folha', True)
def planta(x, y, k=1.0, pes=3, folhas=13, vaso='barro'):
    with em(x,y):
        cil((0,0,.19*k), .14*k, .38*k, vaso, .185*k, 24); cil((0,0,.385*k), .197*k, .03*k, vaso, lados=24); cil((0,0,.402*k), .17*k, .004, 'terra')
        for p in range(pes):
            a = p*2*math.pi/pes+random.uniform(-.4,.4); alto = random.uniform(.75,1.2)*k; f = random.uniform(.06,.20)*k
            pt = lambda t: (math.cos(a)*(.04*k+f*t*t), math.sin(a)*(.04*k+f*t*t), .38*k+alto*t)
            tubo([pt(0),pt(.35),pt(.7),pt(1)], .009*k, 'terra', 6, 3)
            for i in range(folhas): t = .28+.72*i/(folhas-1); folha_(pt(t), a+i*2.4+random.uniform(-.3,.3), random.uniform(.35,.8)+t*.35, random.uniform(.26,.36)*k*(1.1-.25*t), random.uniform(.062,.085)*k)
def caneca(x, y, z, m='branco', giro=0):
    with em(x,y,z,giro): cil((0,0,.046), .037, .092, m, .040); cil((0,0,.0925), .034, .002, 'terra'); tubo([(0,.036,.072),(0,.064,.07),(0,.068,.045),(0,.058,.022),(0,.036,.02)], .0055, m, 6, 3)
def caderno(x, y, z, m, giro=0):
    with em(x,y,z,giro): caixa((0,0,.006), (.15,.21,.012), 'papel', linha=False); caixa((0,0,.0132), (.154,.214,.003), m, .001, linha=False, seg=1); caixa((0,0,.0005), (.154,.214,.001), m, linha=False); tubo([(.02,-.06,.0185),(-.03,.07,.0185)], .0042, 'preto', 6, curvo=False)
def fone(x, y, z, giro=0):
    with em(x,y,z,giro):
        cil((0,0,.006), .055, .012, 'preto'); cil((0,0,.125), .007, .24, 'metal', lados=10); caixa((0,0,.244), (.045,.03,.012), 'preto', .004, linha=False)
        tubo([(0,math.cos(a)*.078,.170+math.sin(a)*.088) for a in [math.pi*i/8 for i in range(9)]], .0075, 'preto', 6, 2)
        for s in (-1,1): cil((0,s*.076,.150), .037, .030, 'preto', eixo='y'); cil((0,s*.058,.150), .031, .014, 'tecido', eixo='y')
def luminaria(x, y, z, giro=0):
    with em(x,y,z,giro):
        cil((0,0,.008), .07, .016, 'preto', lados=24); tubo([(0,0,.012),(-.10,0,.36)], .0065, 'preto', 8, curvo=False); tubo([(-.10,0,.36),(.16,0,.55)], .0065, 'preto', 8, curvo=False); bola((-.10,0,.36), .013, 'metal')
        with em(.18,0,.535,0,18): cil((0,0,0), .062, .07, 'preto', .024, 20, tampa=False); cil((0,0,.036), .024, .004, 'preto'); cil((0,0,-.026), .05, .003, 'lampada')
def painel(nome, x, y, z, w, h, giro=0, curva=0, inclina=0, tipo='codigo', n=None):
    """monitor: caixa preta fina com a tela um milímetro à frente"""
    with em(x,y,z,giro,inclina):
        if curva:
            k, e = 12, .012; vs = []
            for i in range(k+1):
                s = (i/k-.5)*(w+.014); q = curva*s*s; vs += [(q-e*2,s,-h/2-.007),(q-e*2,s,h/2+.007),(q,s,-h/2-.007),(q,s,h/2+.007)]
            fs = [[0,2,3,1],[4*k,4*k+1,4*k+3,4*k+2]]
            for i in range(k): a = 4*i; fs += [[a+2,a+6,a+7,a+3],[a+4,a,a+1,a+5],[a+1,a+3,a+7,a+5],[a,a+4,a+6,a+2]]
            guarda(vs, fs, 'preto'); linhas[grupo].append([[round(v,3) for v in T @ Vector((0,0,0))], [.03,w,h], giro])
        else: caixa((-.010,0,0), (.020,w+.014,h+.014), 'preto', .004); caixa((-.028,0,0), (.018,w*.5,h*.55), 'preto', .006, linha=False)
        face(nome, 'tela', (.0012,0,0), w, h, curva=curva)
    telas[int(grupo[5:])].append(dict(nome=nome, tipo=tipo, w=w, h=h))
def pe_monitor(x, y, alto, giro=0):
    with em(x,y,.75,giro): caixa((0,0,.006), (.19,.24,.012), 'preto', .005, linha=False); caixa((-.055,0,alto/2), (.022,.06,alto), 'preto', .005, linha=False)
def cadeira(x, y, giro=0, m='tecido', alta=False):
    with em(x,y,0,giro):
        caixa((0,0,.475), (.48,.50,.07), m, .03, seg=3)
        if alta: caixa((.255,0,.90), (.07,.50,.74), m, .032, inclina=9, seg=3); caixa((.335,0,1.22), (.06,.32,.16), m, .028, inclina=6, seg=3); caixa((.235,0,.70), (.05,.42,.18), m, .024, inclina=8, seg=3)
        else: caixa((.245,0,.80), (.05,.46,.48), m, .022, inclina=8, seg=3)
        linhas[grupo].append([[round(v,3) for v in T @ Vector((.245,0,.9 if alta else .8))], [.05,.46,.74 if alta else .48], giro]); caixa((.20,0,.55), (.05,.08,.2), 'preto', .01, linha=False)
        cil((0,0,.26), .028, .38, 'preto', lados=12); caixa((0,0,.435), (.26,.22,.02), 'preto', .006, linha=False)
        if alta:
            for s in (-1,1): caixa((.05,s*.305,.665), (.26,.055,.028), 'preto', .012, linha=False); caixa((.08,s*.30,.55), (.05,.022,.22), 'metal', .006, linha=False); caixa((.08,s*.22,.445), (.05,.18,.016), 'metal', .004, linha=False)
        for i in range(5):
            with em(giro=i*72+17): caixa((.15,0,.075), (.30,.04,.03), 'preto', .006, linha=False); bola((.29,0,.032), .032, 'preto', sub=1)
def computador(x, y, z=.0): # gabinete com um fio de luz na frente
    with em(x,y,z):
        caixa((0,0,.245), (.42,.20,.45), 'preto', .008)
        for a in (-.16,.16):
            for b in (-.07,.07): caixa((a,b,.01), (.04,.03,.02), 'preto', linha=False)
        caixa((.2125,-.055,.245), (.006,.010,.38), 'led', linha=False); caixa((.2125,.03,.245), (.005,.11,.40), 'feltro', .002, linha=False); cil((.2125,-.055,.45), .006, .004, 'metal', eixo='x', lados=10)
def gaveteiro(x, y, m='branco'):
    with em(x,y):
        caixa((0,0,.29), (.46,.40,.54), m, .005)
        for i in range(3): caixa((.236,0,.115+i*.175), (.016,.386,.165), m, .004, linha=False); caixa((.248,0,.175+i*.175), (.012,.12,.010), 'preto', .003, linha=False)
def cadeira_solta(n, *a, **k): # peça própria, para recuar quando alguém senta ou levanta
    global grupo; g = grupo; grupo = f'cadeira{n}'; linhas[grupo] = []; cadeira(*a, **k); linhas[g] += linhas.pop(grupo); grupo = g
def caneca_solta(n, x, y, m, giro): # fica fora da luz gravada: o navegador põe na mesa ou na mão
    xicaras[str(n)] = [round(v,3) for v in T @ Vector((x,y,.7535))]+[round(giro+math.degrees(T.to_euler().z)), m]
def teclado(x, y, z=.753):
    caixa((x,y,z+.006), (.135,.37,.012), 'preto', .004, linha=True); t = [(-.060,-.178),(.060,-.178),(.060,.178),(-.060,.178)]
    guarda([(x+a,y+b,z+.0135) for a, b in t], [[0,1,2,3]], 'teclas', uv=[[(0,1),(0,0),(1,0),(1,1)]])
    for i in range(1): caixa((x,y,z+.0125), (.122,.358,.0015), 'preto', linha=False)
def mesa(n, X, Y, arranjo, giro=0, larg=1.70): # giro: para onde a mesa inteira vira; 0 = quem senta olha para -x
    global grupo; grupo = f'posto{n}'; linhas[grupo] = []; telas[n] = []; q = lambda i: f't{n}_{i}'
    with em(X,Y,0,giro):
        caixa((0,0,.735), (.80,larg,.03), 'carvalho', .006)
        for a in (-.35,.35):
            for b in (.05-larg/2,larg/2-.05): caixa((a,b,.36), (.035,.035,.72), 'preto', .004)
        for b in (.05-larg/2,larg/2-.05): caixa((0,b,.70), (.68,.03,.03), 'preto', .003); caixa((0,b,.012), (.68,.03,.02), 'preto', .003, linha=False)
        caixa((-.28,0,.655), (.11,1.15,.012), 'preto', linha=False); caixa((-.335,0,.68), (.008,1.15,.06), 'preto', linha=False); caixa((-.225,0,.68), (.008,1.15,.06), 'preto', linha=False)
        caixa((.17,.06,.7515), (.40,.92,.003), 'feltro', .001, linha=False, seg=1); teclado(.12, 0); caixa((.13,.31,.769), (.105,.060,.032), 'preto', .015, linha=False, seg=3)
        computador(-.06, .60); gaveteiro(-.02, -.58)
        # cabos: da mesa para a calha, da calha para o gabinete e para o chão
        tubo([(-.37,.05,.74),(-.41,.05,.70),(-.36,.10,.67),(-.29,.30,.67)], .0045, 'preto'); tubo([(-.29,.35,.665),(-.31,.48,.56),(-.33,.58,.42),(-.27,.60,.34)], .0045, 'preto'); tubo([(-.29,-.20,.665),(-.33,-.25,.45),(-.36,-.22,.18),(-.38,-.10,.012),(-.42,.30,.008),(-.38,.55,.02),(-.27,.58,.09)], .005, 'preto'); tubo([(-.29,.42,.665),(-.36,.52,.50),(-.34,.66,.30),(-.27,.62,.22)], .004, 'metal')
        cadeira_solta(n, .60, 0)
        if arranjo == 'tres':
            painel(q(0), -.25, 0, 1.13, .60, .34, tipo='centro')
            for i, s in ((1,-1),(2,1)): painel(q(i), -.115, s*.57, 1.13, .53, .30, giro=-s*28); tubo([(-.35,0,1.12),(-.345,s*.33,1.12),(-.24,s*.50,1.13),(-.145,s*.555,1.13)], .011, 'metal', 8, 3)
            caixa((-.355,0,.76), (.07,.10,.02), 'preto', .004, linha=False); cil((-.355,0,.95), .016, .40, 'metal', lados=14); caixa((-.30,0,1.13), (.09,.05,.05), 'preto', .006, linha=False)
            caixa((-.235,0,1.322), (.035,.40,.018), 'preto', .006, linha=False); caixa((-.222,0,1.3125), (.012,.36,.002), 'lampada', linha=False)
            fone(.03, -.735, .75, 10); caderno(.22, -.53, .75, random.choice(['livroA','livroB']), 8); caneca_solta(n, .22, .57, 'branco', 40)
        elif arranjo == 'duas':
            painel(q(0), -.25, -.12, 1.11, .60, .34, giro=5, tipo='centro'); pe_monitor(-.27, -.12, .36, 5); painel(q(1), -.17, .39, 1.20, .30, .53, giro=-20, tipo='pe'); pe_monitor(-.19, .40, .45, -20)
            luminaria(-.25, -.72, .75, 22); fone(-.02, .70, .75, -15); caderno(.18, -.58, .75, 'livroC', -6); caneca_solta(n, .20, .57, 'livroA', 160)
        else:
            painel(q(0), -.27, .12, 1.12, .82, .345, curva=.27, tipo='centro'); pe_monitor(-.26, .12, .37)
            with em(-.05,-.56,.75,30): # notebook num suporte
                for s in (-1,1): caixa((0,s*.10,.05), (.20,.012,.10), 'metal', .003, linha=False)
                caixa((0,0,.108), (.225,.32,.014), 'metal', .005); guarda([(a,b,.1155) for a, b in ((-.075,-.14),(.015,-.14),(.015,.14),(-.075,.14))], [[0,1,2,3]], 'teclas', uv=[[(0,1),(0,0),(1,0),(1,1)]]); caixa((.065,0,.1155), (.06,.10,.001), 'preto', linha=False)
                painel(q(1), -.145, 0, .222, .30, .19, inclina=-14, tipo='note')
            luminaria(-.27, .73, .75, -25); fone(.02, .64, .75, -20); caderno(.27, -.60, .75, 'livroB', 12); caneca_solta(n, .23, .55, 'livroC', 200)

PORTA, PORTA_H = 1.02, 2.14 # vão na parede, já contando o batente
def parede_x(y, x0, x1, vaos=(), m='parede', esp=.12, rodape=0): # parede ao longo de x com vãos de porta
    x = x0
    for v in sorted(vaos)+[None]:
        b = x1 if v is None else v-PORTA/2
        if b-x > .02: caixa(((x+b)/2,y,A/2), (b-x,esp,A), m)
        if rodape and b-x > .02: caixa(((x+b)/2,y+rodape,.05), (b-x,.02,.1), 'branco')
        if v is not None: caixa((v,y,(PORTA_H+A)/2), (PORTA,esp,A-PORTA_H), m); x = v+PORTA/2
def fita(vaos=(), x0=None, x1=None, y=None, z=2.16): # linha de luz na parede do fundo, logo abaixo do corte das salas da frente
    x = -L/2+.04 if x0 is None else x0; x1 = L/2-.04 if x1 is None else x1; y = P/2-.014 if y is None else y
    for v in sorted(vaos)+[None]:
        b = x1 if v is None else v-PORTA/2-.03
        if b-x > .05: caixa(((x+b)/2,y+.006,z), (b-x,.016,.046), 'preto', linha=False); caixa(((x+b)/2,y-.004,z), (b-x,.012,.018), 'fita', linha=False)
        if v is not None: x = v+PORTA/2+.03
barras = [] # luminárias compridas presas à parede do fundo: aparecem no modelo e acendem de verdade no cálculo
def barra(x0, x1, y=None, z=2.235):
    y = P/2 if y is None else y; w = x1-x0; caixa(((x0+x1)/2,y-.20,z), (w,.060,.034), 'preto', .006, linha=False); caixa(((x0+x1)/2,y-.20,z-.019), (w-.06,.040,.005), 'lampada', linha=False); n = max(2, round(w/1.6)+1)
    for i in range(n): x = x0+.18+i*(w-.36)/(n-1); caixa((x,y-.09,z+.004), (.022,.19,.018), 'preto', linha=False); caixa((x,y-.008,z), (.05,.016,.07), 'preto', .003, linha=False)
    barras.append(((x0+x1)/2, y-.20, z-.03, w-.06))
Q1, Q2, FRIO = (1,.66,.34), (1,.76,.50), (.70,.84,1) # focos: quente, morno e frio
def foco(x, y, ate, e=120, ang=60, cor=Q1, z=2.92): focos.append(((x,y,z), ate, e, ang, cor))
def casca(porta=None, piso='piso'): # piso, parede do fundo com ou sem vão de porta e rodapé
    v = [] if porta is None else [porta]; caixa((0,0,-.06), (L,P,.12), piso); parede_x(P/2+.06, -L/2-.12, L/2, v, rodape=-.072); fita(v)
W = -L/2-.06
def janela(baixo): # caixilho preto; baixo é a altura do peitoril
    if baixo: caixa((W,0,baixo/2), (.12,P,baixo), 'parede'); caixa((W+.10,0,baixo+.01), (.22,P-.1,.03), 'carvalho', .005)
    else: caixa((W,0,.03), (.09,P,.06), 'preto', .004)
    caixa((W,0,2.88), (.12,P,.24), 'parede')
    for i in range(6): caixa((W,-P/2+.03+i*(P-.06)/5,(baixo+2.76)/2), (.07,.05,2.76-baixo), 'preto', .004)
    caixa((W,0,1.95 if baixo else 2.10), (.06,P,.035), 'preto')
    for i in range(5): y = -P/2+.03+(i+.5)*(P-.06)/5; face('vidro', 'vidro', (W,y,(baixo+2.76)/2), (P-.06)/5-.05, 2.76-baixo-.02)
def lousa(nome, x, z, w, h):
    y = P/2; caixa((x,y-.02,z), (w,.03,h), 'metal', .004); desenho(nome, (x,y-.0362,z), w-.05, h-.05, -90); caixa((x,y-.06,z-h/2-.005), (w*.7,.075,.014), 'metal', .003)
    for i, m in enumerate(('livroA','livroB','preto')): cil((x-.35+i*.15,y-.065,z-h/2+.011), .008, .12, m, eixo='x', lados=8)
    caixa((x+.35,y-.065,z-h/2+.02), (.12,.05,.032), 'feltro', .006, linha=False)

def vidraca(x0, x1, y, vaos=()): # divisória de vidro com perfis pretos
    x = x0
    for v in sorted(vaos)+[None]:
        b = x1 if v is None else v-PORTA/2; caixa(((x+b)/2,y,.04), (b-x,.05,.08), 'preto', linha=False); caixa(((x+b)/2,y,1.08), (b-x,.045,.035), 'preto', linha=False); n = max(1, round((b-x)/1.5)); e = (b-x)/n
        for i in range(n+1): caixa((x+i*e,y,1.2), (.04,.05,2.4), 'preto', linha=False)
        for i in range(n): face('vidro_baixo', 'vidro', (x+(i+.5)*e,y,1.2), e-.04, 2.3, -90)
        if v is not None: x = v+PORTA/2
def porta(x, y, giro, abre, larg=.95): # batente e folha de vidro aberta; a dobradiça fica em -x do vão
    with em(x,y,0,giro):
        for s in (-1,1): caixa((s*(larg/2+.0175),0,1.07), (.045,.15,2.14), 'preto', .003, linha=False)
        caixa((0,0,2.117), (larg+.08,.15,.045), 'preto', .003, linha=False)
        with em(-larg/2,0,0,abre):
            for a in (.03,larg-.03): caixa((a,0,1.05), (.055,.035,2.06), 'preto', .002, linha=False)
            for z in (.05,2.05): caixa((larg/2,0,z), (larg-.06,.035,.075), 'preto', .002, linha=False)
            for s in (-1,1): tubo([(larg-.09,s*.02,.95),(larg-.09,s*.055,.95),(larg-.09,s*.055,1.25),(larg-.09,s*.02,1.25)], .008, 'metal', 6, curvo=False)
            face('vidro_portas', 'vidro', (larg/2,0,1.05), larg-.11, 1.93, -90)

def roda_robo(x, y, z, s, m='preto', cubo='carvalho'): cil((x,y,z), .105, .040, m, eixo='x', lados=28); cil((x+s*.012,y,z), .060, .030, cubo, eixo='x', lados=24); cil((x+s*.018,y,z), .014, .030, 'metal', eixo='x', lados=10)
def rosto(y, z, olhos=None): # painel preto com dois olhos em traço
    global grupo; caixa((0,y,z), (.250,.016,.130), 'preto', .007, linha=False, seg=3); g = grupo; grupo = olhos or g
    for s in (-1,1): caixa((s*.052,y-.009,z), (.020,.004,.050), 'led' if olhos is None else 'azul', .0018, linha=False, seg=2)
    grupo = g
def bandeira(m='azul'): tubo([(.150,.135,.36),(.150,.135,.74)], .0038, 'metal', 6, curvo=False); guarda([(.150,.135,.735),(.150,.135,.655),(.150,.025,.695),(.153,.135,.735),(.153,.135,.655),(.153,.025,.695)], [[0,1,2],[5,4,3],[0,2,5,3],[2,1,4,5]], m)
def folhas(z=.44): # papéis em pé na fenda de cima
    for i in range(4): caixa((-.012+i*.006,.045+i*.014,z+.075), (.200,.0025,.170-i*.012), ('papel','branco')[i%2], linha=False, inclina=(-1)**i*1.5)
def malote(olhos=None, papel=True):
    caixa((0,0,.125), (.330,.300,.090), 'preto', .020, linha=False, seg=3); caixa((0,0,.285), (.360,.320,.250), 'carvalho', .052, linha=False, seg=5); caixa((0,.010,.418), (.300,.250,.034), 'preto', .012, linha=False, seg=3); caixa((0,.052,.437), (.225,.085,.006), 'feltro', .001, linha=False)
    caixa((0,0,.178), (.3625,.3225,.010), 'azul', .004, linha=False); rosto(-.158, .318, olhos); [roda_robo(s*.196, .015, .105, s) for s in (-1,1)]; bola((0,-.115,.038), .038, 'metal'); bandeira()
    if papel: folhas()
def robo_papelao(): # o primeiro: caixa de papelão, fita e tampinhas
    caixa((0,0,.235), (.35,.31,.27), 'papelao', .003, linha=False); caixa((0,0,.372), (.352,.055,.002), 'papel', linha=False); [caixa((0,s*.1555,.33), (.055,.002,.09), 'papel', linha=False) for s in (-1,1)]
    for s in (-1,1): cil((s*.187,.02,.10), .095, .012, 'papelao', eixo='x', lados=20); cil((s*.196,.02,.10), .022, .010, 'azul', eixo='x', lados=16); cil((s*.055,-.157,.285), .020, .004, 'preto', eixo='y', lados=16)
    with em(.10,.06,.372,0,14): caixa((0,0,.09), (.004,.12,.18), 'papelao', linha=False)
def robo_madeira(): # o segundo: chapa crua, parafusos à vista
    for z, h in ((.15,.018),(.40,.018)): caixa((0,0,z), (.34,.30,h), 'carvalho', .001, linha=False)
    for s in (-1,1): caixa((s*.160,0,.275), (.016,.30,.235), 'carvalho', .001, linha=False); roda_robo(s*.192, .015, .105, s, 'preto', 'metal'); [cil((s*.169,b,z), .006, .004, 'metal', eixo='x', lados=8) for b in (-.12,.12) for z in (.18,.37)]
    caixa((0,.142,.275), (.31,.014,.235), 'carvalho', linha=False); caixa((0,-.02,.20), (.16,.10,.06), 'preto', .004, linha=False); caixa((.02,-.10,.235), (.12,.004,.09), 'azul', linha=False); tubo([(.05,-.03,.23),(.09,-.09,.31),(.02,-.10,.27)], .0035, 'livroC', 6); bola((0,-.115,.075), .034, 'metal')
def robo_preto(): # o terceiro: já com a forma, impresso inteiro em preto
    caixa((0,0,.125), (.330,.300,.090), 'preto', .020, linha=False, seg=3); caixa((0,0,.285), (.360,.320,.250), 'tecido', .052, linha=False, seg=5); caixa((0,.010,.418), (.300,.250,.034), 'preto', .012, linha=False, seg=3); caixa((0,-.158,.318), (.250,.016,.130), 'preto', .007, linha=False, seg=3)
    [caixa((s*.052,-.167,.318), (.020,.004,.050), 'branco', linha=False) for s in (-1,1)]; [roda_robo(s*.196, .015, .105, s, 'preto', 'tecido') for s in (-1,1)]; bandeira('papel')
def robo_aberto(): # em montagem: chassi, placas e fios à mostra; meia carcaça no lugar
    caixa((0,0,.125), (.330,.300,.090), 'preto', .020, linha=False, seg=3); [caixa((a,b,.285), (.014,.014,.24), 'metal', .002, linha=False) for a in (-.145,.145) for b in (-.125,.125)]; caixa((0,0,.402), (.304,.264,.010), 'metal', .003, linha=False)
    caixa((0,.05,.205), (.20,.11,.065), 'papel', .006, linha=False); caixa((0,.05,.2385), (.10,.112,.004), 'azul', linha=False); caixa((0,-.085,.275), (.21,.006,.135), 'azul', .001, linha=False)
    for i, (a, b, d) in enumerate(((-.06,.03,.040),(.02,.035,.030),(.066,-.01,.022),(-.03,-.035,.026))): caixa((a,-.091,.275+b), (d,.008,d*.8), 'preto', .001, linha=False)
    for i, m in enumerate(('livroC','azul','branco','livroA')): tubo([(-.07+i*.045,-.080,.215),(-.10+i*.06,-.03,.245+i*.012),(-.05+i*.03,.02,.245)], .0032, m, 6)
    for s in (-1,1): cil((s*.115,.015,.105+.075), .026, .070, 'metal', eixo='x', lados=16)
    roda_robo(-.196, .015, .105, -1); cil((.175,.015,.105), .010, .030, 'metal', eixo='x', lados=10); bola((0,-.115,.038), .038, 'metal'); caixa((0,.146,.285), (.352,.030,.244), 'carvalho', .012, linha=False, seg=3); caixa((-.164,.045,.285), (.030,.200,.244), 'carvalho', .012, linha=False, seg=3)
def anel(c, r1, r2, m, n=64): v = [(math.cos(a)*r, math.sin(a)*r, 0) for a in [i*2*math.pi/n for i in range(n)] for r in (r1,r2)]; T_ = em(*c); T_.__enter__(); guarda(v, [[2*i,2*i+1,(2*i+3)%(2*n),(2*i+2)%(2*n)] for i in range(n)], m); T_.__exit__()

focos, pivos, mesa_oficina = [], {}, None
telas, xicaras, POSTOS, luzes, portas, pecas, obst = {}, {}, [], [], None, None, []
if MOD.startswith('equipe-'): # três arranjos de seis postos, frente a frente. O canto do fundo à esquerda fica livre: cada time tem o seu, no módulo cantos
    casca(-.15); janela(.7); barra(-4.36, -.78); barra(.52, 4.36); obst = [(-2.55,3.07,1.95,.47,0),(1.95,3.30,1.45,.22,0)]; LP, V_ = 1.60, .10 # vão entre os tampos, de cada lado do meio
    def grupo_(cx, cy, g, pares, vao=V_): # pares: [(y, arranjo de quem olha para o fundo à direita, arranjo do outro)]; devolve os postos na ordem
        l = []
        with em(cx,cy,0,g):
            for y, a, b in pares:
                for s, ar in ((-1,a),(1,b)): v = T @ Vector((s*(.40+vao),y,0)); l.append((round(v.x,3), round(v.y,3), g+(180 if s < 0 else 0), ar))
        return l
    def linear(comp, z=2.05): # luminária comprida, preta, com fio de luz embaixo
        caixa((0,0,z), (.07,comp,.055), 'preto', .006); caixa((0,0,z-.030), (.045,comp-.05,.006), 'lampada', linha=False); [caixa((0,s*comp*.47,(z+.95)/2), (.035,.035,z-.95), 'preto', .004, linha=False) for s in (-1,1)] # dois pés, que nascem na jardineira
    def lampada_dupla(z=2.02): # um pé no meio da divisória, uma travessa e duas cúpulas
        caixa((0,0,(z+1.04)/2), (.035,.035,z-1.04), 'preto', .004, linha=False); caixa((0,0,z), (.035,1.02,.035), 'preto', .004, linha=False)
        for y in (-.42,.42): cil((0,y,z-.10), .19, .14, 'preto', .055, 24, tampa=False); cil((0,y,z-.025), .05, .03, 'preto', lados=14); cil((0,y,z-.150), .155, .006, 'lampada', lados=20)
    def calha(comp, k=9): # divisória baixa de feltro com uma jardineira em cima; os cabos descem por dentro
        caixa((0,0,.50), (.10,comp,.72), 'feltro', .012); caixa((0,0,.90), (.15,comp,.12), 'carvalho', .008); caixa((0,0,.957), (.12,comp-.04,.012), 'terra', linha=False)
        for i in range(k):
            with em(random.uniform(-.015,.015), (i+.5)/k*comp-comp/2, .955, random.uniform(0,360)): # tufos baixos, para não esconder os rostos
                h = random.uniform(.10,.19)
                for j in range(6): a = j*60+random.uniform(-18,18); r = random.uniform(.05,.10); c_, s_ = math.cos(math.radians(a)), math.sin(math.radians(a)); w = .016; guarda([(-s_*w,c_*w,0),(s_*w,-c_*w,0),(c_*r*.7+s_*w*1.3,s_*r*.7-c_*w*1.3,h*.8),(c_*r*.7-s_*w*1.3,s_*r*.7+c_*w*1.3,h*.8),(c_*r*1.3,s_*r*1.3,h)], [[0,1,2,3],[3,2,4]], 'folha', True)
        for s in (-1,1): caixa((0,s*(comp/2-.12),.07), (.16,.10,.14), 'preto', .006, linha=False)
    def tapete(dx, dy): caixa((0,0,.006), (dx,dy,.012), 'tapete', .004)
    def aparador(x0, x1): # móvel baixo debaixo da lousa
        x, w_ = (x0+x1)/2, x1-x0; caixa((x,P/2-.20,.36), (w_,.36,.52), 'noz', .006); caixa((x,P/2-.20,.63), (w_+.04,.38,.022), 'carvalho', .004); caixa((x,P/2-.19,.05), (w_-.10,.28,.10), 'preto', linha=False)
        for i in range(1,4): caixa((x0+w_*i/4,P/2-.383,.36), (.006,.004,.48), 'preto', linha=False)
        livros(x0+.10, x0+.62, P/2-.20, .641, .24); caixa((x1-.42,P/2-.20,.745), (.42,.32,.21), 'preto', .02); caixa((x1-.42,P/2-.372,.70), (.30,.03,.008), 'papel', linha=False); caixa((x1-.28,P/2-.362,.815), (.07,.004,.012), 'led', linha=False)
        with em(x0+.95,P/2-.20,.641): planta(0, 0, .26, 3, 7, 'branco')
    def poltrona(x, y, g, m='estofado'):
        with em(x,y,0,g):
            caixa((0,0,.30), (.72,.62,.22), m, .05, seg=3); caixa((.32,0,.58), (.16,.62,.58), m, .06, inclina=12, seg=3)
            for s in (-1,1): caixa((.02,s*.36,.42), (.70,.12,.34), m, .05, seg=3); [caixa((a,s*.30,.09), (.04,.04,.18), 'noz', linha=False) for a in (-.28,.28)]
    lousa('lousa', 1.9, 1.5, 2.8, 1.25); aparador(.62, 3.18); planta(4.05, 3.0, 1.12); obst += [(4.05,3.0,.28,.28,0)]
    if MOD == 'equipe-ilha': # seis num bloco só, três de frente para três
        lug = grupo_(.95, -.22, 12, [(1.62,'tres','larga'),(0,'larga','duas'),(-1.62,'tres','larga')])
        with em(.95,-.22,0,12): calha(4.86, 17); linear(4.5); tapete(4.3, 5.5); obst.append((.95,-.22,.10,2.45,12))
        poltrona(-3.45, -2.35, 218); cil((-3.55,-1.45,.44), .24, .02, 'carvalho', lados=28); cil((-3.55,-1.45,.22), .018, .43, 'preto', lados=10); cil((-3.55,-1.45,.012), .15, .02, 'preto', lados=24); caderno(-3.55, -1.45, .45, 'livroB', 20); planta(-4.05, -3.08, 1.0); obst += [(-3.45,-2.35,.42,.42,38),(-3.55,-1.45,.24,.24,0),(-4.05,-3.08,.26,.26,0)]
        luzes = [((0,0),(7.5,5.5),13)]; foco(-3.2, -1.2, (-3.5,-2.3,.4), 60, 58)
    elif MOD == 'equipe-duplas': # três pares, cada um no seu tapete
        G3 = [(-2.45,-.62,16,('larga','duas')),(2.42,1.22,11,('tres','larga')),(2.12,-1.78,19,('larga','tres'))]; lug = []
        for x, y, g, (a, b) in G3:
            lug += grupo_(x, y, g, [(0,a,b)], .05)
            with em(x,y,0,g): caixa((0,0,.74), (.035,1.5,.62), 'feltro', .012); [caixa((0,s*.6,.21), (.14,.06,.42), 'preto', .006, linha=False) for s in (-1,1)]; tapete(3.5, 2.15); lampada_dupla()
            obst.append((x,y,.06,.78,g))
        planta(-4.0, -3.0, 1.15); planta(-3.35, -3.12, .7, 3, 9, 'branco'); obst += [(-4.0,-3.0,.28,.28,0),(-3.35,-3.12,.2,.2,0)]; luzes = [((0,0),(7.5,5.5),13)]
    else: # bancada de dois na janela e uma ilha de quatro no meio
        lug = grupo_(1.62, -.42, 13, [(.81,'larga','duas'),(-.81,'tres','larga')]); lug = [(-3.90,1.30,0,'tres'),lug[0],(-3.90,-.32,0,'duas'),lug[1],lug[2],lug[3]]
        with em(1.62,-.42,0,13): calha(3.24, 11); linear(3.0); tapete(4.3, 3.9); obst.append((1.62,-.42,.10,1.64,13))
        with em(-3.45,.49): tapete(1.75, 3.5)
        caixa((-4.14,-2.32,.31), (.40,1.75,.62), 'noz', .006); caixa((-4.14,-2.32,.63), (.42,1.79,.022), 'carvalho', .004); livros_y = [(-2.98,'livroA'),(-2.90,'livroB'),(-2.84,'livroC'),(-2.77,'branco'),(-2.70,'livroB')]
        for y, m in livros_y: caixa((-4.14,y,.76), (.18,.045,.24), m, .003, linha=False)
        for i in range(1,3): caixa((-3.937,-3.195+1.75*i/3,.31), (.004,.006,.56), 'preto', linha=False)
        with em(-4.14,-1.72,.641): planta(0, 0, .34, 3, 9, 'barro')
        obst.append((-4.14,-2.32,.22,.90,0)); luzes = [((0,0),(7.5,5.5),13)]; foco(-3.0, -2.2, (-4.1,-2.3,.5), 60, 60)
    POSTOS = [(x,y,g) for x, y, g, _ in lug]
    for n, (x, y, g, ar) in enumerate(lug): mesa(n, x, y, ar, g, LP)
    for x, y, g in POSTOS: c_, s_ = math.cos(math.radians(g)), math.sin(math.radians(g)); obst += [(x,y,.40,LP/2,g),(x+c_*.62,y+s_*.62,.30,.30,g)]
    [foco(x, 1.9, (x,3.35,.95), 120, 62) for x in (-3.4,-1.7)]; [foco(x, 1.7, (x,3.4,1.45), 120, 58, Q2) for x in (1.2,2.6)]; foco(4.0, 1.6, (4.05,3.0,.7), 50, 50)
elif MOD == 'cantos': # o canto de cada time, para a mesma vaga do fundo à esquerda (x -4,42 a -0,80; y 2,60 a 3,48). Cada um é assado na sua sala de mentira, CEL metros ao lado
    CEL, F_ = 12.0, P/2; CANTOS = ('produto','arquitetura','desenvolvimento','qualidade','neutro'); luzes = []
    def fundo_(m, h=2.08): caixa((-2.61,F_-.012,h/2+.005), (3.62,.024,h), m, .003); caixa((-2.61,2.98,.006), (3.62,.98,.012), 'grafite', .003) # cada canto traz o seu painel e o seu piso: a sombra cai neles
    def quadro_(nome, w, h, z, m='preto', x=-2.61): caixa((x,F_-.045,z), (w+.07,.04,h+.07), m, .006); desenho(nome, (x,F_-.0665,z), w, h, -90)
    def barra_luz(w, z, x=-2.61): caixa((x,F_-.15,z), (w,.05,.03), 'preto', .006); caixa((x,F_-.15,z-.017), (w-.04,.03,.004), 'lampada', linha=False); [caixa((x+s*w*.36,F_-.09,z), (.02,.12,.015), 'preto', linha=False) for s in (-1,1)]
    def banco_(x, y, h=.70): cil((x,y,h), .165, .04, 'carvalho', .155, 28); cil((x,y,.02), .18, .018, 'preto', lados=28); cil((x,y,h/2), .022, h-.03, 'preto', lados=12); anel((x,y,.26), .125, .145, 'preto', 28)
    def caixa_rotulo(x, y, z, w=.30, d=.24, h=.18, m='papelao'): caixa((x,y,z+h/2), (w,d,h), m, .004); caixa((x,y-d/2-.002,z+h*.55), (w*.45,.003,h*.32), 'papel', linha=False)
    for k_, nome_ in enumerate(CANTOS):
        grupo = 'canto_'+nome_; linhas[grupo] = []
        with em(k_*CEL):
            if nome_ == 'produto': # mural com um cartão por agente, de verdade, e a mesinha de papéis
                fundo_('noz'); quadro_('cartoes', 3.25, 1.18, 1.46, 'carvalho'); barra_luz(2.7, 2.14)
                caixa((-2.61,F_-.24,.34), (2.9,.40,.48), 'carvalho', .006); caixa((-2.61,F_-.24,.592), (2.96,.43,.022), 'noz', .004); caixa((-2.61,F_-.22,.05), (2.75,.30,.10), 'preto', linha=False)
                for i in range(1,5): caixa((-4.06+2.9*i/5,F_-.443,.34), (.006,.004,.45), 'preto', linha=False)
                for i, m in enumerate(('livroC','livroA','livroB','papel','folha')): caixa((-3.86+i*.115,F_-.27,.622), (.09,.09,.036), m, .002, giro=i*7-12, linha=False)
                with em(-3.05,F_-.26,.603,12): [caixa((0,0,.004+i*.006), (.21+i%2*.01,.30,.005), 'papel', giro=i*3-5, linha=False) for i in range(5)]
                cil((-2.62,F_-.24,.652), .042, .10, 'preto', lados=20, tampa=False); [tubo([(-2.62,F_-.24,.62),(-2.62+.03*math.cos(i*1.5),F_-.24+.03*math.sin(i*1.5),.77)], .005, ('livroA','livroB','preto','livroC')[i], 6, curvo=False) for i in range(4)]
                for i, m in enumerate(('papelao','papelao','branco')): caixa_rotulo(-2.20+i*.36, F_-.24, .603, .31, .26, .15, m)
                with em(-4.02+2.75,F_-.24,.603): planta(0, 0, .30, 3, 8, 'barro')
                for x, g in ((-3.75,20),(-3.20,-8)): cil((x,2.80,.21), .20, .36, 'estofado' if g > 0 else 'couro', .20, 30); cil((x,2.80,.40), .20, .03, 'estofado' if g > 0 else 'couro', .17, 30)
            elif nome_ == 'arquitetura': # a planta grande em papel azul e a maquete do prédio
                fundo_('grafite'); quadro_('plantaGrande', 3.2, 1.20, 1.45, 'preto'); barra_luz(2.7, 2.14)
                X_, Y_, Z_ = -2.45, 2.93, .80; caixa((X_,Y_,Z_-.02), (2.10,.78,.04), 'carvalho', .006); [caixa((X_+a,Y_+b,(Z_-.04)/2), (.045,.045,Z_-.04), 'preto', .004) for a in (-.98,.98) for b in (-.33,.33)]; caixa((X_,Y_,.20), (1.95,.62,.02), 'carvalho', .003, linha=False)
                e_ = 1/26; caixa((X_,Y_,Z_+.008), (1.98,.72,.016), 'branco', .003, linha=False); caixa((X_,Y_,Z_+.022), (46.2*e_,16.4*e_,.012), 'volumeB', .002, linha=False)
                pz, hp = Z_+.028, 3.0*e_ # paredes da maquete: dez salas e o corredor no meio
                for s in (-1,1):
                    for c in range(6): caixa((X_+(c-2.5)*9.12*e_,Y_+s*4.66*e_,pz+hp/2), (.007,7.0*e_,hp), 'branco', linha=False)
                    caixa((X_,Y_+s*8.16*e_,pz+(hp if s > 0 else hp*.45)/2), (45.6*e_,.007,hp if s > 0 else hp*.45), 'branco', linha=False); caixa((X_,Y_+s*1.16*e_,pz+hp*.42), (45.6*e_,.005,hp*.84), 'vidroB' if 'vidroB' in CORES else 'metal', linha=False)
                for c in range(5):
                    for s in (-1,1):
                        x, y = X_+(c-2)*9.12*e_, Y_+s*4.66*e_; m = {(3,1):'livroB',(4,1):'livroA',(3,-1):'azul',(4,-1):'folha'}.get((c,s))
                        if m: [caixa((x+a*e_,y+b*e_,pz+.014), (.8*e_,1.6*e_,.024), m, giro=12, linha=False) for a, b in ((-.6,1.6),(1.3,1.6),(-.6,-.2),(1.3,-.2),(-.6,-2),(1.3,-2))]
                        elif (c,s) == (1,-1): cil((x,y,pz+.016), .040, .03, 'azul', lados=24); cil((x,y,pz+.034), .028, .005, 'lampada', lados=24)
                        else: caixa((x,y,pz+.014), (3.2*e_,1.4*e_,.026), 'carvalho', .003, linha=False); caixa((x-2.6*e_,y+1.5*e_,pz+.018), (1.2*e_,2.2*e_,.034), 'noz', .003, linha=False)
                for i in range(9): x = X_-.93+i*.232; cil((x,Y_-.345,Z_+.034), .004, .04, 'escuro', lados=6); bola((x,Y_-.345,Z_+.075), random.uniform(.024,.034), 'folha', sub=1)
                luminaria(X_+.90, Y_+.25, Z_, 200)
                cil((-3.95,3.12,.30), .15, .60, 'papelao', .165, 26, tampa=False); [tubo([(-3.95+.05*math.cos(i*1.3),3.12+.05*math.sin(i*1.3),.05),(-3.95+.12*math.cos(i*1.3),3.12+.12*math.sin(i*1.3),random.uniform(.85,1.12))], .022, ('papel','branco','azul')[i%3], 12, curvo=False) for i in range(6)]
                [tubo([(X_-.8+i*.09,Y_-.24,.235),(X_-.8+i*.09,Y_+.24,.235)], .034, ('papel','azul')[i%2], 12, curvo=False) for i in range(6)]; caixa_rotulo(X_+.45, Y_, .21, .50, .40, .24)
            elif nome_ == 'desenvolvimento': # prateleira de equipamentos e mesa alta para dois
                fundo_('grafite'); x0_, x1_ = -4.36, -2.62; [caixa((x,y,1.0), (.04,.04,2.0), 'preto', .004) for x in (x0_,x1_) for y in (F_-.06,F_-.46)]
                NIV = (.16,.60,1.02,1.46,1.94); [caixa(((x0_+x1_)/2,F_-.26,z), (x1_-x0_,.42,.025), 'carvalho', .003) for z in NIV]
                def aparelho(x, z, w, h, n, d=.30): # caixa preta com fileira de luzinhas
                    caixa((x,F_-.25,z+.013+h/2), (w,d,h), 'preto', .006); [caixa((x-w/2+.05+i*(w-.10)/max(1,n-1),F_-.25-d/2-.002,z+.013+h*.62), (.014,.004,.012), ('led','lampada')[i%4 == 3], linha=False) for i in range(n)]; caixa((x,F_-.25-d/2-.001,z+.013+h*.28), (w*.86,.003,h*.22), 'grafite', linha=False)
                aparelho(-3.92, NIV[0], .70, .30, 8); aparelho(-3.10, NIV[0], .70, .13, 10); aparelho(-3.10, NIV[0]+.145, .70, .13, 10); aparelho(-3.92, NIV[1], .62, .09, 12); aparelho(-3.92, NIV[1]+.10, .62, .09, 12)
                for i in range(7): x = -4.17+i*.075; tubo([(x,F_-.41,NIV[1]+.15),(x+.01,F_-.52,NIV[1]+.13),(x+.05,F_-.52,NIV[1]+.05),(x+.03,F_-.41,NIV[1]+.045)], .006, ('livroA','livroC','azul','folha')[i%4], 6, 3)
                [caixa_rotulo(-3.22+i*.36, F_-.26, NIV[1]+.013, .32, .30, .22) for i in range(2)]
                for i in range(3): # aparelhinhos com antena
                    x = -4.12+i*.36; caixa((x,F_-.26,NIV[2]+.036), (.26,.18,.045), ('branco','preto','branco')[i], .012); [tubo([(x+s*.10,F_-.18,NIV[2]+.05),(x+s*.13,F_-.17,NIV[2]+.25)], .006, 'preto', 6, curvo=False) for s in (-1,1)]; caixa((x,F_-.352,NIV[2]+.036), (.06,.003,.008), 'led', linha=False)
                with em(-2.95,F_-.26,NIV[2]+.013): cil((0,0,.09), .13, .03, 'carvalho', lados=26); cil((0,0,.015), .13, .03, 'carvalho', lados=26); cil((0,0,.052), .10, .05, 'azul', lados=26)
                for i in range(3): caixa((-4.02,F_-.26,NIV[3]+.026+i*.026), (.44,.15,.022), ('preto','branco','preto')[i], .004, giro=i*5-4, linha=False)
                fone(-3.52, F_-.26, NIV[3]+.013, -70); fone(-3.24, F_-.26, NIV[3]+.013, -100); caixa_rotulo(-2.86, F_-.26, NIV[3]+.013, .34, .30, .26, 'branco')
                caixa_rotulo(-4.05, F_-.26, NIV[4]+.013, .44, .32, .10);
                with em(-3.3,F_-.26,NIV[4]+.013): planta(0, 0, .16, 3, 6, 'branco')
                X_, Y_ = -1.62, 2.98; caixa((X_,Y_,1.045), (.96,.62,.04), 'carvalho', .006); caixa((X_,Y_,.52), (.09,.09,1.0), 'preto', .006); caixa((X_,Y_,.022), (.56,.46,.02), 'preto', .006); banco_(X_-.66, Y_-.05, .74); banco_(X_+.62, Y_-.08, .74)
                for s, g in ((-1,180),(1,0)): # dois notebooks frente a frente, fechados pela metade
                    with em(X_+s*.23,Y_-.02,1.066,g): caixa((0,0,.008), (.22,.31,.014), 'metal', .004); caixa((.02,0,.0155), (.12,.27,.001), 'teclas', linha=False); caixa((-.125,0,.095), (.010,.31,.19), 'metal', .003, inclina=-14, linha=False)
                for x, m in ((X_+.02,'branco'),(X_-.38,'livroA')): caneca(x, Y_+.22, 1.066, m, 60)
                caixa((-1.62,F_-.05,1.62), (1.30,.03,.80), 'feltro', .006) # painel de feltro com cabos enrolados no gancho
                for i in range(4): cx = -2.08+i*.31; cil((cx,F_-.09,1.86), .010, .07, 'metal', eixo='y', lados=8); [tubo([(cx+math.cos(a)*(.075+j*.008),F_-.10-j*.012,1.76+math.sin(a)*(.10+j*.008)) for a in [b*2*math.pi/12 for b in range(13)]], .006, ('livroA','azul','livroC','branco')[i], 5, 1) for j in range(2)]
                caixa((-1.95,F_-.075,1.38), (.30,.02,.20), 'papel', .001, linha=False); caixa((-1.45,F_-.075,1.38), (.42,.02,.24), 'azul', .001, linha=False)
            elif nome_ == 'neutro': # estante de livros e um banco de leitura, para time sem canto próprio
                fundo_('grafite')
                for z in (.10,.50,.90,1.30,1.70): caixa((-3.05,F_-.19,z), (2.62,.32,.03), 'carvalho', .004)
                for x in (-4.35,-3.48,-2.61,-1.75): caixa((x,F_-.19,.90), (.03,.32,1.63), 'carvalho', .004)
                for z in (.115,.515,.915,1.315):
                    for x0 in (-4.31,-3.44,-2.57): livros(x0, x0+random.uniform(.32,.74), F_-.18, z, .30)
                for x, m in ((-4.0,'livroC'),(-2.2,'branco')): caixa((x,F_-.19,1.805), (.34,.26,.18), m, .006, linha=False)
                with em(-3.05,F_-.19,1.715): planta(0, 0, .28, 3, 7, 'branco')
                caixa((-1.28,2.96,.22), (.74,.62,.30), 'estofado', .05, seg=3); caixa((-1.28,3.24,.52), (.74,.14,.50), 'estofado', .05, seg=3, inclina=0); [caixa((-1.28+a,2.96+b,.05), (.04,.04,.10), 'noz', linha=False) for a in (-.3,.3) for b in (-.24,.24)]
                caixa((-1.28,F_-.06,1.50), (.030,.10,.10), 'preto', .004, linha=False); tubo([(-1.28,F_-.10,1.50),(-1.28,F_-.34,1.62)], .008, 'preto', 6, curvo=False); cil((-1.28,F_-.36,1.57), .085, .10, 'branco', .045, 24, tampa=False); cil((-1.28,F_-.36,1.53), .070, .006, 'lampada', lados=20) # arandela
                cil((-2.02,2.84,.30), .17, .02, 'carvalho', lados=26); cil((-2.02,2.84,.15), .014, .30, 'preto', lados=10); cil((-2.02,2.84,.018), .11, .014, 'preto', lados=22); caderno(-2.02, 2.84, .31, 'livroB', 25)
            else: # qualidade: bancada de testes e aparelhos
                fundo_('escuro'); Z_ = .90; caixa((-2.61,F_-.36,Z_-.02), (3.5,.66,.04), 'carvalho', .006); caixa((-2.61,F_-.36,Z_+.002), (2.5,.46,.004), 'folha', linha=False) # manta verde de bancada
                for x in (-4.30,-2.61,-.92): caixa((x,F_-.36,.43), (.05,.58,.86), 'preto', .004)
                caixa((-3.90,F_-.36,.44), (.62,.52,.76), 'branco', .006); [caixa((-3.90,F_-.622,.20+i*.24), (.58,.006,.215), 'grafite', .003, linha=False) for i in range(3)]
                caixa((-2.61,F_-.05,1.55), (3.3,.03,.86), 'feltro', .006); caixa((-2.61,F_-.16,1.22), (3.3,.22,.022), 'carvalho', .003); barra_luz(2.9, 2.06)
                for i in range(5): # aparelhos em pé, cada um com a tela acesa
                    x = -3.32+i*.20; w_, h_ = ((.075,.155),(.080,.165),(.16,.22),(.075,.155),(.08,.165))[i]; caixa((x,F_-.36,Z_+.012), (w_*.8,.10,.02), 'metal', .003, linha=False); caixa((x,F_-.35,Z_+.02+h_/2), (w_,.010,h_), 'preto', .003, inclina=0); caixa((x,F_-.3562,Z_+.02+h_/2), (w_-.008,.002,h_-.012), ('led','led','branco','led','lampada')[i], linha=False)
                bx, by = -2.02, F_-.34; caixa((bx,by,Z_+.02), (.42,.34,.036), 'preto', .006) # máquina que toca a tela do aparelho sozinha: pórtico de dois eixos
                for s in (-1,1): caixa((bx+s*.185,by,Z_+.19), (.024,.05,.31), 'metal', .003)
                caixa((bx,by,Z_+.335), (.42,.05,.03), 'metal', .004); caixa((bx+.05,by-.03,Z_+.315), (.07,.07,.09), 'azul', .008); cil((bx+.05,by-.03,Z_+.215), .008, .12, 'metal', lados=10); cil((bx+.05,by-.03,Z_+.150), .012, .02, 'preto', lados=10); caixa((bx+.04,by-.03,Z_+.044), (.085,.17,.010), 'preto', .003, linha=False); caixa((bx+.04,by-.03,Z_+.0502), (.075,.155,.002), 'led', linha=False)
                with em(-1.42,F_-.32,Z_): caixa((0,0,.13), (.38,.24,.25), 'grafite', .012); caixa((-.06,-.1215,.145), (.21,.004,.15), 'led', linha=False); [cil((.13,-.125,.06+i*.055), .015, .014, 'metal', eixo='y', lados=14) for i in range(4)]; [tubo([(-.10+i*.09,-.125,.035),(-.10+i*.10,-.22,.02),(-.28+i*.06,-.25,.006)], .005, ('livroA','preto')[i%2], 6, 3) for i in range(3)]
                luminaria(-3.62, F_-.22, Z_, -40); cil((-1.02,F_-.30,Z_+.06), .035, .12, 'preto', lados=18); [cil((-1.02,F_-.30,Z_+.145+i*.052), .032, .046, m, lados=18) for i, m in enumerate(('folha','livroC','livroA'))] # torre de sinal
                for i in range(6): x = -4.05+i*.21; caixa((x,F_-.085,1.62+(i%3)*.05), (.028,.02,.24), ('livroA','azul','metal')[i%3], .006, linha=False); caixa((x,F_-.083,1.46+(i%3)*.05), (.012,.012,.12), 'metal', linha=False)
                [caixa_rotulo(-2.55+i*.34, F_-.16, 1.231, .29, .19, .14, ('papelao','branco','papelao','branco')[i%4]) for i in range(5)]
                for i in range(3): caixa((-2.45+i*.40,F_-.075,1.70), (.27,.012,.36), 'papelao', .003); caixa((-2.45+i*.40,F_-.083,1.69), (.23,.003,.31), 'papel', linha=False); caixa((-2.45+i*.40,F_-.086,1.865), (.10,.012,.025), 'metal', .003, linha=False); [caixa((-2.50+i*.40,F_-.086,1.78-j*.045), (.018,.002,.018), 'folha', linha=False) for j in range(5)] # listas de conferência
                banco_(-3.05, 2.72, .66); banco_(-1.75, 2.74, .66)
        luzes.append(((k_*CEL,0),(7.5,5.5),13)); [foco(k_*CEL+x, 1.8, (k_*CEL+x,3.35,1.05), 130, 64) for x in (-3.5,-1.7)]; foco(k_*CEL-2.6, 1.6, (k_*CEL-2.5,2.9,.8), 90, 66, Q2)
elif MOD == 'direcao':
    casca(None, 'escuro'); janela(0); barra(-4.3, 4.3); POSTOS = [(1.5,.35)]
    caixa((1.0,.35,.006), (3.9,3.3,.012), 'tapete', .004); caixa((-2.75,-1.75,.006), (2.6,2.9,.012), 'feltro', .004)
    # estante de nogueira com portas embaixo
    for z in (.62,1.00,1.38,1.76,2.14): caixa((-2.85,P/2-.20,z), (2.7,.36,.03), 'noz', .004)
    for x in (-4.2,-3.3,-2.4,-1.5): caixa((x,P/2-.20,1.10), (.03,.36,2.11), 'noz', .004)
    caixa((-2.85,P/2-.19,.33), (2.67,.34,.58), 'noz')
    for i in range(6): caixa((-3.975+i*.45,P/2-.378,.335), (.44,.018,.55), 'noz', .003, linha=False); caixa((-3.975+i*.45+(.17 if i%2==0 else -.17),P/2-.394,.50), (.012,.014,.12), 'metal', .003, linha=False)
    for z, x0, k in ((.635,-4.16,.55),(.635,-2.36,.8),(1.015,-3.26,.7),(1.015,-4.16,.35),(1.395,-4.16,.8),(1.395,-2.36,.45),(1.775,-3.26,.5)): livros(x0, x0+k, P/2-.19, z, .28, ('livroB','livroB','branco','papel','tecido','livroA'))
    with em(-2.85,P/2-.20,.635): planta(0, 0, .22, 3, 6, 'branco')
    with em(-1.95,P/2-.20,1.015): planta(0, 0, .26, 3, 7, 'branco')
    for x, z, m in ((-3.7,1.88,'livroC'),(-2.0,1.86,'branco'),(-2.9,1.47,'metal')): caixa((x,P/2-.20,z), (.32,.24,.17), m, .006, linha=False)
    x = -1.12 # molduras: arquitetura, planta do andar e o que está em desenvolvimento
    for n, w in (('arquitetura',1.84),('planta',1.376),('agora',1.376)): caixa((x+w/2+.035,P/2-.022,1.62), (w+.07,.036,.87), 'noz', .005); desenho(n, (x+w/2+.035,P/2-.0415,1.62), w, .80, -90); x += w+.07+.14
    # aparador
    caixa((1.44,P/2-.25,.40), (3.5,.44,.50), 'noz', .005)
    for i in range(4): caixa((.135+i*.87,P/2-.478,.40), (.86,.018,.48), 'noz', .003, linha=False); caixa((.135+i*.87,P/2-.490,.60), (.18,.012,.012), 'metal', .003, linha=False)
    for x in (-.2,3.08): caixa((x,P/2-.25,.075), (.04,.36,.15), 'metal', .003, linha=False)
    with em(-.05,P/2-.25,.65): planta(0, 0, .40, 3, 9, 'branco')
    for i, m in enumerate(('livroB','papel','livroA')): caixa((2.75,P/2-.25,.667+i*.035), (.30-i*.02,.22-i*.01,.033), m, .003, giro=i*6, linha=False, seg=1)
    caixa((1.5,P/2-.27,.70), (.44,.34,.10), 'branco', .012, linha=False); caixa((1.5,P/2-.27,.765), (.36,.26,.03), 'branco', .008, linha=False); caixa((1.5,P/2-.44,.70), (.30,.012,.02), 'preto', linha=False) # impressora
    # canto de conversa
    with em(-3.80,-1.75):
        caixa((0,0,.22), (.86,2.20,.18), 'couro', .03, seg=3); caixa((-.33,0,.52), (.20,2.20,.50), 'couro', .05, seg=3)
        for s in (-1,1): caixa((0,s*1.02,.40), (.86,.18,.40), 'couro', .05, seg=3); caixa((.06,s*.465,.375), (.72,.90,.15), 'couro', .045, linha=False, seg=3); caixa((-.17,s*.465,.58), (.18,.88,.36), 'couro', .06, inclina=-12, linha=False, seg=3)
        for a in (-.36,.36):
            for b in (-1.0,1.0): caixa((a,b,.06), (.04,.04,.13), 'metal', linha=False)
        caixa((-.02,-.72,.60), (.14,.42,.40), 'estofado', .06, giro=8, inclina=-22, linha=False, seg=3)
    placa((-2.45,-1.75,.36), .70, 1.20, .035, .14, 'noz')
    for a in (-.24,.24):
        for b in (-.46,.46): cil((-2.45+a,-1.75+b,.17), .014, .345, 'preto', lados=10)
    for i, m in enumerate(('livroB','papel')): caixa((-2.42,-1.45,.390+i*.026), (.20,.28,.025), m, .002, giro=i*9-4, linha=False, seg=1)
    with em(-2.45,-2.05,.378): planta(0, 0, .20, 3, 6, 'branco')
    for s in (-1,1): # cadeiras de visita
        with em(.30,.35+s*.62,0,180+s*8):
            caixa((0,0,.45), (.50,.52,.08), 'estofado', .035, seg=3); caixa((.235,0,.72), (.06,.50,.44), 'estofado', .028, inclina=11, linha=False, seg=3)
            for b in (-1,1): tubo([(-.20,b*.22,0),(-.19,b*.22,.42),(.17,b*.22,.42),(.24,b*.22,0)], .011, 'preto', 8, curvo=False)
    planta(4.0, 2.95, 1.25, 3, 14, 'branco'); planta(-4.0, .55, 1.0, 3, 13, 'branco')
    with em(4.05,-.9): cil((0,0,.012), .15, .024, 'preto', lados=24); tubo([(0,0,.02),(0,0,1.30),(-.02,0,1.50),(-.14,0,1.60)], .010, 'preto', 8, 4); cil((-.16,0,1.52), .17, .20, 'papel', .11, 28, tampa=False); cil((-.16,0,1.44), .05, .06, 'lampada', lados=12)
    grupo = 'posto0'; linhas[grupo] = []; telas[0] = []
    with em(*POSTOS[0]):
        placa((-.12,0,.728), 1.04, 2.50, .044, .05, 'noz')
        for b in (-1.14,1.14): caixa((-.12,b,.353), (.92,.05,.706), 'noz', .005)
        caixa((-.50,0,.45), (.03,2.23,.46), 'noz', .003); caixa((.17,.06,.7515), (.40,1.02,.003), 'couro', .001, linha=False, seg=1); teclado(.12, 0); caixa((.13,.31,.769), (.105,.060,.032), 'preto', .015, linha=False, seg=3)
        painel('t0_0', -.28, 0, 1.16, .70, .395, tipo='centro')
        for i, s in ((1,-1),(2,1)): painel(f't0_{i}', -.13, s*.655, 1.16, .60, .34, giro=-s*28); tubo([(-.39,0,1.15),(-.385,s*.38,1.15),(-.27,s*.58,1.16),(-.165,s*.635,1.16)], .012, 'metal', 8, 3)
        caixa((-.395,0,.76), (.09,.13,.02), 'preto', .004, linha=False); cil((-.395,0,.96), .018, .42, 'metal', lados=14); caixa((-.335,0,1.16), (.10,.05,.05), 'preto', .006, linha=False)
        computador(-.10, .90); gaveteiro(-.10, -.88, 'noz'); luminaria(-.42, 1.02, .75, -30); fone(-.02, -1.02, .75, 10); caderno(.18, -.68, .75, 'couro', 8); caneca_solta(0, .20, .62, 'livroB', 40); caixa((-.30,-1.0,.765), (.21,.29,.03), 'papel', .002, giro=6, linha=False)
        tubo([(-.44,.05,.72),(-.46,.20,.60),(-.44,.60,.45),(-.31,.88,.36)], .0045, 'preto'); tubo([(-.44,.0,.72),(-.46,.10,.40),(-.44,.30,.03),(-.40,.70,.012),(-.31,.88,.08)], .005, 'preto')
        cadeira_solta(0, .62, 0, 0, 'couro', alta=True)
    luzes = [((.6,-.2),(6.0,4.5),13)]; [foco(x, 1.9, (x,3.45,1.62), 95, 44, Q2) for x in (-.15,1.45,2.95)]; [foco(x, 1.7, (x,3.3,1.2), 130, 60) for x in (-3.5,-2.2)]; foco(-2.3, -1.7, (-3.4,-1.75,.4), 150, 66); foco(1.0, .9, (1.35,.35,.75), 60, 62, Q2); foco(3.3, 1.9, (3.95,2.95,.8), 45, 50)
elif MOD == 'convivencia':
    casca(-1.0, 'escuro'); barra(-4.3, -1.6); barra(-.4, 4.2); caixa((W,0,A/2), (.12,P,A), 'parede'); caixa((-L/2+.012,0,.05), (.02,P,.1), 'branco')
    # café: balcão, máquina, pia, prateleira e geladeira
    caixa((1.75,P/2-.31,.46), (3.50,.60,.80), 'branco', .004); caixa((1.75,P/2-.31,.04), (3.44,.54,.08), 'preto', linha=False); caixa((1.75,P/2-.32,.885), (3.56,.66,.045), 'noz', .006)
    for i in range(5): caixa((.35+i*.70,P/2-.619,.47), (.685,.018,.74), 'volumeB', .003, linha=False); caixa((.35+i*.70,P/2-.632,.80), (.16,.012,.012), 'metal', .003, linha=False)
    with em(.95,P/2-.33,.908): # máquina de café, sem marca
        caixa((0,.02,.20), (.52,.42,.32), 'metal', .02, linha=False); caixa((0,-.10,.025), (.50,.44,.05), 'preto', .008, linha=False); caixa((0,-.02,.385), (.50,.40,.04), 'preto', .01, linha=False)
        for a in (-.13,.13): cil((a,-.235,.21), .036, .05, 'preto', lados=14); tubo([(a,-.24,.20),(a,-.37,.185)], .012, 'preto', 6, curvo=False); caneca(a, -.24, .052, 'branco', 90)
        for a in (-.15,-.05,.05,.15): cil((a,.02,.43), .034, .06, 'branco', .038, 12)
    with em(.45,P/2-.30,.908): caixa((0,0,.13), (.16,.22,.26), 'preto', .012, linha=False); cil((0,0,.34), .07, .16, 'terra', .085, 16)
    caixa((2.45,P/2-.30,.9085), (.50,.38,.004), 'preto', .001, linha=False, seg=1); tubo([(2.45,P/2-.12,.91),(2.45,P/2-.12,1.14),(2.45,P/2-.20,1.19),(2.45,P/2-.27,1.13)], .011, 'metal', 8, 4)
    caixa((1.75,P/2-.13,1.52), (3.3,.24,.03), 'noz', .004)
    for i in range(9): caneca(.35+i*.20, P/2-.13, 1.535, ('branco','livroB','branco','livroC','livroA')[i%5], i*37)
    for i in range(4): cil((2.35+i*.17,P/2-.13,1.62), .055, .17, ('papel','terra','livroA','branco')[i], lados=16)
    with em(3.15,P/2-.13,1.535): planta(0, 0, .26, 3, 7, 'branco')
    caixa((4.02,P/2-.36,.95), (.72,.68,1.84), 'metal', .012); caixa((4.02,P/2-.712,1.33), (.70,.03,1.04), 'metal', .008, linha=False); caixa((4.02,P/2-.712,.42), (.70,.03,.74), 'metal', .008, linha=False)
    for z, h in ((1.25,.60),(.60,.24)): caixa((3.74,P/2-.745,z), (.02,.03,h), 'preto', .005, linha=False)
    # mesa alta com banquetas
    cil((1.70,.85,1.05), .42, .035, 'noz', lados=32); cil((1.70,.85,.53), .03, 1.02, 'preto', lados=12); cil((1.70,.85,.012), .26, .024, 'preto', lados=24); linhas['sala'].append([[1.70,.85,.53],[.8,.8,1.06]]); caneca(1.55, .95, 1.068, 'livroA', 30); caneca(1.86, .74, 1.068, 'branco', 200)
    for a in (35,155,275):
        with em(1.70+math.cos(math.radians(a))*.72, .85+math.sin(math.radians(a))*.72): cil((0,0,.74), .17, .05, 'estofado', lados=20); cil((0,0,.37), .02, .70, 'metal', lados=10); cil((0,0,.012), .18, .022, 'metal', lados=20); tubo([(math.cos(t)*.13,math.sin(t)*.13,.28) for t in [i*math.pi/6 for i in range(13)]], .008, 'metal', 6, 1)
    # sofá, tevê e videogame genérico na parede da esquerda
    caixa((-2.95,.95,.006), (2.7,2.9,.012), 'tapete', .004)
    caixa((-L/2+.045,.95,1.36), (.05,1.62,.94), 'preto', .006); face('t_jogo', 'tela', (-L/2+.0715,.95,1.363), 1.585, .90)
    caixa((-L/2+.24,.95,.27), (.42,2.0,.34), 'noz', .005); caixa((-L/2+.24,.62,.475), (.24,.30,.055), 'branco', .012, linha=False); caixa((-L/2+.362,.62,.475), (.004,.12,.006), 'led', linha=False)
    for y in (1.15,1.42): caixa((-L/2+.26,y,.462), (.09,.15,.035), 'preto', .016, linha=False, seg=3)
    with em(-L/2+.24,1.75,.44): planta(0, 0, .28, 3, 7, 'branco')
    with em(-1.85,.95,0,0):
        caixa((0,0,.24), (.88,2.10,.20), 'estofado', .03, seg=3); caixa((.34,0,.56), (.20,2.10,.52), 'estofado', .05, seg=3)
        for s in (-1,1): caixa((0,s*.98,.42), (.88,.16,.42), 'estofado', .05, seg=3); caixa((-.06,s*.45,.42), (.72,.88,.15), 'estofado', .045, linha=False, seg=3); caixa((.18,s*.45,.64), (.18,.86,.38), 'estofado', .06, inclina=12, linha=False, seg=3)
        for a in (-.36,.36):
            for b in (-.95,.95): caixa((a,b,.07), (.04,.04,.14), 'noz', linha=False)
        caixa((.02,.62,.64), (.14,.40,.38), 'livroC', .06, giro=-8, inclina=20, linha=False, seg=3)
    # jogo de tabuleiro na mesa baixa, com quatro poltronas pequenas
    caixa((-2.9,-2.05,.006), (2.7,2.5,.012), 'feltro', .004); placa((-2.9,-2.05,.44), .86, .86, .035, .12, 'carvalho')
    for a in (-.32,.32):
        for b in (-.32,.32): cil((-2.9+a,-2.05+b,.21), .018, .42, 'preto', lados=10)
    caixa((-2.9,-2.05,.4655), (.46,.46,.016), 'noz', .003, linha=False)
    for i in range(8):
        for j in range(8):
            if (i+j)%2: caixa((-2.9+(i-3.5)*.052,-2.05+(j-3.5)*.052,.4738), (.052,.052,.001), 'papel', linha=False)
    for i, (a, b, m) in enumerate(((0,1,'livroA'),(2,1,'livroA'),(1,2,'livroA'),(4,1,'livroA'),(5,2,'livroA'),(1,6,'preto'),(3,6,'preto'),(4,5,'preto'),(6,5,'preto'),(7,6,'preto'))): cil((-2.9+(b-3.5)*.052,-2.05+(a-3.5)*.052,.479), .019, .010, m, lados=12) # cada cor do lado de quem joga
    for giro, dx, dy in ((0,1,0),(180,-1,0)):
        with em(-2.9+dx*.86, -2.05, 0, giro):
            caixa((0,0,.455), (.50,.54,.11), 'couro', .04, seg=3); caixa((.25,0,.74), (.08,.52,.46), 'couro', .035, inclina=10, seg=3)
            for a in (-.19,.19):
                for b in (-.20,.20): cil((a,b,.20), .013, .40, 'noz', lados=8)
    # pebolim
    with em(2.45,-1.95):
        for a in (-.62,.62):
            for b in (-.31,.31): caixa((a,b,.35), (.09,.09,.70), 'preto', .01, linha=False)
        caixa((0,0,.70), (1.40,.74,.06), 'noz', .006); caixa((0,0,.735), (1.24,.62,.012), 'grama', linha=False)
        for b in (-.35,.35): caixa((0,b,.82), (1.40,.045,.22), 'noz', .006, linha=False)
        for a in (-.68,.68): caixa((a,0,.82), (.045,.74,.22), 'noz', .006, linha=False)
        linhas['sala'].append([[2.45,-1.95,.82],[1.4,.76,.22]])
        for i in range(8):
            x = -.52+i*1.04/7; m = 'livroA' if i in (0,1,3,5) else 'livroB'; s = -1 if m == 'livroA' else 1; cil((x,s*.13,.895), .008, 1.10, 'metal', eixo='y', lados=8); cil((x,s*.74,.895), .017, .12, 'preto', eixo='y', lados=10)
            for b in ((0,) if i in (0,7) else (-.16,0,.16)): caixa((x,b,.835), (.022,.045,.13), m, .005, linha=False); bola((x,b,.922), .017, 'papel', sub=1)
    desenho('mural', (-2.95,P/2-.0362,1.55), 1.376, .80, -90); caixa((-2.95,P/2-.02,1.55), (1.446,.03,.87), 'noz', .005)
    planta(4.0, -.35, 1.15, 3, 14, 'branco'); planta(-4.0, 3.0, 1.0, 3, 13, 'branco'); planta(-4.05, -.75, .7, 3, 10, 'barro')
    # lugares de quem está descansando: x, y, para onde olha (graus, 0 = +x) e pose
    cil((1.70,.85,1.078), .055, .014, 'preto', lados=24); cil((1.70,.85,1.17), .008, .18, 'metal', lados=10); cil((1.70,.85,1.285), .085, .085, 'branco', .045, 24, tampa=False); cil((1.70,.85,1.255), .068, .006, 'lampada', lados=20); focos.append(((1.70,.85,2.1),(1.70,.85,0),90,92,Q1)) # luminária de mesa
    for s in (-1,1): caixa((2.45+s*.94,-1.95,1.02), (.04,.04,2.04), 'preto', .004, linha=False); caixa((2.45+s*.94,-1.95,.012), (.16,.42,.024), 'preto', .005, linha=False) # pórtico do pebolim, com pés no chão
    caixa((2.45,-1.95,2.04), (1.92,.05,.05), 'preto', .005, linha=False); caixa((2.45,-1.95,2.012), (1.5,.036,.006), 'lampada', linha=False); [focos.append(((2.45+d,-1.95,2.0),(2.45+d,-1.95,0),90,92,Q1)) for d in (-.35,.35)]
    luzes = [((0,0),(7.5,5.5),15)]; [foco(x, 1.7, (x,3.1,1.0), 130, 60) for x in (.7,2.2,3.7)]; foco(-1.0, .95, (-2.6,.95,.4), 120, 74); foco(-2.9, -.9, (-2.9,-2.05,.4), 130, 62); foco(-2.9, 1.9, (-2.95,3.45,1.5), 60, 44, Q2)
elif MOD == 'recepcao': # a entrada: frente para a calçada. Centro em (-13,68; -4,66) do prédio; quem entra segue reto até o corredor
    hx, hy, XP = L/2, P/2, 1.40 # XP: eixo da porta da rua e da passagem para o corredor
    caixa((0,0,-.06), (L,P,.12), 'piso'); caixa(((XP-1.15-hx-.12)/2,hy+.06,A/2), (XP-1.15+hx+.12,.12,A), 'parede'); caixa(((XP+1.15+hx)/2,hy+.06,A/2), (hx-XP-1.15,.12,A), 'parede'); caixa((XP,hy+.06,2.66), (2.3,.12,.68), 'parede'); barra(-hx+.16, XP-1.30); barra(XP+1.30, hx-.16)
    fita(x0=-hx+.04, x1=XP-1.18); fita(x0=XP+1.18, x1=hx-.04); [caixa((XP+s*1.15,hy+.06,1.14), (.05,.16,2.28), 'preto', .004) for s in (-1,1)]
    for x in (-1.5,1.5): caixa((x,0,.0008), (.007,P,.0016), 'grafite', linha=False)
    # balcão com painel de ripas atrás
    bx, by = -1.95, 1.55; placa((bx,by,1.06), 3.1, .56, .05, .07, 'noz'); caixa((bx,by-.02,.52), (2.96,.40,1.02), 'preto', .006); [caixa((bx-1.44+i*.0745,by-.232,.55), (.040,.026,.94), 'noz', .004, linha=False) for i in range(39)]; caixa((bx,by-.252,.045), (2.96,.012,.012), 'fita', linha=False); caixa((bx,by-.20,1.024), (2.9,.10,.006), 'lampada', linha=False)
    caixa((bx,by+.50,.735), (2.8,.62,.03), 'carvalho', .005, linha=False); caixa((bx-.35,by+.42,1.05), (.60,.020,.36), 'preto', .004, linha=False); caixa((bx-.35,by+.44,.85), (.05,.03,.20), 'preto', linha=False); caixa((bx+.75,by-.02,1.12), (.22,.16,.012), 'azul', .003, giro=8, linha=False)
    with em(bx+1.15,by,1.085): planta(0, 0, .32, 3, 8, 'branco')
    [caixa((bx-1.70+i*.1385,hy-.022,1.05), (.072,.036,2.0), 'noz', .004, linha=False) for i in range(26)]
    with em(-3.88,-1.55): # espera
        caixa((0,0,.24), (.82,2.10,.20), 'estofado', .03, linha=False, seg=3); caixa((-.31,0,.54), (.18,2.10,.46), 'estofado', .05, linha=False, seg=3); [caixa((.06,s*.45,.41), (.66,.88,.14), 'estofado', .045, linha=False, seg=3) for s in (-1,1)]
        for s in (-1,1): caixa((0,s*.98,.40), (.82,.14,.36), 'estofado', .045, linha=False, seg=3)
        for a in (-.33,.33):
            for b in (-.95,.95): caixa((a,b,.07), (.04,.04,.14), 'noz', linha=False)
    linhas['sala'].append([[-3.88,-1.55,.4],[.82,2.1,.7]]); caixa((-3.05,-1.55,.006), (2.6,2.9,.012), 'tapete', .004, linha=False); placa((-2.62,-1.55,.38), .60, .95, .03, .10, 'noz')
    for a in (-.2,.2):
        for b in (-.34,.34): cil((-2.62+a,-1.55+b,.18), .013, .36, 'preto', lados=8)
    caixa((-2.62,-1.35,.41), (.2,.27,.02), 'livroB', .002, giro=12, linha=False)
    with em(-3.95,-3.05): cil((0,0,.012), .15, .024, 'preto', lados=24); tubo([(0,0,.02),(0,0,1.30),(.02,0,1.50),(.14,0,1.60)], .010, 'preto', 8, 4); cil((.16,0,1.52), .17, .20, 'papel', .11, 28, tampa=False); cil((.16,0,1.44), .05, .06, 'lampada', lados=12)
    # o robô da casa em exposição
    caixa((3.72,.35,.35), (.62,.62,.70), 'noz', .010); caixa((3.72,.35,.706), (.58,.58,.012), 'preto', .003, linha=False); caixa((3.402,.35,.66), (.010,.50,.012), 'fita', linha=False)
    with em(3.72,.35,.712,-72): malote()
    caixa((XP,-2.55,.008), (2.1,1.25,.016), 'feltro', .004, linha=False); planta(-4.0, 3.0, 1.15, 3, 14, 'branco'); planta(3.95, 2.95, 1.25, 3, 14, 'branco'); planta(3.95, -2.85, 1.0, 3, 12, 'barro')
    # fachada: vidro baixo, porta dupla aberta e o letreiro sobre um pórtico
    grupo = 'fachada'
    def vidro_baixo(a0, a1, fixo, ao_longo):
        n = max(1, round((a1-a0)/1.5)); e = (a1-a0)/n; po = lambda a: (a,fixo) if ao_longo == 'x' else (fixo,a); di = lambda a, b: (a,b) if ao_longo == 'x' else (b,a)
        caixa((*po((a0+a1)/2),.10), (*di(a1-a0,.10),.20), 'parede', linha=False); caixa((*po((a0+a1)/2),1.08), (*di(a1-a0,.05),.04), 'preto', linha=False)
        for i in range(n+1): caixa((*po(a0+i*e),.62), (*di(.045,.05),.92), 'preto', linha=False)
        for i in range(n): face('vidro_fachada', 'vidro', (*po(a0+(i+.5)*e),.63), e-.045, .86, -90 if ao_longo == 'x' else 0)
    vidro_baixo(-hx, XP-.95, -hy-.03, 'x'); vidro_baixo(XP+.95, hx, -hy-.03, 'x'); vidro_baixo(-hy, hy, -hx-.06, 'y')
    grupo = 'portico'; porta(XP-.475, -hy-.03, 0, 96); porta(XP+.475, -hy-.03, 180, -96)
    for s in (-1,1): caixa((XP+s*2.15,-hy-.52,1.30), (.10,.10,2.60), 'preto', .006, linha=False); caixa((XP+s*2.15,-hy-.28,2.55), (.08,.44,.08), 'preto', .004, linha=False)
    caixa((XP,-hy-.52,2.56), (4.4,.12,.12), 'preto', .006, linha=False); caixa((XP,-hy-.52,2.496), (4.1,.05,.006), 'lampada', linha=False); [caixa((XP+x,-hy-.52,2.75), (.03,.03,.30), 'preto', linha=False) for x in (-1.5,0,1.5)]
    caixa((XP,-hy-.52,3.12), (4.10,.07,1.04), 'preto', .010, linha=False); face('t_letreiro', 'tela', (XP,-hy-.558,3.12), 4.0, 1.0, -90); grupo = 'sala'
    focos += [((XP+d,-hy-.52,2.47),(XP+d,-hy-.60,0),70,110,Q1) for d in (-1.2,1.2)]; [foco(x, .6, (x,2.2,.95), 130, 64) for x in (-2.9,-1.0)]; foco(-1.9, 2.3, (-1.9,3.45,1.2), 90, 96, Q2); foco(-2.6, -1.0, (-3.4,-1.55,.4), 130, 66); foco(2.7, .1, (3.72,.35,.95), 120, 40, Q2); foco(XP, -1.2, (XP,-2.4,0), 60, 60, Q2)
    luzes = [((0,0),(7.5,5.5),15)]
elif MOD == 'predio': # corredor, portas e divisórias; coordenadas do prédio, com o centro no meio das quatro primeiras colunas. As salas novas nascem à direita
    PASSO, YB = 9.12, 4.66; COL = [(c-1.5)*PASSO for c in range(5)]; y0, y1 = -1.04, 1.16; x0, xE = COL[0]-4.62, COL[4]+4.56
    SALA_X = [COL[3]-.15, COL[4]-.15, COL[1]-.15, COL[3]-.15, COL[4]-.15, COL[2]-.15, COL[2]-1.0, -13.72, COL[1]+3.05]; FRENTE_, FUNDO_ = [SALA_X[i] for i in (6,3,4)], [SALA_X[i] for i in (7,2,5,0,1)]; OFI = [SALA_X[8]-.51, SALA_X[8]+.51]; ENTRA = COL[0]+1.40
    caixa(((x0+xE)/2,.06,-.06), (xE-x0,y1-y0,.12), 'cimento', linha=False); caixa(((x0+xE)/2,.06,-.17), (xE-x0+.2,17.0,.10), 'cimento', linha=False) # piso e laje
    for c in range(10): caixa((x0+4.6+c*4.56,.06,.0015), (.010,y1-y0,.003), 'grafite', linha=False)
    caixa(((x0+xE)/2,y1-.16,.003), (xE-x0,.030,.006), 'fita', linha=False) # fio de luz no piso, junto das vidraças
    for x in (-17.6,-6.6,7.9,18.2,26.6): planta(x, y0+.36, .85, 3, 11, 'branco')
    for x in (9.7,16.4):
        with em(x,y0+.25): caixa((0,0,.42), (1.7,.40,.05), 'noz', .008, linha=False); [caixa((a,0,.20), (.05,.36,.40), 'preto', .004, linha=False) for a in (-.7,.7)]
    def fecho(x, g_): # vidro baixo numa ponta do corredor
        global grupo; grupo = g_; caixa((x,.06,.10), (.10,y1-y0,.20), 'parede', linha=False); caixa((x,.06,1.08), (.05,y1-y0,.04), 'preto', linha=False); [caixa((x,.06+s*(y1-y0)/2*.96,.62), (.05,.045,.92), 'preto', linha=False) for s in (-1,0,1)]; [face('vidro_'+g_, 'vidro', (x,.06+s*.53,.63), .98, .86) for s in (-1,1)]
    fecho(x0+.04, 'baixo'); fecho(xE-.03, 'ponta')
    for s_ in (-1,1): # guarda-corpo de vidro que fecha as duas últimas salas; anda junto com a ponta
        yc = .06+s_*4.62; caixa((xE+.02,yc,.13), (.12,7.05,.26), 'parede', linha=False); caixa((xE+.02,yc,1.07), (.06,7.05,.045), 'preto', linha=False)
        for i in range(6): caixa((xE+.02,yc-3.49+i*1.396,.66), (.05,.05,.80), 'preto', linha=False); i < 5 and face('vidro_ponta', 'vidro', (xE+.02,yc-2.79+i*1.396,.66), 1.33, .78)
    grupo = 'baixo' # a ponta anda para a direita quando o prédio cresce
    for c in range(5): vidraca(COL[c]-4.5, COL[c]+4.5, y1-.03, [FUNDO_[c]])
    grupo = 'portas'
    for x in FRENTE_: porta(x, -1.10, 0, -96)
    for x in FUNDO_: porta(x, y1-.03, 0, 96)
    for c in (3,4): porta(COL[c]-.15, YB+3.56, 0, 0) # porta de vidro fechada, para o jardim de trás
    porta(OFI[0], -1.10, 0, -96, 1.02); porta(OFI[1], -1.10, 180, 96, 1.02)
    portas = dict(sala=SALA_X, entrada=ENTRA); luzes = [((x,.06),(7.0,.18),17) for x in COL]
elif MOD == 'academia': # anexo à direita da recepção; o centro fica em (17,76; 4,76) do prédio. Quem treina usa os clipes de vida.py
    X0, X1, hy = -6.42, 2.70, 3.5; XM, LX = (X0+X1)/2, X1-X0
    caixa((XM,0,-.06), (LX,P,.12), 'piso'); caixa((.28,1.05,.006), (4.5,4.3,.012), 'feltro', .004); caixa((-4.55,.55,.006), (3.2,3.4,.012), 'feltro', .004)
    parede_x(hy+.06, X0-.12, X1, rodape=-.072); fita(x0=X0+.04, x1=X1-.04); barra(X0+.16, -.75); barra(-.55, X1-.16); caixa((X0-.06,0,.20), (.12,P,.40), 'parede'); caixa((X0-.06,0,2.88), (.12,P,.24), 'parede'); caixa((X0+.02,0,.415), (.22,P-.05,.03), 'noz', .005)
    for i in range(6): caixa((X0-.06,-hy+.03+i*(P-.06)/5,1.58), (.07,.05,2.36), 'preto', .004)
    for i in range(5): face('vidro', 'vidro', (X0-.06,-hy+.03+(i+.5)*(P-.06)/5,1.58), (P-.06)/5-.05, 2.34)
    caixa((.92,hy-.018,1.28), (3.36,.03,1.56), 'metal', .004); desenho('espelho', (.92,hy-.0342,1.28), 3.30, 1.50, -90); caixa((-4.55,hy-.018,1.28), (2.9,.03,1.56), 'metal', .004); desenho('espelho2', (-4.55,hy-.0342,1.28), 2.84, 1.50, -90)
    # lado da janela: saco, caixas de salto, elásticos, anilhas e bolas
    cil((-5.35,1.35,1.02), .17, 1.10, 'couro', lados=26); [cil((-5.35,1.35,z), .174, .05, 'preto', lados=26) for z in (.52,1.52)]; tubo([(-5.35,1.35,1.57),(-5.35,1.35,2.05)], .008, 'metal', 6, curvo=False); caixa((-5.35,1.72,2.08), (.07,.86,.07), 'preto', .006); caixa((-5.35,2.12,1.05), (.08,.08,2.10), 'preto', .006); caixa((-5.35,1.78,.03), (.62,.95,.06), 'preto', .010); tubo([(-5.35,2.10,1.70),(-5.35,1.72,2.05)], .022, 'preto', 8, curvo=False); linhas['sala'].append([[-5.35,1.35,1.0],[.4,.4,1.2]])
    for i, (w_, h) in enumerate(((.75,.50),(.62,.34))): caixa((-3.55,2.75-i*.85,h/2), (w_,.60,h), 'noz', .008); caixa((-3.55,2.45-i*.85,h/2), (.30,.004,.03), 'azul', linha=False)
    for i, r_ in enumerate((.22,.22,.18,.14)): cil((-4.55+i*.10,3.20,r_+.02), r_, .05, 'preto', eixo='x', lados=26); cil((-4.55+i*.10,3.20,r_+.02), .05, .055, 'metal', eixo='x', lados=12)
    for i, m in enumerate(('livroB','livroC','azul')): bola((-5.95,-.35-i*.42,.17), .165, m, sub=3)
    caixa((-4.85,-1.55,.012), (1.80,.64,.020), 'azul', .008); caixa((-4.85,-2.40,.012), (1.80,.64,.020), 'estofado', .008); planta(-5.9, 3.0, 1.05, 3, 13, 'barro'); planta(-3.0, -2.9, .85, 3, 11, 'branco')
    for i in range(3): # armários
        x = -2.40+i*.42; caixa((x,hy-.24,.95), (.415,.46,1.86), 'volumeB', .004)
        for z in (.50,1.41): caixa((x,hy-.476,z), (.385,.016,.86), 'livroB', .004, linha=False); caixa((x+.14,hy-.488,z), (.014,.012,.12), 'metal', .002, linha=False); [caixa((x-.04,hy-.485,z+.30+k*.035), (.18,.004,.010), 'preto', linha=False) for k in range(3)]
    caixa((-1.08,hy-.19,.46), (.32,.32,.92), 'metal', .02); caixa((-1.08,hy-.19,.925), (.26,.26,.012), 'preto', .004, linha=False); tubo([(-1.08,hy-.08,.92),(-1.08,hy-.08,1.06),(-1.08,hy-.13,1.09),(-1.08,hy-.18,1.05)], .009, 'metal', 8, 4); caixa((-1.08,hy-.356,.62), (.10,.012,.05), 'led', .004, linha=False)
    def halter_(x, y, z, r): cil((x,y,z), .014, .16, 'metal', eixo='y', lados=8); [cil((x,y+s*.095,z), r, .06, 'preto', eixo='y', lados=10) for s in (-1,1)]
    for z in (.30,.64): caixa((.92,hy-.30,z), (1.70,.32,.03), 'preto', .004, inclina=0) # suporte de halteres
    for x in (.10,1.74): caixa((x,hy-.30,.36), (.05,.36,.72), 'preto', .004)
    for j, z in enumerate((.315,.655)):
        for i in range(8): r_ = .070-.012*j-.003*(i%4); halter_(.24+i*.194, hy-.30, z+r_, r_)
    def esteira(x, y):
        caixa((x,y,.075), (1.72,.72,.13), 'preto', .02); caixa((x-.06,y,.143), (1.46,.46,.010), 'feltro', .002, linha=False); [caixa((x-.06,y+s*.29,.147), (1.50,.10,.012), 'metal', .003, linha=False) for s in (-1,1)]
        for s in (-1,1): tubo([(x+.62,y+s*.33,.10),(x+.74,y+s*.33,.70),(x+.80,y+s*.33,1.14)], .022, 'metal', 8, 4); tubo([(x+.76,y+s*.33,.94),(x+.45,y+s*.33,.93),(x+.26,y+s*.33,.89)], .016, 'preto', 8, 4)
        caixa((x+.80,y,1.17), (.06,.70,.30), 'preto', .02, inclina=-22, linha=False); caixa((x+.768,y,1.185), (.006,.40,.15), 'led', inclina=-22, linha=False); linhas['sala'].append([[x+.80,y,.65],[.06,.7,1.3]])
    esteira(1.42, 2.05); esteira(1.42, .95)
    with em(1.32,-.30): # bicicleta: a origem é o quadril de quem pedala, que olha para +x
        for a in (-.32,.78): caixa((a,0,.035), (.08,.50,.05), 'preto', .015, linha=False)
        tubo([(-.32,0,.06),(.05,0,.22),(.34,0,.36),(.60,0,.52)], .035, 'metal', 10, 4); tubo([(.78,0,.06),(.70,0,.30),(.60,0,.52)], .030, 'metal', 10, 4); tubo([(.10,0,.25),(-.02,0,.80)], .024, 'metal', 10, curvo=False)
        caixa((-.03,0,.815), (.26,.17,.06), 'preto', .028, linha=False, seg=3); cil((.74,0,.36), .235, .045, 'preto', eixo='y', lados=28); cil((.74,0,.36), .17, .052, 'metal', eixo='y', lados=28); caixa((.50,0,.36), (.42,.075,.13), 'preto', .03, linha=False)
        tubo([(.60,0,.52),(.55,0,1.04)], .022, 'metal', 10, curvo=False); tubo([(.52,-.25,1.08),(.55,-.10,1.06),(.55,.10,1.06),(.52,.25,1.08)], .016, 'preto', 8, 3); caixa((.60,0,1.15), (.04,.20,.13), 'preto', .012, inclina=-25, linha=False); linhas['sala'].append([[1.57,-.30,.6],[1.2,.5,1.2]])
    caixa((-.35,1.78,.47), (.32,1.16,.08), 'couro', .03, seg=3); [caixa((-.35,1.78+s*.42,.03), (.42,.06,.05), 'preto', .01, linha=False) for s in (-1,1)]; [caixa((-.35,1.78+s*.42,.24), (.06,.06,.40), 'metal', .006, linha=False) for s in (-1,1)] # banco
    for s in (-1,1): caixa((-1.62+s*.52,1.45,.95), (.07,.07,1.90), 'preto', .006); caixa((-1.62+s*.52,1.45,.03), (.08,.60,.06), 'preto', .006, linha=False); caixa((-1.62+s*.52,1.38,1.26), (.05,.12,.04), 'metal', linha=False) # suporte da barra
    caixa((-1.62,1.45,1.87), (1.04,.06,.06), 'preto', .006, linha=False); cil((-1.62,1.36,1.30), .014, 1.62, 'metal', eixo='x', lados=10); [cil((-1.62+s*(.68+.045*k),1.36,1.30), .17-.03*k, .04, ('livroA','preto')[k], eixo='x', lados=24) for s in (-1,1) for k in (0,1)]
    caixa((.75,-1.80,.012), (1.80,.64,.020), 'estofado', .008); caixa((.75,-2.62,.012), (1.80,.64,.020), 'livroA', .008); bola((2.12,-2.55,.29), .29, 'livroC', sub=3)
    for i, m in enumerate(('livroA','livroB','preto')): x = 2.10+(i-1)*.02; y = -1.05-i*.24; bola((x,y,.10), .095, m, (1,1,.95), 2); tubo([(x-.05,y,.16),(x-.055,y,.235),(x+.055,y,.235),(x+.05,y,.16)], .013, m, 6, 4)
    planta(-2.15, -2.85, 1.05, 3, 13, 'branco'); luzes = [((XM,.2),(7.6,5.2),17)]; [foco(x, 1.6, (x,3.4,1.2), 110, 62, FRIO) for x in (-5.2,-3.9,.2,1.7)]; foco(1.4, .2, (1.5,1.2,.3), 110, 80, FRIO); foco(-4.6, -1.0, (-4.8,-1.6,0), 80, 72, Q2); foco(-1.6, -.2, (-1.6,1.4,.9), 90, 60, Q2)
elif MOD == 'oficina': # sala de protótipos: a equipe monta o Malote. Centro em (22,8; -4,66) do prédio. A mesa redonda recebe o globo
    hx, hy = L/2, P/2; MX, MY, TAMPO = .35, -.55, .66; FO, PO, CO = -5.0, 8.5, -.75 # a sala avança 1,5 m sobre a calçada: frente, fundura e centro
    caixa((0,CO,-.06), (L+.12,PO,.12), 'concreto'); parede_x(hy+.06, -hx-.12, hx, [2.54,3.56], 'grafite'); caixa((W+.015,CO,A/2), (.09,PO,A), 'grafite'); caixa((W-.045,CO,A/2), (.03,PO,A), 'parede'); caixa((hx-.012,0,A/2), (.024,P,A), 'grafite')
    caixa((0,FO-.06,.16), (L+.24,.12,.32), 'grafite'); caixa((0,FO-.06,1.10), (L+.2,.06,.045), 'preto'); caixa((hx+.06,-4.25,.16), (.12,1.5,.32), 'grafite'); caixa((hx+.06,-4.25,1.10), (.06,1.5,.045), 'preto'); fita([3.05-.5,3.05+.5])
    for i in range(7): caixa((-hx+.03+i*(L-.06)/6,FO-.06,.70), (.05,.06,.78), 'preto', linha=False); i < 6 and face('vidro', 'vidro', (-hx+.03+(i+.5)*(L-.06)/6,FO-.06,.70), (L-.06)/6-.05, .74, -90)
    face('vidro', 'vidro', (hx+.06,-4.25,.70), 1.42, .74); caixa((hx+.06,-3.52,.70), (.06,.05,.78), 'preto', linha=False)
    # piso: juntas, zona da mesa e caminho do robô
    for x in (-1.5,1.5): caixa((x,CO,.0008), (.007,PO,.0016), 'grafite', linha=False)
    for y in (-3.4,-1.2,1.45): caixa((0,y,.0008), (L,.007,.0016), 'grafite', linha=False)
    anel((MX,MY,.0022), 1.72, 1.765, 'azul', 72)
    for i in range(8): caixa((3.05,1.28+i*.30,.0022), (.045,.17,.0012), 'azul', linha=False)
    # mesa de projeção: carvalho escuro, tampo de vidro preto e o aro de luz
    cil((MX,MY,.03), .60, .06, 'preto', lados=56); cil((MX,MY,.33), .50, .56, 'preto', lados=48); linhas['sala'].append([[MX,MY,.33],[1.76,1.76,.66]])
    for i in range(40):
        a = i*2*math.pi/40
        with em(MX,MY,0,math.degrees(a)): caixa((.515,0,.335), (.030,.050,.55), 'noz', .006, linha=False)
    cil((MX,MY,TAMPO-.052), .84, .030, 'noz', .88, 72); cil((MX,MY,TAMPO-.020), .88, .034, 'noz', lados=72); cil((MX,MY,TAMPO-.003), .795, .006, 'preto', lados=72)
    grupo = 't_aro'; anel((MX,MY,TAMPO+.0006), .803, .826, 'led', 96); grupo = 'sala'; mesa_oficina = dict(x=MX, y=MY, tampo=TAMPO, raio=.88, vidro=.795)
    # bancada comprida no fundo
    by, bz = 3.12, .925; caixa((-1.15,by,.90), (5.9,.72,.05), 'noz', .006); caixa((-1.15,by+.02,.24), (5.7,.60,.03), 'carvalho', .004); linhas['sala'].append([[-1.15,by,.45],[5.9,.72,.9]])
    for x in (-4.0,-2.1,-.2,1.7): [caixa((x,by+s*.29,.44), (.06,.05,.88), 'preto', .004, linha=False) for s in (-1,1)]
    for x in (-1.15,.75):
        caixa((x,by,.66), (.90,.62,.40), 'preto', .004, linha=False); [caixa((x,by-.318,z), (.86,.018,.115), 'noz', .003, linha=False) for z in (.53,.655,.78)]; [caixa((x,by-.331,z+.03), (.22,.010,.010), 'metal', .002, linha=False) for z in (.53,.655,.78)]
    for x, w, h, m in ((-3.55,.42,.30,'papelao'),(-3.02,.36,.24,'papelao'),(-2.55,.34,.34,'preto'),(-1.7,.40,.26,'papelao'),(-.75,.36,.22,'papelao'),(1.28,.44,.28,'papelao')): caixa((x,by+.02,.255+h/2), (w,.40,h), m, .004, giro=random.uniform(-5,5), linha=False); m == 'papelao' and caixa((x,by-.181,.255+h*.62), (.12,.002,.05), 'papel', linha=False)
    caixa((-2.55,hy-.02,1.60), (3.02,.03,1.26), 'noz', .005); desenho('robo', (-2.55,hy-.0362,1.60), 2.94, 1.18, -90); caixa((-2.55,hy-.11,2.262), (2.7,.05,.022), 'preto', .003, linha=False); caixa((-2.55,hy-.11,2.2495), (2.6,.034,.003), 'lampada', linha=False) # desenho do Malote com barra de luz
    # drone
    with em(-3.62,3.10,bz,24):
        caixa((0,0,.055), (.15,.10,.040), 'preto', .014, linha=False, seg=3); caixa((0,0,.079), (.11,.07,.012), 'carvalho', .005, linha=False); caixa((.076,0,.05), (.012,.035,.02), 'led', .003, linha=False)
        for a in (45,135,225,315):
            x, y = math.cos(math.radians(a))*.17, math.sin(math.radians(a))*.17; tubo([(x*.3,y*.3,.058),(x,y,.062)], .008, 'preto', 6, curvo=False); cil((x,y,.072), .014, .030, 'metal', lados=12); caixa((x,y,.090), (.165,.014,.003), 'carvalho', .001, giro=a*1.7, linha=False); tubo([(x*.9,y*.9,.05),(x,y,.0)], .005, 'preto', 6, curvo=False)
    # peças em ordem, em cima de uma manta
    caixa((-2.72,3.06,bz+.002), (.95,.46,.004), 'feltro', .001, linha=False)
    for i in range(2): cil((-3.06+i*.24,3.17,bz+.024), .105, .040, 'preto', lados=26); cil((-3.06+i*.24,3.17,bz+.034), .060, .030, 'carvalho', lados=22)
    for i in range(3): cil((-2.62+i*.10,3.18,bz+.034), .026, .070, 'metal', lados=16); cil((-2.62+i*.10,3.18,bz+.076), .005, .02, 'metal', lados=8)
    caixa((-2.98,2.94,bz+.010), (.25,.13,.012), 'preto', .006, linha=False); [caixa((-2.98+s*.052,2.94,bz+.0165), (.02,.05,.002), 'led', linha=False) for s in (-1,1)]
    for i in range(3): caixa((-2.72+i*.13,2.95,bz+.007), (.10,.14,.004), 'azul', .001, linha=False); caixa((-2.72+i*.13,2.97,bz+.012), (.04,.04,.008), 'preto', linha=False)
    for i in range(6): caixa((-2.36+(i%2)*.06,2.90+(i//2)*.085,bz+.009), (.05,.07,.014), 'papel', .003, linha=False)
    # braço de bancada: gira na base e dobra no cotovelo
    bx, y0_ = -1.62, 3.20; cil((bx,y0_,bz+.020), .085, .04, 'preto', lados=28); cil((bx,y0_,bz+.085), .055, .10, 'noz', lados=24); grupo = 'braco1'; pivos['braco1'] = [bx,y0_,bz+.14]; E_ = (bx,y0_-.10,bz+.50)
    cil((bx,y0_,bz+.150), .060, .034, 'preto', lados=24); cil((bx,y0_,bz+.205), .036, .13, 'preto', eixo='x', lados=20)
    for s in (-1,1): tubo([(bx+s*.040,y0_,bz+.205),(bx+s*.034,E_[1],E_[2])], .0125, 'carvalho', 8, curvo=False)
    tubo([(bx+.02,y0_+.03,bz+.21),(bx+.01,y0_+.03,bz+.36),(bx,E_[1]+.03,E_[2]-.03)], .005, 'preto'); grupo = 'braco2'; pivos['braco2'] = list(E_)
    cil(E_, .032, .115, 'preto', eixo='x', lados=20); P_ = (bx,y0_-.40,bz+.42); [tubo([E_[:1]+E_[1:],P_], .013, 'carvalho', 8, curvo=False)]; bola(P_, .026, 'preto'); tubo([P_,(P_[0],P_[1],P_[2]-.09)], .012, 'metal', 8, curvo=False); caixa((bx,P_[1],P_[2]-.10), (.09,.03,.022), 'preto', .005, linha=False)
    for s in (-1,1): tubo([(bx+s*.036,P_[1],P_[2]-.105),(bx+s*.042,P_[1],P_[2]-.150),(bx+s*.022,P_[1],P_[2]-.185)], .006, 'metal', 6, 2)
    cil((bx,P_[1],P_[2]-.215), .075, .036, 'preto', eixo='x', lados=26); cil((bx,P_[1],P_[2]-.215), .044, .042, 'carvalho', eixo='x', lados=22); grupo = 'sala'
    luminaria(-2.15, 3.36, bz, -80)
    # solda: estação, ferro no suporte, placa presa em duas garras
    caixa((-.42,3.24,bz+.06), (.17,.15,.12), 'preto', .010, linha=False); caixa((-.42,3.163,bz+.075), (.07,.004,.030), 'led', linha=False); cil((-.36,3.160,bz+.035), .012, .012, 'metal', eixo='y', lados=12)
    with em(-.62,3.12,bz): cil((0,0,.006), .045, .012, 'metal', lados=18); tubo([(math.cos(a)*(.016+.0012*i),math.sin(a)*(.016+.0012*i)-.01,.012+.006*i) for i, a in enumerate([k*.9 for k in range(16)])], .0022, 'metal', 5, 2); tubo([(0,-.02,.03),(0,-.075,.135)], .010, 'azul', 8, curvo=False); tubo([(0,-.075,.135),(-.03,-.10,.13),(-.07,.02,.01),(.10,.10,.012),(.17,.12,.03)], .004, 'preto', 6)
    with em(-.12,3.02,bz): cil((0,0,.008), .050, .016, 'preto', lados=20); tubo([(0,0,.01),(0,0,.13)], .006, 'metal', 8, curvo=False); tubo([(-.12,0,.14),(.12,0,.14)], .005, 'metal', 8, curvo=False); caixa((0,-.02,.155), (.15,.10,.004), 'azul', .001, linha=False, inclina=0); caixa((.02,-.02,.160), (.04,.035,.008), 'preto', linha=False)
    # gaveteiro de miudezas, morsa e rolos
    caixa((.62,3.33,bz+.055), (.62,.20,.11), 'preto', .004, linha=False); [caixa((.355+i*.106,3.226,bz+.03+j*.05), (.096,.010,.042), 'papel' if (i+j)%3 else 'azul', .002, linha=False) for i in range(6) for j in range(2)]
    with em(1.42,2.98,bz): caixa((0,.02,.03), (.12,.16,.06), 'azul', .010, linha=False); caixa((0,.06,.10), (.15,.035,.08), 'azul', .008, linha=False); caixa((0,-.04,.10), (.15,.030,.08), 'metal', .005, linha=False); tubo([(0,-.05,.085),(0,-.17,.085)], .010, 'metal', 8, curvo=False); tubo([(-.07,-.165,.085),(.07,-.165,.085)], .005, 'metal', 6, curvo=False)
    # painel de ferramentas: cada uma no seu lugar
    py, X0 = hy-.052, .56; caixa((X0,hy-.02,1.60), (2.16,.026,1.10), 'carvalho', .004); caixa((X0,hy-.10,2.205), (1.9,.05,.022), 'preto', .003, linha=False); caixa((X0,hy-.10,2.1925), (1.8,.034,.003), 'lampada', linha=False)
    for i, (h, l_) in enumerate(((.28,.11),(.24,.09))): caixa((X0-.94+i*.15,py,1.86), (.024,.022,h), 'noz', .006, linha=False); caixa((X0-.94+i*.15,py-.004,1.86+h/2), (l_,.030,.034), 'metal', .005, linha=False)
    for i in range(6): x = X0-.60+i*.075; cil((x,py,2.00), .0135, .095, ('azul','papel','preto')[i%3], lados=10); cil((x,py,1.895), .0035, .115+.012*(i%3), 'metal', lados=6)
    for i in range(5): x = X0+.02+i*.085; h = .22-.022*i; caixa((x,py,1.91), (.017,.008,h), 'metal', .002, linha=False); [cil((x,py,1.91+s*h/2), .019-.0018*i, .009, 'metal', eixo='y', lados=14) for s in (-1,1)]
    for i in range(3): x = X0+.60+i*.14; [tubo([(x+s*.006,py,2.03),(x-s*.008,py,1.96),(x+s*.026,py,1.84)], .0065, ('azul','preto','noz')[i], 6, 3) for s in (-1,1)]; caixa((x,py,2.045), (.022,.014,.05), 'metal', .005, linha=False)
    caixa((X0-.70,py,1.50), (.44,.006,.085), 'metal', .001, linha=False); caixa((X0-.96,py,1.515), (.12,.022,.12), 'noz', .012, linha=False) # serra
    guarda([(X0-.36,py-.004,1.36),(X0-.06,py-.004,1.36),(X0-.36,py-.004,1.66)], [[0,1,2]], 'azul'); guarda([(X0-.32,py-.005,1.395),(X0-.145,py-.005,1.395),(X0-.32,py-.005,1.57)], [[0,1,2]], 'carvalho') # esquadro
    for i, m in enumerate(('preto','azul','papelao','papel')): cil((X0+.12+i*.155,py-.012,1.56), .062, .046, m, eixo='y', lados=26); cil((X0+.12+i*.155,py-.016,1.56), .026, .048, 'preto', eixo='y', lados=18)
    for i in range(3): tubo([(X0+.86+math.cos(a)*(.075-.008*i),py-.012*i,1.52+math.sin(a)*(.075-.008*i)) for a in [k*math.pi/9 for k in range(19)]], .006, ('preto','azul','preto')[i], 6, 1)
    for i in range(7): caixa((X0-.88+i*.115,py,1.22), (.05,.030,.09+.03*(i%3)), ('preto','noz','azul','metal')[i%4], .006, linha=False)
    caixa((X0+.55,py-.03,1.17), (.80,.10,.020), 'noz', .003, linha=False); [cil((X0+.22+i*.10,py-.03,1.225), .030, .09, ('metal','papel','azul')[i%3], lados=16) for i in range(7)]
    # prateleira dos protótipos na parede da esquerda
    sx = -hx+.23; linhas['sala'].append([[sx,1.30,1.0],[.42,2.2,2.0]])
    for z in (.36,.94,1.62): caixa((sx,1.30,z), (.42,2.20,.030), 'noz', .004, linha=False)
    for y in (.22,2.38): caixa((sx-.17,y,1.0), (.04,.035,2.0), 'preto', .003, linha=False); caixa((sx+.17,y,1.0), (.04,.035,2.0), 'preto', .003, linha=False)
    for z in (.925,1.605): caixa((sx+.12,1.30,z-.004), (.03,2.0,.004), 'lampada', linha=False)
    for y, f_ in ((2.02,robo_papelao),(1.30,robo_madeira),(.58,robo_preto)):
        with em(sx,y,.955,90): f_()
        caixa((sx+.205,y,.945), (.004,.14,.022), 'papel', linha=False)
    for y, w, h in ((2.05,.36,.26),(1.55,.44,.32),(1.0,.36,.24)): caixa((sx,y,.375+h/2), (.34,w,h), 'papelao', .004, giro=random.uniform(-4,4), linha=False)
    for i in range(3): cil((sx,.52,.40+i*.042), .105, .040, 'preto', lados=24); cil((sx,.52,.40+i*.042), .060, .043, 'carvalho', lados=20)
    with em(sx,2.12,1.635): planta(0, 0, .30, 3, 8, 'branco')
    caixa((sx,1.62,1.735), (.30,.40,.20), 'preto', .010, linha=False); livros_y = .74
    for i, m in enumerate(('azul','papel','azul','noz','branco','preto')): caixa((sx,livros_y+i*.045,1.755), (.20,.038,.24-.02*(i%3)), m, .002, linha=False)
    # impressora 3D, sobre armário, e carretéis na parede
    ix, iy, iz = -hx+.36, -.70, .80; caixa((ix,iy,.39), (.60,.66,.78), 'preto', .005); caixa((ix,iy,iz-.005), (.64,.70,.03), 'noz', .005, linha=False); [caixa((ix+.302,iy+s*.158,.39), (.010,.30,.68), 'grafite', .003, linha=False) for s in (-1,1)]; [caixa((ix+.311,iy+s*.04,.60), (.008,.012,.12), 'metal', .002, linha=False) for s in (-1,1)]
    caixa((ix,iy,iz+.045), (.44,.46,.07), 'preto', .010, linha=False); caixa((ix+.222,iy+.14,iz+.045), (.004,.10,.035), 'led', linha=False)
    for s in (-1,1): caixa((ix-.06,iy+s*.215,iz+.30), (.035,.030,.46), 'preto', .004, linha=False)
    caixa((ix-.06,iy,iz+.52), (.040,.46,.030), 'preto', .004, linha=False); caixa((ix-.06,iy,iz+.255), (.022,.42,.022), 'metal', .002, linha=False); cil((ix-.06,iy-.02,iz+.635), .095, .060, 'azul', eixo='y', lados=26); [cil((ix-.06,iy-.02+s*.034,iz+.635), .105, .006, 'preto', eixo='y', lados=26) for s in (-1,1)]
    grupo = 'bico'; pivos['bico'] = [ix-.03,iy,iz+.25]; caixa((ix-.025,iy,iz+.262), (.055,.062,.085), 'preto', .008, linha=False); cil((ix-.025,iy,iz+.207), .003, .026, 'metal', .011, 12); caixa((ix+.004,iy,iz+.27), (.004,.030,.030), 'led', linha=False); tubo([(ix-.03,iy,iz+.305),(ix-.10,iy+.03,iz+.47),(ix-.06,iy-.02,iz+.56)], .0035, 'papel', 6)
    grupo = 'cama'; pivos['cama'] = [ix-.03,iy,iz+.10]; caixa((ix-.03,iy,iz+.105), (.25,.27,.010), 'metal', .003, linha=False); caixa((ix-.03,iy,iz+.152), (.170,.150,.082), 'azul', .034, linha=False, seg=4); caixa((ix-.03,iy,iz+.1935), (.150,.130,.001), 'preto', linha=False); grupo = 'sala' # a carcaça que está saindo
    cil((-hx+.16,-.70,1.72), .010, 1.24, 'metal', eixo='y', lados=8); [caixa((-hx+.08,-.70+s*.60,1.72), (.16,.03,.03), 'preto', linha=False) for s in (-1,1)]
    for i, m in enumerate(('azul','papel','preto','papelao','branco','azul')): y = -1.16+i*.18; cil((-hx+.16,y,1.72), .092, .060, m, eixo='y', lados=26); [cil((-hx+.16,y+s*.034,1.72), .104, .006, 'preto', eixo='y', lados=26) for s in (-1,1)]
    # canto do desenho: monitor com a peça
    dy = -4.06; caixa((-hx+.40,dy,.735), (.74,1.70,.04), 'noz', .006); [caixa((-hx+.40+a,dy+b,.36), (.04,.04,.72), 'preto', .003, linha=False) for a in (-.30,.30) for b in (-.78,.78)]
    caixa((-hx+.22,dy,1.17), (.030,.98,.57), 'preto', .006, linha=False); face('t_peca', 'tela', (-hx+.2365,dy,1.17), .94, .53); caixa((-hx+.20,dy,.84), (.03,.07,.20), 'preto', .004, linha=False); caixa((-hx+.24,dy,.762), (.20,.26,.014), 'preto', .005, linha=False); teclado(-hx+.56, dy, .7565); caixa((-hx+.56,dy-.30,.772), (.105,.060,.032), 'preto', .015, linha=False, seg=3); caneca(-hx+.42, dy+.62, .757, 'azul', 30); caderno(-hx+.52, dy-.60, .757, 'azul', 10)
    with em(-hx+1.12,dy): cil((0,0,.62), .17, .05, 'couro', lados=22); cil((0,0,.31), .02, .60, 'metal', lados=10); cil((0,0,.012), .19, .022, 'preto', lados=22)
    # bancada giratória com o robô aberto
    gx, gy = -2.35, .72; cil((gx,gy,.012), .30, .024, 'preto', lados=36); cil((gx,gy,.40), .055, .76, 'preto', lados=20); cil((gx,gy,.76), .16, .06, 'metal', .20, 28); linhas['sala'].append([[gx,gy,.42],[.86,.86,.84]])
    grupo = 'gira'; pivos['gira'] = [gx,gy,.80]; cil((gx,gy,.812), .43, .034, 'noz', lados=56); cil((gx,gy,.8305), .405, .004, 'feltro', lados=56)
    with em(gx,gy,.833,-35): robo_aberto()
    with em(gx,gy,.833,-35): caixa((.30,-.06,.052), (.030,.20,.10), 'carvalho', .012, linha=False, inclina=70); tubo([(-.24,-.26,.006),(-.10,-.30,.006)], .005, 'azul', 6, curvo=False); [cil((-.28+i*.03,.20,.006), .007, .010, 'metal', lados=8) for i in range(4)]
    grupo = 'sala'
    # mesa de projeção completa: três consoles curvos, aro graduado, projetor no meio do vidro, cabos e dois bancos. O lado de quem olha (-41 graus) e o ar em cima do tampo ficam livres
    for i in range(72):
        with em(MX,MY,0,i*5): caixa((.862,0,TAMPO-.0022), (.030 if i%6 == 0 else .014,.0045 if i%6 == 0 else .003,.004), 'papel' if i%6 == 0 else 'metal', linha=False)
    anel((MX,MY,TAMPO+.0012), .105, .135, 'metal', 48); anel((MX,MY,TAMPO+.0014), .040, .052, 'led', 36)
    for i in range(8): a = i*math.pi/4; anel((MX+math.cos(a)*.079,MY+math.sin(a)*.079,TAMPO+.0014), .009, .015, 'metal', 14)
    for k_, a0 in enumerate((63.6,138.6,213.6)):
        for i in range(3): # três gomos fazem a curva
            with em(MX,MY,0,a0+(i-1)*13.5):
                caixa((1.16,0,.36), (.20,.275,.66), 'preto', .006, linha=i == 1); caixa((1.16,0,.03), (.24,.283,.06), 'grafite', linha=False); caixa((1.265,0,.40), (.014,.20,.44), 'noz', .004, linha=False)
                with em(1.16,0,.735,0,16): # tampo que cai para quem opera, do lado de fora
                    caixa((0,0,0), (.34,.285,.035), 'grafite', .008, linha=False); caixa((-.165,0,.022), (.012,.285,.03), 'noz', .003, linha=False)
                    if i == 1: caixa((-.03,0,.021), (.19,.25,.010), 'preto', .003, linha=False); face('t_console', 'tela', (-.03,0,.0275), .24, .18, inclina=-90); [cil((.105,-.09+j*.036,.024), .010, .012, ('papel','azul','papel','metal','papel','azul')[j], lados=14) for j in range(6)]
                    elif i == 0: cil((-.02,0,.030), .052, .030, 'metal', .046, 32); cil((-.02,0,.047), .034, .006, 'preto', lados=28); caixa((-.045,0,.051), (.022,.005,.003), 'led', linha=False); anel((-.02,0,.0185), .066, .072, 'led', 40); [caixa((.09,-.09+j*.06,.022), (.030,.040,.010), ('azul','papel','papel','azul')[j], .003, linha=False) for j in range(4)]
                    else: [cil((-.07+(j//3)*.06,-.075+(j%3)*.075,.026), .013, .020, 'metal', lados=16) for j in range(6)]; [(caixa((.085,-.09+j*.045,.0185), (.090,.008,.002), 'preto', linha=False), caixa((.070+.012*(j%3),-.09+j*.045,.026), (.018,.024,.014), 'papel', .003, linha=False)) for j in range(5)]
        with em(MX,MY,0,a0): [tubo([(1.07,s_*.06,.20),(.90,s_*.05,.05),(.62,s_*.05,.03)], .012, 'preto', 6, 3) for s_ in (-1,0,1)]
    caneca(MX+math.cos(math.radians(152.1))*1.12, MY+math.sin(math.radians(152.1))*1.12, .765, 'livroC', 120) # café esquecido no console
    with em(MX,MY,0,90): caixa((1.95,0,.006), (2.5,.13,.012), 'metal', .003, linha=False); [caixa((.85+i*.25,0,.0135), (.012,.13,.003), 'preto', linha=False) for i in range(10)] # canaleta até a bancada
    def banco_alto(x, y, h=.68): cil((x,y,h), .17, .045, 'couro', .16, 28); cil((x,y,h-.035), .15, .02, 'preto', lados=24); cil((x,y,h/2), .022, h-.06, 'metal', lados=12); cil((x,y,.012), .20, .022, 'preto', lados=30); anel((x,y,.27), .13, .15, 'metal', 28)
    for a in (101,176): banco_alto(MX+math.cos(math.radians(a))*1.42, MY+math.sin(math.radians(a))*1.42)
    # quatro telas de vidro, em alturas e profundidades diferentes, viradas para quem olha a mesa
    TX, TYV = -3.10, -1.20 # as quatro num suporte só, junto da parede da esquerda
    with em(TX,TYV,0,-64):
        caixa((-.10,0,.030), (.46,1.30,.06), 'preto', .010); [caixa((-.10,s_*.40,.95), (.045,.045,1.78), 'preto', .005, linha=False) for s_ in (-1,1)]; [caixa((-.10,0,z), (.035,2.0,.035), 'preto', .004, linha=False) for z in (1.06,1.58)]; linhas['sala'].append([[round(v,3) for v in T @ Vector((0,0,.95))],[.5,2.3,1.9],-64])
        for i, (n_, y, z, w_, h_) in enumerate(((.06,.02,1.58,1.00,.60),(.16,-.84,1.36,.62,.42),(.20,.84,1.40,.62,.46),(.24,.06,1.04,.66,.41))):
            face(f't_vidro{i}', 'tela', (n_,y,z), w_, h_); [caixa((n_,y+s_*(w_/2+.007),z), (.012,.012,h_+.026), 'metal', linha=False) for s_ in (-1,1)]; [caixa((n_,y,z+s_*(h_/2+.007)), (.012,w_+.026,.012), 'metal', linha=False) for s_ in (-1,1)]
            [caixa(((n_-.10)/2,y+s_*w_*.30,z-.02 if i != 3 else 1.06), (n_+.08,.018,.018), 'preto', linha=False) for s_ in (-1,1)]
    # projeto grande: a bicicleta elétrica de carga da Firma, meio desmontada, num elevador baixo
    def aro_(c, r, giro=0, raios=14, m='preto'):
        with em(*c,giro):
            tubo([(math.cos(a)*r,0,math.sin(a)*r) for a in [i*2*math.pi/28 for i in range(29)]], .021, m, 8, 1, curvo=False); tubo([(math.cos(a)*(r-.028),0,math.sin(a)*(r-.028)) for a in [i*2*math.pi/28 for i in range(29)]], .010, 'metal', 6, 1, curvo=False)
            cil((0,0,0), .032, .09, 'metal', eixo='y', lados=16); [tubo([(math.cos(a)*.03,(-1)**i*.03,math.sin(a)*.03),(math.cos(a+.25)*(r-.03),0,math.sin(a+.25)*(r-.03))], .0022, 'metal', 4, 1, curvo=False) for i, a in enumerate([j*2*math.pi/raios for j in range(raios)])]
    BX, BY = -2.58, -2.78
    with em(BX,BY,0,7):
        linhas['sala'].append([[round(v,3) for v in T @ Vector((0,0,.5))],[2.2,.7,1.0],7])
        for a in range(2): caixa((0,0,(.03,.20)[a]), (1.95,.62,.05), ('preto','grafite')[a], .006, linha=False)
        for s_ in (-1,1): # tesoura do elevador
            for d_ in (-1,1): tubo([(-.55*d_,s_*.24,.055),(.55*d_,s_*.24,.175)], .016, 'azul', 8, curvo=False)
            cil((0,s_*.24,.115), .022, .06, 'metal', eixo='y', lados=12)
        caixa((-1.12,.22,.12), (.16,.14,.20), 'azul', .010, linha=False); tubo([(-1.05,.20,.10),(-.7,.12,.05),(-.40,0,.07)], .010, 'preto', 6, 3)
        z0 = .225; aro_((-.80,0,z0+.33), .33); cil((-.80,0,z0+.33), .085, .11, 'preto', eixo='y', lados=26) # roda de trás com motor no cubo
        f_ = lambda *p: tubo([(a,b,z0+c) for a, b, c in p], .021, 'azul', 10, curvo=False)
        f_((-.36,0,.30),(-.50,0,.74)); f_((-.36,0,.30),(.02,0,.17),(.98,0,.17)); f_((-.50,0,.66),(-.10,0,.60)); f_((-.10,0,.84),(-.06,0,.50),(.02,0,.17)); [tubo([(-.80,s_*.065,z0+.33),(-.36,s_*.03,z0+.30)], .013, 'azul', 8, curvo=False) for s_ in (-1,1)]; [tubo([(-.80,s_*.065,z0+.33),(-.49,s_*.02,z0+.70)], .011, 'azul', 8, curvo=False) for s_ in (-1,1)]
        tubo([(-.50,0,z0+.72),(-.525,0,z0+.86)], .014, 'metal', 10, curvo=False); caixa((-.54,0,z0+.885), (.25,.13,.05), 'couro', .022, linha=False, seg=3); tubo([(-.10,0,z0+.82),(-.13,0,z0+.96)], .015, 'metal', 10, curvo=False); tubo([(-.22,-.29,z0+.98),(-.13,-.18,z0+1.0),(-.13,.18,z0+1.0),(-.22,.29,z0+.98)], .012, 'preto', 8, 3); [tubo([(-.20,s_*.27,z0+.982),(-.31,s_*.315,z0+.972)], .017, 'couro', 8, curvo=False) for s_ in (-1,1)]
        cil((-.36,0,z0+.30), .075, .10, 'preto', eixo='y', lados=24); anel_ = [(-.36+math.cos(a)*.088,-.062,z0+.30+math.sin(a)*.088) for a in [i*2*math.pi/20 for i in range(21)]]; tubo(anel_, .006, 'metal', 5, 1, curvo=False); tubo([(-.36,-.075,z0+.30),(-.24,-.085,z0+.19)], .009, 'metal', 8, curvo=False); caixa((-.23,-.12,z0+.185), (.085,.075,.018), 'preto', .004, linha=False)
        f_((.98,0,.17),(1.02,0,.44)); [tubo([(1.02,s_*.05,z0+.42),(1.10,s_*.055,z0+.20)], .012, 'metal', 8, curvo=False) for s_ in (-1,1)] # garfo da frente sem roda
        caixa((.45,0,z0+.215), (.74,.52,.020), 'carvalho', .003, linha=False); [caixa((.45,s_*.255,z0+.40), (.74,.014,.36), 'carvalho', .003, linha=False) for s_ in (1,)]; [caixa((.45+s_*.365,0,z0+.40), (.014,.52,.36), 'carvalho', .003, linha=False) for s_ in (-1,1)]; caixa((.45,-.255,z0+.27), (.74,.014,.10), 'carvalho', .003, linha=False) # caixa de carga, com um lado fora
        caixa((.45,.275,z0+.77), (.76,.022,.40), 'noz', .004, linha=False, giro=0); [cil((.45+s_*.28,.262,z0+.585), .010, .06, 'metal', eixo='x', lados=8) for s_ in (-1,1)] # tampa aberta
        caixa((.33,-.02,z0+.29), (.22,.16,.12), 'preto', .010, linha=False); [caixa((.26+i*.045,-.102,z0+.30), (.018,.003,.018), 'led', linha=False) for i in range(3)]; [tubo([(.44,-.05+i*.03,z0+.26),(.58,-.10+i*.05,z0+.34),(.70,-.12+i*.07,z0+.25)], .005, ('livroA','azul','papel','preto')[i], 5, 3) for i in range(4)]
        caixa((.10,-.62,.13), (.50,.20,.26), 'papelao', .004, giro=8, linha=False)
        with em(.12,-.62,.262,12): caixa((0,0,.055), (.36,.13,.11), 'preto', .014, linha=False, seg=3); caixa((.182,0,.06), (.004,.05,.03), 'metal', linha=False); [caixa((-.10+i*.03,-.0665,.075), (.018,.003,.012), 'led', linha=False) for i in range(4)]; tubo([(-.10,0,.11),(-.08,0,.145),(.02,0,.145),(.04,0,.11)], .007, 'metal', 6, 2) # bateria ao lado
        with em(1.26,.10,0,64): aro_((0,0,.262), .25, 0)
        for i in range(14): # faixa de segurança no piso, em claro e preto
            for s_ in (-1,1): caixa((-1.23+i*.19,s_*.80,.0016), (.095,.055,.0012), 'papel', linha=False)
        for i in range(8):
            for s_ in (-1,1): caixa((s_*1.36,-.70+i*.20,.0016), (.055,.10,.0012), 'papel', linha=False)
    # esqueleto do Malote grande num cavalete, junto da vitrine
    EX, EY = 3.02, -4.28; linhas['sala'].append([[EX,EY,.5],[1.1,.8,1.0]])
    with em(EX,EY,-.60,-14): # o conjunto fica baixo, em dois cavaletes curtos
        for s_ in (-1,1): caixa((s_*.30,0,.665), (.08,.70,.06), 'noz', .004, linha=False); [caixa((s_*.30,d_*.28,.620), (.10,.09,.04), 'preto', .003, linha=False) for d_ in (-1,1)]
        b_ = lambda a, b, m='metal', r=.013: tubo([a,b], r, m, 8, curvo=False); X, Y, Z = .40, .28, (.72,1.10,1.52)
        for x in (-X,X):
            for y in (-Y,Y): b_((x,y,Z[0]),(x,y,Z[2]))
            for z in Z: b_((x,-Y,z),(x,Y,z))
        for y in (-Y,Y):
            for z in Z: b_((-X,y,z),(X,y,z))
        b_((-X,-Y,Z[0]),(X,-Y,Z[1]),'metal',.008); b_((-X,Y,Z[1]),(X,Y,Z[0]),'metal',.008); caixa((0,0,Z[0]+.02), (.74,.50,.012), 'carvalho', .003, linha=False); caixa((0,0,Z[1]+.008), (.74,.50,.010), 'carvalho', .003, linha=False)
        for s_ in (-1,1): cil((s_*.47,.02,.80), .155, .055, 'preto', eixo='x', lados=36); cil((s_*.49,.02,.80), .090, .040, 'carvalho', eixo='x', lados=26); cil((s_*.43,.02,.80), .045, .10, 'metal', eixo='x', lados=18)
        caixa((-.14,.04,.79), (.26,.20,.10), 'preto', .008, linha=False); caixa((.18,-.04,.775), (.20,.26,.07), 'grafite', .006, linha=False); [cil((-.24+i*.055,.17,.80), .022, .12, 'azul', lados=14) for i in range(4)]
        caixa((.0,.05,1.135), (.30,.22,.006), 'azul', .001, linha=False); [caixa((-.10+(i%3)*.09,-.01+(i//3)*.10,1.146), (.045,.045,.014), 'preto', .002, linha=False) for i in range(6)]; [tubo([(-.10+i*.05,.16,1.14),(-.2+i*.08,.24,1.02),(-.24+i*.055,.17,.87)], .005, ('livroA','azul','papel','preto','livroC')[i], 5, 3) for i in range(5)]
        caixa((0,-Y-.012,1.33), (.62,.018,.30), 'preto', .010, linha=False); [caixa((s_*.11,-Y-.0225,1.35), (.05,.003,.11), 'led', .001, linha=False) for s_ in (-1,1)] # o rosto, já no lugar
        caixa((X+.05,.0,1.22), (.016,.46,.52), 'carvalho', .004, linha=False, inclina=9)
    # solda: no canto da direita, encostada na parede; mesa de aço, cortina curta presa à parede, máquina, cilindro e máscara
    linhas['sala'].append([[4.10,-2.42,.45],[.7,1.3,.9]])
    with em(4.10,-2.42,0,-90): # x corre para a frente da sala, y aponta para a parede
        caixa((0,0,.86), (.96,.56,.05), 'metal', .005, linha=False); [caixa((a,b,.42), (.05,.05,.84), 'preto', .003, linha=False) for a in (-.43,.43) for b in (-.23,.23)]; caixa((0,0,.22), (.88,.48,.025), 'preto', .003, linha=False)
        tubo([(-.62,.40,1.80),(-.62,-.42,1.80)], .014, 'metal', 8, curvo=False); tubo([(-.62,.39,1.62),(-.62,.12,1.80)], .010, 'metal', 6, curvo=False); caixa((-.62,.385,1.72), (.06,.03,.24), 'preto', .003, linha=False) # varão com mão-francesa na parede
        vs, fs, uv = [], [], []; N_ = 48 # dobras de verdade
        for i in range(N_+1): u = i/N_; y = .37-.77*u; x = -.62+.040*math.sin(u*math.pi*2*6.5); vs += [(x,y,.42),(x*.5-.31,y,1.79)]
        for i in range(N_): fs.append([2*i,2*i+2,2*i+3,2*i+1]); uv.append([(a*16-8,b*16-8) for a, b in ((i/N_,0),((i+1)/N_,0),((i+1)/N_,1),(i/N_,1))])
        guarda(vs, fs, 'tela', True, uv=uv, g='t_cortina'); [cil((-.62,.35-.77*k_/13,1.80), .020, .006, 'metal', eixo='y', lados=12) for k_ in range(14)]
        caixa((.02,0,.91), (.44,.05,.05), 'metal', .003, linha=False); caixa((-.12,.06,.96), (.05,.05,.16), 'metal', .003, linha=False); [caixa((.02+s_*.15,-.05,.925), (.05,.09,.08), 'azul', .006, linha=False) for s_ in (-1,1)]; tubo([(.34,-.08,.90),(.22,-.05,.99),(.10,.0,1.0)], .013, 'preto', 8, 3); pivos['faisca'] = [round(v,3) for v in T @ Vector((-.02,.02,.985))]
        caixa((-.22,.02,.46), (.32,.28,.44), 'azul', .014, linha=False); caixa((-.22,-.122,.54), (.20,.004,.11), 'preto', linha=False); [cil((-.28+i*.12,-.125,.38), .020, .02, 'metal', eixo='y', lados=16) for i in range(2)]; tubo([(-.10,-.14,.30),(.10,-.26,.06),(.40,-.24,.40),(.36,-.10,.89)], .010, 'preto', 6, 4)
        cil((.70,.24,.56), .085, 1.02, 'grafite', lados=26); cil((.70,.24,.92), .0865, .10, 'azul', lados=26); bola((.70,.24,1.07), .084, 'grafite', (1,1,.7)); cil((.70,.24,1.17), .026, .09, 'metal', lados=14); caixa((.70,.36,.80), (.22,.02,.05), 'metal', .003, linha=False)
        cil((.30,.40,1.62), .008, .06, 'metal', eixo='y', lados=8); bola((.30,.31,1.50), .13, 'preto', (.85,.55,1.15)); caixa((.30,.233,1.53), (.13,.012,.065), 'azul', .003, linha=False)
        caixa((0,.385,1.30), (.9,.02,.20), 'grafite', .003, linha=False); [caixa((-.32+i*.13,.36,1.28), (.022,.02,.20-.02*(i%3)), ('metal','noz')[i%2], .004, linha=False) for i in range(5)]
    # pintura: varal baixo com peças secando e latas, na faixa da frente
    PX, PY = -2.35, -4.42; linhas['sala'].append([[PX,PY,.45],[1.5,.6,.9]]); caixa((PX,PY-.02,.004), (1.60,.86,.006), 'papelao', .001, linha=False)
    for s_ in (-1,1): tubo([(PX+s_*.70,PY,.02),(PX+s_*.70,PY,.86)], .014, 'preto', 8, curvo=False); tubo([(PX+s_*.70,PY-.26,.02),(PX+s_*.70,PY+.26,.02)], .014, 'preto', 8, curvo=False)
    tubo([(PX-.72,PY,.86),(PX+.72,PY,.86)], .013, 'metal', 8, curvo=False)
    for i, (m, k_) in enumerate((('azul',0),('papel',1),('azul',2),('livroA',0),('papel',2),('azul',1))): # carcaça, roda e placa
        x = PX-.58+i*.23; z = (.52,.54,.52)[k_]; tubo([(x-.012,PY,.862),(x,PY,.885),(x+.012,PY,.862),(x,PY,z+.10)], .003, 'metal', 5, 2)
        if k_ == 0: caixa((x,PY,z), (.16,.22,.22), m, .032, linha=False, giro=14*(-1)**i, seg=3); caixa((x,PY-.112,z+.02), (.09,.004,.08), 'preto', linha=False, giro=14*(-1)**i)
        elif k_ == 1: cil((x,PY,z), .105, .035, m, eixo='x', lados=28); cil((x,PY,z), .035, .038, 'preto', eixo='x', lados=16)
        else: caixa((x,PY,z), (.012,.19,.26), m, .003, linha=False, giro=24)
    for i, m in enumerate(('azul','papel','livroA','preto')): cil((PX-.50+i*.14,-4.74,.075), .055, .13, 'metal', lados=20); cil((PX-.50+i*.14,-4.74,.142), .050, .004, m, lados=20)
    with em(PX+.46,-4.72): caixa((0,0,.14), (.30,.24,.26), 'preto', .010, linha=False); cil((0,0,.32), .050, .09, 'metal', lados=20); tubo([(0,0,.36),(.02,.02,.44),(.09,.03,.46)], .011, 'metal', 8, 3)
    # digitalização 3D: prato giratório com régua de marcas, arco de câmeras e luz
    DX, DY = -4.12, -2.12; caixa((DX,DY,.40), (.62,.80,.80), 'preto', .006); caixa((DX,DY,.812), (.66,.84,.03), 'noz', .005, linha=False); [caixa((DX+.312,DY,.20+i*.21), (.008,.74,.19), 'grafite', .003, linha=False) for i in range(3)]
    tubo([(DX+math.cos(a)*.0,DY+math.cos(a)*.36,.83+math.sin(a)*.62) for a in [math.pi*i/16 for i in range(17)]], .012, 'preto', 8, 1); [(caixa((DX+.012,DY+math.cos(a)*.335,.83+math.sin(a)*.585), (.05,.05,.04), 'grafite', .006, linha=False), caixa((DX+.038,DY+math.cos(a)*.335,.83+math.sin(a)*.585), (.004,.026,.022), 'led', linha=False)) for a in (.6,1.57,2.54)]
    for s_ in (-1,1): caixa((DX-.22,DY+s_*.30,1.10), (.03,.05,.42), 'preto', .004, linha=False); caixa((DX-.204,DY+s_*.30,1.10), (.004,.034,.38), 'lampada', linha=False)
    grupo = 'prato'; pivos['prato'] = [DX,DY,.84]; cil((DX,DY,.843), .185, .022, 'metal', lados=44); cil((DX,DY,.855), .172, .003, 'preto', lados=44); [caixa((DX+math.cos(a)*.155,DY+math.sin(a)*.155,.8572), (.016,.006,.001), 'papel', giro=math.degrees(a), linha=False) for a in [i*math.pi/12 for i in range(24)]]
    with em(DX,DY,.857,20): cil((0,0,.105), .098, .046, 'preto', eixo='x', lados=40); cil((0,0,.105), .058, .054, 'carvalho', eixo='x', lados=28); caixa((0,0,.008), (.10,.06,.016), 'metal', .003, linha=False)
    grupo = 'sala'
    # prateleira de aparelhos voadores recarregando e quadro de esboços, na parede da esquerda
    caixa((-hx+.17,-2.12,1.72), (.30,1.30,.025), 'noz', .003); caixa((-hx+.17,-2.12,2.06), (.30,1.30,.025), 'noz', .003); [caixa((-hx+.17,-2.12+s_*.64,1.89), (.30,.02,.36), 'preto', linha=False) for s_ in (-1,1)]
    for j, z in enumerate((1.735,2.075)):
        for i in range(3):
            with em(-hx+.19,-2.53+i*.41,z,(0,24,-15)[i]): # drone pequeno na base de recarga
                caixa((0,0,.010), (.17,.17,.018), 'preto', .006, linha=False); caixa((0,0,.052), (.10,.066,.032), ('carvalho','preto','azul')[(i+j)%3], .012, linha=False)
                for a in (45,135,225,315): x, y = math.cos(math.radians(a))*.115, math.sin(math.radians(a))*.115; tubo([(x*.3,y*.3,.055),(x,y,.058)], .006, 'preto', 5, curvo=False); cil((x,y,.066), .010, .018, 'metal', lados=8); caixa((x,y,.077), (.110,.010,.002), 'noz', giro=a*1.7+i*30, linha=False)
            grupo = f't_pisca{(i+j)%3}'; caixa((-hx+.325,-2.53+i*.41,z+.004), (.004,.05,.010), 'led', linha=False); grupo = 'sala'
    caixa((-hx+.022,-4.06,1.86), (.022,1.56,.62), 'noz', .004); face('q_esbocos', 'quadro', (-hx+.036,-4.06,1.86), 1.50, .56)
    # armário com luzes que piscam devagar, à direita
    RX, RY = 4.22, -1.22; caixa((RX,RY,.66), (.46,.86,1.32), 'preto', .008); caixa((RX-.236,RY,.68), (.010,.78,1.20), 'grafite', .003, linha=False); caneca(RX-.05, RY+.22, 1.32, 'papel', 40); caixa((RX+.02,RY-.14,1.40), (.24,.34,.16), 'papelao', .004, giro=7, linha=False)
    for i in range(6):
        z = .20+i*.195; caixa((RX-.244,RY,z), (.012,.72,.150), 'preto', .003, linha=False); [caixa((RX-.2515,RY-.02+k_*.03,z-.03), (.003,.012,.060), 'metal', linha=False) for k_ in range(10)]
        for k_ in range(5): grupo = f't_pisca{(i*2+k_)%3}'; caixa((RX-.252,RY-.31+k_*.045,z+.035), (.004,.020,.012), 'led', linha=False); grupo = 'sala'
    # capacetes e óculos no gancho, ao lado da porta
    caixa((4.02,hy-.02,1.62), (.78,.026,.62), 'noz', .004); [caixa((3.76+i*.26,hy-.06,1.80), (.02,.07,.02), 'metal', linha=False) for i in range(3)]
    for i, m in enumerate(('branco','azul','livroC')): bola((3.76+i*.26,hy-.13,1.74), .115, m, (.92,1.1,.80)); caixa((3.76+i*.26,hy-.22,1.685), (.17,.10,.012), m, .005, linha=False)
    for i in range(3): x = 3.76+i*.26; cil((x,hy-.045,1.47), .006, .05, 'metal', eixo='y', lados=8); [caixa((x+s_*.042,hy-.065,1.415), (.070,.012,.045), ('azul','preto','azul')[i], .010, linha=False) for s_ in (-1,1)]; tubo([(x-.08,hy-.06,1.43),(x-.04,hy-.05,1.475),(x+.04,hy-.05,1.475),(x+.08,hy-.06,1.43)], .003, 'preto', 5, 3)
    # osciloscópio e lupa com luz na bancada
    with em(-1.13,3.24,bz,4):
        caixa((0,0,.115), (.34,.20,.21), 'grafite', .012, linha=False); caixa((-.055,-.102,.125), (.20,.004,.145), 'preto', .002, linha=False); face('t_osc', 'tela', (-.055,-.1046,.125), .185, .130, -90); [cil((.095+(i%2)*.045,-.107,.055+(i//2)*.05), .013, .014, 'metal', eixo='y', lados=14) for i in range(6)]
        tubo([(-.10,.0,.22),(-.09,.0,.255),(.09,.0,.255),(.10,.0,.22)], .008, 'preto', 6, 3); [tubo([(.03+i*.06,-.11,.035),(.05+i*.07,-.20,.015),(.30+i*.12,-.24,.006),(.62+i*.10,-.20,.03)], .004, ('preto','livroA')[i], 5, 4) for i in range(2)]
    with em(.10,3.36,bz,-112): cil((0,0,.012), .06, .024, 'preto', lados=24); tubo([(0,0,.02),(-.10,0,.30)], .008, 'metal', 8, curvo=False); tubo([(-.10,0,.30),(.20,0,.44)], .008, 'metal', 8, curvo=False); anel((.29,0,.405), .062, .092, 'preto', 40); anel((.29,0,.4035), .066, .084, 'lampada', 40); cil((.29,0,.413), .093, .014, 'preto', lados=36, tampa=False)
    # trilho do ajudante, preso à parede do fundo, com carretel do cabo numa ponta
    TY, TZ = 2.05, 2.20; caixa((-.95,TY,TZ), (6.5,.085,.070), 'preto', .008); caixa((-.95,TY-.044,TZ-.012), (6.4,.006,.018), 'metal', linha=False); caixa((-.95,TY+.044,TZ-.012), (6.4,.006,.018), 'metal', linha=False); [(caixa((x,(TY+hy)/2,TZ), (.05,hy-TY,.05), 'preto', .004, linha=False), tubo([(x,TY+.35,TZ),(x,hy-.02,TZ-.42)], .014, 'preto', 8, curvo=False), caixa((x,hy-.015,TZ-.20), (.10,.03,.56), 'preto', .004, linha=False)) for x in (-4.12,-.95,2.2)] # três mãos-francesas na parede do fundo
    cil((2.20,TY,TZ-.11), .115, .070, 'noz', eixo='x', lados=34); [cil((2.20+s_*.042,TY,TZ-.11), .135, .010, 'preto', eixo='x', lados=34) for s_ in (-1,1)]; cil((2.20,TY,TZ-.11), .122, .050, 'azul', eixo='x', lados=34); pivos['trilho'] = [TY,TZ,0]
    # o ajudante: cada parte nasce na origem, pendurada para baixo; o navegador monta e mexe
    grupo = 'robo_carro'; caixa((0,0,-.020), (.26,.17,.055), 'preto', .012, linha=False); [cil((a,b*.062,.030), .024, .020, 'metal', eixo='y', lados=16) for a in (-.08,.08) for b in (-1,1)]; caixa((0,0,-.070), (.20,.15,.055), 'carvalho', .012, linha=False); cil((0,0,-.115), .062, .040, 'preto', lados=30)
    grupo = 'robo_ombro'; cil((0,0,0), .072, .050, 'preto', lados=32); [caixa((s_*.058,0,-.055), (.020,.095,.120), 'carvalho', .008, linha=False) for s_ in (-1,1)]; cil((0,0,-.080), .040, .150, 'metal', eixo='x', lados=24); [cil((s_*.078,0,-.080), .030, .008, 'preto', eixo='x', lados=22) for s_ in (-1,1)]
    grupo = 'robo_braco'; cil((0,0,0), .046, .080, 'preto', eixo='x', lados=26); caixa((0,0,-.34), (.062,.078,.56), 'carvalho', .020, linha=False, seg=3); caixa((0,-.041,-.34), (.030,.006,.46), 'preto', .002, linha=False); tubo([(.0,.050,-.06),(.0,.066,-.34),(.0,.050,-.62)], .009, 'preto', 6, 3); cil((0,0,-.68), .044, .074, 'preto', eixo='x', lados=26)
    grupo = 'robo_antebraco'; [cil((s_*.050,0,0), .040, .020, 'carvalho', eixo='x', lados=26) for s_ in (-1,1)]; cil((0,0,0), .022, .130, 'metal', eixo='x', lados=18); [tubo([(s_*.050,0,-.02),(s_*.030,0,-.56)], .014, 'preto', 8, curvo=False) for s_ in (-1,1)]; caixa((0,0,-.30), (.060,.050,.20), 'carvalho', .016, linha=False, seg=3); tubo([(0,.030,-.05),(0,.044,-.30),(0,.026,-.56)], .007, 'azul', 6, 3); cil((0,0,-.60), .034, .070, 'preto', eixo='x', lados=22)
    grupo = 'robo_mao'; cil((0,0,-.030), .036, .050, 'metal', lados=24); cil((0,0,-.075), .058, .050, 'carvalho', .044, 30); cil((0,0,-.105), .060, .014, 'preto', lados=30); cil((0,-.074,-.052), .030, .070, 'preto', .024, 24); cil((0,-.074,-.090), .033, .010, 'metal', lados=26); cil((0,-.074,-.0955), .026, .003, 'lampada', lados=24)
    grupo = 'robo_dedo'; cil((0,0,0), .012, .030, 'metal', eixo='x', lados=14); tubo([(0,0,0),(0,-.028,-.040),(0,-.026,-.085)], .0085, 'preto', 8, 3); caixa((0,-.022,-.092), (.018,.010,.034), 'metal', .003, linha=False)
    grupo = 'robo_chave'; caixa((0,0,0), (.018,.010,.150), 'metal', .003, linha=False); [cil((0,0,s_*.078), .017, .010, 'metal', eixo='y', lados=16) for s_ in (-1,1)]; caixa((0,0,0), (.022,.013,.070), 'azul', .004, linha=False)
    grupo = 'sala'
    # carrinho baixo na vaga dele e faixa da solda
    with em(2.92,-.95,0,8):
        for z in (.20,.56): caixa((0,0,z), (.46,.78,.025), 'carvalho', .004, linha=False); [caixa((s_*.225,0,z+.03), (.012,.78,.05), 'preto', .002, linha=False) for s_ in (-1,1)]
        [caixa((a,b,.36), (.028,.028,.52), 'preto', .003, linha=False) for a in (-.21,.21) for b in (-.37,.37)]; [cil((a,b,.045), .045, .028, 'preto', eixo='y', lados=16) for a in (-.19,.19) for b in (-.33,.33)]; tubo([(-.20,-.40,.58),(-.20,-.50,.74),(.20,-.50,.74),(.20,-.40,.58)], .012, 'metal', 8, 3)
        [(cil((-.09+i*.17,.20,.575+.045), .062, .09, m, lados=24), cil((-.09+i*.17,.20,.575+.0905), .030, .003, 'preto', lados=18)) for i, m in enumerate(('azul','papel'))]; caixa((.02,-.12,.60), (.30,.22,.055), 'preto', .006, linha=False); [cil((-.07+i*.06,-.12,.632), .020, .012, 'metal', lados=14) for i in range(4)]
        caixa((0,.16,.30), (.34,.30,.17), 'papelao', .004, giro=5, linha=False); caixa((0,-.18,.27), (.32,.26,.11), 'azul', .010, linha=False)
        for a in (-1,1):
            for b in (-1,1): caixa((a*.36,b*.60-b*.07,.0016), (.035,.17,.0012), 'papel', linha=False); caixa((a*.36-a*.07,b*.60,.0016), (.17,.035,.0012), 'papel', linha=False)
    for i in range(9): caixa((3.42,-3.02+i*.15,.0016), (.055,.085,.0012), 'papel', giro=35, linha=False)
    # carrinho de ferramentas e base de recarga
    with em(4.12,2.22): caixa((0,0,.48), (.46,.74,.72), 'preto', .010); [caixa((-.236,0,.20+i*.155), (.012,.70,.142), 'azul' if i == 3 else 'grafite', .004, linha=False) for i in range(4)]; [caixa((-.246,0,.24+i*.155), (.010,.40,.012), 'metal', .003, linha=False) for i in range(4)]; caixa((0,0,.850), (.50,.78,.022), 'noz', .005, linha=False); [cil((a,b,.055), .05, .03, 'preto', eixo='y', lados=16) for a in (-.17,.17) for b in (-.30,.30)]; caixa((.02,.14,.955), (.24,.38,.18), 'azul', .012, linha=False); tubo([(.02,.02,1.045),(.02,.04,1.10),(.02,.24,1.10),(.02,.26,1.045)], .008, 'preto', 6, 3); caixa((-.05,-.22,.880), (.22,.16,.04), 'papel', .003, giro=12, linha=False); caixa((-.40,0,.665), (.32,.66,.012), 'preto', .002, linha=False); caixa((-.556,0,.695), (.012,.70,.142), 'azul', .004, linha=False); [caixa((-.40,b,.70), (.32,.010,.07), 'preto', linha=False) for b in (-.33,.33)]; [caixa((-.46+(i%2)*.09,-.27+i*.075,.680), (.17,.022,.018), ('metal','noz','metal','azul')[i%4], .004, linha=False) for i in range(8)] # uma gaveta esquecida aberta
    rx, ry = 3.58, 1.05; caixa((rx,ry,.010), (.62,.56,.020), 'preto', .006); caixa((rx+.36,ry,.24), (.09,.34,.48), 'noz', .012, linha=False); caixa((rx+.313,ry,.36), (.004,.16,.016), 'led', linha=False); pivos['robo'] = [rx,ry,.021]
    grupo = 'robo'
    with em(rx,ry,.021,-90): malote('t_olhos', False)
    grupo = 'robo_papel'
    with em(rx,ry,.021,-90): folhas()
    grupo = 'sala'; tubo([(3.95,1.05,.02),(4.25,1.3,.012),(4.42,1.6,.012),(4.44,1.9,.03)], .008, 'preto', 6)
    q_, k_ = (1,.64,.30), (1,.74,.44)
    focos = [((-2.6,1.75,2.92),(-2.6,3.25,1.15),210,70,q_),((.4,1.75,2.92),(.45,3.35,1.25),190,66,q_),((-1.55,-.35,2.92),(-2.35,.72,1.0),170,38,k_),((-2.85,1.30,2.92),(-4.3,1.30,1.05),140,70,q_),((-2.75,-1.55,2.92),(-4.2,-1.35,.95),150,74,q_),((MX,MY,2.95),(MX,MY,.6),34,52,(.62,.78,1)),((3.0,2.2,2.92),(3.7,1.0,.1),60,60,k_),((2.6,-1.9,2.92),(3.9,-1.6,.6),45,64,q_),((-2.0,-3.4,2.92),(-2.58,-2.78,.6),150,62,k_),((-2.9,-2.6,2.92),(-4.2,-2.1,1.1),90,60,q_),((3.2,-2.4,2.92),(4.1,-2.42,.8),80,56,k_),((-2.35,-3.6,2.92),(-2.35,-4.45,.4),80,62,k_),((2.9,-3.3,2.92),(3.02,-4.28,.6),110,58,k_),((-3.2,-3.6,2.92),(-4.3,-4.06,1.2),80,62,q_)]
    luzes = [((0,0),(7.0,5.0),13)]
elif MOD == 'anexo': # mais uma coluna de salas à esquerda: trecho de corredor com duas portas, centro no meio da coluna
    y0, y1 = -1.04, 1.16; caixa((0,.06,-.06), (9.12,y1-y0,.12), 'cimento', linha=False); caixa((0,.06,-.17), (9.12,17.0,.10), 'cimento', linha=False); caixa((4.55,.06,.0015), (.012,y1-y0,.003), 'volumeB', linha=False)
    planta(-4.0, y0+.36, .85, 3, 11, 'branco')
    with em(1.6,y0+.25): caixa((0,0,.42), (1.7,.40,.05), 'carvalho', .008, linha=False); [caixa((a,0,.20), (.05,.36,.40), 'preto', .004, linha=False) for a in (-.7,.7)]
    grupo = 'baixo'; vidraca(-4.5, 4.5, y1-.03, [-.15]); grupo = 'portas'; porta(-.15, -1.10, 0, -96); porta(-.15, y1-.03, 0, 96); porta(-.15, 8.22, 0, 0); luzes = [((0,.06),(7.5,.5),60)]
elif MOD in ('rua','terreno'): # o quarteirão: chão e volumes com luz assada; árvores, postes, carros e bancos o navegador repete por instância
    def lote(x0, x1, y0, y1, z, m, alt=.12, ch=0): caixa(((x0+x1)/2,(y0+y1)/2,z-alt/2), (x1-x0,y1-y0,alt), m, ch, linha=False)
    B = 84 if MOD == 'terreno' else 62 # até onde vai o mundo; a névoa começa bem antes
    lote(-B,B,-B,B,-.16,'asfalto',.1)
    CRESCE = 36.5 if MOD == 'terreno' else 0 # terreno: o mesmo quarteirão com espaço à direita para o prédio crescer quatro colunas
    QX, QY = (-22.0,31.0+CRESCE), (-11.8,12.6) # nosso quarteirão, até o meio-fio
    lote(QX[0],QX[1],QY[0],QY[1],-.03,'calcada',.13,.03)
    # vizinhos: quarteirões separados por ruas de 7 m
    RUA = 7.0; X = [(-B,QX[0]-RUA),QX,(QX[1]+RUA,B)]; Y = [(-B,QY[0]-RUA),QY,(QY[1]+RUA,B)]
    for i, (a, b) in enumerate(X):
        for j, (c, d) in enumerate(Y):
            if (i, j) != (1, 1): lote(a,b,c,d,-.03,'calcada',.13,.03)
    # canteiros do nosso quarteirão e a pracinha do outro lado da rua da frente
    lote(-18.3,27.2+CRESCE,9.6,11.4,.0,'grama',.05,.02); lote(-21.0,-19.4,-6.4,8.4,.0,'grama',.05,.02)
    if CRESCE: lote(27.5,27.4+CRESCE,-8.3,8.4,-.012,'grama',.04)
    py = QY[0]-RUA; lote(-15,13,py-15,py-2.4,.0,'grama',.05,.03); lote(-2.4,.4,py-15,py-2.4,.012,'calcada',.05); lote(-15,13,py-9.6,py-7.4,.012,'calcada',.05); cil((-1.0,py-8.5,.0), 3.2, .06, 'calcada', lados=40); cil((-1.0,py-8.5,.16), 1.7, .34, 'volume', lados=40); cil((-1.0,py-8.5,.335), 1.5, .012, 'janelaB', lados=40)
    # faixas
    for x in np.arange(-56, 57, 4.0):
        for yc in (QY[0]-RUA/2, QY[1]+RUA/2):
            if QX[0] < x < QX[1] or x < QX[0]-RUA or x > QX[1]+RUA: lote(x-.9,x+.9,yc-.06,yc+.06,-.155,'faixa',.01)
    for y in np.arange(-56, 57, 4.0):
        for xc in (QX[0]-RUA/2, QX[1]+RUA/2):
            if QY[0] < y < QY[1] or y < QY[0]-RUA or y > QY[1]+RUA: lote(xc-.06,xc+.06,y-.9,y+.9,-.155,'faixa',.01)
    for i in range(9): lote(QX[1]-3.4,QX[1]-.6,QY[0]-.7-i*.72,QY[0]-.35-i*.72,-.153,'faixa',.012); lote(QX[1]+.35+i*.72,QX[1]+.7+i*.72,QY[0]+.6,QY[0]+3.4,-.153,'faixa',.012); lote(QX[0]+.6,QX[0]+3.4,QY[0]-.7-i*.72,QY[0]-.35-i*.72,-.153,'faixa',.012)
    # prédios: volumes claros com janelas; atrás e à esquerda, para não ficar na frente da câmera
    r = random.Random(8)
    def predio(x, y, dx, dy, h, m):
        caixa((x,y,h/2-.03), (dx,dy,h), m, .05, linha=False); caixa((x,y,h+.05), (dx-.5,dy-.5,.16), 'volumeB', linha=False); caixa((x+dx*.2,y+dy*.15,h+.5), (1.6,1.3,.9), 'volumeB', .03, linha=False)
        for lado in ('f','d'): # só as faces que a câmera vê: frente (-y) e direita (+x)
            w = dx if lado == 'f' else dy; n = max(2, int(w/1.7)); e = (w-.8)/n
            for k in range(int((h-.8)/1.55)):
                for i in range(n):
                    s, z = -w/2+.4+(i+.5)*e, 1.25+k*1.55; mj = 'janelaA' if r.random() < .42 else 'janelaB'
                    if lado == 'f': caixa((x+s,y-dy/2-.004,z), (e*.62,.05,.95), mj, linha=False)
                    else: caixa((x+dx/2+.004,y+s,z), (.05,e*.62,.95), mj, linha=False)
    yb = QY[1]+RUA+2.6
    for x, dx, dy, h, m in ((-27.5,9,9,7.6,'volume'),(-17.0,9.5,8,10.6,'volumeB'),(-6.2,9.4,8.5,6.2,'volume'),(4.4,9,8,9.0,'volume'),(14.6,8.6,8.6,7.6,'volumeB')): predio(x, yb+dy/2, dx, dy, h, m)
    for x, dx, dy, h, m in ((-36.5,8,8,10.6,'volumeB'),(25.4,8.4,8,9.0,'volume'),(44.5,8.5,8,6.2,'volumeB'),(54.5,8.5,8,9.0,'volume')): predio(x, yb+dy/2, dx, dy, h, m)
    for x, dx, dy, h, m in ((-21,12,8,12.2,'volume'),(-5,14,8,10.6,'volumeB'),(12,13,8,12.2,'volume')): predio(x, yb+17, dx, dy, h, m)
    xe = QX[0]-RUA-2.4
    for y, dx, dy, h, m in ((8.0,8,9,7.6,'volume'),(-2.6,8,10,4.6,'volumeB'),(-14.5,8,9,6.2,'volume'),(-27,8,11,4.6,'volumeB')): predio(xe-dx/2, y, dx, dy, h, m)
    # o nosso prédio só entra como sombra
    grupo = 'oculto'; caixa((4.55,.1,1.5), (45.6,16.6,3.1), 'parede')
    # onde ficam as peças repetidas: x, y, giro, tamanho
    pecas = dict(arvore=[], poste=[], banco=[], carro=[], bici=[])
    for x in (-20.2,8.7,17.9,27.0): pecas['arvore'].append((x, QY[0]+.95, r.uniform(0,360), r.uniform(.60,.72)))
    for x in (-16,-9.5,-3,3.5,10,16.5,23,28.6): pecas['arvore'].append((x, 10.5, r.uniform(0,360), r.uniform(.95,1.25)))
    for x, y in ((29.3+CRESCE,-4.1),(29.5+CRESCE,3.2),(29.4+CRESCE,8.0)): pecas['arvore'].append((x, y, r.uniform(0,360), r.uniform(.75,.95)))
    for x in (36.2,45.3,54.4,63.5) if CRESCE else (): pecas['arvore'].append((x, QY[0]+.95, r.uniform(0,360), r.uniform(.60,.72))); pecas['arvore'].append((x+2, 10.5, r.uniform(0,360), r.uniform(.95,1.2)))
    for y in (-6,.5,6.5): pecas['arvore'].append((-20.2, y, r.uniform(0,360), r.uniform(.9,1.15)))
    for i in range(20):
        x, y = r.uniform(-14,12), py-r.uniform(3.2,14.4)
        if abs(x+1) > 2.6 and abs(y-(py-8.5)) > 2.0: pecas['arvore'].append((round(x,2), round(y,2), r.uniform(0,360), r.uniform(.9,1.35)))
    for x in [x for x in np.arange(-34, 56, 6.8) if not (QX[0]-RUA-.8 < x < QX[0]+.8 or QX[1]-.8 < x < QX[1]+RUA+.8)]: pecas['arvore'].append((x, QY[1]+RUA+1.1, r.uniform(0,360), r.uniform(.85,1.15)))
    for y in np.arange(-34, 14, 7.5): pecas['arvore'].append((QX[0]-RUA-1.1, y, r.uniform(0,360), r.uniform(.85,1.15))); pecas['arvore'].append((QX[1]+RUA+1.3, y+2, r.uniform(0,360), r.uniform(.8,1.0)))
    for x in (-18.7,-9.3,9.8,19.0): pecas['poste'].append((x, QY[0]+.55, 90, 1))
    for x in (-17.0,-6.6,7.0,19.0): pecas['poste'].append((x+4, QY[0]-RUA-.55, -90, 1)); pecas['poste'].append((x+2, QY[1]-.55, -90, 1))
    for y in (-7.0,4.5): pecas['poste'].append((QX[1]-.55, y, 180, 1)); pecas['poste'].append((QX[0]+.55, y, 0, 1))
    pecas['poste'] += [(-5.2,py-8.0,90,1),(3.4,py-8.0,90,1)]
    pecas['banco'] = [(.2,QY[0]+1.0,-90,1),(4.4,QY[0]+1.0,-90,1),(6.9,QY[0]+1.0,-90,1),(-4.8,py-6.9,-90,1),(2.8,py-6.9,-90,1),(-4.8,py-10.1,90,1),(2.8,py-10.1,90,1)]
    pecas['carro'] = [(-14,QY[0]-.95,0,0),(-8.2,QY[0]-.95,0,1),(4.6,QY[0]-.95,0,2),(-11,QY[0]-RUA+.95,180,3),(9.5,QY[0]-RUA+.95,180,1),(QX[1]+1.15,2.5,90,3),(QX[1]+1.15,9.0,90,0),(-12,QY[1]+1.15,180,2),(6,QY[1]+1.15,180,3),(20.5,QY[0]-.95,0,3),(QX[0]-1.15,-3,-90,1)]
    pecas['bici'] = [(17.0,-9.4+i*.0,0,1) for i in range(0)]+[(11.4+i*.55,-9.6,90,1) for i in range(5)]
    for x, y, g_, k in pecas['arvore']: cil((x,y,1.0*k), .09*k, 2.0*k, 'terra'); bola((x,y,2.75*k), 1.25*k, 'folha', (1,1,.95), 1)
    for x, y, g_, k in pecas['carro']: caixa((x,y,.45), (4.0,1.7,.8), 'preto', giro=g_); caixa((x,y,1.0), (2.1,1.5,.5), 'preto', giro=g_)
    for x, y, g_, k in pecas['banco']: caixa((x,y,.42), (.45,1.6,.06), 'noz', giro=g_)
    for x, y, g_, k in pecas['poste']: cil((x,y,2.0), .05, 4.0, 'preto', lados=8)
    luzes = []
else:
    casca(None); barra(-4.3, -.75); barra(1.85, 4.3); X, Y = .55, -.35; caixa((X,Y,2.18), (.09,3.3,.055), 'preto', .006); caixa((X,Y,2.150), (.055,3.2,.004), 'lampada', linha=False); caixa((X,Y,2.18), (.045,4.62,.035), 'preto', .004, linha=False); [(caixa((X,Y+s*2.30,1.09), (.045,.045,2.18), 'preto', .004, linha=False), caixa((X,Y+s*2.30,.012), (.34,.22,.024), 'preto', .005, linha=False)) for s in (-1,1)]
    caixa((W,0,1.125), (.12,P,2.25), 'parede'); caixa((W,0,2.90), (.12,P,.20), 'parede'); caixa((W,0,2.265), (.13,P,.03), 'preto')
    for i in range(6): caixa((W,-P/2+.03+i*(P-.06)/5,2.52), (.07,.05,.52), 'preto', .004)
    # parede de quadro branco, de ponta a ponta
    x = -L/2; caixa((x+.016,-.1,1.43), (.032,6.1,1.46), 'metal', .004); desenho('parede', (x+.0335,-.1,1.43), 6.04, 1.40); caixa((x+.06,-.1,.70), (.09,4.6,.014), 'metal', .003); caixa((x+.012,0,.05), (.02,P,.1), 'branco')
    for i, m in enumerate(('livroA','livroB','preto','livroC')): cil((x+.065,-1.2+i*.17,.716), .008, .12, m, eixo='y', lados=8)
    caixa((x+.065,-.2,.725), (.05,.12,.032), 'feltro', .006, linha=False)
    caixa((X,Y,.006), (3.7,5.3,.012), 'tapete', .004)
    # telão e aparador
    caixa((X,P/2-.045,1.50), (2.30,.05,1.30), 'preto', .006); face('t_telao', 'tela', (X,P/2-.0715,1.505), 2.26, 1.255, -90)
    caixa((X,P/2-.24,.36), (3.0,.42,.40), 'noz', .005)
    for i in range(4): caixa((X-1.1175+i*.745,P/2-.458,.36), (.735,.018,.38), 'noz', .003, linha=False)
    for s in (-1,1): caixa((X+s*1.35,P/2-.24,.08), (.04,.34,.16), 'metal', .003, linha=False)
    caixa((X,P/2-.30,.60), (1.05,.09,.07), 'preto', .012, linha=False)
    with em(X-1.25,P/2-.24,.56): planta(0, 0, .34, 3, 8, 'branco')
    for i in range(3): cil((X+1.05+i*.13,P/2-.24,.62), .032, .12, 'branco', .036, 16)
    # mesa de oito
    placa((X,Y,.735), 1.40, 4.10, .04, .22, 'noz', .008, 10)
    for s in (-1,1): caixa((X,Y+s*1.25,.36), (.62,.09,.71), 'preto', .01); caixa((X,Y+s*1.25,.02), (.86,.34,.03), 'preto', .008)
    caixa((X,Y,.60), (.10,2.4,.08), 'preto', .004, linha=False)
    for s in (-1,1): caixa((X,Y+s*.85,.757), (.12,.30,.005), 'preto', .002, linha=False)
    cil((X,Y,.772), .085, .034, 'preto', .070, 28); cil((X,Y,.790), .045, .003, 'metal', lados=24)
    for i in range(4):
        y = Y-1.47+i*.98
        cadeira(X+1.02, y, 0); cadeira(X-1.02, y, 180); caderno(X+.42, y+.05, .755, ('livroB','papel','livroB','papel')[i], 0); caderno(X-.42, y-.05, .755, ('papel','livroB','papel','livroB')[i], 180)
    planta(4.0, 2.95, 1.2, 3, 14, 'branco'); planta(-3.95, 3.0, 1.05, 3, 13, 'branco')
    luzes = [((0,0),(7.5,5.5),12)]; focos += [((X,Y+d,2.13),(X,Y+d,0),75,118,Q2) for d in (-1.2,0,1.2)]; [foco(-3.0, y, (-4.5,y,1.4), 90, 62, FRIO) for y in (-1.8,.0,1.8)]; foco(3.4, 1.9, (4.0,2.95,.8), 45, 50)

# o que só faz sombra: teto e, conforme a sala, as paredes que não aparecem
grupo = 'oculto'
if MOD.startswith('equipe') or MOD in ('direcao','reuniao','convivencia'):
    caixa((0,0,A+.06), (L+.24,P+.24,.12), 'parede'); caixa((L/2+.06,0,A/2), (.12,P,A), 'parede')
    if MOD != 'convivencia': caixa((0,-P/2-.06,A/2), (L+.24,.12,A), 'parede')
    else: caixa((0,-P/2-.06,.45), (L+.24,.12,.9), 'parede'); caixa((0,-P/2-.06,2.85), (L+.24,.12,.3), 'parede') # janela larga para a rua
elif MOD == 'oficina': # teto e fechamento do que na página é vidro: a sala vive das próprias luzes, com um pouco de dia perto da porta
    caixa((-2.2,-.75,A+.06), (13.8,P+2.5,.12), 'parede'); caixa((0,-5.36,A/2), (L+.7,.10,A), 'parede'); caixa((L/2+.40,-1.95,A/2), (.10,6.9,A), 'parede'); caixa((-9.1,-.75,A/2), (.1,8.6,A), 'parede'); caixa((-6.8,-5.36,A/2), (5.0,.1,A), 'parede')
elif MOD == 'academia': caixa((XM,0,A+.06), (LX+.24,P+.24,.12), 'parede'); caixa((X1+.06,0,A/2), (.12,P,A), 'parede'); caixa((XM,-P/2-.06,A/2), (LX+.24,.12,A), 'parede')
elif MOD == 'anexo': caixa((0,.06,A+.06), (9.2,2.4,.12), 'parede'); parede_x(-1.10, -4.6, 4.6, [-.15])
elif MOD == 'cantos':
    for k_ in range(len(CANTOS)):
        with em(k_*CEL): caixa((0,0,-.06), (L,P,.12), 'piso'); caixa((0,P/2+.06,A/2), (L+.24,.12,A), 'parede'); caixa((0,0,A+.06), (L+.24,P+.24,.12), 'parede'); caixa((L/2+.06,0,A/2), (.12,P,A), 'parede'); caixa((0,-P/2-.06,A/2), (L+.24,.12,A), 'parede'); caixa((W,0,.35), (.12,P,.7), 'parede'); caixa((W,0,2.88), (.12,P,.24), 'parede')
elif MOD == 'recepcao': caixa((-.6,-.3,A+.06), (L+2.6,P+1.6,.12), 'parede'); caixa((-hx-.10,.2,2.45), (.08,P,1.1), 'parede'); caixa((hx+.06,0,A/2), (.12,P,A), 'parede')
elif MOD == 'predio':
    caixa(((x0+xE)/2,.12,A+.06), (xE-x0,2.5,.12), 'parede'); parede_x(-1.10, x0, xE, [ENTRA-.51,ENTRA+.51]+FRENTE_+OFI); caixa(((x0+xE)/2,YB+3.0,A/2), (xE-x0,.12,A), 'parede')
bpy.ops.object.light_add(type='SUN', rotation=(math.radians(58),0,math.radians(-66))); sol = bpy.context.object.data; sol.energy = 10; sol.angle = math.radians(1.2); sol.color = (1,.84,.66)
w = bpy.data.worlds.new('ceu'); S.world = w; w.use_nodes = True; f = w.node_tree.nodes['Background']; f.inputs[0].default_value = (.62,.76,1,1); f.inputs[1].default_value = 2.6
for (x, y), (a, b), e in luzes: bpy.ops.object.light_add(type='AREA', location=(x,y,A-.02)); t = bpy.context.object.data; t.shape = 'RECTANGLE'; t.size, t.size_y = a, b; t.energy = e; t.color = (1,.93,.84)
for de, ate, e, ang, cor in focos: bpy.ops.object.light_add(type='SPOT', location=de, rotation=(Vector(ate)-Vector(de)).to_track_quat('-Z','Y').to_euler()); q = bpy.context.object.data; q.energy = e; q.spot_size = math.radians(ang); q.spot_blend = .75; q.shadow_soft_size = .07; q.color = cor
if mesa_oficina:
    for i in range(10): a = i*math.pi/5; bpy.ops.object.light_add(type='POINT', location=(MX+math.cos(a)*.80,MY+math.sin(a)*.80,.44)); q = bpy.context.object.data; q.energy = 2.2; q.shadow_soft_size = .10; q.color = (.16,.42,1) # o aro escorre para o piso

# malhas de verdade
obj = {}
for nome, d in G.items():
    me = bpy.data.meshes.new(nome); me.from_pydata(d['v'], [], d['f']); usados = sorted(set(d['m']))
    for i in usados: me.materials.append(M[NOMES[i]])
    me.polygons.foreach_set('material_index', [usados.index(i) for i in d['m']]); me.polygons.foreach_set('use_smooth', d['s'])
    me.uv_layers.new(name='tex').data.foreach_set('uv', np.array(d['uv'], 'f4').ravel()); me.update()
    o = obj[nome] = bpy.data.objects.new(nome, me); S.collection.objects.link(o)
assados = [o for n, o in obj.items() if n != 'oculto' and not n.startswith(('vidro','t','robo'))]; soltos = [o for n, o in obj.items() if n.startswith(('vidro','t','robo'))]
for o in soltos: o.hide_render = True
for o in assados: l = o.data.uv_layers.new(name='luz'); o.data.uv_layers.active = l; o.data.uv_layers['tex'].active_render = True
bpy.ops.object.select_all(action='DESELECT')
for o in assados: o.select_set(True)
bpy.context.view_layer.objects.active = assados[0]
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0022, area_weight=0.0); bpy.ops.object.mode_set(mode='OBJECT')
print(MOD, 'faces', {n: len(o.data.polygons) for n, o in obj.items() if n in ('sala','posto0','posto1','posto2')}, 'triângulos', sum(len(f)-2 for d in G.values() for f in d['f']), flush=True)
def rotas_dos_postos(): # caminho de cada porta até o lado de cada cadeira, contornando os móveis; '1': porta do fundo, '-1': porta da frente
    import heapq
    O = np.array([(x,y,a,b,math.cos(math.radians(g)),math.sin(math.radians(g))) for x, y, a, b, g in obst])
    def folga(p): # distância até o móvel mais próximo
        p = np.asarray(p, float).reshape(-1,2); dx, dy = p[:,None,0]-O[None,:,0], p[:,None,1]-O[None,:,1]; u, v = np.abs(dx*O[:,4]+dy*O[:,5])-O[:,2], np.abs(dy*O[:,4]-dx*O[:,5])-O[:,3]
        return (np.hypot(np.maximum(u,0), np.maximum(v,0))+np.minimum(np.maximum(u,v),0)).min(1)
    e, X0, Y0 = .08, -4.08, -3.16; nx, ny = 104, 80; gx, gy = np.meshgrid(X0+np.arange(nx)*e, Y0+np.arange(ny)*e, indexing='ij'); D = folga(np.stack([gx,gy],-1)).reshape(nx,ny); MIN = .26; saida = {}
    for lado, ini in ((1,(-.15,2.82)),(-1,(-.15,-2.70))):
        no = lambda p: (round((p[0]-X0)/e), round((p[1]-Y0)/e)); i0 = no(ini); custo = {i0: 0}; de = {}; fila = [(0,i0)]
        while fila:
            c, n = heapq.heappop(fila)
            if c > custo[n]: continue
            for a in (-1,0,1):
                for b in (-1,0,1):
                    m = (n[0]+a, n[1]+b)
                    if m == n or not (0 <= m[0] < nx and 0 <= m[1] < ny) or D[m] < MIN: continue
                    k = c+math.hypot(a,b)*e*(1+2.2*max(0,.62-D[m])/.36)
                    if k < custo.get(m, 1e9): custo[m] = k; de[m] = n; heapq.heappush(fila, (k,m))
        r = []
        for n, (x, y, g) in enumerate(POSTOS):
            c_, s_ = math.cos(math.radians(g)), math.sin(math.radians(g)); melhor = None
            for s in (-1,1):
                q = (x+.80*c_-.64*s*s_, y+.80*s_+.64*s*c_); m = no(q)
                if m in custo and (melhor is None or custo[m] < melhor[0]): melhor = (custo[m], q, m)
            assert melhor, f'posto {n} sem caminho pela porta {lado}'
            c, q, m = melhor; cam = [q]
            while m != i0: m = de[m]; cam.append((X0+m[0]*e, Y0+m[1]*e))
            cam.append(ini); cam = cam[::-1]; fim = [cam[0]]; i = 0
            while i < len(cam)-1: # estica o fio: guarda só os pontos onde se dobra
                j = len(cam)-1
                while j > i+1:
                    a, b = np.array(cam[i]), np.array(cam[j]); k = max(2, int(np.hypot(*(b-a))/.04)); f = folga(a+(b-a)*np.linspace(0,1,k)[:,None])
                    if f.min() >= MIN+.02 and f.mean() >= .34: break
                    j -= 1
                fim.append(cam[j]); i = j
            r.append([[round(float(a),2), round(float(b),2)] for a, b in fim[1:]])
        saida[str(lado)] = r; print('rotas', lado, 'pontos', [len(q) for q in r], 'menor folga', round(min(float(folga(np.array(p)+(np.array(q)-np.array(p))*np.linspace(0,1,30)[:,None]).min()) for l in r for p, q in zip(l,l[1:]+l[-1:])),2), flush=True)
    return saida
json.dump(dict(postos=POSTOS, **({} if MOD in ('rua','terreno') else {'teto': 1}), linhas={k: v for k, v in linhas.items() if k != 'oculto' and not k.startswith('canto')}, telas=telas, **({'rotas': rotas_dos_postos()} if obst else {}), **({'xicaras': xicaras} if xicaras else {}), **({'portas': portas} if portas else {}), **({'pivos': pivos} if pivos else {}), **({'mesa': mesa_oficina} if mesa_oficina else {}), **({'pecas': {k: [[round(float(n),2) for n in q] for q in v] for k, v in pecas.items()}} if pecas else {})), open(f'{SAIDA}{MOD}.json','w'))
# luz de teto: o plafon difuso (75%) e as barras do modelo (25%), na força que deixa a sala na claridade aprovada. Mede num mapa pequeno só com ela acesa e acerta a energia
teto = []
for (x, y), (a, b), e in ([] if MOD in ('rua','terreno') else luzes):
    bpy.ops.object.light_add(type='AREA', location=(x,y,A-.03)); q = bpy.context.object; q.data.shape = 'RECTANGLE'; q.data.size, q.data.size_y = min(a*1.12, 8.8), max(b, .6)*1.12; q.data.energy = a*b; q.data.color = (1,.91,.80); teto.append(q)
soma_ = sum(q.data.energy for q in teto); comp_ = sum(w for *_, w in barras)
for x, y, z, w in barras:
    bpy.ops.object.light_add(type='AREA', location=(x,y,z), rotation=(math.radians(-12),0,0)); q = bpy.context.object; q.data.shape = 'RECTANGLE'; q.data.size, q.data.size_y = w, .05; q.data.energy = soma_*.33*w/comp_; q.data.color = (1,.88,.72); teto.append(q)
def medir_teto(alvo={'oficina': .12, 'predio': .118, 'anexo': .10}.get(MOD, .205)): # corredor: a medida pega muita parede de fora sem luz, por isso o alvo é menor # alvo: luz recebida pelo que está virado para cima ou para a sala, na unidade do mapa
    luz_ = [o for o in S.objects if o.type == 'LIGHT' and o not in teto and not o.hide_render]; antes = (f.inputs[1].default_value, S.cycles.samples); f.inputs[1].default_value = 0
    for o in luz_: o.hide_render = True
    img = bpy.data.images.new('medida', 256, 256, float_buffer=True); S.cycles.samples = 12
    for m in M.values(): n = m.node_tree.nodes.get('alvo') or m.node_tree.nodes.new('ShaderNodeTexImage'); n.name = 'alvo'; n.image = img; m.node_tree.nodes.active = n
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in assados]; bpy.context.view_layer.objects.active = assados[0]; bpy.ops.object.bake(type='DIFFUSE')
    v = np.array(img.pixels[:], 'f4').reshape(-1,4)[:,1]; v = v[v > 1e-6]; p = float(np.percentile(v, 72)); k = alvo/p
    for q in teto: q.data.energy *= k
    for o in luz_: o.hide_render = False
    f.inputs[1].default_value, S.cycles.samples = antes; print(f'luz de teto: medida {p:.4f}, energia x{k:.3f}', flush=True)
S.cycles.samples = AMOSTRAS; B = S.render.bake; B.use_pass_direct = B.use_pass_indirect = True; B.use_pass_color = False; B.margin = 0; B.use_clear = False
def assar(sufixo, lado=None):
    LADO = lado or globals()['LADO']; img = bpy.data.images.new('luz'+sufixo, LADO, LADO, float_buffer=True)
    for m in M.values():
        n = m.node_tree.nodes.get('alvo') or m.node_tree.nodes.new('ShaderNodeTexImage'); n.name = 'alvo'; n.image = img; m.node_tree.nodes.active = n
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in assados]; bpy.context.view_layer.objects.active = assados[0]
    t0 = time.time(); bpy.ops.object.bake(type='DIFFUSE'); print(f'luz{sufixo} {LADO} {AMOSTRAS}: {time.time()-t0:.0f}s', flush=True)
    img.filepath_raw = f'{SAIDA}{MOD}{sufixo}.exr'; img.file_format = 'OPEN_EXR'; img.save()
if LADO:
    if teto: medir_teto()
    assar('')
    # noite: sem sol, céu quase preto, luz de teto; na rua, os postes
    sol.energy = .12; sol.color = (.6,.72,1); f.inputs[0].default_value = (.10,.16,.34,1); f.inputs[1].default_value = .34 if MOD in ('rua','terreno') else .25
    if MOD in ('rua','terreno'):
        for x, y, g_, k in pecas['poste']: a = math.radians(g_); bpy.ops.object.light_add(type='POINT', location=(x+math.cos(a)*.9,y+math.sin(a)*.9,3.75)); q = bpy.context.object.data; q.energy = 900; q.shadow_soft_size = .15; q.color = (1,.78,.5)
        for x in (-13.7,-4.5,4.5,13.7,22.8)+((-22.8,-31.9) if MOD == 'terreno' else ()): bpy.ops.object.light_add(type='AREA', location=(x,-8.6,1.6), rotation=(math.radians(-62),0,0)); q = bpy.context.object.data; q.shape = 'RECTANGLE'; q.size, q.size_y = 7.5, 1.8; q.energy = 70; q.color = (1,.86,.66) # luz que sai do nosso prédio
    assar('-noite')
    if POSTOS: # só as luminárias das mesas: o navegador liga uma por uma
        for o in [o for o in S.objects if o.type == 'LIGHT']: o.hide_render = True
        f.inputs[1].default_value = 0
        for X, Y, g_ in [(*q, 0) if len(q) == 2 else q for q in POSTOS]:
            m_ = Matrix.Translation((X,Y,0)) @ Matrix.Rotation(math.radians(g_),4,'Z'); bpy.ops.object.light_add(type='AREA', location=m_ @ Vector((-.05,0,2.02))); q = bpy.context.object.data; q.shape = 'RECTANGLE'; q.size, q.size_y = .16, .80; q.energy = 34; q.spread = math.radians(118); q.color = (1,.80,.56); bpy.context.object.rotation_euler[2] = math.radians(g_)
            bpy.ops.object.light_add(type='AREA', location=m_ @ Vector((-.22,0,1.12)), rotation=(m_ @ Matrix.Rotation(math.radians(-90),4,'Y')).to_euler()); q = bpy.context.object.data; q.shape = 'RECTANGLE'; q.size, q.size_y = .34, 1.1; q.energy = 5; q.color = (.66,.82,1)
        assar('-mesas', max(512, LADO//2))
for m in M.values():
    for n in [n for n in m.node_tree.nodes if n.type == 'TEX_IMAGE']: m.node_tree.nodes.remove(n)
bpy.ops.object.select_all(action='DESELECT')
for o in assados+soltos: o.select_set(True)
if MOD == 'cantos': # cada canto volta para o lugar dele na sala
    ONDE = dict(cartoes=0, plantaGrande=1)
    for n, o in obj.items():
        k_ = CANTOS.index(n[6:]) if n.startswith('canto_') else ONDE.get(n[2:])
        if k_: o.data.transform(Matrix.Translation((-k_*CEL,0,0)))
bpy.ops.export_scene.gltf(filepath=f'{SAIDA}{MOD}.glb', use_selection=True, export_format='GLB', export_texcoords=True, export_normals=False, export_materials='EXPORT', export_yup=True)
