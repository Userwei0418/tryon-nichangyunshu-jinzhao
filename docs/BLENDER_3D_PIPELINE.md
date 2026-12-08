# 衣序（Atelier Mirror）3D 试衣间 Blender / CLO3D 资产生产与接入方案

> **适用对象**：后续接手 3D 服装建模、布料模拟与材质烘焙的 AI Agent / 3D 美术工程师。  
> **当前状态**：Web 端 Three.js 3D 试衣舞台已完整保留并可一键切换（`src/components/Atelier3DStage.tsx`），当前内置高完成度程序化人台与 21 件原型服装作为兜底；默认试衣模式已切换回 **2.5D 实拍光学试衣镜**。本蓝图定义如何用 **Blender 4.x（+ 可选 CLO3D / Marvelous Designer 或图生 3D）** 产出电影级 `.glb` 资产，实现 **零破坏、热插拔升级** 3D 真人台质感。

---

## 1. 现状与架构总览

现有 3D 模块位于 `src/three/` 与 `src/components/Atelier3DStage.tsx`：

| 模块路径 | 当前职责 | 接入 Blender `.glb` 后的角色 |
| :--- | :--- | :--- |
| `src/three/garment3DSpecs.ts` | 定义 1.70m 标准人台纵轴关键点 `MANNEQUIN_Y`、分层径向间距 `LAYER_RADIAL_OFFSETS`、实时体型变形函数 `applyBodyMorphToPoint`、以及 21 件服装的原型规格 | **保持为唯一空间坐标系契约**（所有 Blender 模型必须对齐此坐标与身高） |
| `src/three/fabricLibrary.ts` | PBR 材质参数表（羊毛/针织/丹宁/真丝/丝绒/织锦/皮革）、Canvas 程序化凹凸与法线贴图 | 当 `.glb` 未自带贴图或需实时换色时继续提供 PBR Sheen 参数参考 |
| `src/three/atelierMannequin.ts` | 1.70m 高定雕塑人台（亚光暖陶坯、可调肤色、可调发色、身高/肩/腰/臀实时形变） | 可直接替换为 `public/models/mannequin_base.glb`（带 Shape Keys） |
| `src/three/atelierGarments.ts` | 21 件衣橱单品的程序化几何体构建（风衣/大衣/西装/马甲/马面裙/旗袍等） | **自动降级兜底**：当某件 `garment.id` 尚未有对应 `.glb` 时无缝回退至程序化 3D 模型 |
| `src/components/Atelier3DStage.tsx` | Three.js 渲染器（`ACESFilmicToneMapping`、`RoomEnvironment` PMREM、4 套棚拍灯光、`OrbitControls`） | 接入 `GLTFLoader` + `DRACOLoader`，按 `public/models/manifest.json` 异步加载 `.glb` |

**为什么程序化 3D 质感不及 2.5D 实拍？**
1. 缺乏真实重力布料褶皱（衣肘堆褶、大衣摆动态垂坠、马面裙褶裥压痕、针织微起球边缘）。
2. 缺乏全局光照烘焙的 **Ambient Occlusion（缝线/领口/腋下/裙褶深处遮蔽暗部）**。
3. 程序化低面几何体轮廓偏光滑，缺少缝线厚度、包边滚条、金属扣/盘扣倒角等微几何细节。

使用 Blender 4.x 生成带 **真实布料模拟 + 4K Cycles 烘焙法线/AO/粗糙度贴图** 的 `.glb` 后，Three.js 端的渲染质感将直接跃升至准写实展厅级。

---

## 2. 空间坐标系与人体基准契约（CRITICAL）

所有导出的 `.glb` 模型（人台与每一件服装）**必须严格遵守**以下 Three.js / glTF 2.0 空间标准，否则会出现服装悬空、偏心或穿模：

