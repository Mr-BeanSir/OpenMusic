# OpenMusic 插件开发

插件使用标准 CommonJS 模块，通过导出对象提供搜索、播放、歌单、收藏、歌词等能力。播放器、队列和系统音频输出由 OpenMusic 实现。本文按插件函数说明参数、返回值和数据结构，示例实现位于 [examples/full-plugin.example.js](examples/full-plugin.example.js)。

## 插件定义

```ts
interface PluginDefinition {
    platform: string; // 必需，稳定且唯一，安装后不要更改
    version?: string;
    appVersion?: string;
    author?: string;
    description?: string;
    srcUrl?: string;
    primaryKey?: string[];
    cacheControl?: 'cache' | 'no-cache' | 'no-store'; // 旧缓存配置，用 getMediaSource.maxAge
    userVariables?: UserVariable[];
    searchSources?: PluginSearchSource[];
    supportedSearchType?: MediaType[];
    defaultSearchType?: MediaType;
    collectionCapabilities?: PluginCollectionCapabilities;
    hints?: Record<string, string[]>;
    // 下文列出的方法均为可选项
}

interface UserVariable {
    key: string;
    name?: string;
    hint?: string;
}

interface PluginCollectionCapabilities {
    myPlaylists?: boolean;
    favoritePlaylists?: boolean;
    mine?: boolean; // 旧字段，映射到 myPlaylists
    favorites?: boolean; // 旧字段，映射到 favoritePlaylists
}

module.exports = {
    platform: 'example',
    version: '1.0.0',
    userVariables: [
        { key: 'apiBaseUrl', name: '站点地址' },
        { key: 'apiKey', name: 'API Key' },
    ],
    searchSources: [
        { id: 'catalog', name: '主站', supportedTypes: ['music', 'playlist'] },
    ],
    supportedSearchType: ['music', 'playlist'],
    defaultSearchType: 'music',
    collectionCapabilities: {
        myPlaylists: true,
        favoritePlaylists: true,
    },
};
```

`collectionCapabilities` 只声明歌单列表入口。声明 `myPlaylists: true` 或 `favoritePlaylists: true` 任意一个，插件就会出现在歌单平台列表中，并显示所声明的标签。两者都未声明时，不添加该插件平台。列表和操作实际可用与否由对应函数是否实现决定。旧字段 `mine`、`favorites` 仍分别兼容映射到 `myPlaylists`、`favoritePlaylists`。

## 公共数据结构

下面的 TypeScript 结构用于描述插件 JavaScript 函数的输入与输出。媒体条目必须带有 `platform` 和 `id`。同一平台中的 `id` 应稳定且唯一。媒体对象可以包含表中未列出的平台私有字段，OpenMusic 会在传回同一插件的方法时保留这些字段。

