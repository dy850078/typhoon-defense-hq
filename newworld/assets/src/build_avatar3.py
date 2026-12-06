# 通用人體 v2（Base Avatar v3.0）的共用裸體：照 measure_avatar3.py 量出來的規格（avatar3_spec.json）建模
#
#   python build_avatar3.py [輸出資料夾] [設定圖 02_shared_base_body.jpg（給了就做剪影疊圖和吻合度）]
#
# 跟 build_char.py 分開（ZS：不要蓋掉現在的 char.glb），輸出 avatar3.glb，放進 newworld/assets/lab/ 在模型展示間看。
# 做法：每一列量到的寬度（正面）和前後（側面）做成一圈一圈的截面，接成規則的網格（不用 marching cubes，外框才會均勻）。
# 骨頭名稱、動作名稱、掛點都照 MOUNTS.md，跟現在的人物一樣，遊戲的動作程式可以直接用。
# 這一版是「灰模」：只看形狀，全身一個灰色材質（名稱還是 skin，之後上色直接換顏色）。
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
    def __init__(s): s.v, s.f, s.w = [], [], []
    def add(s, verts, faces, weights):
        o = len(s.v); s.v += [Vector(p) for p in verts]
        s.w += [weights(Vector(p)) if callable(weights) else weights for p in verts]
        s.f += [[i + o for i in f] for f in faces]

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
head = resample(SP['head_rows'], 42, k=11)   # 頭的輪廓多平滑一點（側面的五官起伏不要）                          # z, 半寬, 前, 後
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
rings = [ring_pts(0, (yf + yb) / 2, max(hw, 0.004), max((yb - yf) / 2, 0.004), 48, 2.3, z) for z, hw, yf, yb in head]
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
def foot_mesh():
    N, M = 44, 18; rings = []
    us = [0.5 - 0.5 * math.cos(math.pi * (j + 0.5) / M) for j in range(M)]            # 腳尖、腳跟兩頭比較密，收成圓的
    for u in us:
        y = TOE_Y + FLEN * u; h = float(np.interp(y, fs[:, 0], fs[:, 1]))
        w = FW * (0.80 + 0.20 * math.sin(math.pi * min(1.0, u / 0.72) * 0.5) ** 0.6 * (1 - 0.30 * max(0.0, (u - 0.45) / 0.55)))   # 前掌寬、腳跟窄
        endcap = min(1.0, math.sin(math.pi * u) / 0.22) ** 0.5                        # 只有最前面和最後面收圓
        w *= endcap; h = max(0.02, h * (0.72 + 0.28 * endcap))
        ring = []
        for i in range(N):
            th = 2 * math.pi * i / N; c, sn = math.cos(th), math.sin(th); kk = (abs(c) ** 2.5 + abs(sn) ** 2.5) ** (-1 / 2.5)
            x = FX + w * c * kk; zz = h / 2 + (h / 2) * sn * kk
            if u < 0.30 and sn > -0.2:                                                # 腳趾：四條溝，往下、往後凹一點
                g = sum(math.exp(-(((x - FX) / FW - gi) / 0.07) ** 2) for gi in (-0.52, -0.18, 0.16, 0.5)) * math.sin(math.pi * min(1.0, max(0.0, (u - 0.03) / 0.24))) ** 0.8
                zz -= 0.014 * g * max(0.0, sn)
            if u < 0.5: zz = zz * (1 - 0.3 * (1 - endcap)) + 0.3 * (1 - endcap) * h * 0.6   # 腳尖前面是圓的，底下也收起來一點
            ring.append((x, y, max(0.0, zz)))
        rings.append(ring)
    return loft(rings, True, True)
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
    return tube_along(path, rad, 28, [hand_flat(i) for i in range(len(path))], hand_groove)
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

# ---------------- 建網格 ----------------
MAT = bpy.data.materials.new('skin'); MAT.diffuse_color = (0.75, 0.73, 0.70, 1)
MAT.use_nodes = True; MAT.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.62, 0.6, 0.57, 1)
me = bpy.data.meshes.new('Body'); me.from_pydata([tuple(p) for p in body.v], [], body.f); me.materials.append(MAT)
me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.validate(); me.update()
bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free()
ob = bpy.data.objects.new('Body', me); scene.collection.objects.link(ob)
weights = body.w   # remove_doubles 可能改了點的順序：重新依位置找權重
from mathutils.kdtree import KDTree
kd = KDTree(len(body.v)); [kd.insert(p, i) for i, p in enumerate(body.v)]; kd.balance()

arm_data = bpy.data.armatures.new('Avatar3_Rig'); ob_arm = bpy.data.objects.new('Avatar3_Rig', arm_data); scene.collection.objects.link(ob_arm)
bpy.context.view_layer.objects.active = ob_arm; bpy.ops.object.mode_set(mode='EDIT'); eb = {}
for name, h, t, par, con in BONES:
    b = arm_data.edit_bones.new(name); b.head = h; b.tail = t; b.roll = 0
    if par: b.parent = eb[par]; b.use_connect = con
    eb[name] = b
for name in eb:
    if name != 'root': eb[name].align_roll(Vector((0, -1, 0)))
bpy.ops.object.mode_set(mode='OBJECT')
for name, *_ in BONES: ob.vertex_groups.new(name=name)
vg = {g.name: g for g in ob.vertex_groups}
for v in me.vertices:
    _, i, _ = kd.find(v.co)
    for b, w in weights[i].items():
        if w > 1e-3: vg[b].add([v.index], w, 'REPLACE')
ob.parent = ob_arm; m = ob.modifiers.new('Armature', 'ARMATURE'); m.object = ob_arm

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
for o in [ob_arm, ob] + MO: o.select_set(True)
bpy.context.view_layer.objects.active = ob_arm
glb = os.path.join(OUT, 'avatar3.glb')
bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                          export_animations=True, export_skins=True, export_animation_mode='ACTIONS')
nt = sum(len(p.vertices) - 2 for p in me.polygons)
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
