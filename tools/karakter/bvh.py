import numpy as np
def load(path):
    t=open(path).read().split('\n');names=[];par=[];off=[];chan=[];stack=[];i=0;end=[]
    ends={}
    while True:
        s=t[i].split();i+=1
        if not s: continue
        if s[0] in('ROOT','JOINT'):
            names.append(s[1]);par.append(stack[-1] if stack else -1);off.append(None);chan.append([]);cur=len(names)-1;ine=False
        elif s[0]=='End': ine=True
        elif s[0]=='{': stack.append(-2 if ine else cur)
        elif s[0]=='}':
            stack.pop();ine=False
        elif s[0]=='OFFSET':
            v=np.array(list(map(float,s[1:4])))
            if ine: ends[stack[-2]]=v
            else: off[cur]=v
        elif s[0]=='CHANNELS': chan[cur]=s[2:]
        elif s[0]=='Frames:': n=int(s[1])
        elif s[0]=='Frame': dt=float(s[2]);break
    d=np.array([list(map(float,l.split())) for l in t[i:i+n]])
    return names,par,np.array(off),chan,ends,d,dt
def ax(a,ang):
    c,s=np.cos(ang),np.sin(ang);o=np.zeros_like(c);e=np.ones_like(c)
    m={'X':[e,o,o,o,c,-s,o,s,c],'Y':[c,o,s,o,e,o,-s,o,c],'Z':[c,-s,o,s,c,o,o,o,e]}[a]
    return np.stack(m,-1).reshape(c.shape+(3,3))
def world(b):
    names,par,off,chan,ends,d,dt=b;F=len(d);k=0;R=[];P=[]
    for j,nm in enumerate(names):
        r=np.tile(np.eye(3),(F,1,1));p=np.tile(off[j],(F,1))
        for c in chan[j]:
            v=d[:,k];k+=1
            if 'pos' in c: p=p.copy();p[:,'XYZ'.index(c[0])]=v
            else: r=r@ax(c[0],np.radians(v))
        if par[j]<0: R.append(r);P.append(p)
        else: R.append(R[par[j]]@r);P.append(P[par[j]]+np.einsum('fij,fj->fi',R[par[j]],p))
    return {n:R[i] for i,n in enumerate(names)},{n:P[i] for i,n in enumerate(names)}
