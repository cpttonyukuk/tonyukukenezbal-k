def unit(v):return v/np.linalg.norm(v)
def align(a,b): # a->b en kısa dönüş
    a,b=unit(a),unit(b);c=np.cross(a,b);s=np.linalg.norm(c)
    return np.eye(3) if s<1e-8 else Ro.from_rotvec(c/s*np.arctan2(s,a@b)).as_matrix()
flat=lambda v:np.array([v[0],0,v[2]])
AB=[b for b in M.BONES if not b.startswith('finger')]
SRC={'root':'Hips','spine05':'LowerBack','spine03':'Spine','spine01':'Spine1','neck01':'Neck1','head':'Head'}
for s,S_ in(('L','Left'),('R','Right')):
    for a,b in(('clavicle','Shoulder'),('upperarm01','Arm'),('upperarm02','Arm'),('lowerarm01','ForeArm'),('lowerarm02','ForeArm'),('wrist','Hand'),('upperleg01','UpLeg'),('lowerleg01','Leg'),('foot','Foot'),('toe1-1','ToeBase')): SRC[f'{a}.{s}']=S_+b
CH={'Arm':'ForeArm','ForeArm':'Hand','UpLeg':'Leg','Leg':'Foot'}
class Clip:
    def __init__(s,f,a,b,yaw=None,fps=30):
        bv=bvh.load(M.H+'cmu/data/'+f);Rw,Pw=bvh.world(bv);step=round(1/fps/bv[6]);fr=np.arange(a,b,step)
        s.fps=fps;D={}
        for n in AB:
            j=SRC[n];C=np.eye(3);side=j[:-len(j.lstrip('LeftRigh'))] if 0 else ('Left' if j.startswith('Left') else 'Right' if j.startswith('Right') else '');k=j[len(side):]
            r0=Rw[j][0]
            if k in CH: C=align({'Arm':P('lowerarm01.'+n[-1])-P('upperarm01.'+n[-1]),'ForeArm':P('wrist.'+n[-1])-P('lowerarm01.'+n[-1]),'UpLeg':P('lowerleg01.'+n[-1])-P('upperleg01.'+n[-1]),'Leg':P('foot.'+n[-1])-P('lowerleg01.'+n[-1])}[k],Pw[side+CH[k]][0]-Pw[j][0])
            if k=='Hand': C=align(P('finger3-1.'+n[-1])-P('wrist.'+n[-1]),Pw[j][0]-Pw[side+'ForeArm'][0])
            if k in('Foot','ToeBase'): C=align(flat(P('toe1-1.'+n[-1])-P('foot.'+n[-1])),flat(Pw[side+'ToeBase'][0]-Pw[side+'Foot'][0]))
            D[n]=Rw[j][fr]@r0.T@C
        hip=Pw['Hips'][fr].copy()
        leg=(P('upperleg01.L')[1]-P('foot.L')[1])*.1/ (np.linalg.norm(Pw['LeftLeg'][0]-Pw['LeftUpLeg'][0])+np.linalg.norm(Pw['LeftFoot'][0]-Pw['LeftLeg'][0]))
        hip*=leg;s.D=D;s.hip=hip
        if yaw is None: # gövdenin ortalama yönü +z olsun
            f_=np.array([m@[0,0,1] for m in D['root']]).mean(0);yaw=-np.arctan2(f_[0],f_[2])
        s.rot(yaw)
    def rot(s,y):
        s.yaw=getattr(s,'yaw',0)+y;r=Ro.from_euler('y',y).as_matrix();s.D={k:r@v for k,v in s.D.items()};s.hip=s.hip@r.T
    def local(s):
        Q={}
        for n in AB:
            i=BI[n];p=M.PAR[i];m=s.D[n]
            if n.startswith('lowerarm02'): # bileğin burulmasının yarısı
                a=Ro.from_matrix(s.D['lowerarm01.'+n[-1]]);h=Ro.from_matrix(s.D['wrist.'+n[-1]]);rel=(a.inv()*h).as_quat();ax_=unit(P('wrist.'+n[-1])-P('lowerarm01.'+n[-1]))
                pr=rel[:,:3]@ax_;tw=np.hstack([pr[:,None]*ax_,rel[:,3:]]);tw/=np.linalg.norm(tw,axis=1,keepdims=True);tw[tw[:,3]<0]*=-1
                s.D[n]=m=(a*Ro.from_rotvec(Ro.from_quat(tw).as_rotvec()*.5)).as_matrix()
        for n in AB:
            i=BI[n];p=M.PAR[i];m=s.D[n]
            q=Ro.from_matrix(m if p<0 else np.transpose(s.D[M.BONES[p]],(0,2,1))@m).as_quat()
            for k in range(1,len(q)):
                if q[k]@q[k-1]<0:q[k]*=-1
            Q[n]=q
        return Q
    def out(s,loop=0,smooth=0,inplace=True,ground=True):
        Q=s.local();h=s.hip.copy();n=len(h);v=0
        if smooth:
            for k in Q: Q[k]=gaussian_filter1d(Q[k],smooth,axis=0,mode='nearest')
            h=gaussian_filter1d(h,smooth,axis=0,mode='nearest')
        if inplace:
            v=(h[-1-loop]-h[0])/((n-1-loop)/s.fps);tt=np.arange(n)/s.fps;h=h-np.outer(tt,v*[1,0,1])
        h[:,[0,2]]-=h[:n-loop if loop else n,[0,2]].mean(0)
        if loop: # son kareler başlangıcın öncesine karışır
            for k in range(loop):
                w=(k+1)/(loop+1);w=w*w*(3-2*w);a=n-loop+k   # a: döngü sonundan sonraki kareler başa karışır
                b=k
                for q in Q.values():
                    x=q[a]*(1 if q[a]@q[b]>=0 else -1);q[b]=x*(1-w)+q[b]*w
                h[b]=h[a]*(1-w)+h[b]*w
            for k in Q:
                Q[k]=np.vstack([Q[k][:n-loop],Q[k][:1]*(1 if Q[k][0]@Q[k][n-loop-1]>=0 else -1)])
            h=np.vstack([h[:n-loop],h[:1]])
        for k in Q: Q[k]/=np.linalg.norm(Q[k],axis=1,keepdims=True)
        # taban: en alçak ayak ucu yere değsin
        W_={};Pp={};lo=[]
        for nme in AB:
            i=BI[nme];p=M.PAR[i];q=Ro.from_quat(Q[nme])
            if p<0: W_[nme]=q;Pp[nme]=h.copy()
            else: pn_=M.BONES[p];W_[nme]=W_[pn_]*q;Pp[nme]=Pp[pn_]+W_[pn_].apply(HP[i]-HP[p])
        bv_=boots.V[::17];bw=np.argmax(boots.W[::17],1);bc=conv(bv_)
        for nme in('foot.L','foot.R','toe1-1.L','toe1-1.R'):
            sel=bc[bw==BI[nme]]
            if len(sel)==0: continue
            for pnt in sel[np.argsort(sel[:,1])[:14]]: lo.append((Pp[nme]+W_[nme].apply(pnt-HP[BI[nme]]))[:,1])
        lo=np.min(lo,0)
        if ground=='each': h[:,1]-=gaussian_filter1d(lo,2,mode='wrap' if loop else 'nearest')
        else: h[:,1]-=np.percentile(lo,8)
        s.speed=float(np.hypot(v[0],v[2])) if inplace else 0
        return Q,h
