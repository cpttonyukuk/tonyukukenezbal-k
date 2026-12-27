"""Limandaki insanlar: tek doku atlası, tek çizim; animasyonlar balikci.glb'den gelir. Kullanım: npc.py çıktı_dizini"""
import sys,types,numpy as np,json,os
from PIL import Image,ImageDraw,ImageFont,ImageFilter
OUT=sys.argv[1];SRC=open('mesh.py').read();a=SRC.index("m='macrodetails/'");b=SRC.index("sk=json.load(open(D+'rigs/default.mhskel'))")
SYS='makehuman_system_assets/'
EARS={}
CFG={
 'asker':dict(sex='male',A=.12,mus=.55,fat=.25,suit='male_casualsuit01',skin='young_caucasian_male/young_lightskinned_male_diffuse',hair=('short04','short04'),shoes=('shoes01/clothes/toigo_ankle_boots_male','boots_ankle_male.obj','BootsAnkleM.png'),hat='hats01/clothes/toigo_maga_hat',T={'head/head-rectangular':.3},tan=.93),
 'amca':dict(sex='male',A=.85,mus=.2,fat=.6,suit='male_casualsuit05',skin='old_caucasian_male/old_lightskinned_male_diffuse',hair=('short02','short02'),shoes=(SYS+'clothes/shoes01','shoes01.obj','shoes01_diffuse.png'),hat='hats01/clothes/jujube_newsboy_cap',must=1,T={'nose/nose-hump-incr':.5,'nose/nose-volume-incr':.4,'stomach/stomach-tone-decr':.5},tan=.86),
 'abi':dict(sex='male',A=.45,mus=.4,fat=.45,suit='male_casualsuit03',skin='middleage_caucasian_male/middleage_lightskinned_male_diffuse',hair=('short02','short02'),shoes=(SYS+'clothes/shoes04','shoes04.obj','shoes04_diffuse.png'),T={'nose/nose-hump-incr':.3,'head/head-oval':.4},tan=.88),
 'kadin':dict(sex='female',A=.3,mus=.0,fat=.25,suit='female_casualsuit01',skin='middleage_caucasian_female/middleage_lightskinned_female_diffuse',hair=('ponytail01','ponytail01'),shoes=(SYS+'clothes/shoes04','shoes04.obj','shoes04_diffuse.png'),T={},tan=.92),
}
exec(open('build.py').read().split('# ================= GLB\n')[1].split('def conv(V)')[0].replace('class GLB','import struct,io\nclass GLB'))
def L(p,size=None):
    i=Image.open('/home/claude/char/raw/'+p).convert('RGBA');return i.resize(size,Image.LANCZOS) if size else i
def tint(x,c,k=1,ref=None):
    x=np.asarray(x).astype(np.float32);l=x[...,:3].mean(2);l=l/(ref or max(l[x[...,3]>99].mean(),1));return np.dstack([np.clip(l[...,None]**k*np.array(c),0,255),x[...,3]])
font=lambda s:ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',s)
def suit(name,v):
    r=SYS+f'clothes/{name}/{name}_';d=np.asarray(L(r+'diffuse.png',(1024,1024))).astype(np.float32).copy();ao=np.asarray(L(r+'ao.png',(1024,1024))).astype(np.float32)[...,:3].mean(2)/255
    n=np.asarray(L(r+'normal.png',(1024,1024))).astype(np.float32);sh=1+(n[...,1]-128)/128*.55;g=d[...,:3].mean(2)
    R,G_,B_=d[...,0],d[...,1],d[...,2];jean=(B_>R*1.18)&(B_>40);red=(R>G_*1.25)&(R>B_*1.05)
    def col(m,c,k=1,ref=None): l=(g/(ref or g[m].mean()))**k;d[m,:3]=np.clip(l[...,None]*np.array(c),0,255)[m]
    if v=='asker': yy,xx=np.mgrid[0:1024,0:1024];shirt=((xx<340)|(xx>690));col(np.ones_like(jean),(27,36,58),.8,60);belt=red&(xx<340)&(yy<330)&(yy>140);d[belt,:3]=g[belt][:,None]*.28
    if v=='amca': sh=1+(sh-1)*.8;m=~jean&~red&(g>12);col(m,(66,64,52),.9);col(jean,(58,56,54),.8);col(red,(150,146,138),.35)
    if v=='amca2': m=~jean&~red&(g>12);col(m,(84,58,38),.9);col(jean,(44,48,60),.8);col(red,(96,110,128),.35)
    if v=='abi': col(jean,(56,74,104),.9)
    if v=='abi2': col(~jean&(g>8),(86,112,104),.3);col(jean,(70,64,54),.9)
    if v=='kadin':
        yy,xx=np.mgrid[0:1024,0:1024];top=(yy<430)|((xx>740)&(yy>540)&(yy<880));d[top,:3]=np.array([150,58,52])*(1+.03*np.random.default_rng(1).standard_normal((1024,1024)))[top][:,None]
    use=sh*(.45+.55*np.clip(ao,.25,1)) if name!='male_casualsuit05' else sh
    if name=='male_casualsuit01': use=sh*(.55+.45*ao)
    d[...,:3]*=np.clip(use,.35,1.7)[...,None];d[...,3]=255;return Image.fromarray(np.clip(d,0,255).astype(np.uint8),'RGBA')
