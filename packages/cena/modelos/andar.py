# Módulos do andar: modela, assa a luz num mapa só e exporta o GLB.
# Uso: python andar.py <equipe|direcao|reuniao|predio|convivencia|academia|rua|anexo|terreno> <lado do mapa> <amostras>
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
CORES = dict(parede=(.80,.78,.74), piso=(.42,.29,.18), carvalho=(.52,.36,.21), noz=(.22,.13,.08), preto=(.03,.03,.035), metal=(.35,.36,.38), tecido=(.16,.17,.19), estofado=(.12,.20,.36), couro=(.24,.12,.06), tapete=(.35,.36,.38), feltro=(.06,.065,.075),
             branco=(.82,.82,.80), papel=(.78,.74,.64), folha=(.07,.20,.06), barro=(.55,.25,.14), terra=(.05,.03,.02), livroA=(.62,.13,.08), livroB=(.08,.17,.36), livroC=(.80,.62,.20), teclas=(.12,.12,.13), led=(.1,.1,.1), lampada=(.8,.8,.7), cimento=(.62,.61,.58), asfalto=(.16,.165,.18), calcada=(.60,.59,.56), grama=(.20,.27,.12), volume=(.72,.71,.68), volumeB=(.60,.58,.54), faixa=(.80,.80,.78), janelaA=(.12,.15,.19), janelaB=(.12,.15,.19), quadro=(.80,.80,.78), tela=(.01,.01,.01), vidro=(.8,.8,.8))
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
    xicaras[str(n)] = [round(v,3) for v in T @ Vector((x,y,.7535))]+[giro, m]
def teclado(x, y, z=.753):
    caixa((x,y,z+.006), (.135,.37,.012), 'preto', .004, linha=True); t = [(-.060,-.178),(.060,-.178),(.060,.178),(-.060,.178)]
    guarda([(x+a,y+b,z+.0135) for a, b in t], [[0,1,2,3]], 'teclas', uv=[[(0,1),(0,0),(1,0),(1,1)]])
    for i in range(1): caixa((x,y,z+.0125), (.122,.358,.0015), 'preto', linha=False)
def mesa(n, X, Y, arranjo):
    global grupo; grupo = f'posto{n}'; linhas[grupo] = []; telas[n] = []; q = lambda i: f't{n}_{i}'
    with em(X,Y):
        caixa((0,0,.735), (.80,1.70,.03), 'carvalho', .006)
        for a in (-.35,.35):
            for b in (-.80,.80): caixa((a,b,.36), (.035,.035,.72), 'preto', .004)
        for b in (-.80,.80): caixa((0,b,.70), (.68,.03,.03), 'preto', .003); caixa((0,b,.012), (.68,.03,.02), 'preto', .003, linha=False)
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
        b = x1 if v is None else v-PORTA/2; caixa(((x+b)/2,y,A/2), (b-x,esp,A), m)
        if rodape: caixa(((x+b)/2,y+rodape,.05), (b-x,.02,.1), 'branco')
        if v is not None: caixa((v,y,(PORTA_H+A)/2), (PORTA,esp,A-PORTA_H), m); x = v+PORTA/2
def casca(porta): # piso, parede do fundo com o vão da porta e rodapé
    caixa((0,0,-.06), (L,P,.12), 'piso'); parede_x(P/2+.06, -L/2-.12, L/2, [porta], rodape=-.072)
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

telas, xicaras, POSTOS, luzes, portas, pecas = {}, {}, [], [], None, None
if MOD == 'equipe':
    casca(-.15); janela(.7); POSTOS = [(x,y) for y in (2.05,0,-2.05) for x in (-2.1,1.9)]
    caixa((-1.85,0,.006), (2.5,6.3,.012), 'tapete', .004); caixa((2.15,0,.006), (2.5,6.3,.012), 'tapete', .004)
    for z in (.10,.48,.86,1.24,1.62): caixa((-2.4,P/2-.18,z), (3.0,.32,.03), 'carvalho', .004)
    for x in (-3.9,-2.9,-1.9,-.9): caixa((x,P/2-.18,.86), (.03,.32,1.55), 'carvalho', .004)
    for z in (.115,.495,.875,1.255):
        for x0 in (-3.86,-2.86,-1.86): livros(x0, x0+random.uniform(.35,.88), P/2-.17, z)
    for x, m in ((-3.55,'livroC'),(-1.45,'branco')): caixa((x,P/2-.18,1.725), (.34,.26,.18), m, .006, linha=False)
    with em(-2.4,P/2-.18,1.635): planta(0, 0, .30, 3, 7, 'branco')
    lousa('lousa', 1.9, 1.5, 2.8, 1.25); planta(4.05, 3.0, 1.12); planta(-4.05, -3.05, .85)
    for n, (X, Y) in enumerate(POSTOS): mesa(n, X, Y, ('tres','larga','duas','tres','larga','duas')[n])
    luzes = [((0,0),(7.5,5.5),130)]