def cycle(f,a,b):
    """yürüyüş/koşu döngüsü: en benzer iki kare"""
    c=Clip(f,a,b,yaw=0);Q=c.local();X=np.hstack([Q[k]*(3 if 'leg' in k else 1) for k in AB if k!='root']);n=len(X);best=(9e9,)
    for i in range(0,n):
        for j in range(i+18,min(n,i+45)):
            d=np.linalg.norm(X[i]-X[j])+ (np.linalg.norm(X[i+1]-X[j+1]) if j+1<n else 1)
            if d<best[0]: best=(d,i,j)
    print(f,'döngü',best,n);return a+best[1]*4,a+best[2]*4
def write(name,Q,h,fps,speed=0):
    n=len(h);t=G.acc((np.arange(n)/fps).astype(np.float32),'SCALAR',5126,None,True);sm=[];ch=[]
    sm.append(dict(input=t,output=G.acc(h.astype(np.float32),'VEC3',5126),interpolation='LINEAR'));ch.append(dict(sampler=0,target=dict(node=0,path='translation')))
    for k,q in Q.items():
        sm.append(dict(input=t,output=G.acc(np.round(q*32767).astype(np.int16),'VEC4',5122,norm=True),interpolation='LINEAR'));ch.append(dict(sampler=len(sm)-1,target=dict(node=BI[k],path='rotation')))
    G.j['animations'].append(dict(name=name,samplers=sm,channels=ch));META[name]=dict(hiz=round(speed,3),sure=round((n-1)/fps,3));print(name,META[name],'kalça y',h[:,1].min().round(3),h[:,1].max().round(3))
