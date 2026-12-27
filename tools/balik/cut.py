"""Balık fotoğraflarını (Wikimedia Commons, bkz. assets/fish/CREDITS.json) keser, renklerini düzeltir, gövde hattını çıkarır."""
import cv2, json, sys, numpy as np
SRC, OUT = sys.argv[1], sys.argv[2]
def rd(n): return cv2.cvtColor(cv2.imdecode(np.fromfile(f'{SRC}/{n}', np.uint8), 1), cv2.COLOR_BGR2RGB)
def big(m):
    n, l, st, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8)); return l == 1 + np.argmax(st[1:, 4])
def fill(m):
    c, _ = cv2.findContours(m.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); o = np.zeros(m.shape, np.uint8); cv2.drawContours(o, c, -1, 1, -1); return o > 0
def poly(shape, pts, k, oy):
    m = np.zeros(shape[:2], np.uint8); cv2.fillPoly(m, [(np.array([(x, y - oy) for x, y in pts]) / k).astype(np.int32)], 1); return m
def cut(im, pts, k, oy, g=14, e=26, it=8):
    p = poly(im.shape, pts, k, oy); K = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
    m = np.full(p.shape, 0, np.uint8); m[cv2.dilate(p, K(g)) > 0] = 2; m[p > 0] = 3; m[cv2.erode(p, K(e)) > 0] = 1
    cv2.grabCut(cv2.cvtColor(im, cv2.COLOR_RGB2BGR), m, None, np.zeros((1, 65)), np.zeros((1, 65)), it, cv2.GC_INIT_WITH_MASK)
    a = (m == 1) | (m == 3); a = cv2.morphologyEx(a.astype(np.uint8), cv2.MORPH_OPEN, K(2)); return fill(big(a))
R = {}
im = rd('Dicentrarchus_labrax_Belgium_.png'); g = im.max(2); m = cv2.morphologyEx((g > 12).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)); R['levrek'] = (im, fill(big(m)), False)
im = rd('Sparus_aurata01.png')
R['cipura'] = (im, cut(im, [(44,915),(50,890),(75,862),(110,828),(150,800),(195,785),(240,779),(300,782),(360,793),(420,811),(480,834),(510,838),(530,822),(552,785),(566,740),(571,728),(572,760),(568,810),(565,850),(568,885),(579,940),(576,948),(560,930),(540,905),(515,885),(495,888),(470,905),(440,935),(415,948),(375,953),(330,963),(298,968),(301,993),(290,994),(255,985),(215,972),(150,972),(90,960),(52,940)], 626 / 1100, 700), False)
n = [x for x in __import__('os').listdir(SRC) if x.startswith('Galupe')][0]; im = rd(n)
R['kefal'] = (im, cut(im, [(466,495),(463,510),(440,520),(400,535),(350,547),(300,550),(240,548),(205,543),(180,556),(160,558),(162,535),(120,525),(95,522),(60,540),(25,563),(8,563),(25,540),(50,512),(52,495),(45,470),(40,446),(50,444),(75,462),(105,473),(140,470),(168,466),(160,448),(172,446),(208,456),(250,450),(300,451),(350,456),(400,466),(440,479)], 474 / 1608, 350, 16, 24), True)
W = 1024; meta = {}
from scipy.interpolate import PchipInterpolator
o = lambda q, y: [(a, b - y) for a, b in q]
HAT = {'levrek': ([(6,268),(60,205),(130,172),(200,140),(290,115),(400,98),(500,98),(600,115),(700,150),(780,172),(850,182)], [(6,288),(60,310),(150,328),(280,345),(400,344),(520,328),(640,305),(720,272),(780,262),(850,270)]),
 'cipura': (o([(6,645),(40,580),(90,520),(150,478),(230,445),(320,430),(400,430),(500,450),(600,480),(700,520),(780,568),(870,580)],384), o([(6,668),(60,712),(150,752),(250,768),(350,772),(480,770),(600,765),(700,735),(800,680),(870,664)],384)),
 'kefal': (o([(6,956),(60,918),(130,888),(250,868),(400,864),(530,874),(650,893),(750,912),(820,908)],839), o([(6,985),(60,1018),(150,1055),(280,1080),(400,1085),(520,1068),(640,1040),(740,1018),(820,1022)],839))}
