/* global env */

const axios = require('axios');

const PAGE_SIZE = 20;
const LOCAL_PLATFORM = 'local-database';

function credentials() {
    const variables = env.getUserVariables();
    const apiBaseUrl =
        typeof variables.apiBaseUrl === 'string'
            ? variables.apiBaseUrl.trim().replace(/\/+$/, '')
            : '';
    const apiKey =
        typeof variables.apiKey === 'string' ? variables.apiKey.trim() : '';
    if (!apiBaseUrl || !apiKey) {
        throw new Error('请先填写 MusicDou 站点地址和 API Key');
    }
    return { apiBaseUrl, apiKey };
}

async function request(method, path, options) {
    const { apiBaseUrl, apiKey } = credentials();
    const client = axios.create({
        baseURL: `${apiBaseUrl}/api/v1/open`,
        timeout: 8000,
        headers: {
            Accept: 'application/json',
            'X-MusicBean': apiKey,
        },
    });
    const response = await client.request({ method, url: path, ...options });
    if (response.status === 204) {
        return undefined;
    }
    const envelope = response.data;
    if (!envelope || envelope.success !== true) {
        throw new Error(
            envelope?.message || envelope?.error || 'MusicDou API 请求失败',
        );
    }
    return envelope.data;
}

function pageOptions(page) {
    const currentPage = Number.isInteger(page) && page > 0 ? page : 1;
    return {
        limit: PAGE_SIZE,
        offset: (currentPage - 1) * PAGE_SIZE,
    };
}

function pluginPage(response, mapItem) {
    return {
        isEnd: !response?.pagination?.hasMore,
        data: (Array.isArray(response?.items) ? response.items : []).map(
            mapItem,
        ),
    };
}

function apiUrl(path) {
    const { apiBaseUrl } = credentials();
    return `${apiBaseUrl}${path}`;
}