elif MOD == 'direcao':
    caixa((0,0,-.06), (L,P,.12), 'piso'); parede_x(P/2+.06, -L/2-.12, L/2, rodape=-.072); janela(0); POSTOS = [(1.5,.35)]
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
    luzes = [((.6,-.2),(6.0,4.5),95)]
elif MOD == 'convivencia':
    casca(-1.0); caixa((W,0,A/2), (.12,P,A), 'parede'); caixa((-L/2+.012,0,.05), (.02,P,.1), 'branco')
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
    luzes = [((1.8,1.2),(3.5,2.0),75),((-2.6,-.4),(2.5,4.5),70)]
elif MOD == 'predio': # corredor, recepção, portas e divisórias; coordenadas do prédio, com o centro no meio
    PASSO, YF, YB = 9.12, -4.66, 4.66; COL = [(c-1.5)*PASSO for c in range(4)]; y0, y1 = YF+3.62, YB-3.5
    PORTAS_F = [COL[0]-.15, COL[1]-.15, COL[2]-2.2, COL[3]-1.0]; PORTAS_T = [COL[0]-.15, COL[1]-.15, COL[2]-.15]; x0, xR, xF = COL[0]-4.62, COL[2]+4.62, 15.0
    caixa(((x0+xF)/2,(y0+y1)/2,-.06), (xF-x0,y1-y0,.12), 'cimento', linha=False); caixa(((xR+xF)/2,(y1+YB+3.5)/2,-.06), (xF-xR,7.0,.12), 'cimento', linha=False)
    caixa((0,.06,-.17), (36.9,17.0,.10), 'cimento', linha=False) # laje
    for x in (-9.12,0,9.12): caixa((x,.06,.0015), (.012,y1-y0,.003), 'volumeB', linha=False)
    # recepção
    caixa((12.1,4.55,.006), (3.4,2.9,.012), 'tapete', .004, linha=False); placa((11.7,6.55,1.06), 2.9, .50, .045, .06, 'noz'); caixa((11.7,6.52,.52), (2.8,.36,1.04), 'branco', .006, linha=False); caixa((11.7,6.325,.52), (2.6,.02,.86), 'noz', .004, linha=False); caixa((11.7,6.31,.10), (2.6,.012,.012), 'lampada', linha=False)
    caixa((11.7,7.0,.735), (2.6,.62,.03), 'carvalho', .005, linha=False); caixa((11.4,6.93,1.02), (.60,.020,.36), 'preto', .004, linha=False); caixa((11.4,6.95,.83), (.05,.03,.18), 'preto', linha=False); cadeira(11.5, 7.62, 90) if False else None
    with em(13.0,6.55,1.083): planta(0, 0, .30, 3, 8, 'branco')
    with em(9.75,4.55): 
        caixa((0,0,.24), (.80,1.90,.20), 'estofado', .03, linha=False, seg=3); caixa((-.31,0,.54), (.18,1.90,.46), 'estofado', .05, linha=False, seg=3); caixa((.06,0,.41), (.66,1.60,.14), 'estofado', .045, linha=False, seg=3)
        for s in (-1,1): caixa((0,s*.88,.40), (.80,.14,.36), 'estofado', .045, linha=False, seg=3)
        for a in (-.33,.33):
            for b in (-.85,.85): caixa((a,b,.07), (.04,.04,.14), 'noz', linha=False)
    placa((11.05,4.55,.38), .60, .90, .03, .10, 'noz')
    for a in (-.2,.2):
        for b in (-.34,.34): cil((11.05+a,4.55+b,.18), .013, .36, 'preto', lados=8)
    caixa((11.05,4.7,.41), (.2,.27,.02), 'livroB', .002, giro=12, linha=False)
    planta(9.75, 7.7, 1.2, 3, 14, 'branco'); planta(14.45, 7.7, 1.25, 3, 14, 'branco'); planta(14.5, 2.0, .9, 3, 11, 'barro'); caixa((13.9,.06,.008), (1.5,1.5,.016), 'feltro', .004, linha=False)
    for x in (-17.7,-9.12,-1.0,8.2): planta(x, y0+.36, .85, 3, 11, 'branco')
    with em(-13.68+4.0,y0+.25): caixa((0,0,.42), (1.7,.40,.05), 'carvalho', .008, linha=False); [caixa((a,0,.20), (.05,.36,.40), 'preto', .004, linha=False) for a in (-.7,.7)]
    with em(-4.56+4.0,y0+.25): caixa((0,0,.42), (1.7,.40,.05), 'carvalho', .008, linha=False); [caixa((a,0,.20), (.05,.36,.40), 'preto', .004, linha=False) for a in (-.7,.7)]
    grupo = 'alto'; caixa(((xR+xF)/2+.06,YB+3.56,A/2), (xF-xR+.12,.12,A), 'parede', linha=False); caixa(((xR+xF)/2,YB+3.488,.05), (xF-xR,.02,.1), 'branco', linha=False); desenho('nome', (11.95,YB+3.4965,2.12), 3.6, .62, -90)
    grupo = 'baixo'; caixa((xR-.06,YB,A/2), (.12,7.12,A), 'parede', linha=False); caixa((xR+.012,YB,.05), (.02,7,.1), 'branco', linha=False); grupo = 'ponta'; caixa((x0+.06,.06,A/2), (.12,y1-y0,A), 'parede', linha=False); grupo = 'baixo' # fecha o corredor; anda para a esquerda quando o prédio cresce
    for c in range(3): vidraca(COL[c]-4.5, COL[c]+4.5, y1-.03, [PORTAS_T[c]])
    def vidraca_y(x, y0, y1, vaos): # fachada no fim do corredor e na recepção; vaos: (centro, meia largura)
        y = y0
        for v in list(vaos)+[None]:
            b = y1 if v is None else v[0]-v[1]
            if b-y > .05:
                caixa((x,(y+b)/2,.04), (.05,b-y,.08), 'preto', linha=False); caixa((x,(y+b)/2,1.08), (.045,b-y,.035), 'preto', linha=False); n = max(1, round((b-y)/1.5)); e = (b-y)/n
                for i in range(n+1): caixa((x,y+i*e,1.2), (.05,.04,2.4), 'preto', linha=False)
                for i in range(n): face('vidro_baixo', 'vidro', (x,y+(i+.5)*e,1.2), e-.04, 2.3)
            if v is not None: y = v[0]+v[1]
    vidraca_y(xF+.03, y0, YB+3.5, [(.10,.95),(3.10,PORTA/2)])
    grupo = 'portas'
    for x in PORTAS_F: porta(x, YF+3.56, 0, -96)
    for x in PORTAS_T: porta(x, y1-.03, 0, 96)
    for c in (0,1): porta(COL[c]-.15, YB+3.56, 0, 0) # porta de vidro fechada, para o jardim de trás
    porta(xF+.03, .10-.475, 90, 100); porta(xF+.03, .10+.475, -90, -100); porta(xF+.03, 3.10, 90, -96) # a última é a da academia
    portas = dict(frente=PORTAS_F, tras=PORTAS_T, rua=[xF, .10]); luzes = [((x,.06),(7.5,.5),60) for x in COL[:3]]+[((12.1,4.2),(4,4),75),((12.1,.06),(4,.5),40)]
