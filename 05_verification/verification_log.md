# 验证记录 · verification_log

- **运行时间**：2026-12-28 08:07 UTC（`check_output.txt` 首行）
- **环境**：Windows 10（MINGW64），Node v24.18.0，npm 11.16.0；浏览器为本机 Microsoft Edge 的无头模式（Chromium 159.0.8154.113，User-Agent 报告为 `Chrome/159.0.8154.113`）；视口 1440×900。
- **一键复现**：`bash 05_verification/scripts/run_checks.sh`（需要 Chrome 或 Edge；用 `CHROME_PATH` 指定浏览器）。脚本只依赖 Node 内置模块，没有 npm 依赖。
- **原始输出**：`check_output.txt`（全量）、`capture/*.json`（逐项数据）。

## 结果一览

| 项 | 结果 | 证据 |
|---|---|---|
| 场景文件体积 | 28 636 / 23 900 / 17 583 字节，均 ≤ 40 960 | check_output §1 |
| 描边覆盖 | 60 / 59 / 46 条路径全部带拍号 + `pathLength` + `stroke-dasharray`（100 %） | §1 |
| 令牌色 | 8 / 8 / 7 个颜色，越界 0 | §1 |
| 安全区 | 12 个主体全部在 x 430–1170、y ≥ 60 内 | §1 |
| 单元测试 | **19 / 19 通过**（含"生成器重跑逐字节一致"） | §2 |
| typecheck / build | 通过；JS 13.36 KB（gzip 6.05 KB）、CSS 7.67 KB（gzip 2.56 KB） | §2 |
| 功能检查 | **22 / 22 通过**（`checks.json`） | §3 |
| 滚动帧率 | 99.2 fps；818 帧 / 8.25 s；中位帧 10.0 ms，p95 10.1 ms，最长 29.9 ms；> 25 ms 的帧 1（0.12 %）。谷雨一幅钉住、15 个动画运行时 100 fps | §4 |
| LCP | 100 / 108 / 112 ms（16:9 / 减少动态效果 / 1:1 三种运行）；FCP 同；首屏渲染 120–134 ms | §5 |
| 网络请求 | 7 个，全部同源：`index.html`、1 个 js、1 个 css、3 个 svg；纸纹与 favicon 为 data URI。**外部请求 0**，控制台错误 0 | §5 |
| 重播时长 | 4316 ms（规格 4300 ms；测量以 40 ms 轮询，误差来自轮询） | §3 F04 |
| 抖动 | 三帧，1 s 内变化 8 次；远景路径 1 帧 | §3 F09 |
| 视差 | 入场滞后 far 48 / mid 30 / near 9 / front 0 px；漂移 21.6 / 54 / 91.8 / 108 px；指针 −2.4 / −6 / −10.2 / −12 px | §3 F02* |
| 减少动态效果 | 运行中动画 0；`d` 400 ms 内不变；舞台 `position: static`；三幅 60/60、59/59、46/46 画完并各列出 4 拍 | §3 F06* |

rubric 24 条的逐项映射见 `04_rubric/rubric.md`。

## 截图与演示图（均为真实页面在无头浏览器中的截取）

| 文件 | 内容 |
|---|---|
| `screenshots/scene_{lichun,guyu,lixia}_static.png` | 三个 SVG **独立**打开时的样子（1600×900，即 `<img>` 使用时的效果） |
| `screenshots/storyboard_12_beats.png` | **分镜 12 拍拼图**：每拍画到 92 % 时的页面截图（3 × 4），下附两种画幅与静态叙事版的对比 |
| `screenshots/page_reduced_static.png` | 减少动态效果时的页面 |
| `capture/page_hero.png` … `page_scene3_done.png` | 十个滚动位置（首屏、每幅的第 2 / 3 拍与画完），1440×900 |
| `capture/*_square.png` | 同样十个位置，1:1 画幅 |
| `capture/*_reduced.png` | 减少动态效果时的十个位置（静态叙事版） |
| `demo/demo_scene1_replay.png` | **动图（APNG）**：立春一幅从空白重播到画完的真实录屏，600×375，38 帧，1.44 MB；浏览器与 GitHub 上直接播放，不支持 APNG 的看图软件显示第一帧 |
| `../02_inputs/mockups/*.png` | 三张构图概念图、两张版式参考图 |

## 怎么读这些数字

- **帧率**：无头 Chromium 不做垂直同步，rAF 以约 100 Hz 空转，所以 fps 上限是 100 而不是 60。有意义的是"有没有掉帧"：整段滚动 818 帧里最长的一帧 29.9 ms，超过 25 ms 的只有 1 帧（0.12 %；两次完整运行分别为 20.0 ms / 0 帧与 29.9 ms / 1 帧）。在有真实显示器的机器上，这对应基本稳定的 60 fps。
- **LCP**：首屏的最大内容元素是标题 `h1`（80 550 px²），68–116 ms 即为首次内容绘制；插画在滚动进入时才挂载，不参与首屏 LCP。
- **动图的帧率**：`Page.captureScreenshot` 每张约 160 ms，所以录屏约 6 fps，每帧按真实间隔播放，节奏与页面一致但不如实际页面顺滑；录制时关闭了纸纹叠层（它是不可压缩的噪点，会让文件大六倍），纸纹见静态截图。
- **F01 的数据来自"钉住进度"**：`checks.mjs` 用 `__narrative.setProgress(i, p)` 把某幅的进度固定在 0.1 / 0.32 / 0.55 再读每条路径，这样断言的是精确进度而不是滚动落点；视差（F02）、重播（F04）、键盘（F07）、hash（F08）则全部用真实滚动与真实按键事件。
- **键盘检查用的是真实按键**：通过 DevTools 协议发送 `Tab` / `Enter`，不是直接调 `.click()`。

## 已知限制（如实说明）

1. 只在一台 Windows 机器、一种 Chromium 内核上跑过；Safari / Firefox 未实测（代码只用了 `position: sticky`、CSS transform on SVG、`transform-box`、IntersectionObserver、`matchMedia` 等成熟特性，但没有在它们上面跑过检查脚本）。
2. 字体是系统字体栈，不同机器上标题字形会不同（截图里是 Windows 的宋体 / 微软雅黑）。
3. 1:1 画幅的检查在 1440×900 视口下进行（画幅 764×764）；竖屏布局只有 CSS 规则，没有单独截图。
4. 抖动在静态截图里看不出来，只在 F09 的逐帧采样和动图里可见。
