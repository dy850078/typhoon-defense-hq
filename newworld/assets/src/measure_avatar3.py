# 量 Base Avatar v3.0 的「共用基礎人體」設定圖，輸出建模用的規格（avatar3_spec.json）
#
#   python measure_avatar3.py <02_shared_base_body.jpg> [輸出 json]
#
# 設定圖在專案檔案 typhoon-defense-hq/2.5d/base-avatar-v3-pack/（Modeling_Input_Pack_v3_LOCKED.zip），不放 repo。
# 做法：把膚色從米白底色分出來（紅 - 藍 > 45），正面圖逐列量寬度、側面圖逐列量前後厚度，換成模型單位。
# 量的是「畫出來的樣子」，不是圖上寫的數字（標籤寫 2.5 頭身，量出來約 3.4）。
# 模型座標：腳底 z = 0，光頭頭頂 z = TOP（2.10，加上頭髮大約 2.24，跟現在的 char.glb 差不多高），面向 -Y，角色的左邊是 +X。
import json, sys
import numpy as np
from PIL import Image
from scipy import ndimage

SRC = sys.argv[1]
OUT = sys.argv[2] if len(sys.argv) > 2 else 'avatar3_spec.json'
TOP = 2.10

im = np.asarray(Image.open(SRC).convert('RGB')).astype(int)
mask = ((im[..., 0] - im[..., 2]) > 45) & (im[..., 0] > 150)
FRONT, SIDE = (100, 345), (530, 700)          # 正面、側面兩個人在圖上的左右範圍（像素）
def region(x0, x1):
    m = np.zeros_like(mask); m[100:575, x0:x1] = mask[100:575, x0:x1]
    holes = ndimage.binary_fill_holes(m) & ~m; hl, hn = ndimage.label(holes)   # 眼睛、眉毛是深色，補起來（只補小洞，兩腿中間那塊不補）
    for i in range(1, hn + 1):
        if (hl == i).sum() < 1500: m |= (hl == i)
    lab, n = ndimage.label(m); sizes = ndimage.sum(m, lab, range(1, n + 1))
    return lab == (1 + int(np.argmax(sizes)))  # 只留最大的一塊（人），去掉影子和雜點
F, S = region(*FRONT), region(*SIDE)
rows = np.where(F.any(1))[0]; y_top = int(rows.min())
y_gnd = int(np.where(F[:, 160:280].sum(1) > 60)[0].max())   # 腳底：兩隻腳都還在的最後一列
PX = TOP / (y_gnd - y_top)                    # 一個像素是多少模型單位
z = lambda y: round((y_gnd - y) * PX, 4)

def runs(row):
    xs = np.where(row)[0]
    if not len(xs): return []
    out, s, p = [], xs[0], xs[0]
    for x in xs[1:]:
        if x > p + 1: out.append((s, p)); s = x
        p = x
    out.append((s, p)); return [r for r in out if r[1] - r[0] >= 3]

# 頭的中心線：正面＝頭頂附近幾列的中點；側面＝頭最寬那幾列的中點（之後所有 y 都以這條線為 0）
cxF = float(np.mean([np.mean(runs(F[y])[0]) for y in range(y_top + 30, y_top + 60)]))
cxS = float(np.mean([np.mean(runs(S[y])[0]) for y in range(y_top + 40, y_top + 70)]))
X = lambda x: round((x - cxF) * PX, 4)
Y = lambda x: round((x - cxS) * PX, 4)        # 側面圖人朝左看：x 小 = 前面 = -Y

spec = {'source': 'Base Avatar v3.0 / 02_shared_base_body.jpg', 'px_per_unit': round(1 / PX, 2), 'top': TOP,
        'head_rows': [], 'torso_rows': [], 'leg_rows': [], 'arm_rows': [], 'foot_rows': []}

# ---- 頭：正面寬度（耳朵那幾列用上下補起來）＋側面前後 ----
chin = None
for y in range(y_top, y_top + 160):
    r = runs(F[y])
    if r and (r[0][1] - r[0][0]) < 34 and len(r) == 1 and y > y_top + 90: chin = y; break
ear0, ear1 = None, None
for y in range(y_top + 40, chin):
    r = runs(F[y]); w = max(b - a for a, b in r) if r else 0
    if len(r) > 1 or (r and r[0][1] - r[0][0] > 128): ear0 = ear0 or y; ear1 = y
spec['ear'] = {'z0': z(ear1), 'z1': z(ear0), 'out_x': X(min(a for y in range(ear0, ear1 + 1) for a, b in runs(F[y])))}
def skull_hw(y):
    r = [rr for rr in runs(F[y]) if rr[0] <= cxF <= rr[1]] or runs(F[y]); a, b = r[0]; return (b - a) / 2
hw_top = skull_hw(ear0 - 2); hw_bot = skull_hw(ear1 + 3)
for y in range(y_top, chin + 1):
    if ear0 - 2 <= y <= ear1 + 3:
        t = (y - (ear0 - 2)) / ((ear1 + 3) - (ear0 - 2)); hw = hw_top + (hw_bot - hw_top) * t ** 2.2   # 臉頰保持飽滿，下巴才收
    else: hw = skull_hw(y)
    rs = runs(S[y]); a, b = rs[0][0], rs[-1][1]
    spec['head_rows'].append([z(y), round(hw * PX, 4), Y(a), Y(b)])