elif MOD == 'academia': # anexo à direita da recepção; o centro fica em (17,76; 4,76) do prédio. Quem treina usa os clipes de vida.py
    LX, PY = 5.28, 6.80; hx, hy = LX/2, PY/2
    caixa((0,0,-.06), (LX+.12,PY,.12), 'piso'); caixa((0,0,-.17), (LX+.2,PY+.2,.10), 'cimento', linha=False); caixa((.28,1.05,.006), (4.5,4.3,.012), 'feltro', .004)
    caixa((0,hy+.06,A/2), (LX+.24,.12,A), 'parede'); caixa((0,hy-.012,.05), (LX,.02,.1), 'branco')
    caixa((hx+.06,0,.20), (.12,PY,.40), 'parede'); caixa((hx+.06,0,2.88), (.12,PY,.24), 'parede'); caixa((hx+.02,0,.415), (.22,PY-.05,.03), 'carvalho', .005); caixa((0,-hy-.06,.20), (LX+.24,.12,.40), 'parede'); caixa((0,-hy-.06,1.10), (LX+.2,.06,.045), 'preto')
    for i in range(5): caixa((hx+.06,-hy+.03+i*(PY-.06)/4,1.58), (.07,.05,2.36), 'preto', .004)
    for i in range(4): face('vidro', 'vidro', (hx+.06,-hy+.03+(i+.5)*(PY-.06)/4,1.58), (PY-.06)/4-.05, 2.34); caixa((-hx+.03+i*(LX-.06)/3,-hy-.06,.74), (.05,.06,.70), 'preto', linha=False)
    for i in range(3): face('vidro', 'vidro', (-hx+.03+(i+.5)*(LX-.06)/3,-hy-.06,.74), (LX-.06)/3-.05, .66, -90)
    caixa((.92,hy-.018,1.28), (3.36,.03,1.86), 'metal', .004); desenho('espelho', (.92,hy-.0342,1.28), 3.30, 1.80, -90)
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
    planta(-2.15, -2.85, 1.05, 3, 13, 'branco'); luzes = [((0,.2),(3.6,5.2),80)]
