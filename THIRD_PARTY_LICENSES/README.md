# 第三方许可证

运行时零依赖。以下两项只用于构建与类型检查，不进入 `dist/`：

| 包 | 版本 | 许可证 | 文件 |
|---|---|---|---|
| Vite | ^5.4.21 | MIT | `vite-LICENSE.txt` |
| TypeScript | ^5.9.3 | Apache-2.0 | `typescript-LICENSE.txt` |

它们各自的传递依赖（esbuild、rollup、postcss 等）由 npm 安装在 `03_reference/node_modules/`，许可信息见 `03_reference/package-lock.json` 与各包目录。
