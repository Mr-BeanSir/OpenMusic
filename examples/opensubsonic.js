/* global env */

/*
 * OpenSubsonic / Subsonic music plugin for OpenMusic.
 * Fill in serverUrl, username, and password in the plugin settings.
 * API reference: https://www.subsonic.org/pages/api.jsp
 * This plugin needs a server with the Subsonic REST API enabled.
 */

const axios = require('axios');
const CryptoJS = require('crypto-js');

const PLATFORM = 'opensubsonic';
const PAGE_SIZE = 30;
const API_VERSION = '1.16.1';
const CLIENT_NAME = 'OpenMusic';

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
        throw new Error('请先填写 OpenSubsonic 服务器地址、用户名和密码');
    }

    return { serverUrl, username, password };
}

function authParams() {
    const { username, password } = settings();
    const salt = `${Date.now().toString(36)}${Math.random()
        .toString(36)
        .slice(2)}`;
    return {
        u: username,
        t: CryptoJS.MD5(password + salt).toString(),
        s: salt,
        v: API_VERSION,
        c: CLIENT_NAME,
        f: 'json',
    };
}

function encodeParams(params) {
    return Object.entries(params)
        .filter(([, value]) => value !== undefined && value !== null)
        .flatMap(([key, value]) =>
            (Array.isArray(value) ? value : [value]).map(
                entry =>
                    `${encodeURIComponent(key)}=${encodeURIComponent(
                        String(entry),
                    )}`,
            ),
        )
        .join('&');
}

function apiUrl(method, params = {}) {
    const { serverUrl } = settings();
    const query = encodeParams({ ...authParams(), ...params });
    return `${serverUrl}/rest/${method}.view?${query}`;
}