elif MOD == 'anexo': # mais uma coluna de salas à esquerda: trecho de corredor com duas portas, centro no meio da coluna
    y0, y1 = -1.04, 1.16; caixa((0,.06,-.06), (9.12,y1-y0,.12), 'cimento', linha=False); caixa((0,.06,-.17), (9.12,17.0,.10), 'cimento', linha=False); caixa((4.55,.06,.0015), (.012,y1-y0,.003), 'volumeB', linha=False)
    planta(-4.0, y0+.36, .85, 3, 11, 'branco')
    with em(1.6,y0+.25): caixa((0,0,.42), (1.7,.40,.05), 'carvalho', .008, linha=False); [caixa((a,0,.20), (.05,.36,.40), 'preto', .004, linha=False) for a in (-.7,.7)]
    grupo = 'baixo'; vidraca(-4.5, 4.5, y1-.03, [-.15]); grupo = 'portas'; porta(-.15, -1.10, 0, -96); porta(-.15, y1-.03, 0, 96); porta(-.15, 8.22, 0, 0); luzes = [((0,.06),(7.5,.5),60)]
elif MOD in ('rua','terreno'): # o quarteirão: chão e volumes com luz assada; árvores, postes, carros e bancos o navegador repete por instância
    def lote(x0, x1, y0, y1, z, m, alt=.12, ch=0): caixa(((x0+x1)/2,(y0+y1)/2,z-alt/2), (x1-x0,y1-y0,alt), m, ch, linha=False)
    B = 84 if MOD == 'terreno' else 62 # até onde vai o mundo; a névoa começa bem antes
    lote(-B,B,-B,B,-.16,'asfalto',.1)
    CRESCE = 36.5 if MOD == 'terreno' else 0 # terreno: o mesmo quarteirão com espaço à esquerda para o prédio crescer quatro colunas
    QX, QY = (-22.0-CRESCE,21.6), (-11.8,12.6) # nosso quarteirão, até o meio-fio
    lote(QX[0],QX[1],QY[0],QY[1],-.03,'calcada',.13,.03)
    # vizinhos: quarteirões separados por ruas de 7 m
    RUA = 7.0; X = [(-B,QX[0]-RUA),QX,(QX[1]+RUA,B)]; Y = [(-B,QY[0]-RUA),QY,(QY[1]+RUA,B)]
    for i, (a, b) in enumerate(X):
        for j, (c, d) in enumerate(Y):
            if (i, j) != (1, 1): lote(a,b,c,d,-.03,'calcada',.13,.03)
    # canteiros do nosso quarteirão e a pracinha do outro lado da rua da frente
    lote(-18.3-CRESCE,18.3,9.6,11.4,.0,'grama',.05,.02); lote(-21.0-CRESCE,-19.4-CRESCE*.99,-8,8.4,.0,'grama',.05,.02)
    if CRESCE: lote(-18.4-CRESCE,-18.45,-8.3,8.4,-.012,'grama',.04)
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
    for x, dx, dy, h, m in ((-36.5,8,8,10.6,'volumeB'),(33.5,8,8,9.0,'volume'),(42.5,8,8,6.2,'volumeB')): predio(x, yb+dy/2, dx, dy, h, m)
    for x, dx, dy, h, m in ((-21,12,8,12.2,'volume'),(-5,14,8,10.6,'volumeB'),(12,13,8,12.2,'volume')): predio(x, yb+17, dx, dy, h, m)
    xe = QX[0]-RUA-2.4
    for y, dx, dy, h, m in ((8.0,8,9,7.6,'volume'),(-2.6,8,10,4.6,'volumeB'),(-14.5,8,9,6.2,'volume'),(-27,8,11,4.6,'volumeB')): predio(xe-dx/2, y, dx, dy, h, m)
    # o nosso prédio só entra como sombra
    grupo = 'oculto'; caixa((0,-3.55,1.5), (36.6,9.5,3.1), 'parede'); caixa((-1.65,4.8,1.5), (33.3,7.2,3.1), 'parede'); caixa((17.76,4.76,1.5), (5.4,6.9,3.1), 'parede')
    # onde ficam as peças repetidas: x, y, giro, tamanho
    pecas = dict(arvore=[], poste=[], banco=[], carro=[], bici=[])
    for x in (-19.6,-13.2,-6.4,.4,7.2): pecas['arvore'].append((x, QY[0]+.95, r.uniform(0,360), r.uniform(.60,.72)))
    for x in (-16,-9.5,-3,3.5,10,16.5): pecas['arvore'].append((x, 10.5, r.uniform(0,360), r.uniform(.95,1.25)))
    for x, y in ((20.75,-4.0),(20.4,-9.0)): pecas['arvore'].append((x, y, r.uniform(0,360), r.uniform(.75,.95)))
    for x in np.arange(-56, -20, 6.2) if CRESCE else (): pecas['arvore'].append((x, QY[0]+.95, r.uniform(0,360), r.uniform(.60,.72))); pecas['arvore'].append((x+2, 10.5, r.uniform(0,360), r.uniform(.95,1.2)))
    for y in (-6,.5,6.5): pecas['arvore'].append((-20.2-CRESCE, y, r.uniform(0,360), r.uniform(.9,1.15)))
    for i in range(20):
        x, y = r.uniform(-14,12), py-r.uniform(3.2,14.4)
        if abs(x+1) > 2.6 and abs(y-(py-8.5)) > 2.0: pecas['arvore'].append((round(x,2), round(y,2), r.uniform(0,360), r.uniform(.9,1.35)))
    for x in np.arange(-34, 44, 6.8): pecas['arvore'].append((x, QY[1]+RUA+1.1, r.uniform(0,360), r.uniform(.85,1.15)))
    for y in np.arange(-34, 14, 7.5): pecas['arvore'].append((QX[0]-RUA-1.1, y, r.uniform(0,360), r.uniform(.85,1.15))); pecas['arvore'].append((QX[1]+RUA+1.3, y+2, r.uniform(0,360), r.uniform(.8,1.0)))
    for x in (-16.4,-3.0,10.5): pecas['poste'].append((x, QY[0]+.55, 90, 1)); pecas['poste'].append((x+4, QY[0]-RUA-.55, -90, 1)); pecas['poste'].append((x+2, QY[1]-.55, -90, 1))
    for y in (-7.0,4.5): pecas['poste'].append((QX[1]-.55, y, 180, 1)); pecas['poste'].append((QX[0]+.55, y, 0, 1))
    pecas['poste'] += [(-5.2,py-8.0,90,1),(3.4,py-8.0,90,1)]
    pecas['banco'] = [(-9.8,QY[0]+1.0,-90,1),(3.8,QY[0]+1.0,-90,1),(19.8,-2.4,180,1),(19.8,-5.8,180,1),(-4.8,py-6.9,-90,1),(2.8,py-6.9,-90,1),(-4.8,py-10.1,90,1),(2.8,py-10.1,90,1)]
    pecas['carro'] = [(-14,QY[0]-1.15,0,0),(-8.2,QY[0]-1.15,0,1),(4.6,QY[0]-1.15,0,2),(-11,QY[0]-RUA+1.15,180,3),(9.5,QY[0]-RUA+1.15,180,1),(QX[1]+1.15,2.5,90,3),(QX[1]+1.15,9.0,90,0),(-12,QY[1]+1.15,180,2),(6,QY[1]+1.15,180,3),(QX[0]-1.15,-3,-90,1)]
    pecas['bici'] = [(17.0,-9.4+i*.0,0,1) for i in range(0)]+[(12.6+i*.55,-9.6,90,1) for i in range(5)]
    for x, y, g_, k in pecas['arvore']: cil((x,y,1.0*k), .09*k, 2.0*k, 'terra'); bola((x,y,2.75*k), 1.25*k, 'folha', (1,1,.95), 1)
    for x, y, g_, k in pecas['carro']: caixa((x,y,.45), (4.0,1.7,.8), 'preto', giro=g_); caixa((x,y,1.0), (2.1,1.5,.5), 'preto', giro=g_)
    for x, y, g_, k in pecas['banco']: caixa((x,y,.42), (.45,1.6,.06), 'noz', giro=g_)
    for x, y, g_, k in pecas['poste']: cil((x,y,2.0), .05, 4.0, 'preto', lados=8)
    luzes = []
