# Blender 技能包（第三方）

這 8 個 `blender-*` 資料夾來自 [EL4CTEO/blender-skills](https://github.com/EL4CTEO/blender-skills)（MIT，授權見 `BLENDER-SKILLS-LICENSE`），
版本 v1.4.2，commit `9e2c3aa`（2026-12-04）。原樣複製，沒有改內容。

| 技能 | 用途 |
|---|---|
| blender-core | 入口：怎麼跑 bpy、5.x API 規則、分派到其他技能 |
| blender-character-rigging | 骨架、蒙皮權重檢查 |
| blender-clothing | 衣服貼身不穿模 |
| blender-hair-grooming | 頭髮、毛 |
| blender-stylized-npr | 卡通著色、描邊 |
| blender-game-optimization | 面數預算、LOD、draw call |
| blender-export-pipelines | 匯出 glb（網頁 / three.js） |
| blender-asset-qa | 交付前檢查（法線、浮空零件、權重、貼圖） |

## 需要 Blender 5.2 以上

我們的模型腳本（`newworld/assets/src/`）本來就用 **bpy 5.3**，符合需求。

雲端 thread 沒有 Blender 執行檔，用 pip 版 bpy：

```
python3 -m venv /tmp/bpyvenv && /tmp/bpyvenv/bin/pip install bpy==5.3.0
```

`blender-core/scripts/run_in_blender.py` 要找 `blender` 執行檔，雲端找不到，所以改成在同一支 Python 裡
先載入模型、再 import 技能腳本呼叫 `run()`：

```python
import sys, bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath="newworld/assets/char.glb")
sys.path.insert(0, ".claude/skills/blender-asset-qa/scripts")
import qa_check; print(qa_check.run())
```

ZS 本機（Windows + Blender MCP）照技能裡寫的 MCP 方式用即可。

## 已知結果（2026-12-06 用 char.glb 試過）

- `rig_check`：通過（16 根骨頭，權重都正常）。
- `qa_check`：會報「zero-area UV faces」。我們的模型是純色材質、沒有貼圖，UV 本來就沒展，這條可以忽略；
  之後如果要畫貼圖才需要處理。

## 更新

從上游重新複製這 8 個資料夾，更新上面的版本和 commit，並先看過 `scripts/` 有沒有新增網路、shell 或寫檔的程式碼。
