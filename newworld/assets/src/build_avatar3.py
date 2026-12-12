# 通用人體 v2（Base Avatar v3.0）的共用裸體：照 measure_avatar3.py 量出來的規格（avatar3_spec.json）建模
#
#   python build_avatar3.py [輸出資料夾] [設定圖 02_shared_base_body.jpg（給了就做剪影疊圖和吻合度）]
#
# 跟 build_char.py 分開（ZS：不要蓋掉現在的 char.glb），輸出 avatar3.glb，放進 newworld/assets/lab/ 在模型展示間看。
# 做法：每一列量到的寬度（正面）和前後（側面）做成一圈一圈的截面，接成規則的網格（不用 marching cubes，外框才會均勻）。
# 骨頭名稱、動作名稱、掛點都照 MOUNTS.md，跟現在的人物一樣，遊戲的動作程式可以直接用。
# 預設做出身體＋男主角全套（頭髮、臉、眼鏡、披肩、上衣、短褲、腰帶、襪子、靴子、側背包）；BLOCKOUT=1 只做灰色的身體。
import bpy, bmesh, json, math, os, sys
import numpy as np
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = argv[0] if argv else HERE
SHEET = argv[1] if len(argv) > 1 else None
SP = json.load(open(os.path.join(HERE, 'avatar3_spec.json')))
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
D = math.radians

# ---------------- 量好的列：平滑、重新取樣 ----------------
from scipy.ndimage import gaussian_filter1d
def smooth(a, k=5):
    """量出來是一個像素一列，邊緣會有鋸齒；用高斯平滑（k 大約是幾個像素寬），卡通的面才會乾淨、外框才均勻。"""
    a = np.asarray(a, float)
    if len(a) < 4: return a
    return gaussian_filter1d(a, sigma=max(1.0, k / 2), axis=0, mode='nearest')
def resample(rows, n, cols=(1,), k=7):
    """沿著輪廓（寬度和高度）等距取 n 列，彎的地方自然比較密。"""
    r = smooth(rows, k); seg = np.sqrt(np.diff(r[:, 0]) ** 2 + sum(np.diff(r[:, c]) ** 2 for c in cols)); s = np.concatenate([[0], np.cumsum(seg)])
    t = np.linspace(0, s[-1], n); return np.array([[np.interp(x, s, r[:, j]) for j in range(r.shape[1])] for x in t])

# ---------------- 網格工具 ----------------
class Builder:
    def __init__(s): s.v, s.f, s.w, s.fm = [], [], [], []
    def add(s, verts, faces, weights, mat='skin'):
        o = len(s.v); s.v += [Vector(p) for p in verts]
        s.w += [weights(Vector(p)) if callable(weights) else weights for p in verts]
        s.f += [[i + o for i in f] for f in faces]; s.fm += [mat] * len(faces)

def ring_pts(cx, cy, rx, ry, n, p=2.4, z=0.0):
    out = []
    for i in range(n):
        # 極座標的超橢圓：p 大一點比較方、p = 2 是橢圓；這個寫法到處都平滑（舊寫法 |cos|^(2/p) 在正前方會有一條摺痕）
        t = 2 * math.pi * i / n; c, s = math.cos(t), math.sin(t); k = (abs(c) ** p + abs(s) ** p) ** (-1 / p)
        out.append((cx + rx * c * k, cy + ry * s * k, z))
    return out

def loft(rings, cap_top=True, cap_bot=True):
    """rings：由上到下，每圈同樣點數。頭尾收成一個點（圓頂）或平的蓋子。"""
    n = len(rings[0]); v = [p for r in rings for p in r]; f = []
    for j in range(len(rings) - 1):
        for i in range(n):
            a, b = j * n + i, j * n + (i + 1) % n; f.append([a, b, b + n, a + n])
    if cap_top:
        c = Vector((0, 0, 0)); [c.__iadd__(Vector(p)) for p in rings[0]]; c /= n; v.append(tuple(c)); k = len(v) - 1
        f += [[k, (i + 1) % n, i] for i in range(n)]
    if cap_bot:
        c = Vector((0, 0, 0)); [c.__iadd__(Vector(p)) for p in rings[-1]]; c /= n; v.append(tuple(c)); k = len(v) - 1; o = (len(rings) - 1) * n
        f += [[k, o + i, o + (i + 1) % n] for i in range(n)]
    return v, f

def tube_along(path, radii, n=16, flat=None, mod=None):
    """沿著一條路徑（點的列表）做管子；radii 每個點的半徑（垂直路徑的方向）；flat 每個點前後的厚度倍數；
    mod(i, 角度) 回傳那個點要往內縮多少倍（手指之間的溝）。side 是朝外的方向（角色左手），fwd 是前後。"""
    rings = []
    for i, p in enumerate(path):
        p = Vector(p); a = Vector(path[max(0, i - 1)]); b = Vector(path[min(len(path) - 1, i + 1)])
        t = (b - a).normalized(); side = t.cross(Vector((0, 1, 0))).normalized(); fwd = side.cross(t).normalized()
        r = radii[i]; fl = flat[i] if flat else 1.0; ring = []
        for k in range(n):
            th = 2 * math.pi * k / n; m = mod(i, th) if mod else 1.0
            ring.append(tuple(p + side * (r * m * math.cos(th)) + fwd * (r * fl * m * math.sin(th))))
        rings.append(ring)
    return loft(rings)
def mirror(v, f): return [(-p[0], p[1], p[2]) for p in v], [list(reversed(q)) for q in f]

# ---------------- 量好的規格 → 各部位 ----------------
TOP = SP['top']; CHIN = SP['chin_z']; CROTCH = SP['crotch_z']
head = resample(SP['head_rows'], 34, k=11)   # 頭的輪廓多平滑一點（側面的五官起伏不要）                          # z, 半寬, 前, 後
torso_all = np.array(SP['torso_rows']); NECK = SP['neck']
torso = resample(torso_all[torso_all[:, 0] <= NECK['z0'] + 0.02], 28, k=9)
legs = np.array(SP['leg_rows']); legs = legs[legs[:, 0] <= CROTCH + 0.02]
LEG_DEPTH = float(np.median((legs[:, 4] - legs[:, 3])[legs[:, 0] < CROTCH - 0.15]))   # 側面兩腳疊在一起，用下半段的厚度
legs = resample(legs, 24, k=9)
feet = []
for r in SP['foot_rows']:   # 最下面幾列兩隻腳連在一起（正面量不出一隻的寬度），沿用上一列的寬度
    r = list(r)
    if (r[2] >= 0.13 or r[1] <= 0.06) and feet: r[1], r[2] = feet[-1][1], feet[-1][2]
    if r[2] < 0.13 and r[1] > 0.06: feet.append(r)
feet = np.array(feet); feet[-1, 0] = 0.0
arm = np.array(SP['arm_rows'])

body = Builder()
W_HEAD = {'head': 1.0}
# 頭：最上面一圈收成頭頂
rings = [ring_pts(0, (yf + yb) / 2, max(hw, 0.004), max((yb - yf) / 2, 0.004), 40, 2.3, z) for z, hw, yf, yb in head]
v, f = loft(rings); body.add(v, f, W_HEAD)
# 耳朵：貼在頭兩側、耳朵那幾列的高度
E = SP['ear']; ez = (E['z0'] + E['z1']) / 2
hw_e = float(np.interp(ez, head[::-1, 0], head[::-1, 1])); out = abs(E['out_x'])
for k in (1, -1):
    c = (k * (hw_e + out) / 2 - k * 0.01, 0.03, ez); r = ((out - hw_e) / 2 + 0.03, 0.045, (E['z1'] - E['z0']) / 2)
    rg = [ring_pts(c[0], c[1], r[0] * math.sin(math.pi * (j + 0.5) / 8) + 1e-3, r[1] * math.sin(math.pi * (j + 0.5) / 8) + 1e-3, 12, 2.0, c[2] + r[2] * math.cos(math.pi * (j + 0.5) / 8)) for j in range(8)]
    v, f = loft(rg); body.add(v, f, W_HEAD)

