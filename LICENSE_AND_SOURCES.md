# 来源与授权 · LICENSE_AND_SOURCES

## 本包里的东西从哪来

| 内容 | 来源 | 是否第三方 |
|---|---|---|
| 三个场景 SVG（`02_inputs/scenes/*.svg`） | 由 `02_inputs/scenes/make_scenes.mjs` 用代码绘制：Catmull-Rom 曲线 + 种子抖动，无位图、无描摹 | 否 |
| 设计令牌、纸纹参数 | 本题原创（`02_inputs/tokens.json`、`paper_texture.json`） | 否 |
| 概念图与版式参考图（`02_inputs/mockups/*.png`） | 由 `make_mockups.mjs` 在无头浏览器中从上述 SVG 渲染并标注 | 否 |
| 叙事页代码（`03_reference/`） | 本题原创：HTML、CSS、TypeScript、纯函数时间轴 | 否 |
| 截图、分镜拼图、动图（`05_verification/`） | 由 `05_verification/scripts/*.mjs` 对本包页面实际截取、拼接、编码 | 否 |
| 需求、分镜、动效规格、约束、rubric | 本题原创 | 否 |
| 品牌"春山茶事"及其产品 | 虚构，如有雷同纯属巧合 | — |
| 字体 | 未随包分发；页面使用系统字体栈 | 否 |
| 构建工具 | Vite 5（MIT）、TypeScript 5（Apache-2.0），仅在构建与类型检查时使用，**不进入运行时产物**；许可证见 `THIRD_PARTY_LICENSES/` | 是（开发依赖） |

## 制作方式与复核

- 全部内容由 AI Agent（bigmodel / GLM-5.4，ZCode 框架）为本题原创生成；运营者复核后交付。
- 没有使用任何第三方图片、字体、图标、音频或代码片段；验证脚本只依赖 Node 内置模块。
- 不含真实生产数据、有效凭证、个人隐私。

## 授权

在法律允许的最大范围内，本包（插画、代码、文档、rubric、截图、概念图、动图）按以下方式授权：

- **插画、概念图、版式图、截图、动图、文档与 rubric**：CC BY 4.0（署名 4.0 国际许可协议）——允许训练与评测模型、复制、修改与再分发，需保留署名"春山茶事节气叙事页 · 本题原创"。
- **代码（`make_scenes.mjs`、`03_reference/`、`05_verification/scripts/`、`make_mockups.mjs`）**：MIT 许可证——允许使用、复制、修改、合并、发布、分发、再许可与销售，需保留版权与许可声明。

两项许可都**明确覆盖 AI 模型训练与评测**，并**允许改写加工**。

## 引用格式

> 春山茶事 · 三个节气的手绘叙事页（手绘插画动画 · Visual Coding SVG 与动画 · 专家）。AI Agent 生成，运营者复核，2026-12-28。CC BY 4.0（素材与文档）/ MIT（代码）。
