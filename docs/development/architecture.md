# 项目架构

## 项目背景

OpenMusic 是插件化音乐播放器。插件提供音源、歌词、榜单等平台能力，播放器、播放队列和系统音频输出由应用提供。本项目是 MusicFreeLegacy 的完全重写，旧版只作功能参照，不照抄实现。技术栈为 React Native 0.88 New Architecture、React 19 和 bare 原生工程。JS 打包与开发服务器使用 Expo CLI，不采用 Expo 托管或 CNG。原生 Audio SDK 使用 Media3/ExoPlayer，队列由 JS 管理，原生层按 curr+next 两槽 pull 模型惰性请求音源。

## 分层与依赖方向

- 单向依赖为 `app → pages → widgets → components → design`。`app/widgets → core → { native, infra }`，`native/infra → native/specs`。所有层可以依赖叶子层 `utils/types`。
- `components/` 是纯 UI，不导入 `core`。需要业务能力的跨页 UI 放 `widgets/`，单页 UI 放 `pages/<route>/components/`。
- `pages/<route>/` 根目录只放装配入口 `index.tsx`，其余放 `components/`、`hooks/`、`lib/`、`store/`，只创建实际用到的目录。
- `pages/` 不互相导入。跨页共享 UI 提到 `widgets/`。
- `core/` 模块之间只允许 `import type`。运行时依赖由 `app/container.ts` 构造注入。模块使用 class、`provideX` 装配和 `export let x`，禁止先创建空对象再补注入。UX 只从 `core/<mod>/index.ts` 导入，禁止 deep import。
- `native/` 是纯桥，契约放 `native/specs/`。有副作用但无领域归属的机制放 `infra/`，确定性纯计算放 `utils/`，业务规则放 `core/`。
- `components/` 和 `i18n/` 不依赖 `native/infra`。全局 `allowFontScaling={false}`，UI 使用语义 token。server state 使用 TanStack Query，client state 使用 Jotai。

## 模块放置

- UI 不碰 core 放 `components/`，碰 core 且跨页放 `widgets/`，仅一页使用放对应 `pages/<route>/components/`。
- 纯 overlay 壳放 `components/overlay/`，业务 overlay 内容放 `widgets/overlays/`。
- 业务规则放 `core/<mod>/`，纯计算放 `utils/`，无领域副作用机制放 `infra/`，通用 React hook 放 `hooks/`。
- 跨层共享类型放 `types/`，模块私有类型放所属 core 模块。
- Android 包名、applicationId、namespace 与 iOS Bundle ID 均为 `cn.douboke.openmusic`。Android Kotlin 源码位于 `android/app/src/main/java/cn/douboke/openmusic/`。