# 脖子
def w_neck(p):
    t = min(1, max(0, (p.z - NECK['z0']) / (NECK['z1'] - NECK['z0']))); return {'head': t, 'spine': 1 - t}
rings = [ring_pts(0, -0.02, NECK['r'], NECK['r'] * 1.05, 20, 2.0, z) for z in np.linspace(NECK['z1'], NECK['z0'] - 0.04, 6)]
v, f = loft(rings, False, False); body.add(v, f, w_neck)

# 身體（脖子到胯下）
WAIST = float(torso[np.argmin(np.where((torso[:, 0] > CROTCH + 0.1) & (torso[:, 0] < SP['arm_free_z']), torso[:, 1], 9)), 0])
def w_torso(p):
    t = min(1, max(0, (p.z - (WAIST - 0.08)) / 0.16)); return {'spine': t, 'hips': 1 - t}
rings = [ring_pts(0, (yf + yb) / 2, hw, (yb - yf) / 2, 40, 2.4, z) for z, hw, yf, yb in torso]
z0, hw0, yf0, yb0 = torso[-1]
rings += [ring_pts(0, (yf0 + yb0) / 2, hw0 * math.cos(a) * 0.98, (yb0 - yf0) / 2 * math.cos(a), 40, 2.4, z0 - 0.07 * math.sin(a)) for a in (0.5, 0.95, 1.3)]   # 屁股底圓圓收起來，藏在兩腿之間
v, f = loft(rings); body.add(v, f, w_torso)

# ---------------- 骨架位置（從量到的關節來） ----------------
LX = float(np.median(legs[:, 1]))                    # 腿的中心
KNEE = CROTCH * 0.56; ANKLE = float(feet[:, 0].max()) - 0.02
TOE_Y = float(feet[:, 3].min()); HEEL_Y = float(feet[:, 4].max())
# 手臂路徑：從跟身體分開的那列往下（中心線），上面往內接到肩膀
ap = smooth(arm, 7)
# 肩膀那段：手臂的外緣貼著量到的肩膀外側（中心線 = 外緣往內一個半徑），最上面是圓的肩頭
RA = float(np.median(ap[:20, 2])); sh = np.array(SP['shoulder_rows'])
sh = sh[sh[:, 1] - RA > 0.11]                       # 外緣夠寬的地方才算手臂（上面是脖子跟斜肩）
shp = [Vector((x - RA, -0.02, z)) for z, x in smooth(sh, 5)[::4]]
SH = shp[0] - Vector((0.03, 0, 0.02))
step = 4
path = [SH] + shp[1:] + [Vector((x, -0.02, z)) for z, x, _ in ap[::step]]
hwid = [RA * 0.92] * len(shp) + [max(0.012, r) for r in ap[::step, 2]]
# 量到的是「水平」的半寬；手臂是斜的，管子的半徑要乘上傾斜的角度，不然會太粗
def tan_z(i):
    t = (path[min(len(path) - 1, i + 1)] - path[max(0, i - 1)]).normalized(); return max(0.6, abs(t.z))
