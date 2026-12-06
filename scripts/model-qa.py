# 用 Blender 技能包（.claude/skills/blender-asset-qa）檢查一個 glb：穿面、浮空零件、法線、重複點、權重、材質
# 由 scripts/model-review.js 呼叫（要有 bpy：pip install bpy==5.3.0），也可以單獨跑：
#   python scripts/model-qa.py 模型.glb
# 最後一行印出 QA_JSON {...}
import json, os, sys
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '.claude', 'skills', 'blender-asset-qa', 'scripts'))
import qa_check  # noqa: E402

# 用法：python scripts/model-qa.py 模型.glb [Hair_x,Top_y,...]；給了零件清單就只檢查會同時出現的零件（換裝用的同類零件本來就疊在一起）
a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
src, parts = a[0], (a[1].split(',') if len(a) > 1 and a[1] else [])
FAMILY = ('Hair_', 'Top_', 'Face_', 'Acc_', 'Bottom_', 'Look_', 'Shoes_')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
# 平塗材質沒有貼圖、沒有展 UV，「UV 面積是 0」那一條不算（見 .claude/skills/README.md）
def top(o):
    while o.parent and o.parent.type != 'ARMATURE' and o.parent.parent: o = o.parent
    return o.name.split('.')[0]
keep = lambda o: not parts or top(o) in parts or (not top(o).startswith(FAMILY) and top(o) != 'Glasses')
obs = [o.name for o in bpy.context.scene.objects if o.type == 'MESH' and o.visible_get() and keep(o)]   # 匯入時拿來畫骨頭形狀的 Icosphere 不在場景裡，不算
res = qa_check.run(objects=obs, profile='game')
skip = lambda m: 'UV' in m or 'uv' in m
out = {'pass': not [e for e in res['errors'] if not skip(e)], 'errors': [e for e in res['errors'] if not skip(e)], 'warnings': res['warnings'] + ['（略過）' + e for e in res['errors'] if skip(e)]}
print('QA_JSON ' + json.dumps(out, ensure_ascii=False, default=str))