else:
    casca(-2.2); X, Y = .55, -.35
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
    luzes = [((X,Y-1.0),(.5,1.6),55),((X,Y+1.0),(.5,1.6),55),((0,0),(7.5,5.5),70)]

# o que só faz sombra: teto e, conforme a sala, as paredes que não aparecem
grupo = 'oculto'
if MOD in ('equipe','direcao','reuniao','convivencia'):
    caixa((0,0,A+.06), (L+.24,P+.24,.12), 'parede'); caixa((L/2+.06,0,A/2), (.12,P,A), 'parede')
    if MOD in ('equipe','direcao'): caixa((0,-P/2-.06,A/2), (L+.24,.12,A), 'parede')
    else: caixa((0,-P/2-.06,.45), (L+.24,.12,.9), 'parede'); caixa((0,-P/2-.06,2.85), (L+.24,.12,.3), 'parede') # janela larga para a rua
elif MOD == 'academia': caixa((0,0,A+.06), (5.6,7.1,.12), 'parede'); caixa((-5.75,0,A+.06), (5.9,7.2,.12), 'parede'); caixa((0,-3.46,2.80), (5.5,.12,.40), 'parede')
elif MOD == 'anexo': caixa((0,.06,A+.06), (9.2,2.4,.12), 'parede'); parede_x(-1.10, -4.6, 4.6, [-.15])
elif MOD == 'predio':
    caixa(((x0+xF)/2,.06,A+.06), (xF-x0,2.4,.12), 'parede'); caixa(((xR+xF)/2,4.7,A+.06), (xF-xR+.2,7.4,.12), 'parede'); caixa((17.76,4.76,A+.06), (5.4,6.9,.12), 'parede'); parede_x(YF+3.56, x0, 18.24, PORTAS_F); caixa((0-4.6,YB+3.0,A/2), (27.4,.12,A), 'parede')