rad = [hwid[i] * tan_z(i) for i in range(len(path))]
L = [0] + list(np.cumsum([(path[i + 1] - path[i]).length for i in range(len(path) - 1)]))
WR_I = len(rad) - 1 - int(np.argmin(rad[::-1][3:len(rad) // 2 + 3])) - 3     # 手腕：下半段最細的地方
ELBOW = path[0].lerp(path[WR_I], 0.5); WRIST = path[WR_I]; TIP = path[-1]
BONES = [('root', (0, 0, 0), (0, 0.3, 0), None, False),
         ('hips', (0, 0, CROTCH + 0.04), (0, 0, WAIST), 'root', False),
         ('spine', (0, 0, WAIST), (0, 0, NECK['z0']), 'hips', True),
         ('head', (0, 0, NECK['z0']), (0, 0, TOP), 'spine', True)]
for s, k in (('L', 1), ('R', -1)):
    BONES += [(f'upper_arm.{s}', (SH.x * k, SH.y, SH.z), (ELBOW.x * k, ELBOW.y, ELBOW.z), 'spine', False),
              (f'lower_arm.{s}', (ELBOW.x * k, ELBOW.y, ELBOW.z), (WRIST.x * k, WRIST.y, WRIST.z), f'upper_arm.{s}', True),
              (f'hand.{s}', (WRIST.x * k, WRIST.y, WRIST.z), (TIP.x * k, TIP.y, TIP.z), f'lower_arm.{s}', True),
              (f'leg.{s}', (LX * k, -0.03, CROTCH + 0.02), (LX * k, -0.035, KNEE), 'hips', False),
              (f'shin.{s}', (LX * k, -0.035, KNEE), (LX * k, -0.03, ANKLE), f'leg.{s}', True),
              (f'foot.{s}', (LX * k, -0.03, ANKLE), (LX * k, TOE_Y + 0.05, 0.03), f'shin.{s}', True)]
BMAP = {b[0]: b for b in BONES}
def seg_dist(p, a, b):
    a, b = Vector(a), Vector(b); ab = b - a; t = max(0, min(1, (p - a).dot(ab) / ab.length_squared)); return (a + ab * t - p).length
def blend(names):
    def w(p):
        d = {b: seg_dist(p, BMAP[b][1], BMAP[b][2]) for b in names}; ws = {b: 1 / (x ** 4 + 1e-7) for b, x in d.items()}; t = sum(ws.values())
        return {b: x / t for b, x in ws.items()}
    return w

# ---- 腿：小腿以下用側面量到的前後厚度（小腿肚、腳踝）；大腿上面側面被屁股和手擋住，用固定厚度 ----
def leg_depth(z, hw, yf, yb):
    t = min(1.0, max(0.0, (0.70 - z) / 0.10)); t = t * t * (3 - 2 * t)
    return (1 - t) * min((yb - yf) / 2, LEG_DEPTH / 2, hw * 1.25) + t * (yb - yf) / 2
# ---- 腳：從腳跟到腳尖一圈一圈（側面量腳背的高度、正面量寬度），腳底平的，前面壓出腳趾的溝 ----
fs = np.array(SP['foot_side']); fs = fs[np.argsort(fs[:, 0])]
mid = (fs[0, 0] + fs[-1, 0]) / 2
fs = fs[fs[:, 1] > np.where(fs[:, 0] < mid, 0.045, 0.085)]  # 太矮的是地上的影子，不是腳（腳跟是直的，門檻高一點）
fs[:, 1] = np.minimum(gaussian_filter1d(fs[:, 1], 2.0), ANKLE + 0.02)
TOE_Y, HEEL_Y = float(fs[0, 0]), float(fs[-1, 0]); FLEN = HEEL_Y - TOE_Y
FW = float(np.median(feet[:, 2])); FX = float(np.median(feet[:, 1]))
def foot_mesh(sx=1.0, sz=1.0, grow=0.0, toes=True, u0=0.0, u1=1.0, cap=True, N=36, M=14, ext=0.0, dz=0.0):
    """sx、sz、grow：鞋子用（比腳寬、比腳高、整圈再大一點）；u0～u1 只做其中一段（鞋帶）。"""
    rings = []
    us = [0.5 - 0.5 * math.cos(math.pi * (j + 0.5) / M) for j in range(M)]            # 腳尖、腳跟兩頭比較密，收成圓的
    for u in us:
        y = TOE_Y + FLEN * u; h = float(np.interp(y, fs[:, 0], fs[:, 1])); y = TOE_Y - ext + (FLEN + 2 * ext) * u   # ext：鞋子比腳長一點
        w = FW * (0.80 + 0.20 * math.sin(math.pi * min(1.0, u / 0.72) * 0.5) ** 0.6 * (1 - 0.30 * max(0.0, (u - 0.45) / 0.55)))   # 前掌寬、腳跟窄
        endcap = min(1.0, math.sin(math.pi * u) / 0.22) ** 0.5                        # 只有最前面和最後面收圓
        w = w * endcap * sx + grow; h = max(0.02, h * (0.72 + 0.28 * endcap)) * sz + grow
        if not (u0 <= u <= u1): continue
        ring = []
        for i in range(N):
            th = 2 * math.pi * i / N; c, sn = math.cos(th), math.sin(th); kk = (abs(c) ** 2.5 + abs(sn) ** 2.5) ** (-1 / 2.5)
            x = FX + w * c * kk; zz = h / 2 + (h / 2) * sn * kk
            if toes and u < 0.30 and sn > -0.2:                                                # 腳趾：四條溝，往下、往後凹一點
                g = sum(math.exp(-(((x - FX) / FW - gi) / 0.07) ** 2) for gi in (-0.52, -0.18, 0.16, 0.5)) * math.sin(math.pi * min(1.0, max(0.0, (u - 0.03) / 0.24))) ** 0.8
                zz -= 0.014 * g * max(0.0, sn)
            if u < 0.5: zz = zz * (1 - 0.3 * (1 - endcap)) + 0.3 * (1 - endcap) * h * 0.6   # 腳尖前面是圓的，底下也收起來一點
            ring.append((x, y, max(0.0, zz) + dz))
        rings.append(ring)
    return loft(rings, cap, cap)
# ---- 手：手腕以下是連指手套的形狀（手背朝外、前後比較寬），外側和指尖壓出三條手指的溝，再加一根拇指 ----
NH = len(path) - WR_I
def hand_flat(i): return 1.0 if i < WR_I else 1.0 + 0.26 * math.sin(math.pi * min(1.0, (i - WR_I) / max(1, NH - 1)) ** 0.8 * 0.62)
def hand_groove(i, th):
    if i < WR_I + NH * 0.45: return 1.0
    a = min(1.0, (i - WR_I - NH * 0.45) / (NH * 0.2)); c, sn = math.cos(th), math.sin(th)
    if c < -0.35: return 1.0                                                           # 手心那面不壓
    g = sum(math.exp(-((sn - gi) / 0.11) ** 2) for gi in (-0.52, 0.0, 0.52))
    return 1.0 - 0.13 * a * g * min(1.0, (c + 0.35) / 0.5)
def arm_mesh():
    return tube_along(path, rad, 24, [hand_flat(i) for i in range(len(path))], hand_groove)
def thumb_mesh():
    i0 = WR_I + max(1, int(NH * 0.22)); p = path[i0]; t = (path[min(len(path) - 1, i0 + 2)] - path[i0 - 1]).normalized()
    side = t.cross(Vector((0, 1, 0))).normalized(); fwd = side.cross(t).normalized(); r = rad[i0]
    a = p - fwd * (r * hand_flat(i0) * 0.72) - side * (r * 0.25); d = (t * 0.80 - fwd * 0.52 - side * 0.28).normalized()
    pts = [a - d * 0.02, a + d * 0.025, a + d * 0.06, a + d * 0.088, a + d * 0.102]
    return tube_along(pts, [0.026, 0.031, 0.030, 0.022, 0.009], 12)

for s, k in (('L', 1), ('R', -1)):
    mk = (lambda v, f: (v, f)) if k > 0 else mirror
    rings = [ring_pts(x, (yf + yb) / 2, hw, leg_depth(z, hw, yf, yb), 24, 2.2, z) for z, x, hw, yf, yb in legs]
    top = ring_pts(legs[0, 1], -0.03, legs[0, 2] * 0.9, LEG_DEPTH / 2 * 0.9, 24, 2.2, CROTCH + 0.12)   # 腿的上面插進身體一點
    v, f = mk(*loft([top] + rings, True, True)); body.add(v, f, blend([f'leg.{s}', f'shin.{s}']))
    v, f = mk(*foot_mesh()); body.add(v, f, {f'foot.{s}': 1.0})
    v, f = mk(*arm_mesh()); body.add(v, f, blend([f'upper_arm.{s}', f'lower_arm.{s}', f'hand.{s}']))
    v, f = mk(*thumb_mesh()); body.add(v, f, {f'hand.{s}': 1.0})

# ---------------- 顏色（從設定圖取色；材質名稱照 MOUNTS.md，遊戲用名稱找要染色的地方） ----------------
BLOCKOUT = os.environ.get('BLOCKOUT') == '1'      # 灰模：只有身體、全灰
PAL = {'skin': '#fbd3a8', 'hair': '#5f4232', 'face_line': '#3b2c24', 'face_iris': '#7a5a45', 'face_hi': '#fffaf0', 'blush': '#f6b69a',
       'glasses': '#4a3a30', 'cape': '#f7e6c4', 'shirt': '#8d5d40', 'shorts': '#5d4636', 'belt': '#7b5233', 'gold': '#dba545',
       'bag': '#92602f', 'sock': '#f5ecdb', 'boot': '#7c4d2c', 'sole': '#5a3a24'}
def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1]
MATS = {}
def mat(name):
    if name not in MATS:
        m = bpy.data.materials.new(name); m.use_nodes = True
        m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.62, 0.6, 0.57, 1) if BLOCKOUT else lin(PAL[name]); MATS[name] = m
    return MATS[name]

# ---------------- 骨架 ----------------
arm_data = bpy.data.armatures.new('Avatar3_Rig'); ob_arm = bpy.data.objects.new('Avatar3_Rig', arm_data); scene.collection.objects.link(ob_arm)
bpy.context.view_layer.objects.active = ob_arm; bpy.ops.object.mode_set(mode='EDIT'); eb = {}
for name, h, t, par, con in BONES:
    b = arm_data.edit_bones.new(name); b.head = h; b.tail = t; b.roll = 0
    if par: b.parent = eb[par]; b.use_connect = con
    eb[name] = b
for name in eb:
    if name != 'root': eb[name].align_roll(Vector((0, -1, 0)))
bpy.ops.object.mode_set(mode='OBJECT')

from mathutils.kdtree import KDTree
OBS = []
def make_object(name, B, orient=None):
    """Builder → 網格物件＋權重。orient：開口的殼（頭髮、臉、披肩）用它決定哪一面朝外：'head' 從頭的中心往外，'axis' 從身體中軸往外。"""
    names = list(dict.fromkeys(B.fm)); me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in B.v], [], B.f)
    for n in names: me.materials.append(mat(n))
    me.polygons.foreach_set('material_index', [names.index(n) for n in B.fm])
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.validate(); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if orient:
        for fa in bm.faces:
            c = fa.calc_center_median(); ref = Vector((0, HEAD_CY, HEAD_C)) if orient == 'head' else Vector((0, -0.03, c.z))
            if fa.normal.dot(c - ref) < 0: fa.normal_flip()
    bm.to_mesh(me); bm.free(); me.update()
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o)
    kd = KDTree(len(B.v)); [kd.insert(p, i) for i, p in enumerate(B.v)]; kd.balance()   # remove_doubles 可能改了點的順序：依位置找回權重
    for bn, *_ in BONES: o.vertex_groups.new(name=bn)
    vg = {g.name: g for g in o.vertex_groups}
    for v in me.vertices:
        _, i, _ = kd.find(v.co); ws = B.w[i]; tot = sum(ws.values()) or 1
        for bn, w in ws.items():
            if w / tot > 1e-3: vg[bn].add([v.index], w / tot, 'REPLACE')
    o.parent = ob_arm; m = o.modifiers.new('Armature', 'ARMATURE'); m.object = ob_arm; OBS.append(o); return o

