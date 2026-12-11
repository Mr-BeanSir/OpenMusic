/* global env */

/*
 * OpenMusic 插件完整能力示例。
 *
 * 这是 CommonJS 示例，不对应真实音乐平台。把 API_BASE_URL、接口路径与字段映射
 * 替换为你自己的服务后再安装。所有返回值都应符合 PLUGIN_DEVELOPMENT.md 中的 DTO。
 * 函数参数、响应字段和数据结构见 PLUGIN_DEVELOPMENT.md 中同名函数章节。
 * 未实现的可选能力可以删除，collectionCapabilities 也应只声明实际支持的能力。
 */

const axios = require('axios');

const PLATFORM = 'example-platform';
const PAGE_SIZE = 20;
const LOCAL_SOURCE_ID = 'local-catalog';

function getSettings() {
    const variables = env.getUserVariables();
    const baseURL =
        typeof variables.apiBaseUrl === 'string'
            ? variables.apiBaseUrl.trim().replace(/\/+$/, '')
            : '';
    const apiKey =
        typeof variables.apiKey === 'string' ? variables.apiKey.trim() : '';

    if (!baseURL || !apiKey) {
        throw new Error('请先填写站点地址和 API Key');
    }

    return { baseURL, apiKey };
}

function createClient() {
    const { baseURL, apiKey } = getSettings();
    return axios.create({
        baseURL: `${baseURL}/api/v1`,
        timeout: 10000,
        headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${apiKey}`,
        },
    });
}

function absoluteSiteUrl(value) {
    const url = text(value);
    if (!url) return undefined;
    if (/^https?:\/\//i.test(url)) return url;
    const { baseURL } = getSettings();
    return `${baseURL}/${url.replace(/^\/+/, '')}`;
}

async function request(method, path, options) {
    const response = await createClient().request({
        method,
        url: path,
        ...options,
    });
    return response.data;
}

function pageParams(page) {
    const currentPage = Number.isInteger(page) && page > 0 ? page : 1;
    return {
        page: currentPage,
        pageSize: PAGE_SIZE,
    };
}

function pageResult(response, mapItem) {
    const data = Array.isArray(response?.items) ? response.items : [];
    return {
        isEnd: response?.pagination?.hasMore !== true,
        data: data.map(mapItem),
    };
}

function text(value, fallback = '') {
    return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function mapMusic(item = {}) {
    return {
        ...item,
        platform: PLATFORM,
        id: String(item.id ?? ''),
        title: text(item.title),
        artist: text(item.artist),
        album: text(item.album),
        artwork: text(item.artwork || item.coverUrl),
        // OpenMusic 用绝对 HTTP(S) 歌词地址识别歌曲详情补回的新歌词来源。
        lyricsUrl: absoluteSiteUrl(item.lyricsUrl),
        duration: Number.isFinite(Number(item.duration))
            ? Number(item.duration)
            : 0,
    };
}

function mapAlbum(item = {}) {
    return {
        ...item,
        platform: PLATFORM,
        id: String(item.id ?? ''),
        title: text(item.title),
        artist: text(item.artist),
        artwork: text(item.artwork || item.coverUrl),
    };
}

function mapArtist(item = {}) {
    return {
        ...item,
        platform: PLATFORM,
        id: String(item.id ?? ''),
        name: text(item.name),
        avatar: text(item.avatar),
    };
}

function mapPlaylist(item = {}) {
    return {
        ...item,
        platform: PLATFORM,
        id: String(item.id ?? ''),
        title: text(item.title || item.name),
        artist: text(item.artist || item.owner),
        artwork: text(item.artwork || item.coverUrl),
        description: text(item.description),
        worksNum: Number.isFinite(Number(item.worksNum ?? item.songCount))
            ? Number(item.worksNum ?? item.songCount)
            : 0,
        // 自有歌单设置为 true，OpenMusic 会在详情页隐藏收藏按钮。
        isOwner: item.isOwner === true,
    };
}

function mapMedia(type, item) {
    if (type === 'album') return mapAlbum(item);
    if (type === 'artist') return mapArtist(item);
    if (type === 'playlist') return mapPlaylist(item);
    return mapMusic(item);
}

function encodeId(item) {
    return encodeURIComponent(String(item.id));
}

function externalSongRef(item) {
    return {
        id: String(item.id),
        platform: item.sourcePlatform || 'local-database',
    };
}

function mapComment(comment = {}) {
    return {
        id: comment.id == null ? undefined : String(comment.id),
        nickName: text(comment.nickName || comment.author),
        avatar: text(comment.avatar) || undefined,
        comment: text(comment.comment || comment.content),
        like: Number.isFinite(Number(comment.like))
            ? Number(comment.like)
            : undefined,
        createdAt: Number.isFinite(Number(comment.createdAt))
            ? Number(comment.createdAt)
            : undefined,
        location: text(comment.location) || undefined,
        replies: Array.isArray(comment.replies)
            ? comment.replies.map(mapComment)
            : undefined,
    };
}

module.exports = {
    platform: PLATFORM,
    version: '1.0.0',
    author: 'Example',
    description: '展示 OpenMusic 插件协议中可选能力的注释示例',
    userVariables: [
        {
            key: 'apiBaseUrl',
            name: '站点地址',
            hint: '例如 https://music.example.com',
        },
        {
            key: 'apiKey',
            name: 'API Key',
            hint: '在你的服务端创建',
        },
    ],

    // 这两个声明决定插件是否出现在歌单平台列表及显示哪些标签。
    collectionCapabilities: {
        myPlaylists: true,
        favoritePlaylists: true,
    },

    // 静态来源始终可作为首次显示或动态请求失败时的回退。
    // source id 必须在本插件内稳定，且与 search() 收到的 sourceId 对应。
    searchSources: [
        {
            id: LOCAL_SOURCE_ID,
            name: '站内曲库',
            supportedTypes: ['music', 'album', 'artist', 'playlist', 'lyric'],
        },
    ],

    // 可同时声明 searchSources 与 getSearchSources，当前 OpenMusic 两者都支持。
    // 动态方法成功时使用动态结果，失败时宿主回退到上面的静态声明。
    // 固定来源的简单插件只保留 searchSources 即可。
    // 旧版客户端可能只读取 searchSources、忽略 getSearchSources；动态来源插件应保留静态回退，
    // 并用 supportedSearchType 声明所有来源支持类型。只声明动态方法的插件在旧客户端上
    // 可能无法显示来源选项，且旧客户端按 supportedSearchType 搜索时不会传 sourceId。
    async getSearchSources() {
        const response = await request('GET', '/search/sources');
        const sources = Array.isArray(response?.items) ? response.items : [];
        return sources.flatMap(source => {
            const id = text(source?.id);
            if (!id) return [];
            return [
                {
                    id,
                    name: text(source.name, id),
                    supportedTypes: Array.isArray(source.supportedTypes)
                        ? source.supportedTypes
                        : ['music'],
                },
            ];
        });
    },

    // 这是所有搜索源支持类型的并集，供歌词搜索等不展示搜索源选择器的场景使用。
    // 每个来源的 supportedTypes 仍决定搜索页最终显示哪些类型。
    supportedSearchType: ['music', 'album', 'artist', 'playlist', 'lyric'],
    defaultSearchType: 'music',

    // type 为 music / album / artist / playlist / lyric。
    // lyric 搜索项可以供歌词匹配流程使用，不显示为搜索页 Tab。
    // 返回分页形状 { isEnd, data }，其中 data 项的结构按 type 区分。
    async search(query, page, type, sourceId) {
        const response = await request('GET', '/search', {
            params: {
                query,
                type,
                source: sourceId || LOCAL_SOURCE_ID,
                ...pageParams(page),
            },
        });
        return pageResult(response, item => mapMedia(type, item));
    },

    // 返回可播放地址及流所需的 HTTP 请求头。地址有效期未知时省略 maxAge。
    async getMediaSource(item, quality) {
        const response = await request(
            'GET',
            `/songs/${encodeId(item)}/source`,
            {
                params: { quality },
            },
        );
        if (!text(response?.url)) return null;
        return {
            url: response.url,
            headers: response.headers || undefined,
            userAgent: response.userAgent || undefined,
            quality,
            size: Number.isFinite(Number(response.size))
                ? Number(response.size)
                : undefined,
            maxAge: Number.isFinite(Number(response.maxAge))
                ? Number(response.maxAge)
                : undefined,
        };
    },

    // 只返回需要补充的字段。不要把空字段覆盖到搜索结果已有的信息上。
    async getMusicInfo(item) {
        const response = await request('GET', `/songs/${encodeId(item)}`);
        if (!response) return null;
        return mapMusic({ ...item, ...response });
    },

    // 支持 LRC 纯文本或结构化歌词 lines。没有歌词时返回 null。
    async getLyric(item) {
        const response = await request(
            'GET',
            `/songs/${encodeId(item)}/lyrics`,
        );
        if (!response) return null;
        return {
            rawLrc: text(response.rawLrc) || undefined,
            translation: text(response.translation) || undefined,
            romanization: text(response.romanization) || undefined,
            lines: Array.isArray(response.lines) ? response.lines : undefined,
        };
    },

    // 专辑详情使用 { albumItem, musicList, isEnd }。
    async getAlbumInfo(item, page) {
        const response = await request('GET', `/albums/${encodeId(item)}`, {
            params: pageParams(page),
        });
        return {
            albumItem: response?.album ? mapAlbum(response.album) : undefined,
            musicList: (Array.isArray(response?.items)
                ? response.items
                : []
            ).map(mapMusic),
            isEnd: response?.pagination?.hasMore !== true,
        };
    },

    // 歌手作品的 type 只有 music 和 album。
    async getArtistWorks(item, page, type) {
        const response = await request(
            'GET',
            `/artists/${encodeId(item)}/works`,
            {
                params: { type, ...pageParams(page) },
            },
        );
        return pageResult(response, result => mapMedia(type, result));
    },

    // 需声明 collectionCapabilities.myPlaylists: true，读取当前账号创建的歌单。
    async getUserPlaylists(page) {
        const response = await request('GET', '/me/playlists', {
            params: pageParams(page),
        });
        return pageResult(response, mapPlaylist);
    },

    // 需声明 collectionCapabilities.favoritePlaylists: true，读取账号收藏的远程歌单。
    async getFavoritePlaylists(page) {
        const response = await request('GET', '/me/favorite-playlists', {
            params: pageParams(page),
        });
        return pageResult(response, mapPlaylist);
    },

    // 读取歌单详情与曲目。mediaList 项必须是 MusicItem。
    async getPlaylistInfo(item, page) {
        const response = await request(
            'GET',
            `/playlists/${encodeId(item)}/songs`,
            { params: pageParams(page) },
        );
        return {
            playlistItem: response?.playlist
                ? mapPlaylist(response.playlist)
                : mapPlaylist(item),
            musicList: (Array.isArray(response?.items)
                ? response.items
                : []
            ).map(mapMusic),
            isEnd: response?.pagination?.hasMore !== true,
        };
    },

    // 新建当前账号自己的歌单，返回完整的歌单摘要。
    async createUserPlaylist(input) {
        const response = await request('POST', '/me/playlists', {
            data: {
                title: input.title,
                description: input.description,
                isPublic: input.isPublic,
            },
        });
        return response?.playlist ? mapPlaylist(response.playlist) : null;
    },

    // 修改自有歌单。description: null 表示清空简介。
    async updateUserPlaylist(item, patch) {
        await request('PATCH', `/me/playlists/${encodeId(item)}`, {
            data: patch,
        });
    },

    // 删除自有歌单。平台如不支持该动作，可省略此方法及相关 UI 能力。
    async deleteUserPlaylist(item) {
        await request('DELETE', `/me/playlists/${encodeId(item)}`);
    },

    // 添加曲目时传完整 MusicItem[]。
    async addMusicToUserPlaylist(playlist, items) {
        await request('POST', `/me/playlists/${encodeId(playlist)}/songs`, {
            data: { items: items.map(externalSongRef) },
        });
    },

    // 删除曲目时传 MediaRef[]，而非完整歌曲对象。
    async removeMusicFromUserPlaylist(playlist, refs) {
        await request('DELETE', `/me/playlists/${encodeId(playlist)}/songs`, {
            data: { items: refs },
        });
    },

    // 读取账号收藏的单曲；实现此方法后会显示对应歌单入口。
    async getFavoriteMusic(page) {
        const response = await request('GET', '/me/favorite-songs', {
            params: pageParams(page),
        });
        return pageResult(response, mapMusic);
    },

    // 查询单曲收藏状态；收藏操作按方法是否实现判断。
    async isMusicFavorite(item) {
        const response = await request(
            'GET',
            `/me/favorite-songs/${encodeId(item)}`,
        );
        return response?.isFavorite === true;
    },

    // 收藏单曲。favorite 是目标状态，避免先查询再翻转产生竞态。
    async setMusicFavorite(item, favorite) {
        await request(
            favorite ? 'PUT' : 'DELETE',
            `/me/favorite-songs/${encodeId(item)}`,
        );
    },

    // 查询当前账号是否收藏该歌单；收藏操作按方法是否实现判断。
    async isPlaylistFavorite(item) {
        const response = await request(
            'GET',
            `/me/favorite-playlists/${encodeId(item)}`,
        );
        return response?.isFavorite === true;
    },

    // 收藏/取消收藏歌单；两种目标状态都要实现。
    async setPlaylistFavorite(item, favorite) {
        await request(
            favorite ? 'PUT' : 'DELETE',
            `/me/favorite-playlists/${encodeId(item)}`,
        );
    },

    // 参数与返回结构见 PLUGIN_DEVELOPMENT.md 的 getTopLists() 章节。
    async getTopLists() {
        const response = await request('GET', '/top-lists');
        const groups = Array.isArray(response?.groups) ? response.groups : [];
        return groups.map(group => ({
            title: text(group.title) || undefined,
            data: (Array.isArray(group.items) ? group.items : []).map(
                mapPlaylist,
            ),
        }));
    },

    // 读取榜单曲目；榜单入口由 getTopLists 提供。
    async getTopListDetail(item, page) {
        const response = await request('GET', `/top-lists/${encodeId(item)}`, {
            params: pageParams(page),
        });
        return {
            topListItem: response?.topList
                ? mapPlaylist(response.topList)
                : mapPlaylist(item),
            musicList: (Array.isArray(response?.items)
                ? response.items
                : []
            ).map(mapMusic),
            isEnd: response?.pagination?.hasMore !== true,
        };
    },

    // 推荐歌单标签可以分 pinned 和分组。
    async getRecommendPlaylistTags() {
        const response = await request('GET', '/recommendations/playlist-tags');
        const groups = Array.isArray(response?.groups) ? response.groups : [];
        return {
            pinned: (Array.isArray(response?.pinned)
                ? response.pinned
                : []
            ).map(tag => ({
                id: String(tag.id),
                title: text(tag.title) || undefined,
            })),
            data: groups.map(group => ({
                title: text(group.title) || undefined,
                data: (Array.isArray(group.items) ? group.items : []).map(
                    tag => ({
                        id: String(tag.id),
                        title: text(tag.title) || undefined,
                    }),
                ),
            })),
        };
    },

    // 按推荐分类分页读取歌单；分类标签由 getRecommendPlaylistTags 提供。
    async getRecommendPlaylistsByTag(tag, page) {
        const response = await request(
            'GET',
            `/recommendations/playlists/${encodeURIComponent(tag.id)}`,
            { params: pageParams(page) },
        );
        return pageResult(response, mapPlaylist);
    },

    // 分页读取单曲评论。
    async getMusicComments(item, page) {
        const response = await request(
            'GET',
            `/songs/${encodeId(item)}/comments`,
            { params: pageParams(page || 1) },
        );
        return pageResult(response, mapComment);
    },

    // 从分享链接、平台 ID 等输入解析单曲。无法识别时返回 null。
    async importMusicItem(urlLike) {
        const response = await request('POST', '/imports/song', {
            data: { input: urlLike },
        });
        return response?.item ? mapMusic(response.item) : null;
    },

    // 从分享链接导入歌单，返回歌曲数组。导入不等同于创建远程歌单。
    async importPlaylist(urlLike) {
        const response = await request('POST', '/imports/playlist', {
            data: { input: urlLike },
        });
        return (Array.isArray(response?.items) ? response.items : []).map(
            mapMusic,
        );
    },
};
