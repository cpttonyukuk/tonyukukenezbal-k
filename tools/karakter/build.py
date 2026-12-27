import mesh as M,bvh,numpy as np,json,struct,io,sys,os
from PIL import Image,ImageDraw,ImageFilter
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as Ro,Slerp
from scipy.ndimage import gaussian_filter1d,gaussian_filter,distance_transform_edt
rng=np.random.default_rng(3)
R=M.RAW;BI=M.BI
def P(n):return M.HEAD[BI[n]]
# ================= PARÇALAR
sweater=M.clothes('kazak','shirts01/clothes/toigo_fisherman_sweater','sweater_fisherman.obj','kazak')
pants=M.clothes('pantolon','pants01/clothes/cortu_cargo_pants','cargo_pants.obj','pantolon')
boots=M.clothes('cizme','shoes01/clothes/scailman_semitransparent_water_boots','botas_102.obj','cizme')
cap=M.clothes('kasket','hats01/clothes/jujube_newsboy_cap','newsboy_cap.obj','kasket')
beard=M.clothes('sakal','bodyparts05/clothes/grinsegold_beard_sigmund_wip','beard_sigmund.obj','sakal')
hair=M.clothes('sac','makehuman_system_assets/hair/short02','short02.obj','sac')
eyes=M.clothes('goz','makehuman_system_assets/eyes/low-poly','low-poly.obj','goz')
brow=M.clothes('kas','makehuman_system_assets/eyebrows/eyebrow012','eyebrow012.obj','kas')
lash=M.clothes('kirpik','makehuman_system_assets/eyelashes/eyelashes01','eyelashes01.obj','kirpik')
hd=np.zeros(len(M.BONES));hd[BI['head']]=1
for p in(cap,hair,eyes,brow,lash): p.W=np.tile(hd,(len(p.V),1))
# pantolon: yumuşat, çizme içine sok
pants=M.subdiv(M.subdiv(pants))
# kazak eteği pantolonun dışında kalsın
_pt=cKDTree(pants.V);_pn=M.normals(pants.V,pants.F)
for _ in range(3):
    d,i=_pt.query(sweater.V);h=((sweater.V-pants.V[i])*_pn[i]).sum(1);t=np.clip((2.1-sweater.V[:,1])/.4,0,1)
    sweater.V=sweater.V+_pn[i]*(np.maximum(.11-h,0)*t)[:,None]
btop=boots.V[:,1].max()
bi=[i for i,g in enumerate(M.BG) if g=='body']
skin=M.Part('deri',M.B,M.BT,[M.BF[i] for i in bi],[M.BFT[i] for i in bi],M.W,'deri')
skin.N=M.normals(skin.V,skin.F)
# pantolon paçasını çizmenin içine çek
pn=M.normals(pants.V,pants.F)
t=np.clip((btop+.55-pants.V[:,1])/.5,0,1)[:,None]
sk=cKDTree(M.B[:13380]);d,i=sk.query(pants.V)
inner=M.B[i]+skin.N[i]*.02
pants.V=pants.V*(1-t)+(inner)*t
pants=M.keep(pants,lambda k,f:pants.V[f][:,1].max()>btop-.12)
# deri: yalnız baş-boyun ve eller
dom=np.argmax(M.W,1);nm=np.array(M.BONES)
hand=np.array([n.startswith(('wrist','finger')) for n in nm])[dom]
fore=np.array([n.startswith('lowerarm02') for n in nm])[dom]
wr={s:P('wrist.'+s) for s in'LR'}
near=np.minimum(np.linalg.norm(M.B-wr['L'],axis=1),np.linalg.norm(M.B-wr['R'],axis=1))<.75
headm=np.array([n in('neck01','head') for n in nm])[dom]|((M.B[:,1]>5.9)&(np.abs(M.B[:,0])<1.15))
kp=hand|(fore&near)|headm
skin=M.keep(skin,lambda k,f:kp[f].any());skin.N=M.normals(M.B,[M.BF[i] for i in bi])
# saç: kasketin altında kalan kısım
capk=cKDTree(cap.V)
rim=np.percentile(cap.V[cap.V[:,2]<0][:,1],25) if (cap.V[:,2]<0).any() else 7.5
hair=M.keep(hair,lambda k,f:hair.V[f][:,1].mean()<rim+.12)
print('kasket',cap.V.min(0).round(2),cap.V.max(0).round(2),'rim',rim,'sakal',beard.V.min(0).round(2),beard.V.max(0).round(2))
# ================= YELEK
cen=lambda p,k:p.T[p.FT[k]].mean(0)
vest=M.keep(sweater,lambda k,f:cen(sweater,k)[1]<.575)
used=sorted({x for f in vest.F for x in f});re_={a:b for b,a in enumerate(used)}
vest=M.Part('yelek',sweater.V[used],vest.T,[[re_[x] for x in f] for f in vest.F],vest.FT,sweater.W[used],'yelek')
nb=[set() for _ in vest.V]
for f in vest.F:
    for a,b in zip(f,f[1:]+f[:1]): nb[a].add(b);nb[b].add(a)
