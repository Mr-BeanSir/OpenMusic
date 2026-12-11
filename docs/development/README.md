# 开发规范索引

根目录 [`AGENTS.md`](../../AGENTS.md) 是 AI 代理入口。开始任务时按下列顺序读取，按任务范围继续打开相应主题文件。

1. 所有代码任务先读 [`workflow.md`](workflow.md)。
2. 跨层实现、模块归属或依赖调整读 [`architecture.md`](architecture.md)。
3. 写代码、类型、测试或命名调整读 [`code-style.md`](code-style.md)。
4. 插件函数、协议字段、插件示例、兼容处理读 [`plugins.md`](plugins.md)。修改插件协议时同步修改 `examples/full-plugin.example.js` 与根目录 `PLUGIN_DEVELOPMENT.md`。
5. 原生代码、构建、打包、目录约定、版本发布读 [`build-release.md`](build-release.md)。

无需为单一主题加载其他规范全文。发生构建流程或目录约定变化时，同时更新本索引与对应主题文件。