# ---------------- 頭的表面（臉、眼鏡、頭髮都貼著它） ----------------
HR = head[::-1]                                              # z 由小到大，給 np.interp 用
HEAD_C = float(head[np.argmax(head[:, 1]), 0]); HEAD_CY = float(np.interp(HEAD_C, HR[:, 0], (HR[:, 2] + HR[:, 3]) / 2))
HP = 2.3
def head_row(z): return float(np.interp(z, HR[:, 0], HR[:, 1])), float(np.interp(z, HR[:, 0], HR[:, 2])), float(np.interp(z, HR[:, 0], HR[:, 3]))
def face_pt(x, z, off=0.0):
    """臉上 (x, z) 那一點（正面），往外浮起 off。"""
    hw, yf, yb = head_row(z); cy, ry = (yf + yb) / 2, (yb - yf) / 2; u = min(0.999, abs(x) / hw)
    p = Vector((x, cy - ry * (1 - u ** HP) ** (1 / HP), z)); n = (p - Vector((0, HEAD_CY, HEAD_C))).normalized(); return p + n * off
def head_pt(th, z, sxy=1.0, sz=1.0, back=0.0):
    """頭上角度 th（270 度是正面）、高度 z 的點；sxy、sz 以頭的中心放大（頭髮的厚度），back 往後移。"""
    zz = min(max(z, HR[0, 0]), HR[-1, 0]); hw, yf, yb = head_row(zz); cy, ry = (yf + yb) / 2, (yb - yf) / 2
    c, sn = math.cos(th), math.sin(th); k = (abs(c) ** HP + abs(sn) ** HP) ** (-1 / HP)
    p = Vector((hw * c * k, cy + ry * sn * k, zz)); C = Vector((0, HEAD_CY, HEAD_C)); d = p - C
    return Vector((C.x + d.x * sxy, C.y + d.y * sxy + back, C.z + d.z * sz))
W_HEAD = {'head': 1.0}
def fan(pts2d, off):                                         # 凸的形狀：中心一點往外一圈三角形
    cx = sum(p[0] for p in pts2d) / len(pts2d); cz = sum(p[1] for p in pts2d) / len(pts2d); n = len(pts2d)
    return [face_pt(cx, cz, off)] + [face_pt(x, z, off) for x, z in pts2d], [[0, 1 + i, 1 + (i + 1) % n] for i in range(n)]
def stroke(pts2d, w, off, taper=True):                       # 一筆線條：兩頭細、中間粗
    v, f = [], []; n = len(pts2d)
    for i, (x, z) in enumerate(pts2d):
        a = pts2d[max(0, i - 1)]; b = pts2d[min(n - 1, i + 1)]; dx, dz = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dz) or 1
        ww = w * (0.35 + 0.65 * math.sin(math.pi * i / (n - 1)) ** 0.6 if taper else 1.0) / 2
        v += [face_pt(x - dz / L * ww, z + dx / L * ww, off), face_pt(x + dz / L * ww, z - dx / L * ww, off)]
        if i: f.append([2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i])
    return v, f
def arc(cx, cz, rx, rz, a0, a1, n=14): return [(cx + rx * math.cos(D(a0 + (a1 - a0) * i / (n - 1))), cz + rz * math.sin(D(a0 + (a1 - a0) * i / (n - 1)))) for i in range(n)]

PARTS = {}
PARTS['Body'] = body