async function request(method, params = {}) {
    const { serverUrl } = settings();
    const response = await axios.get(`${serverUrl}/rest/${method}.view`, {
        timeout: 20000,
        params: { ...authParams(), ...params },
        paramsSerializer: { indexes: null },
    });
    const body = response.data?.['subsonic-response'];
    if (!body || body.status !== 'ok') {
        const message =
            body?.error?.message || `OpenSubsonic ${method} 请求失败`;
        throw new Error(message);
    }
    return body;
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

function artworkUrl(coverArt) {
    return coverArt ? apiUrl('getCoverArt', { id: coverArt }) : '';
}

function mapSong(song = {}) {
    return {
        platform: PLATFORM,
        id: String(song.id ?? ''),
        title: text(song.title, '未知歌曲'),
        artist: text(song.artist),
        album: text(song.album),
        artwork: artworkUrl(song.coverArt),
        duration: number(song.duration),
        url: undefined,
        ...(song.track != null ? { track: number(song.track) } : {}),
    };
}

function mapAlbum(album = {}) {
    return {
        platform: PLATFORM,
        id: String(album.id ?? ''),
        title: text(album.name, '未知专辑'),
        artist: text(album.artist),
        artwork: artworkUrl(album.coverArt),
        worksNum: number(album.songCount),
        date: album.year == null ? undefined : String(album.year),
    };
}

function mapArtist(artist = {}) {
    return {
        platform: PLATFORM,
        id: String(artist.id ?? ''),
        name: text(artist.name, '未知歌手'),
        avatar: artworkUrl(artist.coverArt),
        worksNum: number(artist.albumCount),
    };
}

function mapPlaylist(playlist = {}) {
    return {
        platform: PLATFORM,
        id: String(playlist.id ?? ''),
        title: text(playlist.name, '未命名歌单'),
        artist: text(playlist.owner),
        artwork: artworkUrl(playlist.coverArt),
        description: text(playlist.comment),
        worksNum: number(playlist.songCount),
        isOwner: playlist.owner === settings().username,
    };
}

function pageResult(items, page, mapItem) {
    const start = (Math.max(1, page) - 1) * PAGE_SIZE;
    const pageItems = items.slice(start, start + PAGE_SIZE);
    return {
        isEnd: start + pageItems.length >= items.length,
        data: pageItems.map(mapItem),
    };
}

function songSearchParams(query, page) {
    const offset = (Math.max(1, page) - 1) * PAGE_SIZE;
    return {
        query,
        songCount: PAGE_SIZE,
        songOffset: offset,
        albumCount: PAGE_SIZE,
        albumOffset: offset,
        artistCount: PAGE_SIZE,
        artistOffset: offset,
    };
}

function requireId(item) {
    const id = String(item?.id ?? '').trim();
    if (!id) throw new Error('OpenSubsonic 媒体缺少 ID');
    return id;
}

module.exports = {
    platform: PLATFORM,
    version: '1.0.0',
    author: 'OpenMusic community',
    description: '通过 OpenSubsonic / Subsonic REST API 搜索和播放个人音乐库',
    userVariables: [
        {
            key: 'serverUrl',
            name: '服务器地址',
            hint: '例如 https://music.example.com 或 https://host/subsonic',
        },
        { key: 'username', name: '用户名' },
        { key: 'password', name: '密码' },
    ],
    searchSources: [
        {
            id: 'library',
            name: 'OpenSubsonic 媒体库',
            supportedTypes: ['music', 'album', 'artist', 'playlist'],
        },
    ],
    supportedSearchType: ['music', 'album', 'artist', 'playlist'],
    defaultSearchType: 'music',
    collectionCapabilities: { myPlaylists: true },

    async search(query, page, type) {
        if (type === 'playlist') {
            const body = await request('getPlaylists');
            const playlists = list(body.playlists?.playlist).filter(playlist =>
                text(playlist.name)
                    .toLocaleLowerCase()
                    .includes(query.toLocaleLowerCase()),
            );
            return pageResult(playlists, page, mapPlaylist);
        }

        const body = await request('search3', songSearchParams(query, page));
        const result = body.searchResult3 || {};
        const rows =
            type === 'album'
                ? list(result.album)
                : type === 'artist'
                ? list(result.artist)
                : list(result.song);
        const mapItem =
            type === 'album'
                ? mapAlbum
                : type === 'artist'
                ? mapArtist
                : mapSong;
        return {
            isEnd: rows.length < PAGE_SIZE,
            data: rows.map(mapItem),
        };
    },

    async getMediaSource(item, quality) {
        const maxBitRate =
            quality === 'low' ? 64 : quality === 'standard' ? 128 : 320;
        return {
            url: apiUrl('stream', { id: requireId(item), maxBitRate }),
            quality,
        };
    },

    async getMusicInfo(item) {
        const body = await request('getSong', { id: requireId(item) });
        return body.song ? mapSong(body.song) : null;
    },

    async getLyric(item) {
        const body = await request('getLyrics', {
            artist: item.artist || '',
            title: item.title || '',
        });
        const value = text(body.lyrics?.value);
        return value ? { rawLrc: value } : null;
    },

    async getAlbumInfo(item, page) {
        const body = await request('getAlbum', { id: requireId(item) });
        const album = body.album || {};
        const result = pageResult(list(album.song), page, mapSong);
        return {
            albumItem: mapAlbum(album),
            musicList: result.data,
            isEnd: result.isEnd,
        };
    },

    async getArtistWorks(item, page, type) {
        const body = await request('getArtist', { id: requireId(item) });
        const albums = list(body.artist?.album);
        if (type === 'album') return pageResult(albums, page, mapAlbum);
        const offset = (Math.max(1, page) - 1) * PAGE_SIZE;
        const selectedAlbums = albums.slice(offset, offset + PAGE_SIZE);
        const songs = await Promise.all(
            selectedAlbums.map(async album => {
                const result = await request('getAlbum', { id: album.id });
                return list(result.album?.song);
            }),
        );
        const tracks = songs
            .flat()
            .filter(
                song => song.artistId === item.id || song.artist === item.name,
            );
        return {
            isEnd: offset + selectedAlbums.length >= albums.length,
            data: tracks.map(mapSong),
        };
    },

    async getUserPlaylists(page) {
        const body = await request('getPlaylists');
        const username = settings().username;
        const owned = list(body.playlists?.playlist).filter(
            playlist => playlist.owner === username,
        );
        return pageResult(owned, page, mapPlaylist);
    },

    async getPlaylistInfo(item, page) {
        const body = await request('getPlaylist', { id: requireId(item) });
        const playlist = body.playlist || {};
        const result = pageResult(list(playlist.entry), page, mapSong);
        return {
            playlistItem: mapPlaylist(playlist),
            musicList: result.data,
            isEnd: result.isEnd,
        };
    },

    async createUserPlaylist(input) {
        const before = await request('getPlaylists');
        const existingIds = new Set(
            list(before.playlists?.playlist).map(playlist =>
                String(playlist.id),
            ),
        );
        await request('createPlaylist', { name: input.title });
        const after = await request('getPlaylists');
        const playlist = list(after.playlists?.playlist).find(
            entry =>
                entry.name === input.title &&
                !existingIds.has(String(entry.id)),
        );
        return playlist
            ? mapPlaylist({ ...playlist, owner: settings().username })
            : null;
    },

    async updateUserPlaylist(item, patch) {
        const params = { playlistId: requireId(item) };
        if (patch.title !== undefined) params.name = patch.title;
        if (patch.description !== undefined)
            params.comment = patch.description ?? '';
        if (patch.isPublic !== undefined) params.public = patch.isPublic;
        await request('updatePlaylist', params);
    },

    async deleteUserPlaylist(item) {
        await request('deletePlaylist', { id: requireId(item) });
    },

    async addMusicToUserPlaylist(item, songs) {
        await request('createPlaylist', {
            playlistId: requireId(item),
            songId: songs.map(requireId),
        });
    },

    async removeMusicFromUserPlaylist(item, refs) {
        const body = await request('getPlaylist', { id: requireId(item) });
        const entries = list(body.playlist?.entry);
        const removeIds = new Set(refs.map(ref => String(ref.id)));
        const indexes = entries
            .flatMap((entry, index) =>
                removeIds.has(String(entry.id)) ? [index] : [],
            )
            .sort((left, right) => right - left);
        if (indexes.length) {
            await request('updatePlaylist', {
                playlistId: requireId(item),
                songIndexToRemove: indexes,
            });
        }
    },

    async getFavoriteMusic(page) {
        const body = await request('getStarred2');
        return pageResult(list(body.starred2?.song), page, mapSong);
    },

    async isMusicFavorite(item) {
        const body = await request('getStarred2');
        return list(body.starred2?.song).some(
            song => String(song.id) === requireId(item),
        );
    },

    async setMusicFavorite(item, favorite) {
        await request(favorite ? 'star' : 'unstar', { id: requireId(item) });
    },
};
