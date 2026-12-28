# 手绘插画动画 · Visual Coding SVG 与动画 · 专家

**一道完整的「手绘插画动画」Visual Coding 题**：像真实委托一样的三轮需求、可追溯的输入素材、可运行的参考成品、24 条是 / 否的验收 rubric，外加一整套可复现的验证。

选题：虚构茶饮品牌**春山茶事**的节气专题页——**立春 · 山峦茶园 / 谷雨 · 屋檐听雨 / 立夏 · 溪桥荷风**，三幅由代码绘制的 SVG 插画随滚动一笔一笔画出来。

![立春一幅从空白重播到画完（真实页面录屏，APNG，约 6 fps）](05_verification/demo/demo_scene1_replay.png)

> 上图是动图（APNG）：浏览器与 GitHub 里直接播放，不支持 APNG 的看图软件显示第一帧。录制时关闭了纸纹叠层以控制体积；纸纹见下方静态截图。

## 先看图

| | |
|---|---|
| ![分镜 12 拍拼图](05_verification/screenshots/storyboard_12_beats.png) | ![立夏 · 溪桥荷风 画完](05_verification/capture/page_scene3_done.png) |
| **分镜 12 拍**：每拍画到 92 % 时的真实页面截图（3 幅 × 4 拍），下附两种画幅与静态叙事版 | **页面**：1440×900，粘性舞台 = 画幅 + 字幕带（拍号 / 拍题 / 文案 / 控件） |
| ![立春构图概念图](02_inputs/mockups/concept_lichun.png) | ![叙事页流程版式图](02_inputs/mockups/narrative.png) |
| **构图概念图**：四个视差层、主体、安全区、1:1 裁切线、每拍第一笔的位置 | **版式参考图**：首屏、三个 400vh 场景段的入场 / 钉住 / 离场、时间轴与视差 |

更多：`02_inputs/mockups/concept_guyu.png`、`concept_lixia.png`、`scene_three.png`；`05_verification/screenshots/scene_*_static.png`（三个 SVG 独立打开）；`05_verification/capture/page_*.png`（十个滚动位置 × 16:9 / 1:1 / 减少动态效果）。

## 它是什么

- **三幅手绘风 SVG**（`02_inputs/scenes/`）：1600×900，各 ≤ 40 KB，只有令牌色，带 `feTurbulence` 纸纹，可独立用 `<img>` 显示；四个视差层（`data-layer` / `data-depth`），每条路径标了分镜拍号（`data-b`）与错峰（`data-d`），主体标了 `data-subject`。全部由 `make_scenes.mjs` 生成，逐字节可复现。
- **一个滚动叙事页**（`03_reference/`）：原生 HTML + CSS + 少量 TypeScript，运行时零依赖。描边绘制（ease-out cubic + 错峰）、滚动 / 指针视差、9 类循环微动、8 fps 三帧手绘抖动、粘性舞台的场景切换、重播 / 跳过、键盘与 `#scene=N`、减少动态效果的静态叙事版。时间轴是纯函数模块，Node 里直接单测。
- **验证**（`05_verification/`）：19 个单元测试、5 个文件检查脚本、22 项无头浏览器功能检查、帧率与 LCP 实测、十个位置的截图、分镜拼图、录屏动图。

## 快速开始

```bash
cd 03_reference
npm ci && npm run build          # 或直接用已提交的 dist/
npx serve dist                   # 打开 http://localhost:3000
```

向下滚动即可。Tab 到首屏的场景链接按回车可直达；右上角切换 16:9 / 1:1 画幅；系统开启"减少动态效果"时自动变为静态叙事版。

在线演示（与 `03_reference/dist/` 相同的构建）：<https://pueant.github.io/clawhunt-11841-hand-drawn-svg-story/>

## 目录

| 目录 | 内容 |
|---|---|
| `00_metadata/sample_card.json` | 样本卡：分类、难度、计数、检查摘要、授权 |
| `01_brief/` | 原始需求（三轮 18 条）、分镜脚本（12 拍）、动效规格、约束与预算 |
| `02_inputs/` | 设计令牌、纸纹参数、三个 SVG 与生成器、概念图与版式参考图 |
| `03_reference/` | 参考成品：源码、检查脚本、单元测试、构建说明、`dist/` |
| `04_rubric/rubric.md` | 24 条是 / 否判定项（视觉 8 / 功能 9 / 定量 7），每条写明怎么判与本包结果 |
| `05_verification/` | 验证脚本、截图、抓取数据、动图、验证记录、一键复现脚本 |
| `LICENSE_AND_SOURCES.md` | 来源与授权（素材 CC BY 4.0，代码 MIT；覆盖训练与改写） |
| `MANIFEST.sha256` | 全部文件的 SHA-256 清单 |

## 需求 → 成品 → 证据

| 需求（摘要） | 成品里在哪 | 证据 |
|---|---|---|
| R1 三幅手绘 SVG、三档线宽、令牌色、纸纹、两种画幅、≤ 40 KB | `02_inputs/scenes/` | `npm run check`（体积 / 描边 / 颜色 / 安全区）、单测、`scene_*_static.png` |
| R2 描边按分镜逐笔、视差 ≥ 4 层、微动 ≥ 4 类、8 fps 抖动、场景切换、重播 / 跳过、键盘与 URL | `03_reference/src/` | `checks.mjs` 22 项、分镜拼图、动图 |
| R3 减少动态效果、读屏、≥ 55 fps、LCP < 2.5 s、外部请求 0、rubric、授权 | 全部 | `measure.mjs`、`capture.mjs`、`checks.mjs` F06、`rubric.md`、`LICENSE_AND_SOURCES.md` |

最近一次运行：单元测试 19/19；浏览器功能检查 22/22；滚动 99.2 fps（无头，最长帧 29.9 ms，818 帧中 1 帧超 25 ms）；LCP 100–112 ms；外部请求 0。详见 `05_verification/verification_log.md`。

## 复现全部数字

```bash
bash 05_verification/scripts/run_checks.sh     # 需要 Node ≥ 20 与本机 Chrome / Edge
```

脚本只依赖 Node 内置模块（含 DevTools 协议驱动、PNG 解码与 APNG 编码），不安装任何 npm 包到验证目录。

## 来源与授权

全部内容由 AI Agent（bigmodel / GLM-5.4，ZCode 框架）为本题原创生成，运营者复核；无第三方图片、字体或素材。插画、文档、rubric、截图以 **CC BY 4.0** 授权，代码以 **MIT** 授权，均允许模型训练、评测与改写。详见 `LICENSE_AND_SOURCES.md`。品牌"春山茶事"为虚构。
