/* global env */

/*
 * Jellyfin music plugin for OpenMusic.
 * Fill in serverUrl, username, and password in the plugin settings.
 * The server URL may include a reverse-proxy path, for example
 * https://media.example.com/jellyfin.
 * This plugin uses Jellyfin's public JSON API and requires a Jellyfin user account.
 */

const axios = require('axios');
const CryptoJS = require('crypto-js');

const PLATFORM = 'jellyfin';
const PAGE_SIZE = 30;
const FIELDS = [
    'PrimaryImageTag',
    'Overview',
    'RunTimeTicks',
    'Album',
    'AlbumId',
    'AlbumArtist',
    'ArtistItems',
    'Genres',
    'ProductionYear',
    'UserData',
].join(',');

let authSession;

function settings() {
    const variables = env.getUserVariables();
    const serverUrl =
        typeof variables.serverUrl === 'string'
            ? variables.serverUrl.trim().replace(/\/+$/, '')
            : '';
    const username =
        typeof variables.username === 'string' ? variables.username.trim() : '';
    const password =
        typeof variables.password === 'string' ? variables.password : '';

    if (!serverUrl || !username || !password) {
        throw new Error('请先填写 Jellyfin 服务器地址、用户名和密码');
    }

    return { serverUrl, username, password };
}

function deviceId(serverUrl, username) {
    return CryptoJS.SHA256(`${serverUrl}:${username}:OpenMusic`).toString();
}

function authHeader(token) {
    const { serverUrl, username } = settings();
    return {
        Authorization:
            `MediaBrowser Client="OpenMusic", Device="${env.os}", ` +
            `DeviceId="${deviceId(serverUrl, username)}", ` +
            `Version="${env.appVersion}", Token="${token}"`,
    };
}

function baseUrl() {
    return `${settings().serverUrl}/`;
}

async function authenticate() {
    const { serverUrl, username, password } = settings();
    const key = `${serverUrl}\n${username}\n${password}`;
    if (authSession?.key === key) return authSession;

    const response = await axios.post(
        `${serverUrl}/Users/AuthenticateByName`,
        { Username: username, Pw: password },
        {
            timeout: 20000,
            headers: {
                'Content-Type': 'application/json',
                'X-Emby-Authorization':
                    `MediaBrowser Client="OpenMusic", Device="${env.os}", ` +
                    `DeviceId="${deviceId(serverUrl, username)}", ` +
                    `Version="${env.appVersion}"`,
            },
        },
    );
    const token = response.data?.AccessToken;
    const user = response.data?.User;
    if (!token || !user?.Id) {
        throw new Error('Jellyfin 登录响应缺少 AccessToken 或用户 ID');
    }

    authSession = { key, token, userId: String(user.Id) };
    return authSession;
}

async function request(method, path, options = {}) {
    const { headers, ...requestOptions } = options;
    let session = await authenticate();
    try {
        return await axios.request({
            method,
            baseURL: baseUrl(),
            url: path.replace(/^\/+/, ''),
            timeout: 20000,
            ...requestOptions,
            headers: { ...authHeader(session.token), ...headers },
        });
    } catch (error) {
        if (error?.response?.status !== 401) throw error;
        authSession = undefined;
        session = await authenticate();
        return axios.request({
            method,
            baseURL: baseUrl(),
            url: path.replace(/^\/+/, ''),
            timeout: 20000,
            ...requestOptions,
            headers: { ...authHeader(session.token), ...headers },
        });
    }
}

function list(value) {
    if (Array.isArray(value)) return value;
    return value ? [value] : [];
}

