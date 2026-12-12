# Tripo「智慧拆分」的分件（FBX，幾十塊）＋ 同一個模型綁好骨的 glb → 分好件、綁好骨的 glb
# 用法：python tripo_parts.py <拆分.fbx> <綁骨.glb> <輸出.glb>
# 分組規則看每塊的位置（模型高度 0~1）：最大的頭頂那塊＝頭髮；下巴以上＝頭（臉、眼睛、耳朵）；
# 腳踝以下＝鞋；手腕以外＝手；腰以下＝褲子；其餘＝上衣。權重從綁骨模型複製（同一個模型拆的，位置一樣）
import bpy, sys
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
FBX, RIG, OUT = argv[:3]
NAMES = {'hair': 'Hair_tripo', 'head': 'Head', 'top': 'Top_tripo', 'hands': 'Hands_tripo', 'bottom': 'Bottom_tripo', 'shoes': 'Shoes_tripo'}

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=RIG)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
src = max((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: len(o.data.vertices))
for o in list(bpy.data.objects):
    if o.type == 'MESH' and o is not src: bpy.data.objects.remove(o)
before = set(bpy.data.objects)
bpy.ops.import_scene.fbx(filepath=FBX)
parts = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
for o in [o for o in bpy.data.objects if o not in before and o.type != 'MESH']: bpy.data.objects.remove(o)

def box(o):
    bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
    lo = Vector([min(v[i] for v in bb) for i in range(3)]); hi = Vector([max(v[i] for v in bb) for i in range(3)])
    return lo, hi, (lo + hi) / 2
zs = [z for o in parts for z in (box(o)[0].z, box(o)[1].z)]; Z0, H = min(zs), max(zs) - min(zs)
tris = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
hair = max((o for o in parts if (box(o)[1].z - Z0) / H > 0.97), key=tris)
def group(o):
    lo, hi, c = box(o); z = (c.z - Z0) / H; x = abs(c.x) / H
    if o is hair: return 'hair'
    if z > 0.74: return 'head'
    if z < 0.12: return 'shoes'
    if x > 0.15 and z < 0.52: return 'hands'
    if z < 0.45: return 'bottom'
    return 'top'
groups = {}
for o in parts: groups.setdefault(group(o), []).append(o)
out = []
for g, objs in groups.items():
    print(g, len(objs), sum(tris(o) for o in objs))
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.name = o.data.name = NAMES[g]
    # 權重：從綁骨模型照最近的面複製
    for vg in src.vertex_groups: o.vertex_groups.new(name=vg.name)
    dt = o.modifiers.new('w', 'DATA_TRANSFER'); dt.object = src
    dt.use_vert_data = True; dt.data_types_verts = {'VGROUP_WEIGHTS'}; dt.vert_mapping = 'POLYINTERP_NEAREST'
    dt.layers_vgroup_select_src = 'ALL'; dt.layers_vgroup_select_dst = 'NAME'
    bpy.ops.object.modifier_apply(modifier='w')
    mw = o.matrix_world.copy(); o.parent = arm; o.matrix_world = mw
    am = o.modifiers.new('Armature', 'ARMATURE'); am.object = arm
    out.append(o)
bpy.data.objects.remove(src)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_image_format='JPEG')
print('wrote', OUT, [o.name for o in out])
