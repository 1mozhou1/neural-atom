# 全息探索 · 新元素（Hologram · New Element）

致敬《钢铁侠2》那一幕——Tony Stark 发现父亲藏的新元素线索。从始至终就**同一颗球**：远看是一颗密布颗粒的发光蓝球，**张开手掌放大**，镜头走进这颗球，颗粒逐一亮起——原来是 162 颗半透明青蓝电子 + 半透明细管织成的精美衣壳，像病毒电镜照片——"原来如此！"

纯前端，只需本地服务器（摄像头要求 localhost），零构建。

![badge](https://img.shields.io/badge/three.js-r147-blue) ![badge](https://img.shields.io/badge/mediapipe-tasks--vision-blue)

## 快速开始

摄像头必须跑在 localhost，用启动脚本一键起服务器 + 开浏览器：

```
start.cmd        (Windows 命令行 / 双击)
start.ps1        (PowerShell)
```

或手动：

```
python -m http.server 8000
# 浏览器打开 http://localhost:8000
```

**没有摄像头 / 权限被拒 / 模型加载失败** 时自动降级为纯动画（鼠标可操作），不会白屏。

## 玩法：缩放即探索

整个"探索"是一次**捏合放大**——缩放深度就是揭示深度：

| 状态 | 画面 | 探索感 |
|---|---|---|
| 收拢（t≈0） | 一颗**中等颗粒球**：密布暗弱蓝点的发光蓝球占画面约一半 + 外圈辉光，神秘自足 | "这球表面密密麻麻的东西是什么？" |
| 放大中 | 镜头走进这颗球，颗粒从球面里浮现、逐一亮起，单颗能量粒子看清 | "是活的……" |
| 揭示（t→1） | 空心衣壳：162 颗半透明青蓝能量粒子 + 玻璃细管均匀铺满，中间空心，像病毒电镜照片 | "原来如此！" |

> **相机随揭示推进**：张开手掌放大，镜头一起走进这颗球（z=80→30），电子从颗粒里渐亮浮现——揭示满时整颗空心衣壳几乎完整入画，162 颗半透明青蓝能量粒子 + 玻璃细管均匀铺满，像病毒电镜照片，正是托尼把原子放大看内部结构的镜头语言。**从头到尾就同一颗球，缩放只是倍率。**

| 手势 | 效果 |
|---|---|
| 单手水平/垂直移动 | 旋转结构 |
| **张开手掌** | **放大揭示**：镜头走进这颗球，电子渐亮浮现 |
| **捏合** | 缩小收拢：退回远观的颗粒球 |
| **双拳保持 0.5s** | 锁定衣壳 ⇄ 退回颗粒球（锁定后松手也能观赏） |
| 静止 6s 无手 | 旋转缓慢回正 |

**发现时刻**：揭示度首次拉满 → 背景微亮、相机推进，一行字"未命名 · 新元素"淡入。之后可反复收拢-放大重体验。

## 交互（鼠标，兜底）

拖拽旋转 · 滚轮驱动揭示 · 双击锁定/解锁衣壳 · 播放按钮自动演示（开→锁定→收→歇循环）· 重置按钮收拢回颗粒球。

## 原理

- **gesture.js**（零改动）：`@mediapipe/tasks-vision@0.10.18` HandLandmarker，`numHands:2` 双手检测。输出全局 `window.GESTURE`，含每手 `pinch`（0=张开/1=捏合）、`pinchLocked`、平滑位置 `sx/sy`。
- **atom.js**：视觉主角。`createAtom()` **单一均匀测地线球面笼**贯穿全程——细分二十面体 detail=3 → 162 节点 + 480 杆，半径 15，**无中心核心**；每个节点 = 一颗半透明青蓝电子（白核 core≈0.95 + 内晕 inner≈1.7 + 很淡的外云 outer≈2.6，三层 Additive Points 叠出软光粒子、错相呼吸，外晕刻意收敛保证颗颗分明），节点间用**水晶硬管**连接——手写 6 段圆柱模板 + 法线合并 480 根 = 1 draw call，MeshPhong 半透明材质 + 场景方向光，管体有明暗高光、像玻璃/水晶一样根根分明有体积感。整体观感像病毒电镜照片的空心衣壳。`setReveal(t)` 缩放深度即揭示深度：t=0 电子暗弱成"颗粒球"、t=1 渐亮成完整衣壳。含 `createStarfield()` 星尘背景 + **全息工作台氛围**（垂直扫描带左右扫过原子、背景同心目标光环、3 圈倾斜轨道能量环绕原子进动、背后网格墙、青色背景泛光）+ **细管内流动能量光点**（沿管单向流动，能量感）。
- **HUD 数据层**：左上元素参数面板（LATTICE 节点/杆数、REVEAL%、ENERGY 条、SCAN 状态）+ 右上系统状态（MODE/LOCK/HANDS）+ 四角全息框，等宽发光字体 + 面板扫描线动画，读数接状态机实时。
- **app.js**：探索状态机。`reveal≈1-pinch`（张开放大/捏合收拢）+ 平滑惯性；双拳 `fistsHold≥30` 帧沿触发 `locked` toggle；首次达满触发 `discovered` + 字幕 + 雾色微亮；**相机随揭示推进**（`CAM_FAR=80 → CAM_NEAR=30`，smoothstep 平滑）走进这颗球直到完整空心衣壳。

## 调试

| 参数 | 效果 |
|---|---|
| `?atom` | **独立打磨视图**：单独渲染原子 + 星尘，滚轮驱动 reveal（`window.setAtomReveal(t)` 可直接控制），无手势干扰 |
| `?debug` | 幽灵手驱动（无摄像头无头可复现）：手A 每 4s 张开/捏合循环驱动 reveal 振荡→发现；t>7s 手B 出现，t 8.0~8.8s 双拳锁定一次 |
| `?nohands=1` | 强制纯动画，验证降级分支 |

控制台 `window.__explore` 暴露 `{reveal, locked, discovered, setReveal(t)}` 供验证。

## 技术栈

- three.js r147（本地 `vendor/three.min.js`，file:// 友好）
- @mediapipe/tasks-vision（jsdelivr/unpkg 双 CDN 兜底）
- 原生 Canvas 光晕贴图 + AdditiveBlending 渲染

## 文件结构

```
neural-atom/
├── index.html      # 外壳：视频源(离屏) + 预览小窗 + 状态胶囊 + 发现字幕
├── style.css       # 全息蓝白基调 + 玻璃拟态
├── gesture.js      # MediaPipe 双手检测封装 → window.GESTURE（零改动）
├── atom.js         # createAtom() 单一球面笼+软光电子+细管 + setReveal(t) + 星尘 + ?atom 演示
├── app.js          # 探索状态机 + 手势映射 + 发现触发 + 渲染
├── start.cmd / start.ps1   # 本地服务器 + 开浏览器
└── vendor/three.min.js
```

## 调参

- `app.js` 手势常量：`ROT_Y=7.0` / `ROT_X=2.2`（手移旋转灵敏度，手全宽扫过约 1.1 圈）、`DEADZONE`、`FISTS_HOLD`（双拳触发帧数）、`IDLE_RESET_MS`、`REVEAL_EASE`（揭示平滑）；相机推进 `CAM_FAR=80`/`CAM_NEAR=30`（远观颗粒球约 40% 画面 / 推进到完整空心衣壳）
- `atom.js` 骨架：`createCageLayer` 的参数（半径/细分 detail、三层电子的尺寸/透明度、细管半径/配色/Phong 材质 specular·shininess·emissive）、`createAtom` 里 DirectionalLight/AmbientLight（水晶管明暗强度）、`setReveal` 内的渐亮透明度曲线（t=0 暗弱颗粒球 → t=1 满亮衣壳）

## 已知细节

- **必须 localhost**：`getUserMedia` 拒绝 file:// 与 http(非本机)。无摄像头自动降级。
- **MediaPipe 模型走 GCS**：国内网络可能加载失败，失败即降级纯动画。可自行下载 `hand_landmarker.task` 改 `gesture.js` 里的 `modelAssetPath` 为本地路径。
- 探索型手势只做大方向操作，识别精度低不影响体验——这是转型的核心。

## 与 neural-gesture / neural-graph 的关系

三兄弟：neural-graph（纯星云图谱）→ neural-gesture（手势揉捏星云）→ **neural-atom（手势缩放揭示分子骨架）**。前两个目录保持不动。

## License

MIT — 随意拿去玩。
