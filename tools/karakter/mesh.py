"""MakeHuman (CC0) gövde + kıyafet -> tek iskeletli karakter mesh'i."""
import json,re,os,numpy as np
from scipy.spatial import cKDTree
H='/home/claude/char/';D=H+'mh/makehuman/data/';RAW=H+'raw/'
def obj(path):
    V=[];T=[];F=[];FT=[];G=[];g=''
    for l in open(path,errors='ignore'):
        s=l.split()
        if not s: continue
        if s[0]=='v': V.append(list(map(float,s[1:4])))
        elif s[0]=='vt': T.append(list(map(float,s[1:3])))
        elif s[0]=='g': g=s[1] if len(s)>1 else ''
        elif s[0]=='f':
            a=[x.split('/') for x in s[1:]]
            F.append([int(x[0])-1 for x in a]);FT.append([int(x[1])-1 if len(x)>1 and x[1] else 0 for x in a]);G.append(g)
    return np.array(V),np.array(T if T else [[0,0]]),F,FT,G
def target(name):
    d=np.zeros((19158,3))
    for l in open(D+'targets/'+name+'.target'):
        s=l.split()
        if len(s)==4 and s[0][0]!='#': d[int(s[0])]=list(map(float,s[1:]))
    return d
def quads(F): # tri -> dejenere değil, listede bırak
    return [list(dict.fromkeys(f)) for f in F]
class Part:
    def __init__(s,name,V,T,F,FT,W,mat): s.name,s.V,s.T,s.F,s.FT,s.W,s.mat=name,V,T,F,FT,W,mat;s.N=None
def normals(V,F):
    N=np.zeros_like(V)
    for f in F:
        p=V[f]
        n=np.cross(p[2]-p[0],p[3]-p[1]) if len(f)==4 else np.cross(p[1]-p[0],p[2]-p[0])
        N[f]+=n
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
def subdiv(p):
    """Catmull-Clark (kenarlar korunur), ağırlık ve UV doğrusal."""
    V,F,W=p.V,p.F,p.W;n=len(V);E={};ef={}
    fc=np.array([V[f].mean(0) for f in F]);fw=np.array([W[f].mean(0) for f in F])
    for i,f in enumerate(F):
        for a,b in zip(f,f[1:]+f[:1]):
            k=(min(a,b),max(a,b));E.setdefault(k,len(E));ef.setdefault(k,[]).append(i)
    ev=np.zeros((len(E),3));ew=np.zeros((len(E),W.shape[1]))
    Q=np.zeros((n,3));Rm=np.zeros((n,3));cf=np.zeros(n);ce=np.zeros(n);bv=np.zeros((n,3));bc=np.zeros(n)
    for (a,b),i in E.items():
        m=(V[a]+V[b])/2;fs=ef[(a,b)];ew[i]=(W[a]+W[b])/2
        if len(fs)==2: ev[i]=(V[a]+V[b]+fc[fs[0]]+fc[fs[1]])/4
        else:
            ev[i]=m
            for x in(a,b): bv[x]+=m;bc[x]+=1
        for x in(a,b): Rm[x]+=m;ce[x]+=1
    for i,f in enumerate(F):
        for a in f: Q[a]+=fc[i];cf[a]+=1
    nv=V.copy()
    for i in range(n):
        if cf[i]==0: continue
        if bc[i]>0: nv[i]=V[i]*.5+bv[i]/bc[i]*.5
        else: k=cf[i];nv[i]=(Q[i]/k+2*Rm[i]/ce[i]+(k-3)*V[i])/k
    T=list(map(list,p.T));te={}
    def mid(a,b):
        k=(min(a,b),max(a,b))
        if k not in te: te[k]=len(T);T.append([(p.T[a][0]+p.T[b][0])/2,(p.T[a][1]+p.T[b][1])/2])
        return te[k]
    F2=[];T2=[];o1=n;o2=n+len(E)
    for i,(f,t) in enumerate(zip(F,p.FT)):
        k=len(f);c=len(T);T.append(list(np.mean([p.T[x] for x in t],axis=0)))
        for j in range(k):
            a,b,z=f[j],f[(j+1)%k],f[j-1];ta,tb,tz=t[j],t[(j+1)%k],t[j-1]
            F2.append([a,o1+E[(min(a,b),max(a,b))],o2+i,o1+E[(min(a,z),max(a,z))]]);T2.append([ta,mid(ta,tb),c,mid(ta,tz)])
    return Part(p.name,np.vstack([nv,ev,fc]),np.array(T),F2,T2,np.vstack([W,ew,fw]),p.mat)
def keep(p,mask):
    i=[k for k,f in enumerate(p.F) if mask(k,f)]
    return Part(p.name,p.V,p.T,[p.F[k] for k in i],[p.FT[k] for k in i],p.W,p.mat)