if not BLOCKOUT:
    # ---------------- 臉：半垂眼、淡淡的微笑（Face_sleepy） ----------------
    CH = TOP - CHIN; EZ = CHIN + CH * 0.345; EX = 0.142; DO = 0.004
    face = Builder()
    for k in (1, -1):
        # 眼睛：咖啡色的橢圓，上面三分之一被眼皮蓋住；眼皮是一條粗線，外側往下垂一點
        iris = [(EX * k + 0.040 * math.cos(a), EZ - 0.008 + min(0.050 * math.sin(a), 0.016)) for a in [2 * math.pi * i / 22 for i in range(22)]]
        v, f = fan(iris, DO); face.add(v, f, W_HEAD, 'face_iris')
        pupil = [(EX * k + 0.022 * math.cos(a), EZ - 0.014 + min(0.030 * math.sin(a), 0.020)) for a in [2 * math.pi * i / 16 for i in range(16)]]
        v, f = fan(pupil, DO * 2); face.add(v, f, W_HEAD, 'face_line')
        hi = [(EX * k - 0.016 + 0.009 * math.cos(a), EZ - 0.002 + 0.009 * math.sin(a)) for a in [2 * math.pi * i / 10 for i in range(10)]]
        v, f = fan(hi, DO * 3); face.add(v, f, W_HEAD, 'face_hi')
        lid = [(EX * k + k * (-0.058 + 0.120 * t), EZ + 0.010 + 0.012 * math.sin(math.pi * t) - 0.012 * t ** 2) for t in [i / 12 for i in range(13)]]
        v, f = stroke(lid, 0.020, DO * 3); face.add(v, f, W_HEAD, 'face_line')
        brow = [(EX * k + k * (-0.070 + 0.150 * t), EZ + 0.112 + 0.022 * math.sin(math.pi * (0.15 + 0.7 * t)) - 0.016 * t) for t in [i / 10 for i in range(11)]]
        v, f = stroke(brow, 0.017, DO); face.add(v, f, W_HEAD, 'face_line')
        v, f = fan([(0.215 * k + 0.050 * math.cos(a), EZ - 0.085 + 0.030 * math.sin(a)) for a in [2 * math.pi * i / 18 for i in range(18)]], DO * 0.6); face.add(v, f, W_HEAD, 'blush')
    v, f = stroke(arc(0, EZ - 0.105, 0.040, 0.016, 200, 340, 12), 0.012, DO); face.add(v, f, W_HEAD, 'face_line')
    PARTS['Face_sleepy'] = face

    # ---------------- 圓眼鏡：細框，貼著臉前面，鏡腳到耳朵 ----------------
    gl = Builder(); GR, GO, GT = 0.092, 0.030, 0.0065
    for k in (1, -1):
        ringp = [face_pt(EX * k + GR * math.cos(a), EZ - 0.004 + GR * math.sin(a), GO) for a in [2 * math.pi * i / 28 for i in range(29)]]
        v, f = tube_along(ringp, [GT] * len(ringp), 6); gl.add(v, f, W_HEAD, 'glasses')
        a = face_pt((EX + GR) * k, EZ + 0.01, GO); ear = Vector(((head_row(EZ)[0] + 0.01) * k, 0.02, EZ + 0.02))
        v, f = tube_along([a, a.lerp(ear, 0.5) + Vector((0.012 * k, 0, 0)), ear], [GT * 0.9] * 3, 6); gl.add(v, f, W_HEAD, 'glasses')
    br = [face_pt(x, EZ + 0.012 + 0.012 * (1 - (x / (EX - GR)) ** 2), GO) for x in np.linspace(-(EX - GR), EX - GR, 7)]
    v, f = tube_along(br, [GT] * 7, 6); gl.add(v, f, W_HEAD, 'glasses')
    PARTS['Glasses'] = gl

    # ---------------- 頭髮：蓬鬆的短髮（Hair_messy）。一層比頭大的殼＋一撮一撮的大髮塊 ----------------
    hair = Builder(); NC, NR = 60, 12; ZT = TOP
    def hair_end(th):
        """髮際線的高度：後面到脖子、兩側蓋住耳朵上緣、前面瀏海到眉毛上面，中間分岔。"""
        sn, c = math.sin(th), math.cos(th)
        if sn > 0: base = EZ - 0.02 - 0.20 * sn ** 1.5                      # 後面
        else:
            fr = (-sn) ** 2.2; base = (EZ - 0.02) * (1 - fr) + (EZ + 0.135) * fr     # 前面：瀏海
            base += 0.075 * math.exp(-(c / 0.10) ** 2)                      # 中央分岔往上
        return base + 0.022 * math.sin(th * 11) + 0.012 * math.sin(th * 23 + 1)   # 髮尾一撮一撮
    def hair_pt(th, t):
        ze = hair_end(th); z = ZT - (ZT - ze) * t; puff = 1.13 + 0.05 * math.sin(math.pi * min(1, t * 1.1)) + 0.018 * math.sin(th * 7 + t * 3)
        p = head_pt(th, z, puff, 1.10, 0.02)
        if t > 0.999: p = head_pt(th, z, 1.015, 1.0, 0.0)                    # 最後一圈收回頭皮，從下面看不會是空的
        return p
    ts = [0.0] + [0.04 + 0.92 * (j / (NR - 2)) ** 0.9 for j in range(NR - 1)] + [1.0]
    rings = [[tuple(hair_pt(2 * math.pi * i / NC, t)) for i in range(NC)] for t in ts]
    v, f = loft(rings, True, False); hair.add(v, f, W_HEAD, 'hair')
    def tuft(th, t, dth, dz, out, L, r, flat=0.55):
        """一撮髮塊：從殼上的 (th, t) 長出去；dth、dz 是方向（繞著頭、往上），out 往外翹，L 長度，r 粗細。"""
        a = hair_pt(th, t); n = (a - Vector((0, HEAD_CY, HEAD_C))).normalized(); tang = Vector((-math.sin(th), math.cos(th), 0))
        d = (tang * dth + Vector((0, 0, dz)) + n * out).normalized(); pts = [a - n * 0.03 - d * 0.02, a + d * L * 0.3 + n * 0.012, a + d * L * 0.7 + n * 0.01, a + d * L]
        v, f = tube_along(pts, [r, r * 1.05, r * 0.78, r * 0.30], 10, [flat] * 4); hair.add(v, f, W_HEAD, 'hair')   # 髮塊的尾巴是圓鈍的葉片，不是尖刺
    R = D
    for th, t, dth, dz, out, L, r in [
        (R(275), 0.07, 0.5, 1.0, 0.3, 0.11, 0.050), (R(235), 0.16, -0.7, 0.5, 0.6, 0.09, 0.060), (R(310), 0.16, 0.7, 0.5, 0.6, 0.09, 0.060),   # 頭頂的翹髮
        (R(90), 0.12, 0.2, 0.8, 0.7, 0.11, 0.050), (R(140), 0.22, 0.6, 0.3, 0.8, 0.12, 0.055), (R(40), 0.22, -0.6, 0.3, 0.8, 0.12, 0.055),
        (R(195), 0.55, 0.5, -0.5, 0.6, 0.13, 0.060), (R(345), 0.55, -0.5, -0.5, 0.6, 0.13, 0.060),                                       # 兩側往外蓬
        (R(170), 0.75, 0.3, -0.8, 0.45, 0.12, 0.055), (R(10), 0.75, -0.3, -0.8, 0.45, 0.12, 0.055),
        (R(120), 0.80, 0.2, -0.9, 0.35, 0.12, 0.060), (R(60), 0.80, -0.2, -0.9, 0.35, 0.12, 0.060), (R(90), 0.86, 0.0, -1.0, 0.3, 0.11, 0.060),  # 後腦
        (R(246), 0.70, 0.35, -1.0, 0.12, 0.12, 0.055), (R(294), 0.70, -0.35, -1.0, 0.12, 0.12, 0.055),                                   # 瀏海兩撮
        (R(225), 0.72, 0.5, -0.9, 0.2, 0.13, 0.055), (R(315), 0.72, -0.5, -0.9, 0.2, 0.13, 0.055)]:
        tuft(th, t, dth, dz, out, L, r)
    PARTS['Hair_messy'] = hair

    # ---------------- 衣服：都是從身體的截面往外加一點厚度 ----------------
    TR = torso[::-1]
    def torso_row(z): return [float(np.interp(z, TR[:, 0], TR[:, j])) for j in (1, 2, 3)]
    def torso_ring(z, off, n=40, zz=None):
        hw, yf, yb = torso_row(z); return ring_pts(0, (yf + yb) / 2, hw + off, (yb - yf) / 2 + off, n, 2.4, z if zz is None else zz)
    def leg_ring(z, off, n=24, zz=None):
        r = [float(np.interp(z, legs[::-1, 0], legs[::-1, j])) for j in (1, 2, 3, 4)]
        return ring_pts(r[0], (r[2] + r[3]) / 2, r[1] + off, leg_depth(z, r[1], r[2], r[3]) + off, n, 2.2, z if zz is None else zz)
    WL = lambda s_: blend([f'leg.{s_}', f'shin.{s_}'])
    # 上衣：咖啡色短袖
    shirt = Builder()
    v, f = loft([torso_ring(z, 0.014) for z in np.linspace(NECK['z0'] + 0.015, WAIST - 0.20, 16)], False, False); shirt.add(v, f, w_torso, 'shirt')
    SLV = max(i for i, p in enumerate(path) if p.z > SP['arm_free_z'] - 0.10) + 1
    for s_, k in (('L', 1), ('R', -1)):
        mk = (lambda v, f: (v, f)) if k > 0 else mirror
        v, f = mk(*tube_along(path[:SLV], [r + 0.020 for r in rad[:SLV - 1]] + [rad[SLV - 1] + 0.028], 20)); shirt.add(v, f, blend([f'upper_arm.{s_}', f'lower_arm.{s_}']), 'shirt')
    PARTS['Top_shirt'] = shirt
    # 短褲：深咖啡色，褲管到大腿一半，褲腳寬一點
    shorts = Builder(); SZ0 = WAIST - 0.17; SZ1 = CROTCH * 0.70
    rings = [torso_ring(z, 0.022) for z in np.linspace(SZ0, float(torso[-1, 0]), 9)]
    z0 = float(torso[-1, 0]); rings += [[(x * math.cos(a), -0.03 + (y + 0.03) * math.cos(a), z0 - 0.07 * math.sin(a)) for x, y, _ in torso_ring(z0, 0.022)] for a in (0.5, 0.95, 1.3)]
    v, f = loft(rings, False, True); shorts.add(v, f, w_torso, 'shorts')
    for s_, k in (('L', 1), ('R', -1)):
        mk = (lambda v, f: (v, f)) if k > 0 else mirror
        zs = np.linspace(CROTCH + 0.08, SZ1, 8); v, f = mk(*loft([leg_ring(z, 0.026 + 0.012 * (i / 7) ** 2) for i, z in enumerate(zs)] + [leg_ring(SZ1, 0.052), leg_ring(SZ1 + 0.03, 0.050), leg_ring(SZ1 + 0.03, 0.01)], True, False))
        shorts.add(v, f, lambda p, s_=s_: {**{'hips': 0.35}, **{b: w * 0.65 for b, w in WL(s_)(p).items()}} if p.z > CROTCH - 0.05 else WL(s_)(p), 'shorts')
    PARTS['Bottom_shorts'] = shorts
    # 腰帶＋金色帶扣
    belt = Builder(); BZ = SZ0 + 0.005
    v, f = loft([torso_ring(BZ + dz, o) for dz, o in ((0.035, 0.022), (0.035, 0.034), (-0.015, 0.034), (-0.015, 0.022))], False, False); belt.add(v, f, w_torso, 'belt')
    by = torso_row(BZ)[1] - 0.036
    for hw_, hz_, dy, m_ in ((0.045, 0.036, 0.0, 'gold'), (0.027, 0.020, -0.004, 'belt')):
        q = [(-hw_, by + dy, BZ + 0.01 - hz_), (hw_, by + dy, BZ + 0.01 - hz_), (hw_, by + dy, BZ + 0.01 + hz_), (-hw_, by + dy, BZ + 0.01 + hz_)]
        belt.add(q + [(x, y + 0.012, z) for x, y, z in q], [[0, 1, 2, 3], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]], w_torso, m_)
    PARTS['Acc_belt'] = belt
    # 披肩：米白色，蓋住肩膀到上臂，前面一顆金色扣子，領子翻下來
    cape = Builder(); shr = np.array(SP['shoulder_rows']); CZ1 = SP['arm_free_z'] - 0.01; CZ0 = NECK['z0'] + 0.05
    def cape_r(z):
        """那個高度披肩要多寬：蓋過肩膀和手臂的外緣。"""
        ox = float(np.interp(z, shr[::-1, 0], shr[::-1, 1])) if z >= shr[-1, 0] else float(np.interp(z, ap[::-1, 0], ap[::-1, 1] + ap[::-1, 2]))
        hw, yf, yb = torso_row(min(z, NECK['z0'])); return max(ox, hw) + 0.03, (yb - yf) / 2 + 0.045, (yf + yb) / 2
    NCc = 56; rings = []
    for j, t in enumerate(np.linspace(0, 1, 11)):
        z = CZ0 - (CZ0 - CZ1) * t; rx, ry, cy = cape_r(z); fl = 0.045 * t ** 2
        if j == 0: rx, ry = NECK['r'] + 0.035, NECK['r'] + 0.04
        ring = []
        for i in range(NCc):
            th = 2 * math.pi * i / NCc; c, sn = math.cos(th), math.sin(th); kk = (abs(c) ** 2.2 + abs(sn) ** 2.2) ** (-1 / 2.2)
            wave = 1 + 0.02 * t * math.sin(th * 8); dip = 0.05 * t * (abs(c) ** 3)                 # 下襬微微起伏，兩側（肩膀）垂得比較低
            ring.append(((rx + fl) * c * kk * wave, cy + (ry + fl) * sn * kk * wave, z - dip))
        rings.append(ring)
    rings.append([(x * 0.93, cy + (y - cy) * 0.93, z + 0.012) for x, y, z in rings[-1]])            # 下襬往內摺一圈，看起來有厚度
    def w_cape(p):
        a = min(0.55, max(0.0, (abs(p.x) - 0.12) / 0.22)) * min(1.0, max(0.0, (CZ0 - p.z) / 0.15)); s_ = 'L' if p.x > 0 else 'R'
        return {'spine': 1 - a, f'upper_arm.{s_}': a}
    v, f = loft(rings, False, False); cape.add(v, f, w_cape, 'cape')
    col = [[((NECK['r'] + o) * math.cos(2 * math.pi * i / 28), -0.02 + (NECK['r'] + o) * 1.05 * math.sin(2 * math.pi * i / 28), z) for i in range(28)] for z, o in ((CZ0 + 0.055, 0.022), (CZ0 + 0.03, 0.05), (CZ0 - 0.012, 0.085), (CZ0 - 0.02, 0.05))]
    v, f = loft(col, False, False); cape.add(v, f, {'spine': 1.0}, 'cape')
    cy_ = cape_r(CZ0 - 0.06)[2] - cape_r(CZ0 - 0.06)[1] - 0.012
    v, f = loft([ring_pts(0, cy_ - 0.012 * math.sin(a), 0.034 * math.cos(a) + 1e-3, 1e-3, 16, 2, CZ0 - 0.06) for a in (0.0, 0.5, 1.0, 1.4)], True, True)
    v = [(x, cy_ - 0.016 * (1 - (x / 0.035) ** 2 - ((z - (CZ0 - 0.06)) / 0.035) ** 2), z) for x, y, z in [(0.034 * r_ * math.cos(a), 0, CZ0 - 0.06 + 0.034 * r_ * math.sin(a)) for r_ in (1.0, 0.6) for a in [2 * math.pi * i / 16 for i in range(16)]]] + [(0, cy_ - 0.016, CZ0 - 0.06)]
    f = [[i, (i + 1) % 16, 16 + (i + 1) % 16, 16 + i] for i in range(16)] + [[32, 16 + i, 16 + (i + 1) % 16] for i in range(16)]
    cape.add(v, f, {'spine': 1.0}, 'gold')
    PARTS['Acc_cape'] = cape
    # 襪子和靴子
    socks = Builder(); boots = Builder(); FT = float(legs[-1, 0])
    for s_, k in (('L', 1), ('R', -1)):
        mk = (lambda v, f: (v, f)) if k > 0 else mirror
        zs = np.linspace(0.37, max(FT, 0.20), 7); v, f = mk(*loft([leg_ring(0.37, 0.004), leg_ring(0.37, 0.024)] + [leg_ring(z, 0.024 if i < 2 else 0.016) for i, z in enumerate(zs)], False, False)); socks.add(v, f, {f'shin.{s_}': 1.0}, 'sock')
        v, f = mk(*foot_mesh(1.16, 1.22, 0.022, False, N=24, M=12, ext=0.03, dz=-0.004)); boots.add(v, f, {f'foot.{s_}': 1.0}, 'boot')
        zs = np.linspace(0.245, max(FT, 0.12), 5); v, f = mk(*loft([leg_ring(0.245, 0.012), leg_ring(0.245, 0.045)] + [leg_ring(z, 0.045) for z in zs] + [leg_ring(max(FT, 0.12), 0.045, zz=0.06)], False, False)); boots.add(v, f, lambda p, s_=s_: {f'shin.{s_}': 0.5, f'foot.{s_}': 0.5} if p.z > 0.16 else {f'foot.{s_}': 1.0}, 'boot')
        v, f = mk(*foot_mesh(1.16, 1.22, 0.034, False, 0.38, 0.58, False, N=24, M=12, ext=0.03, dz=-0.004)); v = [(x, y, z) for x, y, z in v]; boots.add(v, f, {f'foot.{s_}': 1.0}, 'gold')
        sole = mk(*foot_mesh(1.20, 0.22, 0.030, False, N=20, M=10, ext=0.034, dz=-0.008)); boots.add(sole[0], sole[1], {f'foot.{s_}': 1.0}, 'sole')
    PARTS['Acc_socks'] = socks; PARTS['Shoes_boots'] = boots
    # 側背包：包在右邊屁股旁，背帶從左肩斜過胸前
    bag = Builder(); BX, BZc = -(torso_row(SZ0 - 0.06)[0] + 0.075), SZ0 - 0.07
    v, f = loft([ring_pts(BX, -0.045, 0.058 * s_, 0.105 * s_, 20, 3.0, BZc + dz) for dz, s_ in ((0.085, 0.55), (0.075, 0.95), (0.0, 1.0), (-0.07, 0.97), (-0.085, 0.6))], True, True); bag.add(v, f, {'hips': 1.0}, 'bag')
    v, f = loft([ring_pts(BX - 0.012, -0.045, 0.058 * s_, 0.110 * s_, 20, 3.0, BZc + dz) for dz, s_ in ((0.088, 0.55), (0.078, 0.98), (0.01, 1.0), (0.0, 0.9))], True, True); bag.add(v, f, {'hips': 1.0}, 'belt')
    v, f = loft([ring_pts(BX - 0.068, -0.045, 1e-3 + 0.004 * j, 0.018, 8, 2, BZc + 0.012 + dz) for j, dz in enumerate((0.02, -0.02))], True, True); bag.add(v, f, {'hips': 1.0}, 'gold')
    def strap(front):
        pts = []
        for t in np.linspace(0, 1, 9):
            z = (NECK['z0'] - 0.01) * (1 - t) + (BZc + 0.07) * t; hw, yf, yb = torso_row(min(z, NECK['z0'])); x = 0.10 * (1 - t) + (BX + 0.03) * t
            u = min(0.98, abs(x) / (hw + 0.03)); ry = (yb - yf) / 2 + 0.034; cy = (yf + yb) / 2
            if z > CZ1 - 0.05: ry = max(ry, cape_r(max(z, CZ1))[1] + 0.045 * ((CZ0 - max(z, CZ1)) / (CZ0 - CZ1)) ** 2 + 0.022)   # 背帶壓在披肩外面
            pts.append(Vector((x, cy + (-1 if front else 1) * ry * (1 - u ** 2.4) ** (1 / 2.4), z)))
        return tube_along(pts, [0.016] * 9, 8, [0.35] * 9)
    for fr in (True, False): v, f = strap(fr); bag.add(v, f, w_torso, 'belt')
    PARTS['Acc_bag'] = bag

