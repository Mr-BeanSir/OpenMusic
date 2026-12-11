# OpenMusic AI 开发入口

本文件是 AI 代理的入口与规则索引。开始任务时先读 [`docs/development/README.md`](docs/development/README.md)，再按任务分支读取对应规范。不要一次性读取所有开发文档。

- 所有代码改动先读 [`docs/development/workflow.md`](docs/development/workflow.md)。
- 涉及模块归属、依赖方向或跨层调用时，读 [`docs/development/architecture.md`](docs/development/architecture.md)。
- 新增或修改代码、类型、命名时，读 [`docs/development/code-style.md`](docs/development/code-style.md)。
- 涉及插件协议、插件示例或 `PLUGIN_DEVELOPMENT.md` 时，读 [`docs/development/plugins.md`](docs/development/plugins.md)。协议变更必须同步更新 `examples/full-plugin.example.js` 与根目录 `PLUGIN_DEVELOPMENT.md`。
- 涉及 Android/iOS 原生、打包、构建或版本发布时，读 [`docs/development/build-release.md`](docs/development/build-release.md)。
- 涉及 i18n 文案或翻译时，另读 `.agents/skills/i18n-conventions/SKILL.md`。

`docs/development/` 是受版本控制的开发规范。`docs/` 其他内容仍是维护者本地资料，不默认提交。`CLAUDE.md` 与 `.github/copilot-instructions.md` 只指向本文件，不维护重复规则。