```ts
type MediaType = 'music' | 'album' | 'artist' | 'playlist' | 'lyric';
type ArtistMediaType = 'music' | 'album';
type QualityKey = 'low' | 'standard' | 'high' | 'super';

interface MediaRef {
    platform: string;
    id: string;
}

interface MusicItem extends MediaRef {
    title: string;
    artist: string;
    album: string;
    artwork: string;
    duration: number; // 秒
    alias?: string;
    url?: string;
    source?: Partial<Record<QualityKey, MediaSource>>;
    qualities?: Partial<Record<QualityKey, { url?: string; size?: string | number }>>;
    lyric?: RawLyric;
    lyricsUrl?: string; // 如提供，必须为绝对 HTTP(S) URL
    lrc?: string; // 旧字段，用 lyric
    rawLrc?: string; // 旧字段，用 lyric
}

interface LyricItem extends MusicItem {
    rawLrcTxt?: string;
}

interface PlaylistItemBase extends MediaRef {
    title?: string;
    artist?: string; // 歌单创建者或拥有者
    artwork?: string;
    coverImg?: string; // 旧封面字段，用 artwork
    description?: string;
    worksNum?: number;
    isOwner?: boolean; // 当前账号拥有该歌单时为 true
    playCount?: number;
    createdAt?: number;
    createAt?: number; // 旧字段，用 createdAt
}

interface PlaylistItem extends PlaylistItemBase {
    musicList: MusicItem[];
}

interface AlbumItemBase extends MediaRef {
    title: string;
    artist?: string;
    artwork?: string;
    date?: string;
    description?: string;
    worksNum?: number;
}

interface ArtistItem extends MediaRef {
    name: string;
    avatar?: string;
    fans?: number;
    description?: string;
    worksNum?: number;
}

interface PlaylistGroup {
    title?: string;
    data: PlaylistItemBase[];
}

interface PaginationResponse<T> {
    isEnd?: boolean; // true 表示最后一页，false 表示后面还有数据
    data?: T[];
}

interface SearchResult<T> {
    isEnd?: boolean;
    data: T[];
}

interface MediaItemByType {
    music: MusicItem;
    album: AlbumItemBase;
    artist: ArtistItem;
    playlist: PlaylistItemBase;
    lyric: LyricItem;
}

interface PluginSearchSource {
    id: string;
    name: string;
    supportedTypes: MediaType[];
}

interface RecommendTag {
    id: string;
    title?: string;
    [key: string]: unknown; // 额外字段会传回 getRecommendPlaylistsByTag
}

interface RecommendTagGroup {
    title?: string;
    data: RecommendTag[];
}

interface RecommendPlaylistTagsResult {
    pinned?: RecommendTag[];
    data?: RecommendTagGroup[];
}

interface Comment {
    id?: string;
    nickName: string;
    avatar?: string;
    comment: string;
    like?: number;
    createdAt?: number; // 毫秒时间戳
    createAt?: number; // 旧字段，兼容读取
    location?: string;
    replies?: Comment[]; // 只展示一层回复
}

interface MediaSource {
    url?: string;
    headers?: Record<string, string>;
    userAgent?: string;
    quality?: QualityKey;
    size?: number;
    maxAge?: number; // URL 缓存秒数
}

interface RawLyric {
    rawLrc?: string;
    translation?: string;
    romanization?: string;
    lines?: RawLyricLine[];
    lrc?: string; // 旧字段，用 rawLrc
}

interface RawLyricLine {
    start: number; // 毫秒
    end?: number; // 毫秒
    original: RawLyricText;
    translation?: RawLyricText;
    romanization?: RawLyricText;
    voice?: string;
    isBackground?: boolean;
}

type RawLyricText = string | RawLyricSegment[];

interface RawLyricSegment {
    start: number; // 毫秒
    end?: number; // 毫秒
    text: string;
}

interface CreateUserPlaylistInput {
    title: string;
    description?: string;
    isPublic?: boolean;
}

interface UpdateUserPlaylistInput {
    title?: string;
    description?: string | null; // null 表示清空简介
    isPublic?: boolean;
}

interface AlbumInfoResult {
    isEnd?: boolean;
    albumItem?: Partial<AlbumItemBase>;
    musicList?: MusicItem[];
}

interface PlaylistInfoResult {
    isEnd?: boolean;
    playlistItem?: Partial<PlaylistItemBase>;
    musicList?: MusicItem[];
}

interface TopListInfoResult {
    isEnd?: boolean;
    topListItem?: Partial<PlaylistItemBase>;
    musicList?: MusicItem[];
}
```

## 搜索源声明

静态来源填写在插件的 `searchSources` 字段。按账号配置或远端目录变化的来源由 `getSearchSources()` 动态返回。两者可以同时提供，动态请求失败时使用静态来源。`id` 在插件内保持稳定。每个来源的 `supportedTypes` 决定搜索页可选择的类型。`supportedSearchType` 填所有来源支持类型的并集，供不显示来源选择器的歌词搜索使用。

旧版客户端可能忽略 `getSearchSources()`，动态搜索插件保留静态 `searchSources` 作为回退。静态和动态来源都支持歌单搜索时，需在 `supportedSearchType` 和来源 `supportedTypes` 中声明 `playlist`。

```js
searchSources: [
    {
        id: 'catalog',
        name: '主站',
        supportedTypes: ['music', 'album', 'artist', 'playlist'],
    },
],
supportedSearchType: ['music', 'album', 'artist', 'playlist'],
defaultSearchType: 'music',
```

## search(query, page, type, sourceId)