bpy.ops.object.light_add(type='SUN', rotation=(math.radians(58),0,math.radians(-66))); sol = bpy.context.object.data; sol.energy = 10; sol.angle = math.radians(1.2); sol.color = (1,.84,.66)
w = bpy.data.worlds.new('ceu'); S.world = w; w.use_nodes = True; f = w.node_tree.nodes['Background']; f.inputs[0].default_value = (.62,.76,1,1); f.inputs[1].default_value = 2.6
for (x, y), (a, b), e in luzes: bpy.ops.object.light_add(type='AREA', location=(x,y,A-.02)); t = bpy.context.object.data; t.shape = 'RECTANGLE'; t.size, t.size_y = a, b; t.energy = e; t.color = (1,.93,.84)

# malhas de verdade
obj = {}
for nome, d in G.items():
    me = bpy.data.meshes.new(nome); me.from_pydata(d['v'], [], d['f']); usados = sorted(set(d['m']))
    for i in usados: me.materials.append(M[NOMES[i]])
    me.polygons.foreach_set('material_index', [usados.index(i) for i in d['m']]); me.polygons.foreach_set('use_smooth', d['s'])
    me.uv_layers.new(name='tex').data.foreach_set('uv', np.array(d['uv'], 'f4').ravel()); me.update()
    o = obj[nome] = bpy.data.objects.new(nome, me); S.collection.objects.link(o)