ORIENT = {'Face_sleepy': 'head'}
for name, B in PARTS.items(): make_object(name, B, ORIENT.get(name))
ob = OBS[0]

# ---------------- 動作（跟 build_char.py 同一套：名稱、骨頭、1 秒循環） ----------------
for pb in ob_arm.pose.bones: pb.rotation_mode = 'XYZ'
P = ob_arm.pose.bones
SIGN_OUT = 1.0
def make_action(name, fn):
    act = bpy.data.actions.new(name); act.use_fake_user = True
    ob_arm.animation_data_create(); ob_arm.animation_data.action = act
    for fr in range(1, 26):
        ph = 2 * math.pi * (fr - 1) / 24
        for pb in P: pb.rotation_euler = (0, 0, 0); pb.location = (0, 0, 0)
        fn(ph)
        for pb in P:
            if pb.name == 'root': continue
            pb.keyframe_insert('rotation_euler', frame=fr, group=pb.name)
            if pb.name in ('hips', 'leg.L', 'leg.R'): pb.keyframe_insert('location', frame=fr, group=pb.name)
    act.use_frame_range = True; act.frame_start = 1; act.frame_end = 25; return act
def idle(ph):
    s = math.sin(ph); P['hips'].location.y = 0.006 * s; P['spine'].rotation_euler.x = D(1.8) * s
    P['head'].rotation_euler.z = D(3.0) * math.sin(ph + 0.6); P['head'].rotation_euler.y = D(2.5) * s; P['head'].rotation_euler.x = D(-1.5) * s
    for side, k in (('L', 1), ('R', -1)):
        P[f'upper_arm.{side}'].rotation_euler.y = D(2.5) * s * k; P[f'lower_arm.{side}'].rotation_euler.x = D(3) * s