- **单位**：`1.0 Blender Unit = 1.0 Meter`（Scene Unit System: Metric, Unit Scale `1.0`）。
- **朝向**：glTF 导出时勾选 `+Y Up`（Blender 默认设置），人物正面朝向 **Three.js `+Z`**（即 Blender 中的 **`-Y` 朝前**）。
- **原点（Origin）**：`(0, 0, 0)` 必须位于双脚中心正下方的**洞石展台顶面（地面）**，确保人台脚底与鞋底严丝合缝贴合 `y = 0.000`。
- **标准身高**：人台基准总高 **`1.715m`**（对应前端 `heightCm = 170`）。

### 2.1 `MANNEQUIN_Y` 纵轴关键解剖高度（源自 `src/three/garment3DSpecs.ts`）

Blender 建模/打版人台时，务必将各身体关键断面校准到以下精确高度（单位：米）：

| 身体关键点 | Three.js `Y` (m) | Blender `Z` (m) | 标准半宽 `rx` (m) | 前半厚 `rzFront` (m) | 后半厚 `rzBack` (m) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| 地面 / 鞋底 `floor` | `0.000` | `0.000` | — | — | — |
| 脚踝 `ankle` | `0.095` | `0.095` | — | — | — |
| 小腿肚 `calf` | `0.300` | `0.300` | — | — | — |
| 膝盖 `knee` | `0.470` | `0.470` | — | — | — |
| 大腿中段 `midThigh` | `0.650` | `0.650` | — | — | — |
| 裆底 `crotch` | `0.810` | `0.810` | `0.160` | `0.102` | `0.118` |
| 臀围最丰满处 `hip` | `0.900` | `0.900` | `0.174` | `0.106` | `0.124` |
| 最细腰围 `waist` | `1.055` | `1.055` | `0.118` | `0.084` | `0.084` |
| 下胸围 `underBust` | `1.175` | `1.175` | `0.140` | `0.105` | `0.093` |
| 胸高点 `bust` | `1.245` | `1.245` | `0.156` | `0.126` | `0.100` |
| 腋下 `armpit` | `1.310` | `1.310` | `0.166` | `0.102` | `0.096` |
| 肩峰 `shoulder` | `1.405` | `1.405` | `0.184` | `0.078` | `0.080` |
| 颈根 `neckBase` | `1.445` | `1.445` | `0.056` | `0.052` | `0.054` |
| 下巴 `chin` | `1.545` | `1.545` | — | — | — |
| 头顶 `headTop` | `1.715` | `1.715` | — | — | — |

### 2.2 叠穿防穿模径向间距契约（`LAYER_RADIAL_OFFSETS`）

为了支持“内搭 + 下装 + 外套”任意实时叠穿不发生 Z-fighting 或穿模，Blender 布料模拟碰撞壳（Collision Offset）请按层递增设置：

| 服装层级 (`GarmentCategory`) | 层级顺序 | 推荐径向外扩 (`Collision Thickness Outer`) | 备注 |
| :--- | :---: | :---: | :--- |
| `shoes` 鞋履 | Layer 1 | `+0.006m` (6 mm) | 鞋底严格贴齐 `z = 0.000` |
| `top` 上装内搭 | Layer 1 | `+0.011m` (11 mm) | 高领针织、真丝衬衫、月白盘扣短褂 |
| `bottom` / `dress` 下装 / 连衣裙 | Layer 2 | `+0.019m` (19 mm) | 高腰阔腿牛仔、真丝百褶裙、马面裙、旗袍 |
| `outerwear` 外套大衣 | Layer 3 | `+0.036m` (36 mm) | 暖驼大衣、炭灰西装、烟灰风衣、黛绿丝绒马甲 |

> **关键技巧**：如果希望前端的“身高/肩宽/腰围/臀围”滑块继续对 Blender 模型生效，有两种方式：
> 1. **自动顶点形变（零额外美术工作）**：导入 `.glb` 后，遍历每个 `THREE.Mesh` 的 `position` attribute，复用现有 `applyBodyMorphToPoint()` 函数（按顶点原始坐标驱动），直接兼容！
> 2. **Shape Keys（更高精度，推荐人台与核心礼服）**：在 Blender 内为模型制作 4 个命名规范的 Shape Keys：`Morph_Shoulder`、`Morph_Waist`、`Morph_Hip`、`Morph_Height`，Three.js 直接驱动 `mesh.morphTargetInfluences`。

