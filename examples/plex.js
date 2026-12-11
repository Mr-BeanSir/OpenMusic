/* global env */

/*
 * Plex music-library plugin for OpenMusic.
 * Configure the Plex server URL and a user X-Plex-Token in plugin settings.
 * Plex API reference: https://developer.plex.tv/
 */

const axios = require('axios');

const PLATFORM = 'plex';
const PAGE_SIZE = 30;
const MEDIA_TYPE = { artist: 8, album: 9, music: 10 };

function settings() {
    const variables = env.getUserVariables();
    const serverUrl =
        typeof variables.serverUrl === 'string'
            ? variables.serverUrl.trim().replace(/\/+$/, '')
            : '';
    const token =
        typeof variables.token === 'string' ? variables.token.trim() : '';
    if (!/^https?:\/\//i.test(serverUrl) || !token) {
        throw new Error('请填写有效的 Plex 服务器地址和 X-Plex-Token');
    }
    return { serverUrl, token };
}

function createClient() {
    const { serverUrl, token } = settings();
    return axios.create({
        baseURL: serverUrl,
        timeout: 20000,
        headers: {
            Accept: 'application/json',
            'X-Plex-Token': token,
            'X-Plex-Product': 'OpenMusic',
            'X-Plex-Client-Identifier': 'cn.douboke.openmusic',
            'X-Plex-Version': env.appVersion,
        },
    });
}

async function request(path, params = {}) {
    const response = await createClient().get(path, {
        params,
        paramsSerializer: { indexes: null },
    });
    return response.data?.MediaContainer || response.data?.mediaContainer || {};
}

function list(value) {
    if (Array.isArray(value)) return value;
    return value ? [value] : [];
}