def hatimg(v):
    if v=='asker':
        i=Image.new('RGBA',(1024,1024),(24,32,54,255));dr=ImageDraw.Draw(i);base=np.asarray(L('hats01/clothes/toigo_maga_hat/maga-hatdiff.png',(1024,1024))).astype(np.float32)[...,0];x=np.asarray(i).astype(np.float32).copy();x[...,:3]*=(base/150)[...,None].clip(.6,1.25);i=Image.fromarray(np.clip(x,0,255).astype(np.uint8),'RGBA');dr=ImageDraw.Draw(i)
        for t,y in(('SAHİL',868),('GÜVENLİK',902)): dr.text((520,y),t,font=font(34),fill=(236,238,240,255),anchor='mt')
        return i
    return Image.fromarray(tint(L('hats01/clothes/jujube_newsboy_cap/newsboy_cap.png',(512,512)),{'amca':(70,66,60),'amca2':(40,44,54)}[v],.8).clip(0,255).astype(np.uint8),'RGBA').filter(ImageFilter.GaussianBlur(1))
AT=1024;BOX=dict(suit=(0,0,608,608),head=(610,0,414,414),hair=(610,416,250,250),shoes=(864,416,160,160),hat=(864,580,160,160),hand=(0,610,508,190),eye=(512,610,94,94),brow=(512,708,94,48),must=(610,670,128,128))
for name,c in CFG.items():
    A=c['A'];Y=1-A;sx=c['sex']
    M=types.ModuleType('m_'+name);code=SRC[:a]+f'''
m='macrodetails/'
def mix(f): return {Y}*target(f('young'))+{A}*target(f('old'))
B=B+mix(lambda a:f'{{m}}caucasian-{sx}-{{a}}')
for mu,mw in(('averagemuscle',{1-c['mus']}),('maxmuscle',{c['mus']})):
    for we,ww in(('averageweight',{1-c['fat']}),('maxweight',{c['fat']})):
        if mw*ww: B=B+mw*ww*mix(lambda a:f'{{m}}universal-{sx}-{{a}}-{{mu}}-{{we}}')
B=B+{.35 if sx=='male' else .5}*mix(lambda a:f'{{m}}proportions/{sx}-{{a}}-averagemuscle-averageweight-idealproportions')
for t,w in {c['T']!r}.items(): B=B+w*target(t)
'''+SRC[b:]
    exec(compile(code,'mesh_'+name,'exec'),M.__dict__)
    BI=M.BI;hd=np.zeros(len(M.BONES));hd[BI['head']]=1;P=lambda n:M.HEAD[BI[n]]
    st=M.clothes('suit',SYS+'clothes/'+c['suit'],c['suit']+'.obj','suit');sh=M.clothes('shoes',c['shoes'][0],c['shoes'][1],'shoes')
    hr=M.clothes('hair',SYS+'hair/'+c['hair'][0],c['hair'][0]+'.obj','hair');ey=M.clothes('eye',SYS+'eyes/low-poly','low-poly.obj','eye');br=M.clothes('brow',SYS+'eyebrows/eyebrow012','eyebrow012.obj','brow')
    if name=='asker': fl=sh.V[:,1].min();sh=M.keep(sh,lambda k,f:sh.V[f][:,1].mean()<fl+1.05)
    parts=[st,sh,hr,ey,br]
    if c.get('must'): parts.append(M.clothes('must','bodyparts05/clothes/rehmanpolanski_moustache_viking','moustacheviking.obj','must'))
    if c.get('hat'):
        h=M.clothes('hat',c['hat'],[f for f in os.listdir('/home/claude/char/raw/'+c['hat']) if f.endswith('.obj')][0],'hat');parts.append(h)
        rim=np.percentile(h.V[h.V[:,2]<0][:,1],25);hr2=M.keep(hr,lambda k,f:hr.V[f][:,1].mean()<rim+.12);parts[2]=hr2
    for p in parts[2:]: p.W=np.tile(hd,(len(p.V),1))
    # deri: baş-boyun ve eller
    nm=np.array(M.BONES);dom=nm[np.argmax(M.W,1)];hand=np.char.startswith(dom,'wrist')|np.char.startswith(dom,'finger');wr=[P('wrist.L'),P('wrist.R')];near=np.minimum(*[np.linalg.norm(M.B-w,axis=1) for w in wr])<(.75 if sx=='male' else 2.9)
    neck=P('neck01')[1];headm=np.isin(dom,['neck01','head'])|((M.B[:,1]>neck-.75)&(np.abs(M.B[:,0])<.9));arm=np.char.startswith(dom,'lowerarm')|np.char.startswith(dom,'upperarm02') if sx=='female' else np.char.startswith(dom,'lowerarm02')&near
    kp=hand|arm|headm;bi=[i for i,g in enumerate(M.BG) if g=='body'];full=M.Part('d',M.B,M.BT,[M.BF[i] for i in bi],[M.BFT[i] for i in bi],M.W,'d');N0=M.normals(M.B,full.F)
    sk=M.keep(full,lambda k,f:kp[f].any());cu=lambda k:sk.T[sk.FT[k]].mean(0)
    hp=M.keep(sk,lambda k,f:cu(k)[0]>.6 and cu(k)[1]>.2);ha=M.keep(sk,lambda k,f:not(cu(k)[0]>.6 and cu(k)[1]>.2));hp.mat='head';ha.mat='hand'
    for p in(hp,ha): p.N=N0
    parts+=[hp,ha]
    skin=np.asarray(L(SYS+'skins/'+c['skin']+'.png')).astype(np.float32).copy();skin[...,:3]*=np.array([1,.94,.88])*c['tan'];skin[...,3]=255;skin=Image.fromarray(np.clip(skin,0,255).astype(np.uint8),'RGBA')
    IM={'head':skin,'hand':skin,'hair':Image.fromarray(tint(L(SYS+f"hair/{c['hair'][0]}/{c['hair'][1]}_diffuse.png",(1024,1024)),{'asker':(26,23,21),'amca':(150,146,140),'abi':(36,30,26),'kadin':(62,40,27)}[name],1).clip(0,255).astype(np.uint8),'RGBA'),
        'eye':(lambda e:Image.fromarray(np.dstack([np.clip((e[...,:3]*.35+e[...,:3].mean(2,keepdims=True)*.65)*np.where(e[...,:3].mean(2,keepdims=True)>150,1,np.array([.95,.8,.66])),0,255),e[...,3]]).astype(np.uint8),'RGBA'))(np.asarray(L(SYS+'eyes/materials/brown_eye.png')).astype(np.float32)),'brow':Image.fromarray(tint(L(SYS+'eyebrows/eyebrow012/eyebrow012.png'),(110,106,100) if name=='amca' else (34,28,24)).clip(0,255).astype(np.uint8),'RGBA')}
    shoe=np.asarray(L(c['shoes'][0]+'/'+c['shoes'][2],(512,512))).astype(np.float32).copy();shoe[...,:3]*=.35 if name=='asker' else .9;shoe[...,3]=255;IM['shoes']=Image.fromarray(np.clip(shoe,0,255).astype(np.uint8),'RGBA')
    if c.get('must'): IM['must']=Image.fromarray(tint(L('bodyparts05/clothes/rehmanpolanski_moustache_viking/MoustacheViking.png'),(140,136,130),.6).clip(0,255).astype(np.uint8),'RGBA')
    vs=[name]+([name+'2'] if name in('amca','abi') else []);AB={v:Image.new('RGBA',(AT,AT),(90,80,70,255)) for v in vs}
    V=[];NN=[];UV=[];W=[];I=[];o=0
    for p in parts:
        q=np.array([p.T[t] for f in p.FT for t in f]);u0,u1=np.clip(q.min(0),0,1),np.clip(q.max(0),0,1);pad=.004;u0=np.clip(u0-pad,0,1);u1=np.clip(u1+pad,0,1);x,y,w,h_=BOX[p.mat]
        for v in vs:
            im=suit(c['suit'],v) if p.mat=='suit' else hatimg(v) if p.mat=='hat' else IM[p.mat];sz=im.size;cr=im.crop((int(u0[0]*sz[0]),int((1-u1[1])*sz[1]),max(1,int(u1[0]*sz[0])),max(1,int((1-u0[1])*sz[1])))).resize((w,h_),Image.LANCZOS);AB[v].paste(cr,(x,y))
        N=p.N if p.N is not None else M.normals(p.V,p.F);key={}
        for f,t in zip(p.F,p.FT):
            ix=[]
            for k in zip(f,t):
                if k not in key:
                    key[k]=o+len(key);V.append(p.V[k[0]]);NN.append(N[k[0]]);W.append(p.W[k[0]]);uu=(np.clip(p.T[k[1]],0,1)-u0)/(u1-u0);UV.append([(x+.5+uu[0]*(w-1))/AT,(y+.5+(1-uu[1])*(h_-1))/AT])
                ix.append(key[k])
            for j in range(1,len(ix)-1): I+=[ix[0],ix[j],ix[j+1]]
        o+=len(key)
    V=np.array(V);NN=np.array(NN);W=np.array(W);FL=sh.V[:,1].min();conv=lambda z:(z-np.array([0,FL,0]))*.1
    G=GLB();od=np.argsort(-W,1)[:,:4];ww=np.take_along_axis(W,od,1);ww/=ww.sum(1,keepdims=True);wi=np.round(ww*255).astype(int);wi[:,0]+=255-wi.sum(1)
    G.j['materials']=[dict(name=name,alphaMode='MASK',alphaCutoff=.45,doubleSided=True,pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=.85,baseColorTexture=dict(index=G.img(AB[name],84))))]
    at=dict(POSITION=G.acc(conv(V).astype(np.float32),'VEC3',5126,34962,True),NORMAL=G.acc(np.pad(np.round(NN*127).astype(np.int8),((0,0),(0,1))),'VEC3',5120,34962,norm=True),TEXCOORD_0=G.acc(np.array(UV,np.float32),'VEC2',5126,34962),JOINTS_0=G.acc(np.where(wi>0,od,0).astype(np.uint8),'VEC4',5121,34962),WEIGHTS_0=G.acc(wi.astype(np.uint8),'VEC4',5121,34962,norm=True))
    G.j['bufferViews'][G.j['accessors'][at['NORMAL']]['bufferView']]['byteStride']=4
    big=o>65535;prim=dict(attributes=at,indices=G.acc(np.array(I,np.uint32 if big else np.uint16),'SCALAR',5125 if big else 5123,34963),material=0)
    HP=conv(M.HEAD);nb=len(M.BONES);nn=lambda n:n.replace('.','_').replace('-','_')
    for i,b_ in enumerate(M.BONES):
        p=M.PAR[i];G.j['nodes'].append(dict(name=nn(b_),translation=(HP[i]-(HP[p] if p>=0 else 0)).round(6).tolist(),**({'children':[k for k in range(nb) if M.PAR[k]==i]} if i in M.PAR else {})))
    ibm=np.tile(np.eye(4,dtype=np.float32),(nb,1,1));ibm[:,3,:3]=-HP;G.j['skins']=[dict(joints=list(range(nb)),skeleton=0,inverseBindMatrices=G.acc(ibm.reshape(nb,16),'MAT4',5126))]
    G.j['meshes']=[dict(name=name,primitives=[prim])];G.j['nodes'].append(dict(name='govde',mesh=0,skin=0));G.j['scenes']=[dict(nodes=[0,nb])];G.save(f'{OUT}/{name}.glb')
    for v in vs[1:]: AB[v].save(f'{OUT}/{v}.webp',quality=84,method=6)
    AB[name].save(f'/tmp/at_{name}.png');print(name,'boy',round(float(V[:,1].max()-FL)*.1,2),'köşe',o,'üçgen',len(I)//3,'MB',os.path.getsize(f'{OUT}/{name}.glb')/1e6)