def walk(ph):
    s, c = math.sin(ph), math.cos(ph)
    P['hips'].location.y = -0.05 * s * s; P['hips'].rotation_euler.y = D(6) * s; P['spine'].rotation_euler.y = D(-4) * s
    P['spine'].rotation_euler.x = D(4); P['head'].rotation_euler.y = D(-3) * s; P['head'].rotation_euler.x = D(-4)
    for side, k in (('L', 1), ('R', -1)):
        sw = k * s; lift = max(0.0, k * c)
        P[f'leg.{side}'].rotation_euler.x = D(28) * sw + D(16) * lift; P[f'shin.{side}'].rotation_euler.x = -D(58) * lift
        P[f'foot.{side}'].rotation_euler.x = -D(28) * sw * 0.8 + D(34) * lift; P[f'leg.{side}'].location.y = -0.02 * lift
        P[f'upper_arm.{side}'].rotation_euler.x = -D(24) * sw; P[f'lower_arm.{side}'].rotation_euler.x = -D(10) - D(6) * sw
def run(ph):
    s, c = math.sin(ph), math.cos(ph)
    P['hips'].location.y = -0.07 * s * s + 0.02; P['hips'].rotation_euler.y = D(8) * s; P['spine'].rotation_euler.y = D(-7) * s
    P['spine'].rotation_euler.x = D(13); P['head'].rotation_euler.y = D(-3) * s; P['head'].rotation_euler.x = D(-11)
    for side, k in (('L', 1), ('R', -1)):
        sw = k * s; lift = max(0.0, k * c)
        P[f'leg.{side}'].rotation_euler.x = D(40) * sw + D(24) * lift; P[f'shin.{side}'].rotation_euler.x = -D(84) * lift - D(14) * max(0.0, -sw)
        P[f'foot.{side}'].rotation_euler.x = -D(26) * sw + D(30) * lift; P[f'leg.{side}'].location.y = -0.03 * lift
        P[f'upper_arm.{side}'].rotation_euler.x = -D(46) * sw; P[f'lower_arm.{side}'].rotation_euler.x = D(62) + D(10) * sw
def sit(ph):
    s = math.sin(ph); P['spine'].rotation_euler.x = D(-4) + D(1.5) * s
    P['head'].rotation_euler.z = D(3.0) * math.sin(ph + 0.6); P['head'].rotation_euler.x = D(-2) - D(1.5) * s
    for side, k in (('L', 1), ('R', -1)):
        P[f'leg.{side}'].rotation_euler.x = D(84); P[f'leg.{side}'].rotation_euler.z = D(7) * k * SIGN_OUT
        P[f'shin.{side}'].rotation_euler.x = -D(80) + D(5) * math.sin(ph + (0.0 if k > 0 else 1.6)); P[f'foot.{side}'].rotation_euler.x = D(8)
        P[f'upper_arm.{side}'].rotation_euler.x = D(16); P[f'lower_arm.{side}'].rotation_euler.x = D(34)