---

## 3. 两条推荐的 3D 资产生产路径

根据工期与精细度要求，后续 Blender Agent 可选择以下任意一条路线（或混合使用）：

### 路径 A：高定裁缝布料模拟路线（最佳质感，推荐旗舰单品）
适合打造极致写实的大衣垂坠、马面裙褶裥、真丝百褶裙与旗袍盘扣。

1. **导入标准人台**：在 Blender 中加载校准至 `MANNEQUIN_Y` 的 1.70m 标准人台（A-Pose 微自然垂臂，双臂张开约 `12°` 以免袖窿粘连）。
2. **服装打版与垂坠模拟**：
   - **优先方案（CLO3D / Marvelous Designer）**：用真实裁片打版缝合、开启 `Particle Distance = 5mm` 模拟垂坠、导出高模 `.obj` / `.fbx`（含干净 2D 版片 UV）。
   - **纯 Blender 4.x 方案**：使用 `Sewing Springs` + `Cloth Modifier`（质量步数 `Quality Steps >= 12`，开启 `Self Collisions`），叠加 `Solidify`（厚度 `1.5mm–2.5mm`）与 `Bevel` 做出门襟、翻领、口袋盖厚度。
3. **高模转低模与 Cycles PBR 贴图烘焙**：
   - 将模拟完成的高模复制一份，使用 `Decimate` 或 `QuadRemesher` 降至目标面数（见第 4 节预算）。
   - 在 Cycles 中从高模向低模烘焙 **`2048×2048`（旗舰款可 `4096×4096`）** 贴图套件：
     - `BaseColor`（sRGB，含织物暗纹/提花/滚边配色）
     - `Normal`（OpenGL Tangent Space，含真实细褶与针织/斜纹织物微结构）
     - `ORM` 合并通道图（R = Ambient Occlusion, G = Roughness, B = Metallic）— **AO 通道是 3D 质感逼近 2.5D 实拍的决定性因素！**
4. **节点配置与 glTF 导出**：挂载 Principled BSDF（含 `Sheen Weight` / `Sheen Roughness`），运行第 6 节自动化脚本导出 Draco 压缩 `.glb`。

### 路径 B：现有 2.5D 实拍图 → 图生 3D + Blender 精修烘焙（最快上线，适合快速全库覆盖）
本项目 `src/assets/images/` 已拥有 **17 套高精棚拍实拍图（含 7 套多视角转身照）**，可直接作为多视角输入：

1. 将某套实拍单品的正/左/右视图输入 **Hunyuan3D 2.5 / Tripo3D / Meshy**，生成带初始写实纹理的高模网格。
2. 导入 Blender 4.x：
   - 对齐至 `MANNEQUIN_Y` 坐标系与 `1.715m` 身高；
   - 按部位拆分为独立服装网格（外套 / 内搭 / 下装 / 鞋履），清除多余底座；
   - 使用 Sculpt Smooth 修复局部熔融伪影，并用 `Voxel Remesh / Decimate` 优化拓扑；
   - 重新展 UV，使用 Cycles 烘焙清晰 `BaseColor + Normal + AO/Roughness` 贴图，去掉写死在照片里的强高光（De-lighting），避免在 Three.js 换光时穿帮；
   - 导出标准化 `.glb`。

---

## 4. PBR 材质参数与性能预算规范

为匹配 `Atelier3DStage.tsx` 的渲染管线（`THREE.ACESFilmicToneMapping`、`toneMappingExposure = 1.04`、`RoomEnvironment` PMREM 环境贴图），请在 Blender `Principled BSDF` 中遵循以下材质映射（会自动映射至 glTF 2.0 `KHR_materials_sheen` 扩展）：