n0=M.normals(vest.V,vest.F);V=vest.V+n0*.15
for _ in range(6): V=V*.5+.5*np.array([V[list(s)].mean(0) if s else V[i] for i,s in enumerate(nb)])
sn=M.normals(sweater.V,sweater.F)
# kazağın dışında kalsın
stree=cKDTree(sweater.V)
for _ in range(3):
    d,i=stree.query(V);h=((V-sweater.V[i])*sn[i]).sum(1);V+=sn[i]*np.maximum(.10-h,0)[:,None]
vest.V=V;vest=M.subdiv(vest);vest.N=M.normals(vest.V,vest.F)
S=1024
def raster(p,size,attr):
    """UV uzayında köşe özniteliği haritası"""
    out=np.full((size,size,attr.shape[1]),np.nan,np.float32)
    for f,t in zip(p.F,p.FT):
        for a,b,c in((0,1,2),(0,2,3))[:len(f)-2]:
            q=p.T[[t[a],t[b],t[c]]]*size;q[:,1]=size-q[:,1];x0,y0=np.floor(q.min(0)).astype(int);x1,y1=np.ceil(q.max(0)).astype(int)
            x0,y0=max(x0,0),max(y0,0);x1,y1=min(x1,size-1),min(y1,size-1)
            if x1<x0 or y1<y0: continue
            X,Y=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5)
            D=(q[1,1]-q[2,1])*(q[0,0]-q[2,0])+(q[2,0]-q[1,0])*(q[0,1]-q[2,1])
            if abs(D)<1e-9: continue
            u=((q[1,1]-q[2,1])*(X-q[2,0])+(q[2,0]-q[1,0])*(Y-q[2,1]))/D;v=((q[2,1]-q[0,1])*(X-q[2,0])+(q[0,0]-q[2,0])*(Y-q[2,1]))/D;w=1-u-v
            m=(u>-.02)&(v>-.02)&(w>-.02)
            A=attr[[f[a],f[b],f[c]]];val=u[...,None]*A[0]+v[...,None]*A[1]+w[...,None]*A[2]
            s=out[y0:y1+1,x0:x1+1];s[m]=val[m]
    return out