for k, (im, m, flip) in R.items():
    if flip: im, m = im[:, ::-1], m[:, ::-1]
    # ekseni yatır: gövde ağırlık merkezi ana ekseni
    ys, xs = np.nonzero(m); c = np.cov(np.vstack([xs, ys])); v = np.linalg.eigh(c)[1][:, 1]; ang = np.degrees(np.arctan2(v[1], v[0])); ang = (ang + 90) % 180 - 90
    M = cv2.getRotationMatrix2D((float(xs.mean()), float(ys.mean())), ang, 1); h, w = m.shape; M[0, 2] += 200; M[1, 2] += 200
    im = cv2.warpAffine(im, M, (w + 400, h + 400), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); a = cv2.warpAffine((m * 255).astype(np.uint8), M, (w + 400, h + 400), flags=cv2.INTER_LINEAR)
    ys, xs = np.nonzero(a > 127); x0, x1, y0, y1 = xs.min() - 6, xs.max() + 7, ys.min() - 6, ys.max() + 7; im, a = im[y0:y1, x0:x1], a[y0:y1, x0:x1]
    H = int(round(W * a.shape[0] / a.shape[1])); im = cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA if a.shape[1] > W else cv2.INTER_CUBIC).astype(np.float32); a = cv2.resize(a, (W, H), interpolation=cv2.INTER_AREA)
    f = im / 255; b = a > 200; avg = f[b].mean(0); gray = avg.mean()
    if k == 'cipura':  # akvaryumun yeşil ışığını al
        L = f.mean(2, keepdims=True); low = cv2.GaussianBlur(f, (0, 0), 40); lc = low / np.maximum(low.mean(2, keepdims=True), .02); f = f / (lc * .85 + .15); L = f.mean(2, keepdims=True); f = L + (f - L) * .7; f = np.clip(f, 0, 1) ** .8 * np.array([1.0, 1.0, .97]) * 1.12
    if k == 'kefal': f = f * (gray / avg) ** .85; L = f.mean(2, keepdims=True); f = L + (f - L) * .8; f = np.clip((f - .5) * 1.45 + .47, 0, 1); f = f + (f - cv2.GaussianBlur(f.astype(np.float32), (0, 0), 3)) * .7
    if k == 'levrek': L = f.mean(2, keepdims=True); yy = np.linspace(0, 1, H)[:, None, None]; f = f * np.array([1.0, 1.0, .97]); 
    f = np.clip(f, 0, 1)
    # kenar rengi taşması: dışarıyı içerideki renkle doldur
    inn = (a > 230).astype(np.uint8); _, lab = cv2.distanceTransformWithLabels(1 - inn, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); pts = np.zeros((lab.max() + 1, 3), np.float32); yy, xx = np.nonzero(inn); pts[lab[yy, xx]] = f[yy, xx]; f = np.where(inn[..., None] > 0, f, pts[lab])
    rgba = np.dstack([f * 255, a]).astype(np.uint8); cv2.imwrite(f'{OUT}/{k}.webp', cv2.cvtColor(rgba, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_WEBP_QUALITY, 86])
    # yüzgeçsiz gövde hattı: elle işaretlenen noktalardan yumuşak eğri
    T, B = HAT[k]; X = 6 + (T[-1][0] - 6) * (1 - np.cos(np.linspace(0, 1, 40) * np.pi / 2 * 1.0)) if 0 else np.linspace(6, T[-1][0], 40)
    cur = lambda q: PchipInterpolator([x for x, _ in q], [y for _, y in q])(np.clip(X, q[0][0], q[-1][0]))
    P = np.stack([X / W, cur(T) / H, cur(B) / H], 1)
    meta[k] = dict(oran=round(H / W, 4), hat=P.round(4).tolist())
    pv = rgba.copy()
    for x, t, b_ in P: cv2.circle(pv, (int(x * W), int(t * H)), 3, (255, 0, 0, 255), -1); cv2.circle(pv, (int(x * W), int(b_ * H)), 3, (0, 0, 255, 255), -1)
    bg = np.full((H, W, 3), (150, 175, 150), np.float32); al = pv[..., 3:] / 255.; cv2.imwrite(f'/tmp/cut_{k}.png', cv2.cvtColor((bg * (1 - al) + pv[..., :3] * al).astype(np.uint8), cv2.COLOR_RGB2BGR)); print(k, H, ang)
json.dump(meta, open(f'{OUT}/hat.json', 'w'), separators=(',', ':'))