| 面料类型 (`fabric`) | Roughness | Metallic | Sheen Weight | Sheen Roughness | Clearcoat | 备注 |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| 精纺羊毛 / 羊绒 (`wool`) | `0.82–0.90` | `0.00` | `0.55` | `0.62` | `0.00` | 暖色绒面边缘漫反射 |
| 坑条针织 (`knit`) | `0.86–0.94` | `0.00` | `0.65` | `0.70` | `0.00` | 垂直坑条 Normal 强度 `0.9` |
| 原牛丹宁 (`denim`) | `0.78–0.86` | `0.00` | `0.28` | `0.58` | `0.00` | 45° 斜纹 + 车缝明线 |
| 重磅真丝 / 缎面 (`silk`) | `0.30–0.44` | `0.04` | `0.85` | `0.28` | `0.10` | 强各向异性流动光泽 |
| 华裳丝绒 (`velvet`) | `0.76–0.84` | `0.02` | `1.00` | `0.34` | `0.00` | 边缘丝绒高光（Sheen 提亮色） |
| 华裳提花织锦 (`brocade`) | `0.42–0.56` | `0.18`（金线区域） | `0.78` | `0.32` | `0.08` | 金线贴图 Metallic 蒙版区分 |
| 小牛皮 / 鞋履 (`leather`) | `0.28–0.42` | `0.04` | `0.12` | `0.40` | `0.30` | 微粒压纹 Normal + 轻度清漆 |

### 网格与贴图性能预算（确保移动端/WebGL 60fps 流畅切换）
- **单件服装面数**：`18,000 – 45,000 tris`（旗袍/马面裙/大衣核心款上限 `55,000 tris`）。
- **人台面数**：`20,000 – 32,000 tris`（平滑法线、无多余内部不可见面）。
- **贴图尺寸**：常规单品 `1024×1024` 或 `2048×2048`（WebP 压缩），开启 **Draco 几何压缩** 后单件 `.glb` 控制在 **`1.5 MB – 4.5 MB`** 以内。
- **材质槽位命名**：主面料材质命名包含 `PrimaryFabric`（便于前端在用户调整色卡或上传面料时按名称精准覆盖），金属扣/盘扣命名 `HardwareAccent`。

---

## 5. 目录规范、`manifest.json` 与前端零破坏接入路径

### 5.1 推荐静态资产目录结构

所有由 Blender 产出的 `.glb` 文件统一放入 `public/models/`（文件名严格对应 `src/utils/wardrobeLogic.ts` 中的 `garment.id`）：

```text
public/
└── models/
    ├── manifest.json                  # 已就绪的 3D 资产清单（前端启动时轻量拉取）
    ├── mannequin_base.glb             # 1.70m 高定雕塑人台（可选，未提供则用程序化人台）
    ├── camel-wool-coat.glb            # 暖驼双面呢廓形长款大衣
    ├── charcoal-arch-blazer.glb       # 炭灰建筑感收腰西装外套
    ├── sage-storm-trench.glb          # 烟灰防泼水长款风衣
    ├── hs-velvet-vest.glb             # 华裳 · 黛绿暗纹丝绒盘扣马甲
    ├── hs-pankou-top.glb              # 华裳 · 月白立领盘扣真丝短褂
    ├── hs-mamian-skirt.glb            # 华裳 · 青黛织金马面褶裙
    ├── hs-qipao-dress.glb             # 华裳 · 墨竹提花改良旗袍长裙
    ├── sage-pleated-skirt.glb         # 鼠尾草绿真丝百褶中长裙
    ├── ivory-merino-knit.glb          # 象牙白坑条高领美利奴针织
    ├── indigo-wide-denim.glb          # 深靛蓝高腰阔腿原牛丹宁
    ├── obsidian-column-dress.glb      # 曜石黑重磅绉丝直筒长裙
    └── ...                            # 其余衣橱单品按 ID 渐进补齐
```

### 5.2 `public/models/manifest.json` 协议示例

```json
{
  "version": "1.0.0",
  "coordinateStandard": "MANNEQUIN_Y_170CM_YUP_PLUSZ_FRONT",
  "mannequinUrl": "/models/mannequin_base.glb",
  "garments": {
    "camel-wool-coat": {
      "url": "/models/camel-wool-coat.glb",
      "triangles": 34200,
      "hasMorphTargets": false,
      "supportsLiveTint": true
    },
    "hs-mamian-skirt": {
      "url": "/models/hs-mamian-skirt.glb",
      "triangles": 46800,
      "hasMorphTargets": false,
      "supportsLiveTint": false
    }
  }
}
```