function nonBlank(value) {
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function finiteNumber(value) {
    if (value === undefined || value === null || value === '') return undefined;
    const number = Number(value);
    return Number.isFinite(number) ? number : undefined;
}

function mapSong(song = {}, fallback = {}) {
    song = song && typeof song === 'object' ? song : {};
    fallback = fallback && typeof fallback === 'object' ? fallback : {};
    const streamPath =
        nonBlank(song.streamPath) || nonBlank(fallback.streamPath);
    const lyricsUrl = nonBlank(song.lyricsUrl) || nonBlank(fallback.lyricsUrl);
    const artwork = nonBlank(song.coverUrl) || nonBlank(fallback.artwork) || '';
    return {
        platform: 'musicdou',
        id: String(nonBlank(song.id) || nonBlank(fallback.id) || ''),
        sourcePlatform:
            nonBlank(song.platform) || nonBlank(fallback.sourcePlatform),
        title: nonBlank(song.title) || nonBlank(fallback.title) || '',
        artist: nonBlank(song.artist) || nonBlank(fallback.artist) || '',
        album: nonBlank(song.album) || nonBlank(fallback.album) || '',
        artwork,
        duration:
            finiteNumber(song.duration) ?? finiteNumber(fallback.duration) ?? 0,
        genre: nonBlank(song.genre) || fallback.genre,
        year: finiteNumber(song.year) ?? fallback.year,
        bitrate: finiteNumber(song.bitrate) ?? fallback.bitrate,
        format: nonBlank(song.format) || fallback.format,
        fileSize: finiteNumber(song.fileSize) ?? fallback.fileSize,
        mimeType: nonBlank(song.mimeType) || fallback.mimeType,
        streamPath: streamPath || undefined,
        lyricsUrl,
        likedAt: nonBlank(song.likedAt) || nonBlank(fallback.likedAt),
    };
}

function mapPlaylist(playlist = {}, fallback = {}) {
    playlist = playlist && typeof playlist === 'object' ? playlist : {};
    fallback = fallback && typeof fallback === 'object' ? fallback : {};
    return {
        platform: 'musicdou',
        id: String(nonBlank(playlist.id) || nonBlank(fallback.id) || ''),
        title: nonBlank(playlist.name) || nonBlank(fallback.title) || '',
        artist: nonBlank(playlist.owner) || nonBlank(fallback.artist) || '',
        description:
            typeof playlist.description === 'string'
                ? playlist.description
                : fallback.description || '',
        worksNum:
            finiteNumber(playlist.songCount) ??
            finiteNumber(fallback.worksNum) ??
            0,
        isPublic: playlist.isPublic ?? fallback.isPublic ?? false,
        isDefault: playlist.isDefault ?? fallback.isDefault ?? false,
        isFavorited: playlist.isFavorited ?? fallback.isFavorited ?? false,
        artwork:
            nonBlank(playlist.coverUrl) || nonBlank(fallback.artwork) || '',
    };
}

function playlistPatch(patch) {
    const body = {};
    if (patch.title !== undefined) body.name = patch.title;
    if (patch.description !== undefined) {
        body.description = patch.description ?? '';
    }
    if (patch.isPublic !== undefined) body.isPublic = patch.isPublic;
    return body;
}

function sourcePlatformParams(item) {
    const platform = nonBlank(item.sourcePlatform);
    return platform ? { params: { platform } } : {};
}

function externalSongReference(item) {
    return {
        id: String(item.id),
        platform: nonBlank(item.sourcePlatform) || LOCAL_PLATFORM,
    };
}

module.exports = {
    platform: 'musicdou',
    version: '1.0.0',
    description: 'MusicDou 私人音乐站',
    author: 'MusicDou',
    userVariables: [
        {
            key: 'apiBaseUrl',
            name: '站点地址',
            hint: '例如 https://music.example.com',
        },
        { key: 'apiKey', name: 'API Key', hint: '在 MusicDou 管理页创建' },
    ],
    collectionCapabilities: {
        mine: true,
        favorites: true,
        favoriteMusic: true,
    },
    supportedSearchType: ['music'],
    async getSearchSources() {
        const response = await request('GET', '/platforms');
        const items = Array.isArray(response?.items) ? response.items : [];
        return items.flatMap(source => {
            const id = nonBlank(source?.id);
            const name = nonBlank(source?.name) || id;
            return id ? [{ id, name, supportedTypes: ['music'] }] : [];
        });
    },

    async search(query, page, type, sourceId) {
        if (type !== 'music') {
            return { isEnd: true, data: [] };
        }
        const response = await request('GET', '/songs', {
            params: {
                q: query,
                platform: sourceId || LOCAL_PLATFORM,
                ...pageOptions(page),
            },
        });
        return pluginPage(response, mapSong);
    },

    async getMediaSource(item, quality) {
        const platform = nonBlank(item.sourcePlatform);
        const fallbackPath = `/api/v1/open/songs/${encodeURIComponent(
            item.id,
        )}/stream${
            platform ? `?platform=${encodeURIComponent(platform)}` : ''
        }`;
        return {
            url: apiUrl(nonBlank(item.streamPath) || fallbackPath),
            headers: { 'X-MusicBean': credentials().apiKey },
            quality,
        };
    },

    async getMusicInfo(item) {
        const song = await request(
            'GET',
            `/songs/${encodeURIComponent(item.id)}`,
            sourcePlatformParams(item),
        );
        return mapSong(song, item);
    },

    async getLyric(item) {
        const lyricsUrl = nonBlank(item.lyricsUrl);
        if (!lyricsUrl || !/^https?:\/\//i.test(lyricsUrl)) return null;

        const response = await axios.get(lyricsUrl, {
            timeout: 8000,
            responseType: 'text',
        });
        const rawLrc =
            typeof response.data === 'string' ? response.data.trim() : '';
        return rawLrc ? { rawLrc } : null;
    },

    async getUserPlaylists(page) {
        const response = await request('GET', '/playlists', {
            params: pageOptions(page),
        });
        return pluginPage(response, mapPlaylist);
    },

    async getFavoritePlaylists(page) {
        const response = await request('GET', '/playlists/favorites', {
            params: pageOptions(page),
        });
        return pluginPage(response, mapPlaylist);
    },

    async getPlaylistInfo(item, page) {
        const id = encodeURIComponent(item.id);
        const [playlist, response] = await Promise.all([
            request('GET', `/playlists/${id}`),
            request('GET', `/playlists/${id}/songs`, {
                params: pageOptions(page),
            }),
        ]);
        return {
            isEnd: !response?.pagination?.hasMore,
            playlistItem: mapPlaylist(playlist, item),
            musicList: (Array.isArray(response?.items)
                ? response.items
                : []
            ).map(mapSong),
        };
    },

    async createUserPlaylist(input) {
        const data = { name: input.title };
        if (input.description !== undefined)
            data.description = input.description;
        if (input.isPublic !== undefined) data.isPublic = input.isPublic;
        const playlist = await request('POST', '/playlists', {
            data,
        });
        return mapPlaylist(playlist);
    },

    async updateUserPlaylist(item, patch) {
        await request('PATCH', `/playlists/${encodeURIComponent(item.id)}`, {
            data: playlistPatch(patch),
        });
    },

    async deleteUserPlaylist(item) {
        await request('DELETE', `/playlists/${encodeURIComponent(item.id)}`);
    },

    async isPlaylistFavorite(item) {
        return item.isFavorited === true;
    },

    async setPlaylistFavorite(item, favorite) {
        if (!favorite) {
            throw new Error('MusicDou API 暂不支持取消收藏歌单');
        }
        await request(
            'POST',
            `/playlists/${encodeURIComponent(item.id)}/favorite`,
        );
    },

    async addMusicToUserPlaylist(item, songs) {
        await request(
            'PATCH',
            `/playlists/${encodeURIComponent(item.id)}/songs`,
            { data: { addSongs: songs.map(externalSongReference) } },
        );
    },

    async removeMusicFromUserPlaylist(item, refs) {
        await request(
            'PATCH',
            `/playlists/${encodeURIComponent(item.id)}/songs`,
            { data: { removeSongIds: refs.map(ref => ref.id) } },
        );
    },

    async getFavoriteMusic(page) {
        const response = await request('GET', '/favorites', {
            params: pageOptions(page),
        });
        return pluginPage(response, mapSong);
    },

    async isMusicFavorite(item) {
        const song = await request(
            'GET',
            `/songs/${encodeURIComponent(item.id)}`,
            sourcePlatformParams(item),
        );
        return Boolean(song?.likedAt);
    },

    async setMusicFavorite(item, favorite) {
        await request(
            favorite ? 'PUT' : 'DELETE',
            `/favorites/${encodeURIComponent(item.id)}`,
            sourcePlatformParams(item),
        );
    },
};