pos=raster(vest,S,np.hstack([vest.V,vest.N]));ok=~np.isnan(pos[...,0])
idx=distance_transform_edt(~ok,return_distances=False,return_indices=True);pos=pos[idx[0],idx[1]]
X,Yp,Z,NZ=pos[...,0],pos[...,1],pos[...,2],pos[...,5]
yy,xx=np.mgrid[0:S,0:S]
weave=(np.sin(xx*np.pi/1.5)*np.sin(yy*np.pi/1.5))*.5
grime=gaussian_filter(rng.standard_normal((S,S)),24);grime/=grime.std();fine=gaussian_filter(rng.standard_normal((S,S)),1.2);fine/=fine.std()
base=np.array([126,116,88.])
hgt=weave*.25+fine*.12
lum=1+grime*.035+fine*.035+weave*.05
lum*=np.clip(1-.18*np.clip((2.3-Yp)/1.2,0,1),.7,1)  # etek kirli
col=base[None,None]*lum[...,None]
front=(Z>.25)
half=.09+np.clip(Yp-4.55,0,3)*.42
al=np.ones((S,S));al[front&(np.abs(X)<half)]=0
def seam(dist,w=.035):
    global col,hgt
    m=np.exp(-(dist/w)**2);col=col*(1-.42*m[...,None]);hgt-=m*1.6
    st=np.exp(-((np.abs(dist)-.075)/.016)**2)*(((xx+yy)//5)%2);col=col+st[...,None]*26;
edge=np.abs(X)-half
seam(np.where(front,edge-.14,9))
ed=distance_transform_edt(ok)/S*13.  # ada kenarı ~dm
seam(np.where(ok,ed-.16,9))
yoke=np.where(front,Yp-5.35,Yp-5.0);seam(yoke)
seam(np.where(front,9,np.abs(X)-.0),.02)
# fermuar şeridi
zp=front&(edge>0)&(edge<.06);col[zp]=np.array([58,54,44.])*(1+.35*((yy[zp]//3)%2))[:,None]
hem=np.clip(1-ed/.05,0,1);col=col*(1-.35*hem[...,None])
# cepler için kumaş alanı: sol üst boş bölge
pk=Image.new('L',(200,200),0)
u0,v0,ps=8,8,180
patch=base[None,None]*(1+fine[:ps,:ps]*.04+weave[:ps,:ps]*.05+.03)[...,None]
q=np.minimum.reduce([np.arange(ps)[None].repeat(ps,0),np.arange(ps)[::-1][None].repeat(ps,0),np.arange(ps)[:,None].repeat(ps,1),np.arange(ps)[::-1][:,None].repeat(ps,1)])
patch=patch*(1-.38*np.exp(-(q/4.)**2)-.25*np.exp(-((q-11)/1.6)**2))[...,None]
g=np.arange(ps)[:,None].repeat(ps,1);patch=patch*(1-.45*np.exp(-((g-62)/2.2)**2)-.18*np.exp(-np.clip(g-62,0,99)/9)*(g>=62))[...,None]
bx=np.hypot(xx[:ps,:ps]-90,yy[:ps,:ps]-46)<8;patch[bx]=[52,50,42]
col[v0:v0+ps,u0:u0+ps]=patch;al[v0:v0+ps,u0:u0+ps]=1
hp=np.zeros((ps,ps));hp-=1.6*np.exp(-(q/4.)**2)+np.exp(-((q-11)/1.6)**2);hp+=2*(g<62)+1.2*bx;hgt[v0:v0+ps,u0:u0+ps]=hp+fine[:ps,:ps]*.12+weave[:ps,:ps]*.25
idm=np.where(ok|(al>0)&(yy<200)&(xx<200),0,1)
def nmap(h,k):
    h=gaussian_filter(h,.6);gy,gx=np.gradient(h);n=np.dstack([-gx*k,gy*k,np.ones_like(h)]);n/=np.linalg.norm(n,axis=2,keepdims=True);return Image.fromarray(((n*.5+.5)*255).astype(np.uint8))
TEX={'yelek':Image.fromarray(np.dstack([np.clip(col,0,255),al*255]).astype(np.uint8),'RGBA')}
NRM={'yelek':nmap(hgt,.9)}
# cepler: ön yüzeye izdüşüm
fr=vest.V[:,2]>.3;ft=cKDTree(vest.V[fr][:,:2]);fV=vest.V[fr];fN=vest.N[fr];fW=vest.W[fr]
PV=[];PF=[];PT=[];PW=[];PFT=[]
def pocket(cx,cy,w,h,puff=.17,n=8):
    b=len(PV);tb=len(PT)
    for j in range(n+1):
        for i in range(n+1):
            a,c=i/n,j/n;x=cx+(a-.5)*w;y=cy+(.5-c)*h
            d,k=ft.query([x,y],k=6);ww=1/(d+.02)**2;ww/=ww.sum();o=ww@fV[k];nn=ww@fN[k];nn/=np.linalg.norm(nn)
            e=min(a,1-a,c,1-c);pr=.0 if e<=0 else .55+.45*min(1,e/.3)
            z=ww@(fV[k][:,2]-(fN[k][:,0]*(x-fV[k][:,0])+fN[k][:,1]*(y-fV[k][:,1]))/np.maximum(fN[k][:,2],.35)*-1*-1)
            PV.append(np.array([x,y,z])+nn*(puff*pr-.03));PW.append(ww@fW[k]);PT.append([(u0+a*ps)/S,1-(v0+c*ps)/S])
    for j in range(n):
        for i in range(n):
            q=[j*(n+1)+i,(j+1)*(n+1)+i,(j+1)*(n+1)+i+1,j*(n+1)+i+1];PF.append([b+k for k in q]);PFT.append([tb+k for k in q])
for s in(-1,1):
    pocket(s*.98,4.55,.95,.95);pocket(s*.98,2.75,1.15,1.2,.22)
o=len(vest.V);ot=len(vest.T)
vest=M.Part('yelek',np.vstack([vest.V,PV]),np.vstack([vest.T,PT]),vest.F+[[x+o for x in f] for f in PF],vest.FT+[[x+ot for x in f] for f in PFT],np.vstack([vest.W,PW]),'yelek')
# ================= DOKULAR
def im(rel,size=1024):
    a=Image.open(R+rel);a=a.convert('RGBA');return a.resize((size,size),Image.LANCZOS)
def arr(i):return np.asarray(i).astype(np.float32)
sd='makehuman_system_assets/skins/'
a=arr(im(sd+'middleage_caucasian_male/middleage_lightskinned_male_diffuse.png',2048))[...,:3];b=arr(im(sd+'old_caucasian_male/old_lightskinned_male_diffuse.png',2048))[...,:3]
s=(a*.45+b*.55);s=s*np.array([.90,.83,.77])  # güneş yanığı, zeytin ten
g=s.mean(2,keepdims=True);s=g+(s-g)*.88
TEX['deri']=Image.fromarray(np.clip(s,0,255).astype(np.uint8))
def tint(i,c,gain=1.,gamma=1.,ref=None):
    x=arr(i);L=x[...,:3].mean(2);m=x[...,3]>128;L=L/(ref or L[m].mean());L=np.clip(L,0,3)**gamma*gain
    return Image.fromarray(np.dstack([np.clip(L[...,None]*np.array(c),0,255),x[...,3]]).astype(np.uint8),'RGBA')
sw='shirts01/clothes/toigo_fisherman_sweater/';x=im(sw+'shirt-knit.png')
xa=arr(x);mm=xa[...,:3].sum(2)>40;xx2=xa.copy();xx2[...,3]=np.where(mm,255,0);TEX['kazak']=tint(Image.fromarray(xx2.astype(np.uint8),'RGBA'),(40,49,66),1,1.15).convert('RGB')
NRM['kazak']=im(sw+'shirt-knit-NORM.png').convert('RGB')
pd='pants01/clothes/cortu_cargo_pants/';TEX['pantolon']=tint(im(pd+'cargo_pants_diff.png'),(74,71,62),1,.8).convert('RGB');NRM['pantolon']=im(pd+'cargo_pants_norm.png').convert('RGB')
bt=arr(im('shoes01/clothes/scailman_semitransparent_water_boots/Botas_102.png'));pur=(bt[...,2]>bt[...,0]+12)
L=bt[...,:3].mean(2);nb2=np.where(pur[...,None],(L/L[pur].mean())[...,None]*np.array([44,56,40.]),bt[...,:3]*.9+4);nz=grime*.04;nb2*=(1+nz)[...,None];TEX['cizme']=Image.fromarray(np.clip(nb2,0,255).astype(np.uint8))
cp='hats01/clothes/jujube_newsboy_cap/';TEX['kasket']=tint(im(cp+'newsboy_cap.png',512),(66,62,57),1,.8).convert('RGB');TEX['kasket']=TEX['kasket'].filter(ImageFilter.GaussianBlur(.9))
bd='bodyparts05/clothes/grinsegold_beard_sigmund_wip/';TEX['sakal']=tint(im(bd+'Material_Diffuse_Color1_d.png'),(104,97,90),1,.45)
TEX['sac']=tint(im('makehuman_system_assets/hair/short02/short02_diffuse.png'),(74,69,64),1,1.2)
TEX['goz']=im('makehuman_system_assets/eyes/materials/brown_eye.png',512).convert('RGB')
TEX['kas']=tint(im('makehuman_system_assets/eyebrows/eyebrow012/eyebrow012.png',256),(48,42,38),1,1,None);TEX['kirpik']=im('makehuman_system_assets/eyelashes/eyelashes01/eyelashes01.png',256)
MAT={'deri':dict(r=.58),'goz':dict(r=.12),'sac':dict(r=.8,mask=.35,ds=1),'sakal':dict(r=.85,mask=.35,ds=1),'kas':dict(r=.9,blend=1),'kirpik':dict(r=.9,blend=1,ds=1),
 'kazak':dict(r=.95,ds=1),'yelek':dict(r=.92,mask=.5,ds=1),'pantolon':dict(r=.93,ds=1),'cizme':dict(r=.42,ds=1),'kasket':dict(r=.95,ds=1)}
PARTS=[skin,eyes,hair,beard,brow,lash,sweater,vest,pants,boots,cap]
FLOOR=boots.V[:,1].min()
# ================= GLB
class GLB:
    def __init__(s): s.b=bytearray();s.j=dict(asset=dict(version='2.0',generator='enez'),buffers=[],bufferViews=[],accessors=[],images=[],textures=[],samplers=[dict(magFilter=9729,minFilter=9987,wrapS=10497,wrapT=10497)],materials=[],meshes=[],nodes=[],skins=[],animations=[],scenes=[],scene=0,extensionsUsed=['EXT_texture_webp'],extensionsRequired=['EXT_texture_webp'])
    def view(s,by,tg=None):
        while len(s.b)%4: s.b.append(0)
        v=dict(buffer=0,byteOffset=len(s.b),byteLength=len(by));s.b+=by
        if tg: v['target']=tg
        s.j['bufferViews'].append(v);return len(s.j['bufferViews'])-1
    def acc(s,a,ty,ct,tg=None,mm=False,norm=False):
        d=dict(bufferView=s.view(a.tobytes(),tg),componentType=ct,count=len(a),type=ty)
        if mm: a2=a.reshape(len(a),-1);d['min']=a2.min(0).tolist();d['max']=a2.max(0).tolist()
        if norm: d['normalized']=True
        s.j['accessors'].append(d);return len(s.j['accessors'])-1
    def img(s,i,q):
        o=io.BytesIO();i.save(o,'WEBP',quality=q,method=6);s.j['images'].append(dict(bufferView=s.view(o.getvalue()),mimeType='image/webp'));n=len(s.j['images'])-1
        s.j['textures'].append(dict(sampler=0,extensions=dict(EXT_texture_webp=dict(source=n))));return len(s.j['textures'])-1
    def save(s,p):
        while len(s.b)%4: s.b.append(0)
        s.j['buffers']=[dict(byteLength=len(s.b))]
        for k in [k for k,v in s.j.items() if v==[]]: del s.j[k]
        js=json.dumps(s.j,separators=(',',':')).encode();js+=b' '*(-len(js)%4)
        open(p,'wb').write(struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(s.b))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(s.b),0x004E4942)+bytes(s.b))
def conv(V):return (V-np.array([0,FLOOR,0]))*.1
G=GLB();prims=[];tris=0
for p in PARTS:
    N=p.N if p.N is not None else M.normals(p.V,p.F)
    key={};pv=[];pt=[];I=[]
    for f,t in zip(p.F,p.FT):
        ix=[]
        for k in zip(f,t):
            if k not in key: key[k]=len(key);pv.append(k[0]);pt.append(k[1])
            ix.append(key[k])
        for a in range(1,len(ix)-1): I+=[ix[0],ix[a],ix[a+1]]
    tris+=len(I)//3
    w=p.W[pv];o=np.argsort(-w,1)[:,:4];ww=np.take_along_axis(w,o,1);ww/=ww.sum(1,keepdims=True);wi=np.round(ww*255).astype(int);wi[:,0]+=255-wi.sum(1)
    uv=p.T[pt].copy();uv[:,1]=1-uv[:,1]
    m=MAT[p.mat];md=dict(name=p.mat,pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=m['r'],baseColorTexture=dict(index=G.img(TEX[p.mat],{'deri':88}.get(p.mat,82)))))
    if p.mat in NRM: md['normalTexture']=dict(index=G.img(NRM[p.mat],80),scale=dict(kasket=.35,kazak=.8).get(p.mat,1))
    if 'mask' in m: md.update(alphaMode='MASK',alphaCutoff=m['mask'])
    if 'blend' in m: md['alphaMode']='BLEND'
    if 'ds' in m: md['doubleSided']=True
    G.j['materials'].append(md)
    at=dict(POSITION=G.acc(conv(p.V[pv]).astype(np.float32),'VEC3',5126,34962,True),NORMAL=G.acc(np.pad(np.round(N[pv]*127).astype(np.int8),((0,0),(0,1))),'VEC3',5120,34962,norm=True),
        TEXCOORD_0=G.acc(uv.astype(np.float32),'VEC2',5126,34962),JOINTS_0=G.acc(np.where(wi>0,o,0).astype(np.uint8),'VEC4',5121,34962),WEIGHTS_0=G.acc(wi.astype(np.uint8),'VEC4',5121,34962,norm=True))
    G.j['bufferViews'][G.j['accessors'][at['NORMAL']]['bufferView']]['byteStride']=4
    prims.append(dict(name=p.name,primitives=[dict(attributes=at,indices=G.acc(np.array(I,np.uint16 if len(pv)<65536 else np.uint32),'SCALAR',5123 if len(pv)<65536 else 5125,34963),material=len(G.j['materials'])-1)]))
    print(p.name,len(pv),'köşe',len(I)//3,'üçgen')
print('toplam üçgen',tris)
# düğümler
HP=conv(M.HEAD);nb=len(M.BONES);nn=lambda n:n.replace('.','_').replace('-','_')
for i,b in enumerate(M.BONES):
    p=M.PAR[i];G.j['nodes'].append(dict(name=nn(b),translation=(HP[i]-(HP[p] if p>=0 else 0)).round(6).tolist(),**({'children':[k for k in range(nb) if M.PAR[k]==i]} if i in M.PAR else {})))
ibm=np.tile(np.eye(4,dtype=np.float32),(nb,1,1));ibm[:,3,:3]=-HP
G.j['skins']=[dict(joints=list(range(nb)),skeleton=0,inverseBindMatrices=G.acc(ibm.reshape(nb,16),'MAT4',5126))]
G.j['meshes']=prims
for i,m in enumerate(prims): G.j['nodes'].append(dict(name=m['name'],mesh=i,skin=0))
G.j['scenes']=[dict(nodes=[0]+list(range(nb,nb+len(prims))))]
# ================= ANİMASYON
exec(open('anim.py').read())
G.save(sys.argv[1]);print('GLB',os.path.getsize(sys.argv[1])/1e6,'MB')