function text(value, fallback = '') {
    return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function number(value, fallback = 0) {
    const result = Number(value);
    return Number.isFinite(result) ? result : fallback;
}

function ticksToSeconds(ticks) {
    return number(ticks) / 10_000_000;
}

function itemUrl(id) {
    return `${settings().serverUrl}/Items/${encodeURIComponent(String(id))}`;
}

function artworkUrl(item) {
    if (!item?.Id || !item.PrimaryImageTag) return '';
    const token = authSession?.token;
    const query = token
        ? `?tag=${encodeURIComponent(
              item.PrimaryImageTag,
          )}&api_key=${encodeURIComponent(token)}`
        : '';
    return `${itemUrl(item.Id)}/Images/Primary${query}`;
}

function artistName(item) {
    const firstArtist = list(item.ArtistItems)[0];
    return text(firstArtist?.Name || item.AlbumArtist || item.Artists?.[0]);
}

function mapSong(item = {}) {
    return {
        platform: PLATFORM,
        id: String(item.Id ?? ''),
        title: text(item.Name, '未知歌曲'),
        artist: artistName(item),
        album: text(item.Album),
        artwork: artworkUrl(item),
        duration: ticksToSeconds(item.RunTimeTicks),
    };
}

function mapAlbum(item = {}) {
    return {
        platform: PLATFORM,
        id: String(item.Id ?? ''),
        title: text(item.Name, '未知专辑'),
        artist: artistName(item),
        artwork: artworkUrl(item),
        worksNum: number(item.ChildCount),
        date:
            item.ProductionYear == null
                ? undefined
                : String(item.ProductionYear),
    };
}

function mapArtist(item = {}) {
    return {
        platform: PLATFORM,
        id: String(item.Id ?? ''),
        name: text(item.Name, '未知歌手'),
        avatar: artworkUrl(item),
        worksNum: number(item.ChildCount),
    };
}

function mapPlaylist(item = {}) {
    return {
        platform: PLATFORM,
        id: String(item.Id ?? ''),
        title: text(item.Name, '未命名歌单'),
        artist: text(
            item.OwnerUserId === authSession?.userId ? settings().username : '',
        ),
        artwork: artworkUrl(item),
        description: text(item.Overview),
        worksNum: number(item.ChildCount),
        isOwner: item.OwnerUserId === authSession?.userId,
    };
}

function pageResult(response, page, mapItem) {
    const items = list(response?.Items);
    const start = (Math.max(1, page) - 1) * PAGE_SIZE;
    const pageItems = items.slice(start, start + PAGE_SIZE);
    const total = number(response?.TotalRecordCount, start + pageItems.length);
    return {
        isEnd:
            start + pageItems.length >= total || pageItems.length < PAGE_SIZE,
        data: pageItems.map(mapItem),
    };
}

function serverPageResult(response, mapItem) {
    const items = list(response?.Items);
    const start = number(response?.StartIndex);
    return {
        isEnd: start + items.length >= number(response?.TotalRecordCount),
        data: items.map(mapItem),
    };
}

function requireId(item) {
    const id = String(item?.id ?? '').trim();
    if (!id) throw new Error('Jellyfin 媒体缺少 ID');
    return id;
}

async function queryItems(params) {
    const session = await authenticate();
    const response = await request('GET', `Users/${session.userId}/Items`, {
        params: {
            userId: session.userId,
            Recursive: true,
            Fields: FIELDS,
            EnableTotalRecordCount: true,
            ...params,
        },
    });
    return response.data;
}

module.exports = {
    platform: PLATFORM,
    version: '1.0.0',
    author: 'OpenMusic community',
    description: '连接自托管 Jellyfin 服务器搜索和播放个人音乐库',
    userVariables: [
        {
            key: 'serverUrl',
            name: '服务器地址',
            hint: '例如 https://media.example.com，可包含反向代理路径',
        },
        { key: 'username', name: '用户名' },
        { key: 'password', name: '密码' },
    ],
    searchSources: [
        {
            id: 'library',
            name: 'Jellyfin 媒体库',
            supportedTypes: ['music', 'album', 'artist', 'playlist'],
        },
    ],
    supportedSearchType: ['music', 'album', 'artist', 'playlist'],
    defaultSearchType: 'music',
    collectionCapabilities: { myPlaylists: true },

    async search(query, page, type) {
        const includeItemTypes =
            type === 'album'
                ? 'MusicAlbum'
                : type === 'artist'
                ? 'MusicArtist'
                : type === 'playlist'
                ? 'Playlist'
                : 'Audio';
        const result = await queryItems({
            SearchTerm: query,
            IncludeItemTypes: includeItemTypes,
            StartIndex: (Math.max(1, page) - 1) * PAGE_SIZE,
            Limit: PAGE_SIZE,
            SortBy: 'SortName',
            SortOrder: 'Ascending',
        });
        const mapItem =
            type === 'album'
                ? mapAlbum
                : type === 'artist'
                ? mapArtist
                : type === 'playlist'
                ? mapPlaylist
                : mapSong;
        return serverPageResult(result, mapItem);
    },

    async getMediaSource(item, quality) {
        const session = await authenticate();
        const maxBitRate =
            quality === 'low'
                ? 96000
                : quality === 'standard'
                ? 192000
                : quality === 'high'
                ? 320000
                : undefined;
        return {
            url: `${settings().serverUrl}/Audio/${encodeURIComponent(
                requireId(item),
            )}/universal?UserId=${encodeURIComponent(session.userId)}${
                maxBitRate ? `&MaxStreamingBitrate=${maxBitRate}` : ''
            }`,
            headers: authHeader(session.token),
            quality,
        };
    },

    async getMusicInfo(item) {
        const response = await request('GET', `Items/${requireId(item)}`, {
            params: { userId: (await authenticate()).userId, Fields: FIELDS },
        });
        return mapSong(response.data);
    },

    async getLyric(item) {
        const response = await request(
            'GET',
            `Audio/${requireId(item)}/Lyrics`,
        );
        const lyrics = response.data?.Lyrics || response.data?.lyrics;
        if (typeof lyrics === 'string' && lyrics.trim())
            return { rawLrc: lyrics };
        const lines = Array.isArray(lyrics)
            ? lyrics
            : list(lyrics?.Lyrics || lyrics?.lyrics);
        if (!lines.length) return null;
        const rawLrc = lines
            .map(line => {
                const start = ticksToSeconds(line.Start);
                const minutes = Math.floor(start / 60);
                const seconds = (start % 60).toFixed(2).padStart(5, '0');
                return `[${String(minutes).padStart(2, '0')}:${seconds}]${text(
                    line.Text,
                )}`;
            })
            .join('\n');
        return rawLrc ? { rawLrc } : null;
    },

    async getAlbumInfo(item, page) {
        const result = await queryItems({
            ParentId: requireId(item),
            IncludeItemTypes: 'Audio',
            StartIndex: (Math.max(1, page) - 1) * PAGE_SIZE,
            Limit: PAGE_SIZE,
        });
        return {
            albumItem: { ...item },
            musicList: list(result.Items).map(mapSong),
            isEnd:
                (result.StartIndex || 0) + list(result.Items).length >=
                number(result.TotalRecordCount),
        };
    },

    async getArtistWorks(item, page, type) {
        const session = await authenticate();
        const result = await request(
            'GET',
            `Artists/${requireId(item)}/Items`,
            {
                params: {
                    userId: session.userId,
                    includeItemTypes: type === 'album' ? 'MusicAlbum' : 'Audio',
                    recursive: true,
                    fields: FIELDS,
                    startIndex: (Math.max(1, page) - 1) * PAGE_SIZE,
                    limit: PAGE_SIZE,
                },
            },
        );
        return serverPageResult(
            result.data,
            type === 'album' ? mapAlbum : mapSong,
        );
    },

    async getUserPlaylists(page) {
        const result = await queryItems({
            IncludeItemTypes: 'Playlist',
            StartIndex: 0,
            Limit: 10000,
        });
        const ownedPlaylists = {
            ...result,
            StartIndex: 0,
            TotalRecordCount: list(result.Items).filter(
                playlist => playlist.OwnerUserId === authSession?.userId,
            ).length,
            Items: list(result.Items).filter(
                playlist => playlist.OwnerUserId === authSession?.userId,
            ),
        };
        return pageResult(ownedPlaylists, page, mapPlaylist);
    },

    async getPlaylistInfo(item, page) {
        const session = await authenticate();
        const response = await request(
            'GET',
            `Playlists/${requireId(item)}/Items`,
            {
                params: {
                    userId: session.userId,
                    Fields: FIELDS,
                    StartIndex: (Math.max(1, page) - 1) * PAGE_SIZE,
                    Limit: PAGE_SIZE,
                },
            },
        );
        return {
            playlistItem: { ...item },
            musicList: list(response.data?.Items).map(mapSong),
            isEnd:
                number(response.data?.StartIndex) +
                    list(response.data?.Items).length >=
                number(response.data?.TotalRecordCount),
        };
    },

    async createUserPlaylist(input) {
        const session = await authenticate();
        const response = await request('POST', 'Playlists', {
            params: { name: input.title, userId: session.userId, ids: '' },
            data: {
                Name: input.title,
                UserId: session.userId,
                MediaType: 'Audio',
                IsPublic: input.isPublic === true,
            },
            headers: { 'Content-Type': 'application/json' },
        });
        const playlistId = response.data?.Id || response.data?.PlaylistId;
        return playlistId
            ? mapPlaylist({
                  Id: playlistId,
                  Name: input.title,
                  OwnerUserId: session.userId,
              })
            : null;
    },

    async updateUserPlaylist(item, patch) {
        const update = {};
        if (patch.title !== undefined) update.Name = patch.title;
        if (patch.isPublic !== undefined) update.IsPublic = patch.isPublic;
        if (Object.keys(update).length === 0) return;
        await request('POST', `Playlists/${requireId(item)}`, { data: update });
    },

    async addMusicToUserPlaylist(item, songs) {
        const session = await authenticate();
        await request('POST', `Playlists/${requireId(item)}/Items`, {
            params: {
                ids: songs.map(song => requireId(song)).join(','),
                userId: session.userId,
            },
        });
    },

    async removeMusicFromUserPlaylist(item, refs) {
        const session = await authenticate();
        const playlist = await request(
            'GET',
            `Playlists/${requireId(item)}/Items`,
            {
                params: { userId: session.userId },
            },
        );
        const requestedIds = new Set(refs.map(ref => String(ref.id)));
        const entryIds = list(playlist.data?.Items)
            .filter(entry => requestedIds.has(String(entry.Id)))
            .map(entry => entry.PlaylistItemId)
            .filter(Boolean);
        if (entryIds.length === 0) return;
        await request('DELETE', `Playlists/${requireId(item)}/Items`, {
            params: {
                entryIds: entryIds.join(','),
                userId: session.userId,
            },
        });
    },

    async getFavoriteMusic(page) {
        const result = await queryItems({
            IncludeItemTypes: 'Audio',
            IsFavorite: true,
            StartIndex: (Math.max(1, page) - 1) * PAGE_SIZE,
            Limit: PAGE_SIZE,
        });
        return pageResult(result, page, mapSong);
    },

    async isMusicFavorite(item) {
        const session = await authenticate();
        const response = await request(
            'GET',
            `UserItems/${requireId(item)}/UserData`,
            {
                params: { userId: session.userId },
            },
        );
        return response.data?.IsFavorite === true;
    },

    async setMusicFavorite(item, favorite) {
        const session = await authenticate();
        await request(
            favorite ? 'POST' : 'DELETE',
            `UserFavoriteItems/${requireId(item)}`,
            {
                params: { userId: session.userId },
            },
        );
    },
};