spec['chin_z'] = z(chin)

# ---- 脖子到胯下：正面中間那一段（肩膀那幾列手臂黏在身上，用脖子到胸口的弧線補）；側面前後 ----
crotch = next(y for y in range(chin + 60, y_gnd) if len([r for r in runs(F[y]) if r[0] < cxF + 40 and r[1] > cxF - 40]) >= 2 and all(r[1] < cxF + 3 or r[0] > cxF - 3 for r in runs(F[y]) if r[0] < cxF + 40 and r[1] > cxF - 40))
arm_free = next(y for y in range(chin + 20, crotch) if len(runs(F[y])) >= 3)   # 手臂跟身體分開的第一列
neck_hw = min(skull_hw(y) for y in range(chin, chin + 14)); neck_end = chin + 14
chest_hw = [rr for rr in runs(F[arm_free + 2]) if rr[0] <= cxF <= rr[1]][0]; chest_hw = (chest_hw[1] - chest_hw[0]) / 2
for y in range(chin, crotch + 6):
    if y <= neck_end: hw = neck_hw
    elif y < arm_free + 2:
        t = (y - neck_end) / (arm_free + 2 - neck_end); hw = neck_hw + (chest_hw - neck_hw) * (1 - (1 - t) ** 2.4)   # 斜斜的小肩膀
    else:
        r = [rr for rr in runs(F[y]) if rr[0] <= cxF + 2 and rr[1] >= cxF - 2]
        hw = (r[0][1] - r[0][0]) / 2 if r else (max(b for a, b in runs(F[y]) if a < cxF + 60) - min(a for a, b in runs(F[y]) if b > cxF - 60)) / 2
    rs = runs(S[y]); a, b = rs[0][0], rs[-1][1]
    spec['torso_rows'].append([z(y), round(hw * PX, 4), Y(a), Y(b)])
# 肩膀：脖子到手臂分開之間，正面最外側的邊（手臂黏在身上那段），手臂的路徑從這裡開始
spec['shoulder_rows'] = [[z(y), X(max(b for a, b in runs(F[y])))] for y in range(neck_end, arm_free)]
spec['neck'] = {'z0': z(neck_end), 'z1': z(chin) + 0.06, 'r': round(neck_hw * PX, 4)}
spec['crotch_z'] = z(crotch)

# ---- 腿（取角色左腳＝圖的右邊那隻）：中心、半寬；側面兩隻腳疊在一起，用整段的前後 ----
foot_top = next(y for y in range(crotch + 60, y_gnd) if (runs(S[y])[-1][1] - runs(S[y])[0][0]) > 60)
for y in range(crotch, foot_top + 1):
    r = [rr for rr in runs(F[y]) if rr[0] > cxF - 4 and rr[0] < cxF + 40]
    if not r: continue
    a, b = r[0]; rs = runs(S[y])
    spec['leg_rows'].append([z(y), X((a + b) / 2), round((b - a) / 2 * PX, 4), Y(rs[0][0]), Y(rs[-1][1])])
# ---- 腳：側面看腳掌長度，正面看寬度 ----
for y in range(foot_top - 6, y_gnd + 1):
    rs = runs(S[y]); r = [rr for rr in runs(F[y]) if rr[1] > cxF + 4]
    if not rs or not r: continue
    a, b = r[0]
    spec['foot_rows'].append([z(y), X((a + b) / 2), round((b - a) / 2 * PX, 4), Y(rs[0][0]), Y(rs[-1][1])])

# ---- 腳的側面輪廓：從腳尖到腳跟，每一欄腳背的高度（腳踝以上是腿，不算） ----
cols = np.where(S[y_gnd - 45:y_gnd + 1].any(0))[0]
spec['foot_side'] = [[Y(x), z(int(np.argmax(S[y_gnd - 45:y_gnd + 1, x])) + y_gnd - 45)] for x in range(cols.min(), cols.max() + 1)]
# ---- 手臂（圖的右邊那隻＝角色左手）：從跟身體分開那列往下，每列的中心和半寬 ----
for y in range(arm_free, crotch + 30):
    r = [rr for rr in runs(F[y]) if rr[0] > cxF + 28]
    if not r: break
    a, b = r[-1]; spec['arm_rows'].append([z(y), X((a + b) / 2), round((b - a) / 2 * PX, 4)])
spec['arm_free_z'] = z(arm_free)
# 量出來的頭身比（頭頂到下巴算一個頭）
spec['heads_tall'] = round((y_gnd - y_top) / (chin - y_top), 2)
json.dump(spec, open(OUT, 'w'), indent=1)
print('頭身比', spec['heads_tall'], '頭高', round((chin - y_top) * PX, 3), '胯下 z', spec['crotch_z'], '手臂分開 z', spec['arm_free_z'],
      '列數', {k: len(v) for k, v in spec.items() if k.endswith('_rows')})
