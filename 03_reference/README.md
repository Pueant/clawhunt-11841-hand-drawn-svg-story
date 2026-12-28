# 参考成品 · 春山茶事节气叙事页（03_reference）

原生 HTML + CSS + 少量 TypeScript，Vite 5 构建；运行时零依赖。`dist/` 已随仓库提交，可直接起静态服务器打开。

## 运行

```bash
# 方式一：直接看构建产物（任选其一）
npx serve dist                      # 或：python3 -m http.server -d dist 8080
# 方式二：从源码开发
npm ci                              # 只装 Vite 5 与 TypeScript 5
npm run dev                         # http://localhost:5173
# 方式三：重新构建
npm run build                       # 先把 02_inputs/scenes 同步到 public/scenes，再打包到 dist/
```

> 不要用 `file://` 直接打开 `dist/index.html`：页面用 `fetch` 读取三个场景 SVG，浏览器会拦截跨源请求。

## 操作

| 操作 | 效果 |
|---|---|
| 向下滚动 | 线条按分镜逐笔画出；舞台钉住 3 个屏幕高度；下一幕盖上来 |
| 鼠标在画面上移动 | 指针视差（近层 ±12 px） |
| 首屏的场景链接 / `Tab` + `Enter` | 直达对应场景（画完状态），焦点移到该场景，地址变为 `#scene=N` |
| 「重播本幅」 | 从空画面重画这一幅，4.3 s |
| 「跳到画完」 | 滚到这一幅画完的位置 |
| 首屏右上「16:9 / 1:1」 | 切换画幅；竖屏默认 1:1 |
| 系统"减少动态效果" | 静态叙事版：不再粘住，每幅画完 + 四拍文字，动画全部停止 |

## 目录

```
03_reference/
├─ index.html                  页面骨架：首屏、三个场景段（舞台 = 画幅 + 字幕带）、页脚
├─ src/
│  ├─ styles.css               版式与全部循环微动 keyframes；减少动态效果分支
│  ├─ timeline/storyboard.js   分镜：3 幅 × 4 拍，起止与文案（纯数据）
│  ├─ timeline/timeline.js     时间轴纯函数：进度、拍、描边进度、视差、入场滞后（无 DOM，Node 可测）
│  └─ ui/
│     ├─ main.ts               装配：滚动 → 时间轴 → 场景；导航、hash、控件、减少动态效果监听
│     ├─ scene.ts              单个场景：内联 SVG、描边、视差、抖动、重播、文案
│     └─ paper.ts              由 paper_texture.json 生成页面的纸纹背景（data URI）
├─ public/scenes/              三个场景 SVG 的发布副本（npm run sync:scenes 从 02_inputs 同步，逐字节一致）
├─ scripts/                    sync_scenes / check_sizes / check_strokes / check_colors / check_safe_area / svg_tools
├─ test/                       node --test：timeline.test.mjs、scenes.test.mjs
└─ dist/                       构建产物（已提交）
```

## 它怎么工作

1. `storyboard.js` 定义 12 拍：每拍 `start` / `dur` 是该场景的故事进度（0–1）。
2. 滚动时 `storyScroll()` 算出每个场景的故事进度与"还要走多远"（travel）；故事进度领先入场半屏。
3. `Scene.update()` 对每条路径调用 `drawAt()`（ease-out cubic + 错峰）写 `stroke-dashoffset` 与 `fill-opacity`；对每个 `data-layer` 写 `transform`（水平漂移 + 入场滞后 + 指针）。
4. `Scene.tick()` 每 125 ms 推进一帧抖动：near / front 层的路径在三份坐标变体间轮换。
5. 循环微动全部是 CSS keyframes，作用于 `<g class="loop …">`；IntersectionObserver 只给可见舞台加 `.is-active`，离屏即暂停；同时用它延迟挂载第 2、3 幅。
6. `prefers-reduced-motion` 变化时：时间轴函数返回"画完"，CSS 关闭动画并取消粘性，文案区渲染四拍列表。

## 命令

| 命令 | 作用 |
|---|---|
| `npm run sync:scenes` | 复制 02_inputs/scenes → public/scenes 并比对 |
| `npm run check` | 同步 + 体积 + 描边覆盖 + 令牌色 + 安全区 |
| `npm test` | 19 个单元测试（分镜结构、时间轴纯函数、场景文件结构、安全区、可复现性） |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run build` | 构建到 dist/ |

## 调试钩子

页面暴露 `window.__narrative` 供验证脚本使用（生产环境无副作用）：`state()` 读每个场景的进度 / 拍 / 层数据；`setProgress(i, p)` 钉住某幅的进度（截图用）；`replay(i)`、`go(i)`；`ready()` 立即挂载三幅。
