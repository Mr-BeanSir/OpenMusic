# MusicDou OpenAPI 与 OpenMusic 插件能力差距

## 结论

`backend/src/routes/openApi.js` 实际是受 `X-MusicBean` 保护的 Express 路由，不是 OpenAPI/Swagger schema。它已覆盖 MusicDou 私人音乐站的单曲搜索、单曲详情、歌词、流媒体、单曲收藏，以及个人歌单的读取和主要写操作。歌曲和歌单响应会在对应 S3 对象存在时直接提供公开 `coverUrl`，歌曲还会提供 `lyricsUrl`，因此不需要单独的封面读取路由。

MusicDou 目前没有专辑和歌手实体，你确认这部分暂不开发。已有的单曲搜索/详情/歌词/播放、S3 封面 URL、分页歌单管理和单曲收藏可以直接对接。需要新增或补齐的后端功能是歌单搜索、收藏歌单列表与收藏操作，以及外部歌曲从歌单移除的 ID 支持。OpenMusic 插件协议与对应界面现已支持这些功能。

## 已有路由与插件映射

所有路由先验证 `X-MusicBean`，并设置 `Cache-Control: private, no-store`。成功响应包装为 `{ success: true, data }`，写操作无正文时返回 204。出错响应为 `{ success: false, error, message }`。

| MusicDou 路由 | 现有能力 | OpenMusic 插件映射与注意事项 |
| --- | --- | --- |
| `GET /me` | 返回当前 API key 对应的用户 id 和 username | 可用于插件连通性/账号信息检查。当前没有标准化的插件账号状态页面，`userVariables` 可保存 API key。 |
| `GET /platforms` | 返回支持单曲搜索的来源 `id/name` | 对应 `searchSources` 或平台选择项。当前只筛 `music` 类型。 |
| `GET /songs?q=&platform=&limit=&offset=` | 搜索 MusicDou 本地库或指定音乐源的歌曲；外部来源要求非空 `q` | 对应 `search(query, page, 'music', sourceId)`。需把页码换成 `offset=(page-1)*limit`，并把 `{items,pagination.hasMore}` 换成插件的 `{data,isEnd}`。 |
| `GET /songs/:id` | 返回歌曲基础信息、来源媒体字段及可选的 `streamPath/lyricsUrl/coverUrl/likedAt` | 对应 `getMusicInfo`。响应字段需映射到 `MusicItem` 的 `title/artist/album/duration/artwork` 等字段。S3 对象不存在时 URL 字段可能缺失或为空，封面回退为空，歌词回退为 OpenMusic 的“暂无歌词”状态。外部歌曲 ID 是 MusicDou 生成的签名 `ext_...`，不是来源插件原始 id。 |
| `GET /songs/:id/stream` | 支持 Range 请求并代理本地或外部音源 | 对应 `getMediaSource`。返回的 `MediaSource` 可携带 `headers: {'X-MusicBean': key}`，MusicFree 原生音频层通过音源头播放。 |
| `GET /playlists?scope=visible\|mine\|public&limit=&offset=` | 分页列出可见、我的或公开歌单，摘要可含 `coverUrl/ownerAvatarUrl` | 对应 `getUserPlaylists(page)`。插件分页协议使用从 1 开始的页码，MusicDou `limit/offset` 可直接换算。封面 URL 缺失或为空时映射为空封面。 |
| `POST /playlists` | 创建歌单，支持 `name/description/isPublic` | 对应 `createUserPlaylist({title, description, isPublic})`。 |
| `GET /playlists/:id` | 返回歌单元数据，包括 owner、isPublic、isDefault、songCount、可选 `coverUrl/ownerAvatarUrl` 和时间戳 | 可作为 `getPlaylistInfo` 的元数据来源。详情未返回封面时，插件沿用列表项已有封面。 |
| `PATCH /playlists/:id` | 更新 `name/description/isPublic`，仅所有者可改，默认歌单不可改 | 对应 `updateUserPlaylist(item, patch)`。 |
| `DELETE /playlists/:id` | 删除自建非默认歌单，同时清理歌单收藏与封面 | 对应 `deleteUserPlaylist(item)`。 |
| `GET /playlists/:id/songs?limit=&offset=` | 分页返回歌单曲目 | 对应 `getPlaylistInfo(item,page)`。响应需映射为 `{playlistItem,musicList,isEnd}`。 |
| `PATCH /playlists/:id/songs` | 通过 `addSongIds/removeSongIds` 修改曲目成员；仅所有者可编辑 | 对应 `addMusicToUserPlaylist(item, songs)` 和 `removeMusicFromUserPlaylist(item, refs)`。当前新增项接受平台歌曲 ID，但删除项只接受本地 24 位 song id，无法移除 `ext_...` 外部来源歌曲。 |
| `GET /favorites?limit=&offset=` | 分页返回当前用户收藏的单曲，按收藏时间倒序 | 对应 `getFavoriteMusic(page)`，可以作为 MusicDou “我喜欢”曲目列表。 |
| `PUT /favorites/:id` / `DELETE /favorites/:id` | 添加/移除单曲收藏，写入时会把外部歌曲确保落入 MusicDou 曲库 | 对应 `isMusicFavorite(item)` 和 `setMusicFavorite(item, favorite)`。按明确状态写入可安全重试。 |