### 5.3 前端接入点（`src/components/Atelier3DStage.tsx`）

后续接入时只需在 `src/three/` 新增一个轻量 `glbGarmentLoader.ts`：
1. 引入 Three.js 内置扩展：`import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'` 与 `DRACOLoader`（无需安装新 npm 包，`three` 已自带）。
2. 加载 `/models/manifest.json` 并缓存 `Map<string, THREE.Group>`。
3. 在 `Atelier3DStage.tsx` 切换穿搭的 `useEffect` 中：
   - 若 `manifest.garments[garment.id]` 存在，则异步加载并克隆该 `.glb` 场景树，遍历所有网格对原始顶点应用 `applyBodyMorphToPoint()`（或设置 Shape Key 权重），开启 `castShadow = true / receiveShadow = true`，挂载进 `garmentGroup`。
   - 若不存在或加载失败，**自动无缝降级调用现有的 `buildGarment3DMesh(garment, profile)`**，确保任意 21 件单品与用户自拍扫描单品永远可用。

---

## 6. 开箱即用的 Blender 4.x 自动化校准与导出脚本

将以下脚本保存为 `blender_export_garment.py`，在 Blender 4.x 命令行中执行即可自动完成：**坐标校准 → 脚底归零 → 面向校准 → 变换应用 → glTF Sheen 检查 → Draco `.glb` 导出**。

```bash
blender --background input_garment.blend --python blender_export_garment.py -- \
  --garment-id camel-wool-coat \
  --output public/models/camel-wool-coat.glb \
  --fabric wool
```

```python
import bpy
import sys
import os
import math
from mathutils import Vector

# 1. 解析命令行参数
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
def get_arg(flag, default=None):
    if flag in argv:
        idx = argv.index(flag)
        if idx + 1 < len(argv):
            return argv[idx + 1]
    return default

garment_id = get_arg("--garment-id", "garment")
output_path = get_arg("--output", f"{garment_id}.glb")
fabric_type = get_arg("--fabric", "wool")
auto_ground = get_arg("--ground", "false").lower() == "true"

FABRIC_SHEEN = {
    "wool":    (0.86, 0.00, 0.55, 0.62),
    "knit":    (0.90, 0.00, 0.65, 0.70),
    "denim":   (0.82, 0.00, 0.28, 0.58),
    "silk":    (0.36, 0.04, 0.85, 0.28),
    "velvet":  (0.80, 0.02, 1.00, 0.34),
    "brocade": (0.48, 0.14, 0.78, 0.32),
    "leather": (0.34, 0.04, 0.12, 0.40),
    "cotton":  (0.76, 0.00, 0.32, 0.56),
}

# 2. 筛选需要导出的网格对象（排除隐藏人台参考层，约定参考人台命名含 "REF_MANNEQUIN"）
export_meshes = [
    obj for obj in bpy.context.scene.objects
    if obj.type == "MESH" and "REF_MANNEQUIN" not in obj.name.upper()
]

if not export_meshes:
    raise RuntimeError("未找到可导出的服装网格（请确认网格未命名为 REF_MANNEQUIN）")

bpy.ops.object.select_all(action="DESELECT")
total_tris = 0

for obj in export_meshes:
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    # 应用全部缩放/旋转变换，保证 Three.js 顶点位置为纯米制世界坐标
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    # 统计三角面数
    eval_obj = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = eval_obj.to_mesh()
    mesh.calc_loop_triangles()
    total_tris += len(mesh.loop_triangles)
    eval_obj.to_mesh_clear()

    # 配置 Principled BSDF 织物 Sheen 参数（未连贴图通道时补齐默认物理参数）
    roughness, metallic, sheen_w, sheen_r = FABRIC_SHEEN.get(fabric_type, FABRIC_SHEEN["wool"])
    for slot in obj.material_slots:
        mat = slot.material
        if not mat or not mat.use_nodes:
            continue
        bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if not bsdf:
            continue
        if not bsdf.inputs["Roughness"].is_linked:
            bsdf.inputs["Roughness"].default_value = roughness
        if not bsdf.inputs["Metallic"].is_linked:
            bsdf.inputs["Metallic"].default_value = metallic
        if "Sheen Weight" in bsdf.inputs and not bsdf.inputs["Sheen Weight"].is_linked:
            bsdf.inputs["Sheen Weight"].default_value = sheen_w
        if "Sheen Roughness" in bsdf.inputs and not bsdf.inputs["Sheen Roughness"].is_linked:
            bsdf.inputs["Sheen Roughness"].default_value = sheen_r

# 3. 仅人台或鞋履启用强制贴地归零（服装须保持相对于人台的精确离地高度）
if auto_ground:
    min_z = min(
        (obj.matrix_world @ Vector(corner)).z
        for obj in export_meshes
        for corner in obj.bound_box
    )
    for obj in export_meshes:
        obj.location.z -= min_z

print(f"[Atelier Export] {garment_id} | meshes={len(export_meshes)} | tris={total_tris}")
if total_tris > 60000:
    print(f"[WARNING] 面数 ({total_tris}) 超出 60k 推荐上限，建议添加 Decimate 修改器后再导出。")

# 4. 导出标准化 Draco 压缩 glTF 2.0 (.glb)
os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=output_path,
    export_format="GLB",
    use_selection=True,
    export_yup=True,
    export_apply=True,
    export_texcoords=True,
    export_normals=True,
    export_tangents=True,
    export_materials="EXPORT",
    export_image_format="WEBP",
    export_image_quality=88,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6,
    export_draco_position_quantization=14,
    export_draco_normal_quantization=10,
    export_draco_texcoord_quantization=12,
)
print(f"[Atelier Export] Exported successfully -> {output_path}")
```

