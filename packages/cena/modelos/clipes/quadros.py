# Referencial anatômico de cada osso (Y ao longo do osso, Z = dobra ou dorso), igual nos dois esqueletos.
import numpy as np
def _u(v): return v/np.linalg.norm(v)
def base(d,s):
    y=_u(d); z=_u(s-(s@y)*y); return np.stack([np.cross(y,z),y,z],1)
def quadros(P,fonte=False):
    F={}
    for b in('pelvis','spine_01','spine_02','spine_03','neck_01','head','clavicle_l','clavicle_r'): F[b]=np.eye(3)
    for l in'lr':
        s=1 if l=='l' else -1; p=lambda b:P[f'{b}_{l}']
        u,f=p('lowerarm')-p('upperarm'),p('hand')-p('lowerarm'); dob=np.array([0,-1.,0])*s if fonte else np.cross(u,f)
        F['upperarm_'+l]=base(u,dob); F['lowerarm_'+l]=base(f,dob)
        dor=_u(np.cross(p('index_01')-p('hand'),p('pinky_01')-p('hand')))*s; F['hand_'+l]=base(p('middle_01')-p('hand'),dor)
        for d in('index','middle','ring','pinky','thumb'):
            for k in(1,2,3):
                b=f'{d}_0{k}_{l}'; pr=P[f'{d}_0{k+1}_{l}'] if k<3 else P.get('_ponta_'+b,P.get(f'{d}_04_leaf_{l}')); F[b]=base(pr-P[b],dor)
        F['thigh_'+l]=base(p('calf')-p('thigh'),np.array([1.,0,0])); F['calf_'+l]=base(p('foot')-p('calf'),np.array([1.,0,0]))
        d=p('ball')-p('foot'); a=np.arctan2(d[0],d[2]); R=np.array([[np.cos(a),0,np.sin(a)],[0,1,0],[-np.sin(a),0,np.cos(a)]]); F['foot_'+l]=R; F['ball_'+l]=R
    return F