# ---------- gövde
B,BT,BF,BFT,BG=obj(D+'3dobjs/base.obj')
m='macrodetails/';A=.62;Y=1-A;hv=.38
def mix(f): return Y*target(f('young'))+A*target(f('old'))
B=B+mix(lambda a:f'{m}caucasian-male-{a}')
for mu,mw in(('averagemuscle',.55),('maxmuscle',.45)):
    for we,ww in(('averageweight',.6),('maxweight',.4)):
        B=B+mw*ww*mix(lambda a:f'{m}universal-male-{a}-{mu}-{we}')
B=B+.35*mix(lambda a:f'{m}proportions/male-{a}-averagemuscle-averageweight-idealproportions')
for t,w in {'nose/nose-hump-incr':.4,'nose/nose-scale-vert-incr':.35,'nose/nose-volume-incr':.3,'nose/nose-point-down':.2,'nose/nose-width2-incr':.3,
            'head/head-rectangular':.35,'head/head-age-incr':.3,'cheek/l-cheek-bones-incr':.4,'cheek/r-cheek-bones-incr':.4,'cheek/l-cheek-inner-decr':.3,'cheek/r-cheek-inner-decr':.3,
            'eyebrows/eyebrows-trans-down':.25,'eyebrows/eyebrows-trans-forward':.35,
            'expression/units/caucasian/eye-left-slit':.12,'expression/units/caucasian/eye-right-slit':.12,
            'stomach/stomach-tone-decr':.3,'torso/torso-vshape-incr':.25}.items(): B=B+w*target(t)
sk=json.load(open(D+'rigs/default.mhskel'));J={k:B[v].mean(0) for k,v in sk['joints'].items()}
wj=json.load(open(D+'rigs/default_weights.mhw'))['weights']
# ---------- sade iskelet
KEEP=['root','spine05','spine03','spine01','neck01','head']
for s in 'LR':
    KEEP+=[f'{b}.{s}' for b in('clavicle','upperarm01','upperarm02','lowerarm01','lowerarm02','wrist')]
    for f in '12345': KEEP+=[f'finger{f}-{k}.{s}' for k in '123']
    KEEP+=[f'{b}.{s}' for b in('upperleg01','lowerleg01','foot','toe1-1')]
sb=sk['bones']
def up(b):
    x=b
    if re.match(r'toe\d-\d',b): return 'toe1-1.'+b[-1]
    while x not in KEEP: x=sb[x]['parent']
    return x
order=[];
def dep(b):
    d=0
    while sb[b]['parent']: b=sb[b]['parent'];d+=1
    return d
BONES=sorted(KEEP,key=lambda b:(dep(b),b));BI={b:i for i,b in enumerate(BONES)}
PAR=[-1 if b=='root' else BI[up(sb[b]['parent'])] for b in BONES]
HEAD=np.array([J[sb[b]['head']] for b in BONES])
W=np.zeros((len(B),len(BONES)))
for b,l in wj.items():
    k=BI[up(b)]
    for i,w in l:
        if i<len(W): W[i,k]+=w
# yardımcı köşelerin ağırlığı en yakın gövde köşesinden
body=np.arange(13380);z=np.where(W.sum(1)<.01)[0];z=z[z>=13380]
if len(z): W[z]=W[cKDTree(B[body]).query(B[z])[1]]
W/=np.maximum(W.sum(1,keepdims=True),1e-9)
GROUND=min(B[BF[i]][:,1].min() for i in range(0,len(BF)) if BG[i]=='body')

def clothes(name,rel,o,mat):
    d=RAW+rel+'/';txt=open([d+f for f in os.listdir(d) if f.endswith('.mhclo')][0],errors='ignore').read().split('\n')
    sc=np.ones(3);on=False;P=[];WW=[]
    for l in txt:
        s=l.split()
        if not s: continue
        if s[0] in('x_scale','y_scale','z_scale'):
            a='xyz'.index(s[0][0]);sc[a]=abs(B[int(s[1])][a]-B[int(s[2])][a])/float(s[3])
        elif s[0]=='verts': on=True
        elif on and re.match(r'^\d+$',s[0]):
            if len(s)==1: P.append(B[int(s[0])]);WW.append(W[int(s[0])])
            elif len(s)>=9:
                i=list(map(int,s[:3]));w=np.array(list(map(float,s[3:6])));P.append(w@B[i]+np.array(list(map(float,s[6:9])))*sc);WW.append(np.clip(w,0,None)@W[i])
        elif on and P: on=False
    V,T,F,FT,G=obj(d+o);assert len(P)==len(V),(name,len(P),len(V))
    WW=np.array(WW);WW/=WW.sum(1,keepdims=True)
    return Part(name,np.array(P),T,F,FT,WW,mat)