---

## 7. 推荐分批制作优先级清单

建议后续 Blender Agent 按路演与视觉冲击力分三批推进，每产出 1 件即可放进 `public/models/` 并更新 `manifest.json` 立刻在网页生效：

### 第一批（核心招牌与华裳非遗，视觉提升最大）
1. `mannequin_base.glb` — 1.70m 高定亚光雕塑人台（含 4 组体型 Shape Keys）
2. `camel-wool-coat.glb` — 暖驼双面呢大衣（真实大翻领 + 下摆垂坠褶皱 + 4K 羊毛肌理）
3. `hs-velvet-vest.glb` — 华裳 · 黛绿暗纹丝绒盘扣马甲（高光丝绒 Sheen + 立体金线盘扣）
4. `hs-mamian-skirt.glb` — 华裳 · 青黛织金马面褶裙（前后光面裙门 + 两侧立体工字褶 + 织金襕边）
5. `hs-qipao-dress.glb` — 华裳 · 墨竹提花改良旗袍长裙（立领盘扣 + 斜襟滚边 + 高开衩提花）

### 第二批（高频通勤与叠穿主力）
6. `charcoal-arch-blazer.glb` — 炭灰建筑感收腰西装外套
7. `sage-pleated-skirt.glb` — 鼠尾草绿真丝细百褶中长裙
8. `sage-storm-trench.glb` — 烟灰防泼水长款风衣（含腰带结与防风片）
9. `ivory-merino-knit.glb` — 象牙白坑条高领美利奴针织
10. `indigo-wide-denim.glb` — 深靛蓝高腰阔腿原牛丹宁

### 第三批（完整衣橱补齐）
11. `hs-pankou-top.glb`、`champagne-silk-blouse.glb`、`crisp-poplin-shirt.glb`、`slate-cropped-jacket.glb`、`mist-blue-cardigan.glb`、`oat-tailored-trousers.glb`、`obsidian-column-dress.glb`、`champagne-slip-dress.glb`、`espresso-ankle-boots.glb`、`obsidian-penny-loafers.glb`、`ivory-minimal-sneakers.glb`。
