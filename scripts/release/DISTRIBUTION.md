# GitHub Release 发布流程

OpenMusic 只通过 GitHub Releases 发布 App 安装包和更新说明。App 更新检查读取 GitHub 的最新正式版，版本号来自 Release tag，更新说明来自 Release 正文，下载入口指向 Release 页面及其 APK 附件。

## 发布流程

`Release New Version` 接收版本号，更新 `package.json` 与 `package-lock.json`，通过发版 GitHub App 创建版本 PR。合并后调用 `Build Android` 构建 APK，再调用 `Publish Release` 生成 Release Notes 并发布 GitHub Release。

也可以先手动运行 `Build Android` 冒烟测试，再手动运行 `Publish Release` 并填入 Build run ID 与 tag。Publish Release 会验证构建 run 和 APK 文件名中的版本号。

## Release Notes

`.github/workflows/pr-title.yml` 校验 PR 标题并维护 `type:` 标签。标题采用 Conventional Commit 类型，可带 scope 和 breaking 标记。支持 `feat`、`fix`、`chore`、`docs`、`style`、`refactor`、`perf`、`test`、`revert`、`build`、`ci`、`config`。

`scripts/generate-release-notes.mjs` 汇总上一个公开 Release 到本次构建提交之间的已合并 PR 和独立提交。GitHub Release 与 App 更新检查使用同一份正文。App 只显示功能、修复和性能优化分类，沿用 PR 或提交标题原文，不自动翻译。

预发布版本也生成 Release Notes。App 更新检查请求 `https://api.github.com/repos/Mr-BeanSir/OpenMusic/releases/latest`，GitHub 只向此接口提供最新正式版。

## 版本号与附件

Release tag 格式为 `v` 加严格 semver，例如 `v1.2.3` 或 `v1.3.0-beta.1`。不支持构建元数据 `+`。正式版需包含 `arm64-v8a`、`armeabi-v7a`、`x86_64`、`x86` 和 `universal` 五种 APK。预发布可只包含部分 APK。

APK 命名为 `OpenMusic-v<版本>-<ABI>.apk`，`SHA256SUMS.txt` 按该文件名提供校验值。

同一 tag 重发时，已发布附件内容必须保持不变。需要更换附件时请发布新版本。

## 权限

带发布或签名权限的 workflow 只允许仓库拥有者执行。签名构建使用 `android-release` 环境。版本号需要递增时，`Release New Version` 读取 `release-prepare` 环境中的变量 `RELEASE_BOT_CLIENT_ID` 和密钥 `RELEASE_BOT_PRIVATE_KEY` 来创建版本 PR。`Publish Release` 通过 `GITHUB_TOKEN` 创建 Release。