function text(value, fallback = '') {
    return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function number(value, fallback = 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
}

function pageResult(items, page, mapItem) {
    const offset = (Math.max(1, page) - 1) * PAGE_SIZE;
    const pageItems = items.slice(offset, offset + PAGE_SIZE);
    return {
        isEnd: offset + pageItems.length >= items.length,
        data: pageItems.map(mapItem),
    };
}

function pagedResult(container, mapItem) {
    const items = list(container.Metadata || container.metadata);
    const offset = number(container.offset);
    const total = number(container.totalSize, offset + items.length);
    return {
        isEnd: offset + items.length >= total,
        data: items.map(mapItem),
    };
}

function itemId(item) {
    const id = String(item?.id ?? '').trim();
    if (!id) throw new Error('Plex 媒体缺少 ratingKey');
    return id;
}

function imageUrl(path) {
    if (!path) return '';
    const { serverUrl, token } = settings();
    const url = /^https?:\/\//i.test(path)
        ? new URL(path)
        : new URL(path.replace(/^\/+/, ''), serverUrl + '/');
    url.searchParams.set('X-Plex-Token', token);
    return url.toString();
}

function firstPart(item) {
    return list(list(item.Media)[0]?.Part)[0];
}

function mapMusic(item = {}) {
    const part = firstPart(item);
    return {
        platform: PLATFORM,
        id: String(item.ratingKey ?? item.key ?? ''),
        title: text(item.title, '未知歌曲'),
        artist: text(item.grandparentTitle || item.parentTitle),
        album: text(item.parentTitle),
        artwork: imageUrl(item.thumb),
        duration: number(item.duration) / 1000,
        plexPartKey: text(part?.key),
    };
}

function mapAlbum(item = {}) {
    return {
        platform: PLATFORM,
        id: String(item.ratingKey ?? item.key ?? ''),
        title: text(item.title, '未知专辑'),
        artist: text(item.parentTitle || item.grandparentTitle),
        artwork: imageUrl(item.thumb),
        worksNum: number(item.leafCount),
        date: item.year == null ? undefined : String(item.year),
    };
}

function mapArtist(item = {}) {
    return {
        platform: PLATFORM,
        id: String(item.ratingKey ?? item.key ?? ''),
        name: text(item.title, '未知艺人'),
        avatar: imageUrl(item.thumb),
        worksNum: number(item.childCount),
    };
}

function mapPlaylist(item = {}) {
    return {
        platform: PLATFORM,
        id: String(item.ratingKey ?? item.key ?? ''),
        title: text(item.title, '未命名播放列表'),
        artist: text(item.ownerTitle),
        artwork: imageUrl(item.composite || item.thumb),
        description: text(item.summary),
        worksNum: number(item.leafCount),
        ...(item.isOwned === true ? { isOwner: true } : {}),
    };
}

async function getMusicLibrary(sourceId) {
    if (!sourceId || sourceId === 'playlists') {
        throw new Error('请选择一个 Plex 音乐资料库');
    }
    const sections = list((await request('/library/sections')).Directory);
    const section =
        sections.find(
            value =>
                String(value.key ?? value.id) === String(sourceId) &&
                value.type === 'artist',
        ) ||
        (sourceId === 'library'
            ? sections.find(value => value.type === 'artist')
            : undefined);
    if (!section) {
        throw new Error('找不到该 Plex 音乐资料库，请刷新搜索源');
    }
    return section;
}

function paginationParams(page) {
    return {
        'X-Plex-Container-Start': (Math.max(1, page) - 1) * PAGE_SIZE,
        'X-Plex-Container-Size': PAGE_SIZE,
    };
}

module.exports = {
    platform: PLATFORM,
    version: '1.0.0',
    author: 'OpenMusic community',
    description: '连接 Plex 音乐资料库搜索、播放歌曲并浏览播放列表',
    userVariables: [
        {
            key: 'serverUrl',
            name: 'Plex 服务器地址',
            hint: '例如 https://plex.example.com:32400',
        },
        {
            key: 'token',
            name: 'Plex 用户 Token',
            hint: 'X-Plex-Token。获取方式见 https://support.plex.tv/articles/204059436-finding-an-authentication-token-x-plex-token/',
        },
    ],
    searchSources: [
        {
            id: 'library',
            name: 'Plex 音乐资料库',
            supportedTypes: ['music', 'album', 'artist'],
        },
        {
            id: 'playlists',
            name: 'Plex 播放列表',
            supportedTypes: ['playlist'],
        },
    ],
    supportedSearchType: ['music', 'album', 'artist', 'playlist'],
    defaultSearchType: 'music',
    collectionCapabilities: { myPlaylists: true },

    async getSearchSources() {
        const sections = list((await request('/library/sections')).Directory)
            .filter(section => section.type === 'artist')
            .map(section => ({
                id: String(section.key ?? section.id),
                name: text(section.title, 'Plex 音乐资料库'),
                supportedTypes: ['music', 'album', 'artist'],
            }));
        if (sections.length === 0) {
            throw new Error('Plex 服务器没有可用的音乐资料库');
        }
        return [
            ...sections,
            {
                id: 'playlists',
                name: 'Plex 播放列表',
                supportedTypes: ['playlist'],
            },
        ];
    },

    async search(query, page, type, sourceId) {
        if (type === 'playlist') {
            const container = await request('/playlists', {
                playlistType: 'audio',
            });
            const playlists = list(container.Metadata).filter(item =>
                text(item.title)
                    .toLocaleLowerCase()
                    .includes(query.toLocaleLowerCase()),
            );
            return pageResult(playlists, page, mapPlaylist);
        }

        const section = await getMusicLibrary(sourceId);
        const container = await request(
            '/library/sections/' +
                encodeURIComponent(String(section.key ?? section.id)) +
                '/all',
            {
                type: MEDIA_TYPE[type],
                title: query,
                ...paginationParams(page),
            },
        );
        const mapItem =
            type === 'album'
                ? mapAlbum
                : type === 'artist'
                ? mapArtist
                : mapMusic;
        return pagedResult(container, mapItem);
    },

    async getMediaSource(item, quality) {
        const partKey =
            text(item.plexPartKey) ||
            text(
                firstPart(
                    await request(
                        '/library/metadata/' + encodeURIComponent(itemId(item)),
                    ),
                )?.key,
            );
        if (!partKey) return null;
        const { serverUrl, token } = settings();
        return {
            url: /^https?:\/\//i.test(partKey)
                ? partKey
                : serverUrl + '/' + partKey.replace(/^\/+/, ''),
            headers: { 'X-Plex-Token': token },
            quality,
        };
    },

    async getMusicInfo(item) {
        const container = await request(
            '/library/metadata/' + encodeURIComponent(itemId(item)),
        );
        const track = list(container.Metadata)[0];
        return track ? mapMusic(track) : null;
    },

    async getAlbumInfo(item, page) {
        const container = await request(
            '/library/metadata/' +
                encodeURIComponent(itemId(item)) +
                '/children',
            {
                ...paginationParams(page),
            },
        );
        return {
            albumItem: { ...item },
            ...pagedResult(container, mapMusic),
        };
    },

    async getArtistWorks(item, page, type) {
        const container = await request(
            '/library/metadata/' +
                encodeURIComponent(itemId(item)) +
                '/children',
            {
                type: type === 'album' ? MEDIA_TYPE.album : MEDIA_TYPE.music,
                ...paginationParams(page),
            },
        );
        return pagedResult(container, type === 'album' ? mapAlbum : mapMusic);
    },

    async getUserPlaylists(page) {
        const container = await request('/playlists', {
            playlistType: 'audio',
        });
        const playlists = list(container.Metadata).map(item => ({
            ...item,
            isOwned: true,
        }));
        return pageResult(playlists, page, mapPlaylist);
    },

    async getPlaylistInfo(item, page) {
        const container = await request(
            '/playlists/' + encodeURIComponent(itemId(item)) + '/items',
            paginationParams(page),
        );
        return {
            playlistItem: mapPlaylist({ ...item, isOwned: item.isOwner }),
            ...pagedResult(container, mapMusic),
        };
    },
};
