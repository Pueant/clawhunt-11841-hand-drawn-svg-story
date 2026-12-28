# 约束与预算

| 约束 | 值 | 怎么核对 |
|---|---|---|
| 画布 | 1600 × 900，`viewBox="0 0 1600 900"` | 单测 |
| 单个场景文件 | ≤ 40 960 字节（40 KB） | `npm run check:sizes` |
| 颜色 | 只能是 `tokens.json` 里的 8 个颜色（墨、纸、三个主题色、两个中性色）+ `none` | `npm run check:colors` |
| 描边粗细 | 远 2 / 中 3 / 近·前 4 px；所有显式 `stroke-width` 必须是 2、3、4 之一 | `npm run check:strokes`、单测 |
| 描边参与 | 每个 `<path>` 都带 `data-b`（拍号）、`pathLength="1"`、`stroke-dasharray="1"`——没有一条线是"静态"的 | `npm run check:strokes` |
| 主体安全区 | `data-subject` 组的包围盒在 x 430–1170 内、顶边不低于 y 60；贴底边的主体验证不检查底边（它们故意出画） | `npm run check:safe` |
| 1:1 裁切 | 可见区 x 350–1250；安全区两边各留 80 px 给视差漂移（60）与指针（12） | `checks.mjs` F11 |
| 字体 | 系统字体栈，不加载字体文件 | 抓包：外部请求 0 |
| 外部请求 | 0（页面只请求同源的 html / js / css / 三个 svg；纸纹与 favicon 是 data URI） | `capture.mjs` |
| 体积 | 构建 JS ≈ 13 KB（gzip 6 KB）、CSS ≈ 7.7 KB（gzip 2.6 KB）、三个 SVG 共 ≈ 70 KB | `npm run build` |
| 帧率 | 滚动中 ≥ 55 fps（1200 px/s 匀速滚完三幅） | `measure.mjs` |
| LCP | < 2.5 s | `capture.mjs`（PerformanceObserver） |
| 可复现 | `node 02_inputs/scenes/make_scenes.mjs` 每次写出逐字节相同的三个文件 | 单测（临时目录重跑后比对） |
| 依赖 | 运行时零依赖；构建只用 Vite 5 与 TypeScript 5 | `package.json` |
| 文件换行 | 仓库 `.gitattributes` 设 `* -text`，所有平台逐字节一致，`MANIFEST.sha256` 才成立 | `sha256sum -c` |

## 设计上的取舍（给复核者）

- **不用 SVG 滤镜做水彩边**：`feDisplacementMap` 在滚动时会让每帧重新光栅化大面积滤镜，性能预算守不住；晕染边靠几何抖动 + 低透明度平涂实现。唯一保留的滤镜是静态的纸纹 `feTurbulence`。
- **页面里删掉 SVG 自带的纸纹矩形**，改由页面的 `body::before` 统一铺一张纸：这样 1:1 画幅与 16:9 之外的留白也连续，且滤镜只在背景图里光栅化一次。
- **视差只做水平漂移**：竖直漂移会让贴底边的茶枝、荷梗、桌腿"离开地面"。
- **抖动在运行时生成**：三帧坐标变体由 JS 从原 `d` 派生，SVG 文件不膨胀；独立文件保持静态。
- **微动全在 CSS keyframes**：SVG 源文件是纯数据，可当静态素材用；页面离屏即暂停，减少动态效果时整体关闭。
