# Tripo 模型切成可換的分件（頭、上衣、手、褲子、鞋子）。試作版。
# 用法：python split_outfit.py <prep_tripo 輸出的.glb> <輸出.glb> [拉開距離，只用來看]
import bpy, bmesh, sys
from mathutils import Vector
argv = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:]
SRC, OUT, EXPL = argv[0], argv[1], float(argv[2]) if len(argv) > 2 else 0
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); body = bpy.data.objects['Body']
AW = arm.matrix_world
J = lambda n, tail=False: AW @ (arm.data.bones['mixamorig:' + n].tail_local if tail else arm.data.bones['mixamorig:' + n].head_local)
neck = J('Neck'); head = J('Head')
z_neck = (neck.z * 0.35 + head.z * 0.65)
z_waist = J('Hips').z - 0.02 * 2.15
z_ankle = 0.125 * 2.15   # 褲管下緣、靴子開始露出的高度
cuts = [('neck', Vector((0, 0, z_neck)), Vector((0, 0, 1))), ('waist', Vector((0, 0, z_waist)), Vector((0, 0, 1))),
        ('ankle', Vector((0, 0, z_ankle)), Vector((0, 0, 1)))]
for side in ('Left', 'Right'):
    e, w = J(side + 'ForeArm'), J(side + 'Hand')
    d = (w - e).normalized(); cuts.append(('wrist' + side, w - d * 0.015 * 2.15, d))
print({k: tuple(round(x, 3) for x in p) for k, p, n in cuts})
MW = body.matrix_world; MI = MW.inverted()
bm = bmesh.new(); bm.from_mesh(body.data)
for name, p, n in cuts:
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=MI @ p, plane_no=(MI.to_3x3().transposed() @ n).normalized(), dist=1e-5)
def region(f):
    c = MW @ f.calc_center_median()
    for side, sx in (('Left', 1), ('Right', -1)):
        e, w = J(side + 'ForeArm'), J(side + 'Hand')
        d = (w - e).normalized()
        t = (c - (w - d * 0.015 * 2.15)).dot(d); r = (c - w - d * (c - w).dot(d)).length
        if t > 0 and t < 0.2 * 2.15 and r < 0.075 * 2.15: return 'Hands'   # 手腕切線之後、離前臂軸線不遠的才算手
    if c.z > z_neck: return 'Head'
    if c.z < z_ankle: return 'Shoes'
    if c.z < z_waist: return 'Bottom_trousers'
    return 'Top_jacket'
parts = {}
for f in bm.faces: parts.setdefault(region(f), []).append(f.index)
bm.to_mesh(body.data); bm.free()
for pn, idx in parts.items():
    o = body.copy(); o.data = body.data.copy(); o.name = o.data.name = pn
    bpy.context.scene.collection.objects.link(o)
    b2 = bmesh.new(); b2.from_mesh(o.data); b2.faces.ensure_lookup_table()
    keep = set(idx); bmesh.ops.delete(b2, geom=[f for f in b2.faces if f.index not in keep], context='FACES')
    b2.to_mesh(o.data); b2.free()
    if EXPL:
        off = {'Head': 3, 'Top_jacket': 1.5, 'Hands': 1.5, 'Bottom_trousers': 0, 'Shoes': -1.5}[pn] * EXPL
        o.modifiers.clear(); o.parent = None; o.location.z += off
    print(pn, len(o.data.polygons))
bpy.data.objects.remove(body)
if EXPL: bpy.data.objects.remove(arm)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animation_mode='ACTIONS')