## 建议 MusicDou 增加的后端路由

### 歌单搜索

OpenMusic 搜索协议包含 `playlist` 类型，MusicDou 当前只有按 `scope` 浏览歌单，没有关键词搜索歌单。建议优先提供：

```http
GET /playlists/search?q={query}&scope=visible&limit=20&offset=0
```

返回 `{items: PlaylistSummary[], pagination: {limit, offset, hasMore}}`，字段沿用 `GET /playlists`。`scope` 建议支持 `visible/mine/public`，使插件能映射当前用户可见歌单、本人歌单和公开歌单。OpenMusic 插件映射为 `search(query,page,'playlist',sourceId)`。

Express 路由要把 `/playlists/search` 放在 `/playlists/:id` 之前，否则 `search` 会先被当作歌单 id 匹配。

### 歌单收藏

`GET /favorites` 表示收藏单曲，当前没有收藏歌单的路由。建议沿用 `/playlists` 资源：

```http
GET /playlists?scope=favorites&limit=20&offset=0
PUT /playlists/:id/favorite
DELETE /playlists/:id/favorite
```

列表返回同一 `PlaylistSummary` 分页结构。写操作应只允许收藏对当前用户可见的非默认歌单。现有 `PlaylistFavorite` 模型可承担此功能。OpenMusic 映射到 `getFavoritePlaylists`、`isPlaylistFavorite` 和 `setPlaylistFavorite`。

## 后端优先级建议

1. 歌单搜索，完成后 MusicDou 搜索源可同时声明 `music` 与 `playlist`。
2. 收藏歌单列表和收藏/取消收藏操作，接入歌单详情页的账号收藏状态。
3. 外部来源歌曲从歌单移除的支持，使歌单新增/移除操作成对可用。
歌曲搜索、歌曲信息、S3 封面与歌词 URL、Range 流媒体、个人歌单 CRUD、歌单成员修改和单曲收藏已经有路由，本次暂不建议重复新增。插件实现仍需把后端 DTO 映射到 OpenMusic 插件协议类型，并为可选字段缺失或空字符串提供兜底。

### 已有路由需要补齐的能力

- `PATCH /playlists/:id/songs` 的 `removeSongIds` 应接受 `readTrackId` 可识别的平台歌曲 ID，且只移除该歌单成员。否则插件可添加外部曲目，却不能从歌单移除它们。

## 本次建议开发的接口清单

- `GET /playlists/search?q=&scope=&limit=&offset=`，新增歌单搜索，返回现有歌单摘要分页结构。建议支持 `visible`、`mine`、`public` scope。把此路由注册在 `/playlists/:id` 之前。
- `GET /playlists?scope=favorites&limit=&offset=`，扩展现有歌单列表 scope，分页返回当前账号收藏的歌单。
- `GET /playlists/:id/favorite`，返回 `{ isFavorite: boolean }`，供插件读取当前账号状态并显示收藏按钮状态。
- `PUT /playlists/:id/favorite` 与 `DELETE /playlists/:id/favorite`，分别收藏和取消收藏当前用户可见的非默认歌单。写操作保持幂等。
- 扩展 `PATCH /playlists/:id/songs` 的 `removeSongIds` 校验，接受 `readTrackId` 可识别的本地与外部歌曲 ID，并只移除该歌单中的对应成员。

当前不需要开发专辑或歌手相关接口。`GET /songs`、`GET /songs/:id`、流媒体、S3 封面与歌词 URL、歌单 CRUD/曲目读取和收藏单曲接口继续沿用；只需完成上述缺口后由 MusicDou 插件映射。
