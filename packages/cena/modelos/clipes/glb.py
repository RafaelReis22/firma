import json,struct,numpy as np
C={5120:'i1',5121:'u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'}; N={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def q2m(q):
    q=np.asarray(q,float); q=q/np.linalg.norm(q,axis=-1,keepdims=True); x,y,z,w=np.moveaxis(q,-1,0)
    return np.stack([1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)],-1).reshape(q.shape[:-1]+(3,3))
def m2q(M):
    M=np.asarray(M,float); s=M.shape[:-2]; M=M.reshape(-1,3,3); o=np.empty((len(M),4))
    K=np.empty((len(M),4,4)); a=M
    K[:,0,0]=a[:,0,0]-a[:,1,1]-a[:,2,2];K[:,1,1]=a[:,1,1]-a[:,0,0]-a[:,2,2];K[:,2,2]=a[:,2,2]-a[:,0,0]-a[:,1,1];K[:,3,3]=a[:,0,0]+a[:,1,1]+a[:,2,2]
    K[:,0,1]=K[:,1,0]=a[:,1,0]+a[:,0,1];K[:,0,2]=K[:,2,0]=a[:,2,0]+a[:,0,2];K[:,1,2]=K[:,2,1]=a[:,2,1]+a[:,1,2]
    K[:,0,3]=K[:,3,0]=a[:,2,1]-a[:,1,2];K[:,1,3]=K[:,3,1]=a[:,0,2]-a[:,2,0];K[:,2,3]=K[:,3,2]=a[:,1,0]-a[:,0,1]
    w,v=np.linalg.eigh(K); o=v[:,:,3]; o*=np.sign(o[:,3:4]+1e-12); return o.reshape(s+(4,))
class Glb:
    def __init__(s,f):
        b=open(f,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; s.j=json.loads(b[20:20+n]); s.b=b[28+n:]
        s.nome={x.get('name'):i for i,x in enumerate(s.j['nodes'])}; s.pai={c:i for i,x in enumerate(s.j['nodes']) for c in x.get('children',[])}
    def acc(s,i):
        a=s.j['accessors'][i]; v=s.j['bufferViews'][a['bufferView']]; d=np.dtype(C[a['componentType']]); n=N[a['type']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); st=v.get('byteStride',0)
        if st and st!=d.itemsize*n: r=np.stack([np.frombuffer(s.b,d,n,o+k*st) for k in range(a['count'])])
        else: r=np.frombuffer(s.b,d,a['count']*n,o).reshape(a['count'],n)
        if a.get('normalized'): r=np.maximum(r/float(np.iinfo(d).max),-1)
        return r
    def mundo(s,T=None):
        # T: tempos -> matrizes de mundo (nq,nnos,4,4); None = descanso
        nos=s.j['nodes']; T0=np.zeros(1) if T is None else np.asarray(T,float); L=np.tile(np.eye(4),(len(T0),len(nos),1,1))
        t=[np.tile(x.get('translation',[0,0,0]),(len(T0),1)).astype(float) for x in nos]; r=[np.tile(x.get('rotation',[0,0,0,1]),(len(T0),1)).astype(float) for x in nos]; e=[np.tile(x.get('scale',[1,1,1]),(len(T0),1)).astype(float) for x in nos]
        if T is not None:
            an=s.j['animations'][0]
            for c in an['channels']:
                sm=an['samplers'][c['sampler']]; k=s.acc(sm['input'])[:,0].astype(float); v=s.acc(sm['output']).astype(float); i=np.clip(np.searchsorted(k,T0,side='right')-1,0,len(k)-1); j=np.minimum(i+1,len(k)-1); f=np.where(k[j]>k[i],(np.clip(T0,k[0],k[-1])-k[i])/np.maximum(k[j]-k[i],1e-9),0)[:,None]
                p=c['target']['path']; n=c['target']['node']; a,b=v[i],v[j]
                if sm.get('interpolation')=='STEP': f=f*0
                if p=='rotation': b=np.where((a*b).sum(1,keepdims=True)<0,-b,b); q=a+(b-a)*f; r[n]=q/np.linalg.norm(q,axis=1,keepdims=True)
                elif p=='translation': t[n]=a+(b-a)*f
                elif p=='scale': e[n]=a+(b-a)*f
        W=[None]*len(nos)
        def w(i):
            if W[i] is None:
                M=np.tile(np.eye(4),(len(T0),1,1)); M[:,:3,:3]=q2m(r[i])*e[i][:,None,:]; M[:,:3,3]=t[i]; W[i]=w(s.pai[i])@M if i in s.pai else M
            return W[i]
        return np.stack([w(i) for i in range(len(nos))],1)
    def dur(s): return max(s.j['accessors'][x['input']]['max'][0] for x in s.j['animations'][0]['samplers'])