assados = [o for n, o in obj.items() if n != 'oculto' and not n.startswith(('vidro','t'))]; soltos = [o for n, o in obj.items() if n.startswith(('vidro','t'))]
for o in soltos: o.hide_render = True
for o in assados: l = o.data.uv_layers.new(name='luz'); o.data.uv_layers.active = l; o.data.uv_layers['tex'].active_render = True
bpy.ops.object.select_all(action='DESELECT')
for o in assados: o.select_set(True)
bpy.context.view_layer.objects.active = assados[0]
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0022, area_weight=0.0); bpy.ops.object.mode_set(mode='OBJECT')
print(MOD, 'faces', {n: len(o.data.polygons) for n, o in obj.items() if n in ('sala','posto0','posto1','posto2')}, 'triângulos', sum(len(f)-2 for d in G.values() for f in d['f']), flush=True)
json.dump(dict(postos=POSTOS, linhas={k: v for k, v in linhas.items() if k != 'oculto'}, telas=telas, **({'xicaras': xicaras} if xicaras else {}), **({'portas': portas} if portas else {}), **({'pecas': {k: [[round(float(n),2) for n in q] for q in v] for k, v in pecas.items()}} if pecas else {})), open(f'{SAIDA}{MOD}.json','w'))
S.cycles.samples = AMOSTRAS; B = S.render.bake; B.use_pass_direct = B.use_pass_indirect = True; B.use_pass_color = False; B.margin = 0; B.use_clear = False
def assar(sufixo):
    img = bpy.data.images.new('luz'+sufixo, LADO, LADO, float_buffer=True)
    for m in M.values():
        n = m.node_tree.nodes.get('alvo') or m.node_tree.nodes.new('ShaderNodeTexImage'); n.name = 'alvo'; n.image = img; m.node_tree.nodes.active = n
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in assados]; bpy.context.view_layer.objects.active = assados[0]
    t0 = time.time(); bpy.ops.object.bake(type='DIFFUSE'); print(f'luz{sufixo} {LADO} {AMOSTRAS}: {time.time()-t0:.0f}s', flush=True)
    img.filepath_raw = f'{SAIDA}{MOD}{sufixo}.exr'; img.file_format = 'OPEN_EXR'; img.save()
if LADO:
    assar('')
    # noite: sem sol, céu quase preto, luz de teto; na rua, os postes
    sol.energy = .12; sol.color = (.6,.72,1); f.inputs[0].default_value = (.10,.16,.34,1); f.inputs[1].default_value = .34 if MOD in ('rua','terreno') else .25
    if MOD in ('rua','terreno'):
        for x, y, g_, k in pecas['poste']: a = math.radians(g_); bpy.ops.object.light_add(type='POINT', location=(x+math.cos(a)*.9,y+math.sin(a)*.9,3.75)); q = bpy.context.object.data; q.energy = 900; q.shadow_soft_size = .15; q.color = (1,.78,.5)
        for x in (-13.7,-4.5,4.5,13.7)+((-22.8,-31.9) if MOD == 'terreno' else ()): bpy.ops.object.light_add(type='AREA', location=(x,-8.6,1.6), rotation=(math.radians(-62),0,0)); q = bpy.context.object.data; q.shape = 'RECTANGLE'; q.size, q.size_y = 7.5, 1.8; q.energy = 70; q.color = (1,.86,.66) # luz que sai do nosso prédio
    assar('-noite')
for m in M.values():
    for n in [n for n in m.node_tree.nodes if n.type == 'TEX_IMAGE']: m.node_tree.nodes.remove(n)
bpy.ops.object.select_all(action='DESELECT')
for o in assados+soltos: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=f'{SAIDA}{MOD}.glb', use_selection=True, export_format='GLB', export_texcoords=True, export_normals=False, export_materials='EXPORT', export_yup=True)
