# OpenMusic 插件开发

OpenMusic 插件以标准 CommonJS 模块提供音乐平台能力。播放器、播放队列和系统音频输出由 OpenMusic 提供，搜索、账号数据、歌单、收藏、歌词和音源解析可以按插件声明逐项实现。

## 插件结构

插件通过 `module.exports` 导出一个定义对象。`platform` 是插件和媒体条目的稳定身份，安装后不要更改。未实现的方法保持省略，旧插件无需实现新增能力。

## 能力速查

| 能力 | 插件方法 | 说明 |
| --- | --- | --- |
| 搜索 | `search`、`getSearchSources` | 搜索源可静态声明，也可由插件运行时动态获取，并分别声明支持的类型 |
| 播放 | `getMediaSource` | 按音质解析可播放 URL、请求头和缓存时效 |
| 单曲信息 | `getMusicInfo` | 补充单曲标题、专辑、封面等信息 |
| 歌词 | `getLyric` | 返回 LRC、译文、音译或结构化歌词 |
| 专辑 | `getAlbumInfo` | 分页读取专辑信息与曲目 |
| 歌手 | `getArtistWorks` | 分页读取歌手的单曲或专辑 |
| 歌单 | `getPlaylistInfo` | 分页读取歌单信息与曲目 |
| 榜单 | `getTopLists`、`getTopListDetail` | 提供榜单分类与榜单曲目 |
| 推荐歌单 | `getRecommendPlaylistTags`、`getRecommendPlaylistsByTag` | 提供推荐分类及分页歌单 |
| 评论 | `getMusicComments` | 分页读取单曲评论 |
| 导入 | `importMusicItem`、`importPlaylist` | 从分享链接或平台 ID 解析单曲或歌单 |
| 我的与收藏 | 歌单列表及管理方法 | 提供平台账号的歌单、单曲收藏和歌单收藏 |

```js
module.exports = {
    platform: 'musicdou',
    version: '1.0.0',
    userVariables: [
        { key: 'apiBaseUrl', name: '站点地址' },
        { key: 'apiKey', name: 'API Key' },
    ],
    collectionCapabilities: {
        mine: true,
        favoriteMusic: true,
    },
    searchSources: [
        {
            id: 'local-database',
            name: '本地曲库',
            supportedTypes: ['music'],
        },
    ],
    getSearchSources() {},
    search(query, page, type, sourceId) {},
    getMediaSource(item, quality) {},
    getMusicInfo(item) {},
    getLyric(item) {},
    getUserPlaylists(page) {},
    getFavoritePlaylists(page) {},
    getPlaylistInfo(playlist, page) {},
    getFavoriteMusic(page) {},
    isMusicFavorite(item) {},
    setMusicFavorite(item, favorite) {},
};
```

声明表示插件提供哪类内容。`collectionCapabilities.mine` 配合 `getUserPlaylists` 提供“我的”歌单。`collectionCapabilities.favorites` 配合 `getFavoritePlaylists` 提供收藏的歌单。`collectionCapabilities.favoriteMusic` 配合 `getFavoriteMusic`、`isMusicFavorite` 和 `setMusicFavorite` 提供单曲收藏。新建、修改、删除歌单，修改歌单曲目和收藏歌单都由对应可选方法表达。

| 方法 | 用途 |
| --- | --- |
| `getUserPlaylists(page)` | 分页读取当前账号的歌单 |
| `getFavoritePlaylists(page)` | 分页读取已收藏的远程歌单 |
| `createUserPlaylist(input)` | 新建歌单，`input` 可包含 `title`、`description`、`isPublic` |
| `updateUserPlaylist(item, patch)` | 修改歌单字段；`description: null` 表示清空简介 |
| `deleteUserPlaylist(item)` | 删除插件账号中的自有歌单 |
| `addMusicToUserPlaylist(item, songs)` / `removeMusicFromUserPlaylist(item, refs)` | 修改歌单曲目 |
| `setPlaylistFavorite(item, favorite)` | 收藏或取消收藏一张远程歌单 |
| `isPlaylistFavorite(item)` | 查询当前账号是否收藏该歌单 |
| `getFavoriteMusic(page)` | 分页读取账号收藏的单曲 |
| `isMusicFavorite(item)` / `setMusicFavorite(item, favorite)` | 查询或设置单曲收藏状态 |

打开歌单详情还需要 `getPlaylistInfo(item, page)`。仅提供列表和管理方法时，歌单可以显示在列表中，但无法加载曲目。

## 运行环境

插件沙箱提供 `env`，常用字段如下。

- `env.getUserVariables()` 返回用户在插件设置中填写的变量。读取 API Key 等私密配置时使用它。
- `env.userVariables` 是当前用户变量快照。
- `env.appVersion`、`env.os` 和 `env.lang` 提供客户端信息。
- `env.capabilities` 提供宿主能力标志，例如 `structuredLyric`。

可通过 `require('axios')` 发起网络请求。每个插件拥有隔离的 Axios 实例。插件模块必须使用 CommonJS。可用的 `require` 模块以 `src/core/plugin/sandbox.ts` 中的注入清单为准。

