# 输入素材 · 02_inputs

| 文件 | 内容 | 来源 |
|---|---|---|
| `tokens.json` | 设计令牌：墨色、宣纸色、三个节气主题色、两个中性色、四层的描边粗细 / 不透明度 / 深度、主体安全区 | 本题原创 |
| `paper_texture.json` | 纸纹参数：`feTurbulence` 的类型、频率、倍频、种子，颗粒颜色与不透明度 | 本题原创 |
| `scenes/scene_lichun.svg` | 立春 · 山峦茶园，1600×900，28 636 字节，60 条路径 | 由 `make_scenes.mjs` 生成 |
| `scenes/scene_guyu.svg` | 谷雨 · 屋檐听雨，1600×900，23 900 字节，59 条路径 | 同上 |
| `scenes/scene_lixia.svg` | 立夏 · 溪桥荷风，1600×900，17 583 字节，46 条路径 | 同上 |
| `scenes/make_scenes.mjs` | 三个场景的生成器：所有线条在此用代码绘制（Catmull-Rom 曲线 + 种子抖动），可逐字节复现 | 本题原创 |
| `mockups/concept_lichun.png` | 构图概念图：立春场景 + 四个视差层、主体、安全区、1:1 裁切线、每拍第一笔的位置 | 由 `make_mockups.mjs` 从真实文件渲染 |
| `mockups/concept_guyu.png` | 同上，谷雨 | 同上 |
| `mockups/concept_lixia.png` | 同上，立夏 | 同上 |
| `mockups/scene_three.png` | 版式参考图：立夏场景以草图权重呈现，标注同概念图 | 同上 |
| `mockups/narrative.png` | 版式参考图：整页流程——首屏、三个 400vh 场景段与粘性舞台的入场 / 钉住 / 离场、页脚、时间轴与视差说明 | 同上 |
| `mockups/make_mockups.mjs` | 以上五张图的渲染脚本 | 本题原创 |

没有位图、字体文件或第三方素材。重新生成：

```bash
node 02_inputs/scenes/make_scenes.mjs      # 三个 SVG（逐字节可复现）
node 02_inputs/mockups/make_mockups.mjs    # 五张参考图（需要本机有 Chrome 或 Edge）
```

## SVG 文件的结构约定

```xml
<svg viewBox="0 0 1600 900" … data-accent="#7FB069">
  <title id="t">…</title><desc id="d">…</desc>
  <defs><filter id="paper">feTurbulence 纸纹</filter></defs>
  <rect class="paper" …/>                                   <!-- 两层宣纸底 -->
  <g data-layer="far" data-depth="0.2" stroke="#2B2B2B" stroke-width="2" stroke-opacity="0.5" …>
    <path d="…" data-b="1" pathLength="1" stroke-dasharray="1"/>              <!-- 一笔：拍号 1 -->
    <path d="…" data-b="2" data-d="0.3" …/>                                    <!-- 错峰 0.3 -->
    <g class="loop drift" role="img" aria-label="两朵云"> … </g>              <!-- 循环微动 -->
    <g data-subject="茶寮" role="img" aria-label="茶寮"> … </g>               <!-- 主体：受安全区约束 -->
  </g>
  <g data-layer="mid" …> … </g><g data-layer="near" …> … </g><g data-layer="front" …> … </g>
</svg>
```

- `data-b`：该路径属于第几拍（1–12）；`data-d`：相对本拍起点的错峰比例。
- `data-layer` + `data-depth`：视差层及其深度；描边粗细与不透明度写在层上。
- `class="loop <名称>"`：微动组，名称对应页面样式里的 keyframes。
- `data-subject`：主体组，页面与检查脚本据此保证 1:1 画幅不裁切。
