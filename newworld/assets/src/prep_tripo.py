# Tripo（Mixamo 綁骨）模型 → 遊戲用 glb
# 用法：python prep_tripo.py <輸入.glb> <輸出.glb> [--tris 20000] [--tex 1024]
# 做的事：刪掉多餘物件、減面（權重跟 UV 會保留）、貼圖縮小、網格改名 Body、
#         加上掛點（mount_*）、用程式做 idle / walk / run 三個 1 秒動作（Mixamo 骨架）
import bpy, sys, math
from mathutils import Quaternion, Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
SRC, OUT = argv[0], argv[1]
def opt(k, d):
    return type(d)(argv[argv.index(k) + 1]) if k in argv else d
TRIS, TEX = opt('--tris', 20000), opt('--tex', 1024)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC, merge_vertices=True)  # 接縫處拆開的點先合起來，減面時貼圖才不會破
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
body = max((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: len(o.data.vertices))
for o in list(bpy.data.objects):
    if o.type == 'MESH' and o is not body: bpy.data.objects.remove(o)
body.name = body.data.name = 'Body'
mat = body.data.materials[0]; mat.name = 'body'

# ---- 放大到遊戲身高（2.15）：外框粗細是照模型原始單位算的，單位要跟其他模型一樣 ----
HEIGHT = opt('--height', 2.15)
zs = [(body.matrix_world @ v.co).z for v in body.data.vertices]
k = HEIGHT / (max(zs) - min(zs))
for o in bpy.context.selected_objects: o.select_set(False)
top = arm
while top.parent: top = top.parent
top.scale = [x * k for x in top.scale]
bpy.context.view_layer.update()
for o in (arm, body):
    o.select_set(True)
bpy.context.view_layer.objects.active = arm
mw = {o: o.matrix_world.copy() for o in (arm, body)}
for o in (arm, body): o.parent = None
for o in (arm, body): o.matrix_world = mw[o]
body.parent = arm; body.matrix_parent_inverse = arm.matrix_world.inverted()
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
for o in list(bpy.data.objects):
    if o.type == 'EMPTY': bpy.data.objects.remove(o)
print('scale', round(k, 3))

# ---- 清理 + 減面 ----
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
bpy.context.view_layer.objects.active = body
for o in bpy.context.selected_objects: o.select_set(False)
body.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.dissolve_degenerate(threshold=1e-6)
bpy.ops.object.mode_set(mode='OBJECT')
t0 = tris(body)
if t0 > TRIS:
    d = body.modifiers.new('dec', 'DECIMATE'); d.ratio = TRIS / t0 * 0.995; d.use_collapse_triangulate = True
    while body.modifiers[0] != d: bpy.ops.object.modifier_move_up(modifier='dec')
    bpy.ops.object.modifier_apply(modifier='dec')
print('tris', t0, '->', tris(body))

# ---- 貼圖重烤 ----
# Tripo 的 UV 切成幾百塊小碎片，縮小貼圖或遠看（mipmap）時相鄰碎片互相滲色，衣服上會出現亮點。
# 做法：重新展開成較大塊的 UV，把原貼圖的顏色烤到新的 TEX x TEX 貼圖上（周圍再往外補色）
def rebake():
    me = body.data
    old_uv = me.uv_layers[0]; old_uv.name = 'old'
    new_uv = me.uv_layers.new(name='UVMap')
    me.uv_layers.active = new_uv
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=0.01, area_weight=1.0)
    bpy.ops.uv.pack_islands(margin=0.004, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    src_img = next(n.image for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE')
    dst = bpy.data.images.new('body_color', TEX, TEX)
    nt = mat.node_tree
    # 烤的時候：自發光＝原貼圖（用舊 UV），輸出到新貼圖（新 UV）
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    keep = out.inputs['Surface'].links[0].from_socket if out.inputs['Surface'].links else None
    uvn = nt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'old'
    tsrc = nt.nodes.new('ShaderNodeTexImage'); tsrc.image = src_img
    em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(uvn.outputs['UV'], tsrc.inputs['Vector']); nt.links.new(tsrc.outputs['Color'], em.inputs['Color'])
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    tdst = nt.nodes.new('ShaderNodeTexImage'); tdst.image = dst
    for n in nt.nodes: n.select = False
    tdst.select = True; nt.nodes.active = tdst
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 1
    sc.render.bake.margin = 16; sc.render.bake.margin_type = 'EXTEND'
    for o in bpy.context.selected_objects: o.select_set(False)
    body.select_set(True); bpy.context.view_layer.objects.active = body
    bpy.ops.object.bake(type='EMIT')
    # 材質接回去：原本的節點改吃新貼圖、新 UV
    for n in (uvn, tsrc, em): nt.nodes.remove(n)
    if keep: nt.links.new(keep, out.inputs['Surface'])
    for n in nt.nodes:
        if n.type == 'TEX_IMAGE' and n.image == src_img:
            n.image = dst
            for l in list(n.inputs['Vector'].links): nt.links.remove(l)
    nt.nodes.remove(tdst)
    me.uv_layers.remove(me.uv_layers['old'])
    dst.pack()
    bpy.data.images.remove(src_img)
    print('rebaked', TEX)
if '--keep-uv' in argv:
    for img in bpy.data.images:
        if img.size[0] > TEX: img.scale(TEX, TEX)
        img.pack()
else:
    rebake()

# ---- 掛點 ----
MOUNTS = {'mount_head': 'Head', 'mount_face': 'Head', 'mount_back': 'Spine2', 'mount_chest': 'Spine2',
          'mount_waist': 'Hips', 'mount_hand.L': 'LeftHand', 'mount_hand.R': 'RightHand',
          'mount_foot.L': 'LeftFoot', 'mount_foot.R': 'RightFoot'}
B = lambda n: 'mixamorig:' + n
AW = arm.matrix_world
for mn, bn in MOUNTS.items():
    e = bpy.data.objects.new(mn, None); bpy.context.scene.collection.objects.link(e)
    e.parent = arm; e.parent_type = 'BONE'; e.parent_bone = B(bn)
    bone = arm.data.bones[B(bn)]
    off = {'mount_head': Vector((0, 0, 0.13)) * HEIGHT, 'mount_face': Vector((0, -0.12, 0.07)) * HEIGHT,
           'mount_back': Vector((0, 0.08, 0)) * HEIGHT, 'mount_chest': Vector((0, -0.07, 0)) * HEIGHT}.get(mn, Vector())
    world = AW @ bone.head_local + off
    e.matrix_world = __import__('mathutils').Matrix.Translation(world)

# ---- 動作 ----
ARMR = AW.to_3x3().inverted()
def local_q(pb, axis_world, ang):
    """世界座標的轉軸 → 骨頭自己的旋轉"""
    a = (ARMR @ Vector(axis_world)).normalized()
    R = pb.bone.matrix_local.to_3x3()
    q = Quaternion(a, ang)
    return (R.inverted() @ q.to_matrix() @ R).to_quaternion()
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
FPS = 30; bpy.context.scene.render.fps = FPS
arm.animation_data_create()
P = arm.pose.bones

def clip(name, fn, n=FPS):
    act = bpy.data.actions.new(name); act.use_fake_user = True
    arm.animation_data.action = act
    for f in range(n + 1):
        u = f / n
        for pb in P: pb.rotation_mode = 'QUATERNION'; pb.rotation_quaternion = Quaternion(); pb.location = Vector()
        for bn, axis, ang in fn(u):
            pb = P[B(bn)]; pb.rotation_quaternion = local_q(pb, axis, ang) @ pb.rotation_quaternion
        hip = fn.hip(u) if hasattr(fn, 'hip') else 0
        P[B('Hips')].location = (ARMR @ Vector((0, 0, hip)))  # 近似：骨頭空間位移
        for pb in P:
            pb.keyframe_insert('rotation_quaternion', frame=f + 1)
        P[B('Hips')].keyframe_insert('location', frame=f + 1)
    arm.animation_data.action = None

s = lambda u, ph=0: math.sin(2 * math.pi * (u + ph))
DEG = math.pi / 180
ARM_DOWN = 8 * DEG   # Tripo 的 A 字手臂稍微放下來

def idle(u):
    b = s(u)
    return [('Spine1', X, 1.2 * DEG * b), ('Head', X, -1.0 * DEG * b),
            ('LeftArm', Y, ARM_DOWN + 1.5 * DEG * b), ('RightArm', Y, -ARM_DOWN - 1.5 * DEG * b)]
def walker(amp_leg, amp_knee, amp_arm, bob, lean):
    def f(u):
        L, R = s(u), s(u, 0.5)
        kL, kR = max(0, s(u, 0.2)), max(0, s(u, 0.7))
        return [('LeftUpLeg', X, -amp_leg * L), ('RightUpLeg', X, -amp_leg * R),
                ('LeftLeg', X, amp_knee * kL), ('RightLeg', X, amp_knee * kR),
                ('LeftArm', X, -amp_arm * R), ('RightArm', X, -amp_arm * L),
                ('LeftArm', Y, ARM_DOWN + 4 * DEG), ('RightArm', Y, -ARM_DOWN - 4 * DEG),
                ('LeftForeArm', X, -10 * DEG - 6 * DEG * max(0, R)), ('RightForeArm', X, -10 * DEG - 6 * DEG * max(0, L)),
                ('Spine', X, -lean), ('Spine1', Z, 3 * DEG * L)]
    f.hip = lambda u: bob * abs(math.cos(2 * math.pi * u))
    return f
clip('idle', idle)
clip('walk', walker(24 * DEG, 40 * DEG, 22 * DEG, 0.012 * HEIGHT, 3 * DEG))
clip('run', walker(38 * DEG, 70 * DEG, 40 * DEG, 0.025 * HEIGHT, 10 * DEG))

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animation_mode='ACTIONS',
                          export_image_format='JPEG', export_jpeg_quality=88, export_yup=True)
print('wrote', OUT)