按关键词、页码、媒体类型和来源搜索。`page` 从 1 开始。每个搜索类型返回对应媒体条目。

```ts
参数: {
    query: string;
    page: number;
    type: MediaType;
    sourceId?: string;
}
返回: SearchResult<MediaItemByType[typeof type]>

interface SearchResult<T> {
    isEnd?: boolean;
    data: T[];
}
```

## getSearchSources()

动态读取插件当前可用的搜索源。

```ts
参数: 无
返回: PluginSearchSource[]

interface PluginSearchSource {
    id: string;
    name: string;
    supportedTypes: MediaType[];
}
```

## getMediaSource(item, quality)

解析歌曲在指定音质下的可播放地址。认证请求头放入 `headers`。URL 有效期不确定时省略 `maxAge`。

```ts
参数: {
    item: MusicItem;
    quality: QualityKey;
}
返回: MediaSource | null

type QualityKey = 'low' | 'standard' | 'high' | 'super';
interface MediaSource {
    url?: string;
    headers?: Record<string, string>;
    userAgent?: string;
    quality?: QualityKey;
    size?: number;
    maxAge?: number; // 秒
}
```

## getMusicInfo(item)

获取歌曲补充信息。只返回需要更新的字段，避免把空值覆盖到已有信息。若提供 `lyricsUrl`，插件必须先把相对路径补成绝对 HTTP(S) URL。OpenMusic 会基于绝对 URL 识别详情异步补回的歌词来源并重新取词。

```ts
参数: { item: MusicItem }
返回: Partial<MusicItem> | null
```

## getLyric(item)

获取歌词。可返回 LRC 或纯文本，也可返回带毫秒时间的结构化歌词。没有歌词时返回 `null`。

MusicDou 歌曲信息可能通过 `lyricsUrl` 返回歌词地址。服务端可以返回相对站点根路径的路径，例如 `/api/v1/open/songs/{id}/lyrics`。MusicDou 插件必须将它拼接成绝对 HTTP(S) URL 放入歌曲条目，再为受保护的歌词请求附带 `X-MusicBean` 请求头，并把响应文本作为 `rawLrc` 返回。可参考 [examples/musicdou.js](examples/musicdou.js)。

```ts
参数: { item: MusicItem }
返回: RawLyric | null

interface RawLyric {
    rawLrc?: string;
    translation?: string;
    romanization?: string;
    lines?: RawLyricLine[];
}

interface RawLyricLine {
    start: number; // 毫秒
    end?: number; // 毫秒
    original: string | RawLyricSegment[];
    translation?: string | RawLyricSegment[];
    romanization?: string | RawLyricSegment[];
    voice?: string;
    isBackground?: boolean;
}

interface RawLyricSegment {
    start: number; // 毫秒
    end?: number; // 毫秒
    text: string;
}
```

## getAlbumInfo(item, page)

分页读取专辑详情和曲目。

```ts
参数: {
    item: AlbumItemBase;
    page: number;
}
返回: AlbumInfoResult | null

interface AlbumInfoResult {
    isEnd?: boolean;
    albumItem?: Partial<AlbumItemBase>;
    musicList?: MusicItem[];
}
```

## getArtistWorks(item, page, type)

分页读取歌手的单曲或专辑作品。`type` 只能是 `music` 或 `album`。

```ts
参数: {
    item: ArtistItem;
    page: number;
    type: 'music' | 'album';
}
返回: SearchResult<MusicItem> | SearchResult<AlbumItemBase>
```

## getUserPlaylists(page)

分页读取当前账号创建的歌单。提供“我的”平台标签时声明 `collectionCapabilities.myPlaylists: true`。

```ts
参数: { page: number }
返回: PaginationResponse<PlaylistItemBase>

interface PaginationResponse<T> {
    isEnd?: boolean;
    data?: T[];
}
```

## getFavoritePlaylists(page)

分页读取当前账号收藏的远程歌单。提供“收藏”平台标签时声明 `collectionCapabilities.favoritePlaylists: true`。

```ts
参数: { page: number }
返回: PaginationResponse<PlaylistItemBase>
```

## getFavoriteMusic(page)

分页读取账号收藏的歌曲。实现此方法后，当插件平台有“我的”标签时，OpenMusic 会显示收藏歌曲入口。

