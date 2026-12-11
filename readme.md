<div align="center">

<img src="./src/assets/images/app-icon.png" width="120" alt="">

# OpenMusic

![GitHub Repo stars](https://img.shields.io/github/stars/Mr-BeanSir/OpenMusic)
![GitHub forks](https://img.shields.io/github/forks/Mr-BeanSir/OpenMusic)

![GitHub License](https://img.shields.io/github/license/Mr-BeanSir/OpenMusic)
![GitHub Downloads (all assets, all releases)](https://img.shields.io/github/downloads/Mr-BeanSir/OpenMusic/total)
![GitHub Issues](https://img.shields.io/github/issues/Mr-BeanSir/OpenMusic)
![GitHub package.json version](https://img.shields.io/github/package-json/v/Mr-BeanSir/OpenMusic)

</div>

## 特性

- **插件化**：本软件仅仅是一个播放器，本身**并不集成**任何平台的任何音源。在线搜索、播放、歌单导入等功能全部基于**插件**，本地音乐可直接播放。
- **插件支持的功能**：搜索（音乐、专辑、歌手、歌单）、播放、专辑与歌手详情、榜单、推荐歌单、评论、导入单曲与歌单、获取歌词等。
- **本地音乐**：扫描设备与 SD 卡中的音频（含 m4b 有声书），按文件夹 / 专辑 / 歌手浏览；也可以从系统文件管理器「用 MusicFree 打开」。
- **歌词**：歌词缓存、显示歌词译文（需插件提供）、时间偏移、手动搜索与关联、自定义编辑；Android 支持桌面歌词卡与状态栏歌词两种悬浮形态。
- **播放**：自研播放引擎，支持均衡器、定时关闭、播放速率、移动网络播放开关、失败自动换源、与其他应用同时播放。
- **外观与主题**：浅色 / 深色 / 跟随系统，可创建多套自定义主题，每套主题有自己的配色与背景图，强调色可从主题背景图自动取色。
- **多形态适配**：手机竖横屏、平板、折叠屏与车机宽屏各有专门的布局（分栏详情、并排的封面与歌词等）。
- **备份与恢复**：导出到本机或 WebDAV，可按内容勾选。恢复前可预览，歌单与收藏歌单可选择追加或替换。
- **隐私**：应用数据默认保存在本机。选择上传到 WebDAV 时会上传所选备份内容。本软件不会收集你的任何个人信息。

## 插件

### 插件简介

插件本质上是一个满足插件协议的 CommonJS 模块，定义了搜索、播放、专辑与歌手详情、导入歌单、获取歌词等函数。插件开发者只需要关心输入输出逻辑，分页、缓存等都交给 MusicFree 处理。插件开发文档见 [这里](https://musicfree.catcat.work/plugin/introduction.html)。

可直接配置使用的自托管音乐服务示例见 [OpenSubsonic](examples/opensubsonic.js)、[Jellyfin](examples/jellyfin.js) 和 [Plex](examples/plex.js)。

需要注意的是：

- 如果你使用第三方插件，请自行鉴别插件的安全性（*不要安装来路不明的东西*），因第三方恶意插件导致的损失与本软件无关；
- 插件使用过程中可能会产生某些和本软件无关的版权数据，插件以及插件产生的任何数据与本软件无关，请使用者自行斟酌、及时删除。本软件不提倡也不会提供任何破解行为，你可以搭建自己的离线音乐仓库使用。

### 插件使用

安装路径为「侧边栏 → 插件管理 → 右上角添加插件 → 从网络地址安装 / 从本地文件安装」，支持 `.js` 文件和 `.json` 描述文件。示例插件见 [这个仓库](https://github.com/maotoumao/MusicFreePlugins)，可以直接从网络安装：<https://raw.gitcode.com/maotoumao/MusicFreePlugins/raw/master/plugins.json>

图文版使用说明见站点：<https://musicfree.catcat.work/usage/mobile/install-plugin.html>

## 下载 & 更新日志

请转到 [发布页](https://github.com/Mr-BeanSir/OpenMusic/releases) 下载, 查看更新日志 [点击这里](https://github.com/Mr-BeanSir/OpenMusic/releases)

## 应用截图

**以下截图仅为 UI 样例，使用的是虚构数据的演示插件，软件内部不提供任何音源。**

<div align="center">
<table>
<tr>
<td><img src="./assets/v1/01-home.jpg" width="240" alt="首页"></td>
<td><img src="./assets/v1/02-drawer.jpg" width="240" alt="侧边栏"></td>
<td><img src="./assets/v1/03-toplist.jpg" width="240" alt="榜单"></td>
</tr>
<tr>
<td align="center">首页</td><td align="center">侧边栏</td><td align="center">榜单</td>
</tr>
<tr>
<td><img src="./assets/v1/04-collection.jpg" width="240" alt="榜单详情"></td>
<td><img src="./assets/v1/05-player.jpg" width="240" alt="正在播放"></td>
<td><img src="./assets/v1/06-lyrics.jpg" width="240" alt="歌词"></td>
</tr>
<tr>
<td align="center">榜单详情</td><td align="center">正在播放</td><td align="center">歌词</td>
</tr>
<tr>
<td><img src="./assets/v1/07-search.jpg" width="240" alt="搜索"></td>
<td><img src="./assets/v1/10-local.jpg" width="240" alt="本地音乐"></td>
<td><img src="./assets/v1/09-theme.jpg" width="240" alt="外观与主题"></td>
</tr>
<tr>
<td align="center">搜索</td><td align="center">本地音乐</td><td align="center">外观与主题</td>
</tr>
</table>
</div>

## 从源码构建

需要 Node.js 24（≥ 24.15.0）、npm 12.2.3、JDK 17、Android SDK（版本见 `android/build.gradle`）。

```bash
git submodule update --init --recursive
npm ci
npm start          # 开发服务器（expo），保持运行
npm run android    # 另开一个终端
```

提交前的检查：`npx tsc --noEmit`、`npm run lint`、`npm run depcruise`、`npx jest`。

---
## 关于 OpenMusic

一个更加彻底插件化的、定制化、无广告的免费音乐播放器，目前支持 Android 与 HarmonyOS，适配手机、平板、折叠屏与车机横屏。

项目Fork自 https://github.com/maotoumao/MusicFree, 感谢猫头猫的开源! 让我能够站在巨人的肩膀上继续开发

### 项目使用约定

本项目和源项目一样基于 AGPL 3.0 协议开源，使用此项目时请遵守开源协议。除此外，希望你在使用代码时已经了解以下额外说明：

1. 打包、二次分发 **请保留代码出处**：<https://github.com/maotoumao/MusicFree>, https://github.com/Mr-BeanSir/OpenMusic
2. 请不要用于商业用途，合法合规使用代码；
3. 如果开源协议变更，将在此 GitHub 仓库更新，不另行通知。
