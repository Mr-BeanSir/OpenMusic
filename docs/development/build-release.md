# 原生构建与发布

## 原生与打包

- 原生工程由维护者手动维护并使用 Expo Modules autolinking，不采用 Expo CNG。
- Android `react { bundleCommand = "export:embed" }`，iOS 使用 `ios/bundle-with-expo.sh`。Expo CLI 会注入运行时依赖的 polyfill。不要改用 `react-native bundle`，也不要在 Metro 配置中手动补 polyfill。
- 本地调试先运行 `npm start`，再在另一个终端运行 `npm run android` 或 `npm run ios`。
- 新增 iOS `.h` / `.mm` 文件时，将其加入 `project.pbxproj` target。
- `android/keystore.properties` 包含 release 签名密码，不读取、不打印、不跟踪密钥。

## Release Notes

- 不维护手工 `changelog.md`。`.github/workflows/pr-title.yml` 根据 PR 标题分类并维护 `type: <type>` 标签；`scripts/generate-release-notes.mjs` 汇总上一个公开 Release 到目标提交之间的合并 PR 和独立提交，生成 GitHub Release 正文。
- PR 标题使用 Conventional Commit 类型：`feat`、`fix`、`chore`、`docs`、`style`、`refactor`、`perf`、`test`、`revert`、`build`、`ci`、`config`，可带 scope 和 breaking 标记。
- App 更新检查直接读取 OpenMusic GitHub Releases API 的最新正式版。`feat`、`fix`、`perf` 进入更新弹窗，构建、文档、测试等开发条目只留在 GitHub Release。
- Release Notes 保留 PR 或提交标题原文，不自动翻译。版本准备只更新 `package.json` 与 `package-lock.json`，已发布说明保存在 GitHub Releases。
- Android 发布附件使用 `OpenMusic-v<版本>-<ABI>.apk`。发布环境和构建流程见 [`scripts/release/DISTRIBUTION.md`](../../scripts/release/DISTRIBUTION.md)。
- 变更构建、打包或目录约定时同步更新根目录 `AGENTS.md` 路由及本文件。
