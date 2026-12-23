# Onde quem está livre fica, por ordem de chegada. Gera lugares.json. Uso: python3 lugares.py
# sala 6 e 7: medidas da própria sala; sala nula: medidas do prédio. y cresce para o fundo; giro em graus, 0 = +x.
# roda: quem conversa entre si. faz: o que acontece ali. passagem: só de passagem, não conta como lugar.
import json, math
from pastas import AQUI
hub=[-.6,2.1]; L=[]
def c(x,y,g,pose,rota,**k): L.append(dict(onde='convivência',sala=6,x=x,y=y,giro=g,pose=pose,rota=[hub]+rota,**k))
def a(x,y,g,pose,rota,**k): L.append(dict(onde='academia',sala=7,x=x,y=y,giro=g,pose=pose,rota=[[-1.9,-1.66]]+rota,**k))
def f(x,y,g,rota,onde,**k): L.append(dict(onde=onde,sala=None,x=x,y=y,giro=g,pose='sentado',rota=rota,**k))
c(-1.93,.50,180,'sentado',[[-.6,-.6],[-2.75,-.5],[-2.75,.50]],faz='jogo'); c(-1.93,1.40,180,'sentado',[[-.6,-.6],[-2.75,-.5],[-2.75,1.40]],faz='jogo')
c(-2.04,-2.05,180,'sentado',[[-.6,-1.2],[-2.0,-1.42]],faz='xadrez',lado=1); c(-3.76,-2.05,0,'sentado',[[-.6,-.6],[-2.75,-.75],[-3.6,-1.38]],faz='xadrez',lado=0)
c(2.376,-3.13,90,'pebolim',[[-.6,-.9],[.9,-2.6]]); c(2.524,-.77,-90,'pebolim',[[-.6,.0],[1.4,-.55]])
a(1.37,2.05,0,'correr',[[.2,-.9],[.2,2.05]],alto=.148); a(1.32,-.30,0,'pedalar',[[.2,-.95],[1.25,-.95]]); a(-.35,1.30,-90,'halter',[[-.75,-.5],[-.75,.6]])
for ang,r in ((35,[[1.1,2.1],[2.75,1.75]]),(155,[[.45,1.45]]),(275,[[-.6,.4],[1.15,-.35]])):
    t=math.radians(ang); c(round(1.70+math.cos(t)*.72,3),round(.85+math.sin(t)*.72,3),ang+180,'sentado',r,alto=.255,roda='banquetas',mesa=1.07)
a(.75,-1.80,-90,'alongar',[[-.6,-1.7]]); a(1.37,.95,0,'correr',[[.2,-.9],[.2,.95]],alto=.148); a(-1.62,.42,-90,'barra',[[-1.0,-.5]])
for y in (4.13,4.97): f(9.80,y,0,[[12.3,.06],[11.9,2.2],[10.45,3.1],[10.45,y]],'recepção',alto=-.02,roda='recepcao')
c(2.55,2.42,90,'telefone',[[1.2,2.1]])
fora=[[13.6,.06],[14.3,.10],[18.3,.10]]
for y in (-2.8,-2.0,-5.4,-6.2): f(19.80,y,180,fora+[[18.95,y]],'calçada',alto=-.05,roda='banco1' if y>-4 else 'banco2')
for x in (3.4,4.2): f(x,-10.78,-90,fora+[[18.95,-.8],[18.95,-8.5],[5.4,-8.55],[4.9,-9.6],[x,-9.9]],'calçada da frente',alto=-.05,roda='banco3')
c(1.05,2.42,90,'em-pe',[],faz='cafe',passagem=True)
json.dump(L,open(AQUI+'lugares.json','w'),separators=(',',':'),ensure_ascii=False); print(len(L),'lugares')