```ts
参数: { page: number }
返回: PaginationResponse<MusicItem>
```

## createUserPlaylist(input)

在当前账号下创建歌单。成功返回歌单摘要，失败时抛出异常。

```ts
参数: {
    input: {
        title: string;
        description?: string;
        isPublic?: boolean;
    };
}
返回: PlaylistItemBase | null
```

## updateUserPlaylist(item, patch)

更新当前账号自己的歌单。`description: null` 表示清空简介。

```ts
参数: {
    item: PlaylistItemBase;
    patch: {
        title?: string;
        description?: string | null;
        isPublic?: boolean;
    };
}
返回: void
```

## deleteUserPlaylist(item)

删除当前账号自己的歌单。

```ts
参数: { item: PlaylistItemBase }
返回: void
```

## addMusicToUserPlaylist(item, songs)

向当前账号自己的歌单添加歌曲，参数是完整的歌曲条目。

```ts
参数: {
    item: PlaylistItemBase;
    songs: MusicItem[];
}
返回: void
```

## removeMusicFromUserPlaylist(item, refs)

从当前账号自己的歌单移除歌曲。`refs` 只传媒体身份，避免传递不必要的完整歌曲对象。

```ts
参数: {
    item: PlaylistItemBase;
    refs: MediaRef[];
}
返回: void
```

## isMusicFavorite(item)

查询账号是否收藏该歌曲。OpenMusic 仅在 `isMusicFavorite` 和 `setMusicFavorite` 都存在时使用插件收藏状态。

```ts
参数: { item: MusicItem }
返回: boolean
```

## setMusicFavorite(item, favorite)

将歌曲收藏状态设置为 `favorite`。`false` 表示取消收藏。此参数表示目标状态，不是切换指令。

```ts
参数: {
    item: MusicItem;
    favorite: boolean;
}
返回: void
```

## isPlaylistFavorite(item)

查询当前账号是否收藏指定远程歌单。OpenMusic 仅在本函数和 `setPlaylistFavorite` 都存在时显示歌单收藏状态操作。

```ts
参数: { item: PlaylistItemBase }
返回: boolean
```

## setPlaylistFavorite(item, favorite)

将远程歌单的收藏状态设置为 `favorite`。`false` 表示取消收藏。插件必须调用平台对应的取消收藏接口。

```ts
参数: {
    item: PlaylistItemBase;
    favorite: boolean;
}
返回: void
```

## getPlaylistInfo(item, page)

分页读取歌单详情和曲目。列表方法可以只返回摘要，打开歌单时由本方法加载曲目。若 `playlistItem.isOwner` 为 `true`，OpenMusic 会隐藏收藏按钮；字段缺失或为 `false` 时仍显示收藏按钮。

```ts
参数: {
    item: PlaylistItemBase;
    page: number;
}
返回: PlaylistInfoResult | null

interface PlaylistInfoResult {
    isEnd?: boolean;
    playlistItem?: Partial<PlaylistItemBase>;
    musicList?: MusicItem[];
}
```

## getTopLists()

返回榜单分组。`title` 是分组名称，`data` 是该组的榜单条目。

```ts
参数: 无
返回: PlaylistGroup[]

interface PlaylistGroup {
    title?: string;
    data: PlaylistItemBase[];
}

// 示例返回值
[
    {
        title: '官方榜',
        data: [
            {
                platform: 'example',
                id: 'daily-top-50',
                title: '每日新歌榜',
                artist: 'Example Music',
                artwork: 'https://example.com/daily-top-50.jpg',
            },
        ],
    },
]
```

## getTopListDetail(item, page)

分页读取指定榜单的歌曲。

```ts
参数: {
    item: PlaylistItemBase;
    page: number;
}
返回: TopListInfoResult

interface TopListInfoResult {
    isEnd?: boolean;
    topListItem?: Partial<PlaylistItemBase>;
    musicList?: MusicItem[];
}
```

## getRecommendPlaylistTags()

读取推荐歌单标签。`pinned` 是置顶标签；`data` 是分组标签。