META={}
def walk(name,f,a,b,pad=5):
    s,e=cycle(f,a,b);c=Clip(f,s,e+1+4*0,yaw=0);v=c.hip[-1]-c.hip[0];c.rot(-np.arctan2(v[0],v[2]))
    # döngü kapanışı: son kare ile ilk kare farkını yay
    Q=c.local();n=len(c.hip);tt=np.linspace(0,1,n);sp=(c.hip[-1]-c.hip[0])/((n-1)/30)
    h=c.hip-np.outer(tt,c.hip[-1]-c.hip[0]);h[:,[0,2]]-=h[:,[0,2]].mean(0)
    for k,q in Q.items():
        last=q[-1]*(1 if q[-1]@q[0]>=0 else -1);r=Ro.from_quat(q);d=(r[-1].inv()*r[0]).as_rotvec()
        q2=(r*Ro.from_rotvec(np.outer(tt,d))).as_quat()
        for m in range(1,n):
            if q2[m]@q2[m-1]<0:q2[m]*=-1
        Q[k]=q2
    c2=Clip.__new__(Clip);c2.fps=30;c2.hip=h;c2.local=lambda:Q
    Q,h=c2.out(0,0,inplace=False,ground='wrap')
    # sol ayağın en önde olduğu an (yürüyüş/koşu eşlemesi için)
    z=[]
    for k in range(n):
        r=Ro.identity();q=np.zeros(3);pr=None
        for b in('root','upperleg01.L','lowerleg01.L','foot.L'):
            if pr: q=q+r.apply(HP[BI[b]]-HP[BI[pr]])
            r=r*Ro.from_quat(Q[b][k]);pr=b
        z.append(q[2])
    FAZ=float(np.argmax(z)/(n-1));write(name,Q,h,30,float(np.hypot(sp[0],sp[2])));META[name]['faz']=round(FAZ,3);print(name,'faz',FAZ)
walk('yuru','007/07_01.bvh',8,316);walk('kos','009/09_01.bvh',4,148)
F80='080/80_12.bvh';ref=Clip(F80,900,1040);y=ref.yaw
def seg(name,f,a,b,loop,smooth=1,yaw=None):
    c=Clip(f,a,b,yaw);Q,h=c.out(loop,smooth,inplace=False);write(name,Q,h,30)
seg('dur','040/40_10.bvh',8,620,24)
seg('at',F80,150,520,0,.6,y);seg('bekle',F80,620,940,30,9,y);seg('sar',F80,600,900,20,1,y)
# ---- eller
relax={};grip={};tut={}
for s in'LR':
    kn=[P(f'finger{f}-1.{s}') for f in'2345'];w=P('wrist.'+s);fd=unit(np.mean(kn,0)-w);acr=unit(kn[0]-kn[3]) # serçeden işarete
    pal=unit(np.cross(fd,acr))*(1 if s=='R' else -1)
    # avuç yönü: başparmak tarafı kontrolü
    if (P('finger1-3.'+s)-np.mean(kn,0))@pal<0: pal=-pal
    print('avuç',s,pal.round(2),'parmak',fd.round(2),'enine',acr.round(2))
    for f in'2345':
        for k in'123':
            b=f'finger{f}-{k}.{s}';nx=f'finger{f}-{int(k)+1}.{s}';d_=unit((P(nx) if k!='3' else P(b)+P(b)-P(f'finger{f}-2.{s}'))-P(b))
            ax_=unit(np.cross(d_,pal));rel=(.22,.32,.2)[int(k)-1]*(1+.12*int(f));gr=(1.15,1.45,.85)[int(k)-1]
            relax[b]=Ro.from_rotvec(ax_*rel).as_quat();grip[b]=Ro.from_rotvec(ax_*gr).as_quat()
    d_=unit(P('finger1-3.'+s)-P('finger1-1.'+s));ax_=unit(np.cross(d_,unit(pal*.8+fd*.3)))
    for k,g_,r_ in(('1',.35,.08),('2',.5,.12),('3',.6,.15)): grip[f'finger1-{k}.{s}']=Ro.from_rotvec(ax_*g_).as_quat();relax[f'finger1-{k}.{s}']=Ro.from_rotvec(ax_*r_).as_quat()
    c_=np.mean(kn,0)+pal*.30-fd*.08
    tut[s]=dict(yer=((c_-w)*.1).round(4).tolist(),eksen=acr.round(4).tolist(),avuc=pal.round(4).tolist(),parmak=fd.round(4).tolist())
def dbg(f,a,b):
    c=Clip(f,a,b,y);Rw=c.D
    # el konumları
    for k in range(0,len(c.hip),3):
        o=[]
        for s in'RL':
            p=c.hip[k]*0;
            for x,z in((f'spine05','root'),('spine03','spine05'),('spine01','spine03'),(f'clavicle.{s}','spine01'),(f'upperarm01.{s}',f'clavicle.{s}'),(f'lowerarm01.{s}',f'upperarm01.{s}'),(f'wrist.{s}',f'lowerarm01.{s}')): p=p+Rw[z][k]@(HP[BI[x]]-HP[BI[z]])
            e=Rw['wrist.'+s][k]@np.array(tut[s]['eksen']);o+=[p.round(2),e.round(2)]
        print(round(k/30,2),*o)
if '-d' in sys.argv: dbg(F80,150,520);dbg(F80,820,1040);dbg(F80,600,900)
fx_=lambda d:{nn(k):np.round(v,4).tolist() for k,v in d.items()}
G.j['asset']['extras']=dict(klip=META,gevsek=fx_(relax),kavra=fx_(grip),el=tut,kaynak='MakeHuman (CC0) + mocap.cs.cmu.edu (NSF EIA-0196217)')
G.j['scenes'][0]['extras']=G.j['asset']['extras']