def wave(ph):
    s = math.sin(ph * 2); idle(ph)
    P['spine'].rotation_euler.y = D(2.5) * s; P['head'].rotation_euler.y = D(4) * s
    P['upper_arm.R'].rotation_euler.z = -SIGN_OUT * (D(120) + D(7) * s); P['upper_arm.R'].rotation_euler.x = D(10)   # 頭變小了，手可以舉得比較高
    P['lower_arm.R'].rotation_euler.z = -SIGN_OUT * (D(24) + D(30) * s); P['hand.R'].rotation_euler.z = -SIGN_OUT * D(14) * s
def skate(ph):
    s = math.sin(ph)
    P['hips'].location.y = -0.03 - 0.012 * math.cos(2 * ph); P['hips'].rotation_euler.y = D(7) * s; P['spine'].rotation_euler.x = D(13)
    P['spine'].rotation_euler.y = D(-5) * s; P['head'].rotation_euler.x = D(-10); P['head'].rotation_euler.y = D(-2) * s
    for side, k in (('L', 1), ('R', -1)):
        push = max(0.0, k * s)
        P[f'leg.{side}'].rotation_euler.x = D(9) - D(27) * push; P[f'leg.{side}'].rotation_euler.z = k * SIGN_OUT * D(15) * push
        P[f'shin.{side}'].rotation_euler.x = -D(18) - D(8) * push; P[f'foot.{side}'].rotation_euler.x = D(9) + D(14) * push
        P[f'upper_arm.{side}'].rotation_euler.z = k * SIGN_OUT * D(13); P[f'upper_arm.{side}'].rotation_euler.x = D(20) * k * s
        P[f'lower_arm.{side}'].rotation_euler.x = D(14)
ACTS = [make_action(n, fn) for n, fn in (('idle', idle), ('walk', walk), ('run', run), ('sit', sit), ('wave', wave), ('skate', skate))]
for act in ACTS:
    tr = ob_arm.animation_data.nla_tracks.new(); tr.name = act.name; tr.strips.new(act.name, 1, act); tr.mute = True
ob_arm.animation_data.action = None
for pb in P: pb.rotation_euler = (0, 0, 0); pb.location = (0, 0, 0)

# ---------------- 掛點（MOUNTS.md） ----------------
HEAD_C = float(head[np.argmax(head[:, 1]), 0]); FACE_Y = float(np.interp(HEAD_C, head[::-1, 0], head[::-1, 2]))
tor_z = lambda z: np.interp(z, torso[::-1, 0], torso[::-1, 2]), lambda z: np.interp(z, torso[::-1, 0], torso[::-1, 3])
CHEST = (WAIST + NECK['z0']) / 2 + 0.05
MOUNTS = [('mount_head', 'head', (0, 0, TOP)), ('mount_face', 'head', (0, FACE_Y, HEAD_C)),
          ('mount_back', 'spine', (0, float(tor_z[1](CHEST)), CHEST)), ('mount_chest', 'spine', (0, float(tor_z[0](CHEST)), CHEST)),
          ('mount_waist', 'hips', (0, 0, WAIST - 0.05)),
          ('mount_hand.L', 'hand.L', tuple(BMAP['hand.L'][2])), ('mount_hand.R', 'hand.R', tuple(BMAP['hand.R'][2])),
          ('mount_foot.L', 'foot.L', (LX, (TOE_Y + HEEL_Y) / 2, 0.0)), ('mount_foot.R', 'foot.R', (-LX, (TOE_Y + HEEL_Y) / 2, 0.0))]
MO = []
for name, bone, pos in MOUNTS:
    e = bpy.data.objects.new(name, None); scene.collection.objects.link(e); e.parent = ob_arm; e.parent_type = 'BONE'; e.parent_bone = bone
    bpy.context.view_layer.update(); e.matrix_world = Matrix.Translation(Vector(pos)); MO.append(e)
bpy.context.view_layer.update()

# ---------------- 匯出 ----------------
bpy.ops.object.select_all(action='DESELECT')
for o in [ob_arm] + OBS + MO: o.select_set(True)
bpy.context.view_layer.objects.active = ob_arm
glb = os.path.join(OUT, 'avatar3.glb')
bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                          export_animations=True, export_skins=True, export_animation_mode='ACTIONS')
me = ob.data; nt = sum(len(p.vertices) - 2 for o in OBS for p in o.data.polygons)
print('avatar3.glb', round(os.path.getsize(glb) / 1024), 'KB', nt, '三角形', '腰', round(WAIST, 3), '腿中心', round(LX, 3))

# ---------------- 剪影疊圖：正面、側面的輪廓跟設定圖比 ----------------
if SHEET:
    from PIL import Image, ImageDraw
    from scipy import ndimage
    src = Image.open(SHEET).convert('RGB'); a = np.asarray(src).astype(int)
    mask = ((a[..., 0] - a[..., 2]) > 45) & (a[..., 0] > 150)
    ppu = SP['px_per_unit']
    def region(x0, x1):
        m = np.zeros_like(mask); m[100:575, x0:x1] = mask[100:575, x0:x1]
        holes = ndimage.binary_fill_holes(m) & ~m; hl, hn = ndimage.label(holes)
        for i in range(1, hn + 1):
            if (hl == i).sum() < 1500: m |= (hl == i)
        lab, n = ndimage.label(m); sz = ndimage.sum(m, lab, range(1, n + 1)); return lab == (1 + int(np.argmax(sz)))
    F, S = region(100, 345), region(530, 700)
    def ref_axes(M, front):
        rows = np.where(M.any(1))[0]; yt = rows.min()
        yg = int(np.where(M[:, 160:280].sum(1) > 60)[0].max()) if front else int(rows.max())
        cx = np.mean([np.mean(np.where(M[y])[0][[0, -1]]) for y in range(yt + 30, yt + 60)]) if front else np.mean([np.mean(np.where(M[y])[0][[0, -1]]) for y in range(yt + 40, yt + 70)])
        return yg, cx
    ygF, cxF = ref_axes(F, True); ygS, cxS = ref_axes(S, False); ygS = ygF   # 兩張圖腳底在同一條線
    co = [ob_arm.matrix_world @ v.co for v in me.vertices]; tris = [p.vertices for p in me.polygons]
    def raster(axis, cx, yg):
        img = Image.new('L', src.size, 0); d = ImageDraw.Draw(img)
        for t in tris:
            pts = [((co[i][axis]) * ppu + cx, yg - co[i].z * ppu) for i in t]; d.polygon(pts, fill=255)
        return np.asarray(img) > 0
    MF, MS = raster(0, cxF, ygF), raster(1, cxS, ygS)
    iou = lambda A, B: (A & B).sum() / max(1, (A | B).sum())
    res = {'front_iou': round(float(iou(MF, F)), 3), 'side_iou': round(float(iou(MS, S)), 3)}
    over = np.asarray(src).copy()
    for M, R in ((MF, F), (MS, S)):
        edge = M & ~ndimage.binary_erosion(M, iterations=2)
        over[(R & ~M)] = (over[(R & ~M)] * 0.4 + np.array([60, 120, 230]) * 0.6).astype('uint8')     # 藍：圖上有、模型沒有
        over[(M & ~R)] = (over[(M & ~R)] * 0.4 + np.array([240, 170, 40]) * 0.6).astype('uint8')     # 黃：模型多出來
        over[edge] = (220, 30, 50)
    Image.fromarray(over).crop((90, 100, 720, 580)).save(os.path.join(OUT, 'silhouette-overlay.png'))
    json.dump(res, open(os.path.join(OUT, 'silhouette.json'), 'w')); print('剪影吻合度', res)