## 搜索与搜索源

`searchSources` 是静态搜索源声明。需要依照账号、服务器配置或远端目录变化时，实现 `getSearchSources()` 并返回相同结构的数组。OpenMusic 在搜索页选择插件时调用动态方法，结果按插件源码版本缓存五分钟。动态方法返回后优先使用动态结果，失败时回退到静态声明。每项 `id` 在该插件内保持稳定，`name` 是界面显示名称，`supportedTypes` 只列出此来源支持的 `music`、`album`、`artist` 或 `playlist`。OpenMusic 按当前搜索源筛选搜索类型，再调用 `search(query, page, type, sourceId)`。

同时设置 `supportedSearchType` 为所有动态来源支持类型的并集，供歌词搜索等不展示来源选择器的功能筛选插件。搜索页仍以当前来源的 `supportedTypes` 作为最终类型范围。

支持歌单搜索的来源要在两处声明 `playlist`，并在 `search` 中按收到的类型返回歌单条目：

```js
module.exports = {
    platform: 'example',
    supportedSearchType: ['music', 'playlist'],
    searchSources: [
        {
            id: 'main',
            name: '主站',
            supportedTypes: ['music', 'playlist'],
        },
    ],
    async search(query, page, type, sourceId) {
        if (type === 'playlist') {
            return { isEnd: true, data: await searchPlaylists(query, page, sourceId) };
        }
        return { isEnd: true, data: await searchMusic(query, page, sourceId) };
    },
};
```

动态搜索源也使用相同的 `supportedTypes` 声明，`supportedSearchType` 仍填写所有搜索源支持类型的并集。

旧插件可以继续使用 `supportedSearchType` 声明整插件支持的类型。既没有 `searchSources` 也没有 `getSearchSources()` 的插件按旧规则运行。OpenMusic 不会自动将一个搜索源的结果混入另一个搜索源。

## 分页

分页参数 `page` 从 1 开始。分页方法返回 `{ isEnd, data }`。最后一页设置 `isEnd: true`，还有后续数据时设置 `isEnd: false`。OpenMusic 会校验媒体项身份并将所属 `platform` 统一为插件的 `platform`。

后端若采用 `limit` 和 `offset`，用固定页大小映射页码，并按后端分页信息计算 `isEnd`。

```js
function toPluginPage(response) {
    var body = response.data.data;
    return {
        isEnd: !body.pagination.hasMore,
        data: body.items,
    };
}
```

## 歌曲数据与播放

搜索和详情方法返回 `MusicItem` 字段。最少提供 `id`、`title`、`artist`、`album`、`artwork` 和秒为单位的 `duration`。`getMusicInfo` 只返回需要补充或更新的显示字段。

`getMediaSource(item, quality)` 返回该音质可播放的 `{ url, headers?, userAgent?, quality?, size?, maxAge? }`。如果媒体接口要求认证头，把它放进 `headers`。`maxAge` 以秒为单位，控制播放地址缓存时效。

`artwork` 当前是图片 URL 字符串，不能附带插件请求头。返回的图片地址应可由图片组件直接读取，例如公开存储 URL 或短期签名 URL。

平台响应中的可选字段可能缺失、为 `null` 或空字符串。映射到媒体项时，缺失或空白的封面 URL 应映射为空封面；详情响应缺少封面时，沿用列表项已有的封面。歌词 URL 缺失或内容为空时返回 `null`，OpenMusic 会显示本地化的“暂无歌词”占位状态。列表分页字段缺失时按无结果处理，不能因访问缺失字段而让整页报错。

## 歌词

`getLyric(item)` 可返回 `rawLrc`、译文 `translation`、音译 `romanization`，也可返回结构化 `lines`。结构化歌词行的时间以毫秒计，文本字段为 `original`。纯文本歌词使用 `rawLrc`。

## 歌单与收藏

列表方法按页返回歌单项。创建方法接收歌单名称、简介和公开状态。更新方法通过 patch 传入需要变化的字段。修改曲目时，增加项使用 `MusicItem[]`，删除项使用媒体身份 `MediaRef[]`。收藏方法接收当前歌单或歌曲和目标状态，避免调用方先查询再翻转所造成的竞态。

歌单和歌曲条目是媒体快照。插件方法不要依赖 OpenMusic 修改传入对象，也不要把播放进度等客户端运行状态写回 DTO。

## 完整示例

可运行的 MusicDou 插件示例位于 [examples/musicdou-plugin.example.js](examples/musicdou-plugin.example.js)。示例使用占位站点地址和变量名，不包含真实 API Key。它实现动态搜索源、单曲搜索、歌曲详情、播放流、歌词、用户歌单读取与编辑、单曲收藏、收藏列表和收藏歌单。动态搜索源由 MusicDou `/platforms` 返回。MusicDou 目前没有取消歌单收藏、专辑检索或歌手检索接口，因此示例暂不提供取消收藏能力，也不声明专辑和歌手检索。