```ts
参数: 无
返回: RecommendPlaylistTagsResult

interface RecommendPlaylistTagsResult {
    pinned?: RecommendTag[];
    data?: RecommendTagGroup[];
}

interface RecommendTag {
    id: string;
    title?: string;
    [key: string]: unknown;
}

interface RecommendTagGroup {
    title?: string;
    data: RecommendTag[];
}
```

## getRecommendPlaylistsByTag(tag, page)

按标签分页读取推荐歌单。`tag` 是 `getRecommendPlaylistTags()` 返回的标签对象，额外字段会原样传回。

```ts
参数: {
    tag: RecommendTag;
    page?: number;
}
返回: PaginationResponse<PlaylistItemBase>
```

## getMusicComments(item, page)

分页读取歌曲评论。`createdAt` 使用毫秒时间戳。

```ts
参数: {
    item: MusicItem;
    page?: number;
}
返回: PaginationResponse<Comment>

interface Comment {
    id?: string;
    nickName: string;
    avatar?: string;
    comment: string;
    like?: number;
    createdAt?: number;
    location?: string;
    replies?: Comment[];
}
```

## importMusicItem(urlLike)

从分享链接或平台 ID 解析歌曲。无法识别时返回 `null`。

```ts
参数: { urlLike: string }
返回: MusicItem | null
```

## importPlaylist(urlLike)

从分享链接解析歌单歌曲。此函数导入歌曲列表，不会创建远程歌单。

```ts
参数: { urlLike: string }
返回: MusicItem[] | null
```

## getMusicSheetInfo(sheetItem, page)（旧接口）

旧歌单详情函数。新插件使用 `getPlaylistInfo(item, page)`。

```ts
参数: {
    sheetItem: PlaylistItem;
    page: number;
}
返回: {
    isEnd?: boolean;
    sheetItem?: Partial<PlaylistItemBase>;
    musicList?: MusicItem[];
} | null
```

## importMusicSheet(urlLike)（旧接口）

旧歌单导入函数。新插件使用 `importPlaylist(urlLike)`。

```ts
参数: { urlLike: string }
返回: MusicItem[] | null
```

## getRecommendSheetTags()（旧接口）

旧推荐歌单标签函数。新插件使用 `getRecommendPlaylistTags()`。

```ts
参数: 无
返回: RecommendPlaylistTagsResult
```

## getRecommendSheetsByTag(tag, page)（旧接口）

旧推荐歌单查询函数。新插件使用 `getRecommendPlaylistsByTag(tag, page)`。

```ts
参数: {
    tag: RecommendTag;
    page?: number;
}
返回: PaginationResponse<PlaylistItemBase>
```

## 运行环境

插件沙箱提供全局对象 `env`。`env.getUserVariables()` 可读取用户填写的设置，`env.userVariables` 是设置快照，`env.appVersion`、`env.os`、`env.lang` 提供客户端信息，`env.capabilities` 提供宿主能力标志。

可通过 `require('axios')` 发起请求。每个插件拥有隔离的 Axios 实例。插件使用标准 CommonJS。

## 完整示例

[examples/full-plugin.example.js](examples/full-plugin.example.js) 展示完整插件对象、字段映射、分页处理和方法实现。示例中的函数注释指向本文同名函数章节，参数与返回结构以本文档为准。示例接口地址是占位内容，需要替换为目标平台的实际接口。

[examples/musicdou.js](examples/musicdou.js) 展示 MusicDou Open API 的实际接入方式，包括账号歌单、收藏歌单、单曲收藏、播放流、歌词和取消收藏歌单。

[examples/opensubsonic.js](examples/opensubsonic.js) 展示 OpenSubsonic 的登录令牌、媒体库搜索、歌曲流、收藏和个人歌单操作。填写服务器地址、用户名和密码即可使用。

[examples/jellyfin.js](examples/jellyfin.js) 展示 Jellyfin 的用户名密码登录、媒体库搜索、原生播放流、歌词、收藏和歌单操作。填写服务器地址、用户名和密码即可使用。

[examples/plex.js](examples/plex.js) 展示 Plex Token 认证、音乐资料库搜索源、歌曲直连播放、专辑与艺人详情及个人播放列表。填写服务器地址与 Plex 用户 Token 即可使用。
