# 生成《云上》素材包 vendor/assets.js：从 fps/vendor/assets.js 挑出 Poly Haven（CC0）贴图，岩石、雪用斑块拼成无缝平铺，其余原样缩放。
# 用法：python mkassets.py          生成并覆盖 ../vendor/assets.js
#       python mkassets.py --check  只生成到内存，和现有文件逐字节比较，不写盘
# 需要 Python 3 + numpy + Pillow。不会带入任何人物模型。
import sys, os
HERE=os.path.dirname(os.path.abspath(__file__)); SRC=os.path.join(HERE,'..','..','fps','vendor','assets.js'); OUT=os.path.join(HERE,'..','vendor','assets.js')
import numpy as np, random, base64, json, io
from PIL import Image, ImageFilter
random.seed(7); np.random.seed(7)
_t=open(SRC,encoding='utf-8').read(); _i=_t.index('window.FPS_ASSETS'); _A,_=json.JSONDecoder().raw_decode(_t[_t.index('{',_i):]); del _t
def uri(n):   # t_材质_d / m_模型_n / c_贴片 / s_天空
    k,m=n[0],n[2:]
    return _A['card'][m] if k=='c' else _A['sky'][m]['img'] if k=='s' else _A['tex' if k=='t' else 'mod'][m[:-2]][m[-1]]
def load(n): return np.asarray(Image.open(io.BytesIO(base64.b64decode(uri(n).split(',',1)[1]))).convert('RGB')).astype(np.float32)
def mask(s,seed):
    r=np.random.RandomState(seed); y,x=np.mgrid[0:s,0:s]/(s-1)*2-1
    lo=np.asarray(Image.fromarray((r.rand(9,9)*255).astype(np.uint8)).resize((s,s),Image.BICUBIC)).astype(np.float32)/255-.5
    d=np.sqrt(x*x+y*y)+lo*.45
    return np.clip((.86-d)/.16,0,1)[...,None]
def splat(srcs,rects,size,out,n,score=None):
    res=[np.zeros((out,out,3),np.float32) for _ in srcs]; first=True
    pts=[]; g=int(np.ceil(np.sqrt(n)))
    for i in range(g):
        for j in range(g): pts.append(((i+random.random()*.6)*out/g,(j+random.random()*.6)*out/g))
    random.shuffle(pts)
    cov=np.zeros((out,out,1),np.float32)
    for k in range(5):
      for idx,(cx,cy) in enumerate(pts):
        best=None
        for t in range(12 if score else 1):
            r=random.choice(rects); s=min(size,r[2]-r[0],r[3]-r[1]); sx=random.randint(r[0],r[2]-s); sy=random.randint(r[1],r[3]-s)
            v=score(srcs[0][sy:sy+s,sx:sx+s]) if score else 0
            if best is None or v<best[0]: best=(v,sx,sy,s)
        _,sx,sy,s=best; m=mask(s,idx+k*999) if k or 1 else 1
        xs=(np.arange(s)+int(cx))%out; ys=(np.arange(s)+int(cy))%out
        ix=np.ix_(ys,xs)
        for q,src in enumerate(srcs):
            p=src[sy:sy+s,sx:sx+s]
            if q==0 and score is None: p=p*(srcs[0][730:980,320:680].mean()/max(p.mean(),1))**.6
            w=np.maximum(m,1-np.clip(cov[ix]*3,0,1))
            res[q][ix]=res[q][ix]*(1-w)+p*w
        cov[ix]=np.maximum(cov[ix],w)
    return res
bd,bn=load('m_boulder_01_d'),load('m_boulder_01_n')
R=[(20,640,240,985),(330,735,690,985),(120,1000-24-240,240,985),(640,330,745,560),(60,500,250,600)]
d,n=splat([bd,bn],R[:2],230,1024,49)
sd,sn=load('t_snow_02_d'),load('t_snow_02_n')
sc=lambda p:-p.min()+p.std()*4
s,sn2=splat([sd,sn],[(0,0,1024,1024)],260,1024,64,sc)
def enc(a,q,size=None):
    im=Image.fromarray(np.clip(a,0,255).astype(np.uint8))
    if size and im.size[0]!=size: im=im.resize((size,size),Image.LANCZOS)
    b=io.BytesIO(); im.save(b,'WEBP',quality=q,method=6); return im,'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
A={'tex':{},'card':{},'sky':{}}
def put(k,dd,nn,size=1024,q=82):
    A['tex'][k]={'d':enc(dd,q,size)[1]}
    if nn is not None: A['tex'][k]['n']=enc(nn,q,size)[1]
put('grass',load('t_leafy_grass_d'),load('t_leafy_grass_n')); put('floor',load('t_forrest_ground_01_d'),load('t_forrest_ground_01_n'))
put('sand',load('t_coast_sand_01_d'),load('t_coast_sand_01_n')); put('snow',s,sn2); put('rock',d,n)
put('soil',load('t_brown_mud_02_d'),load('t_brown_mud_02_n'))
put('asphalt',load('t_asphalt_02_d'),None,512); put('concrete',load('t_concrete_floor_worn_001_d'),None,512)
put('plaster',load('t_plastered_wall_d'),None,512); put('tile',load('t_clay_roof_tiles_02_d'),None,512)
raw=uri
A['card']={'pine':raw('c_pine'),'leaf':raw('c_leaf')}
A['sky']={'day':{'img':raw('s_day'),'sun':[214.1,48.16]},'dusk':{'img':raw('s_dusk'),'sun':[216.21,3.87]},'over':{'img':raw('s_over'),'sun':[168.4,34.8]}}
h='/* 飞行游戏《云上》素材包（生成物，勿手改）。全部来自 Poly Haven（polyhaven.com，CC0 公有领域）：地表 / 屋瓦 / 墙面贴图、天空全景、植物贴片；其中 rock、snow 由 boulder_01 与 snow_02 的贴图拼成无缝平铺。从 fps/vendor/assets.js 挑选生成，不含任何人物模型。 */\n'
data=(h+'window.FX_ASSETS='+json.dumps(A)+';\n').encode('utf-8')
if '--check' in sys.argv:
    same=data==open(OUT,'rb').read(); print('与现有素材包逐字节一致' if same else '与现有素材包不同'); sys.exit(0 if same else 1)
open(OUT,'wb').write(data); print('已写入',os.path.normpath(OUT),len(data),'字节')
