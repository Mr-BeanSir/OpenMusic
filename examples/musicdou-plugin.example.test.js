jest.mock('axios', () => ({
    create: jest.fn(),
    get: jest.fn(),
}));

const axios = require('axios');

const plugin = require('./musicdou-plugin.example');

const apiRequest = jest.fn();

function apiResponse(data, status = 200) {
    return { status, data: { success: true, data } };
}

describe('MusicDou 插件 OpenAPI 映射', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        global.env = {
            getUserVariables: () => ({
                apiBaseUrl: 'https://music.example/',
                apiKey: 'test-key',
            }),
        };
        axios.create.mockReturnValue({ request: apiRequest });
    });

    it('从 OpenAPI 动态获取当前可用的音乐搜索源', async () => {
        apiRequest.mockResolvedValue(
            apiResponse({
                items: [
                    { id: 'local-database', name: 'MusicDou 曲库' },
                    { id: 'qq-music', name: 'QQ 音乐' },
                    { id: '', name: '无效来源' },
                ],
            }),
        );

        await expect(plugin.getSearchSources()).resolves.toEqual([
            {
                id: 'local-database',
                name: 'MusicDou 曲库',
                supportedTypes: ['music'],
            },
            { id: 'qq-music', name: 'QQ 音乐', supportedTypes: ['music'] },
        ]);
        expect(apiRequest).toHaveBeenCalledWith(
            expect.objectContaining({ method: 'GET', url: '/platforms' }),
        );
    });

    it('按已声明的搜索源调用歌曲搜索并映射分页结果', async () => {
        apiRequest.mockResolvedValue(
            apiResponse({
                items: [
                    {
                        id: 'qq-song-1',
                        platform: 'qq-music',
                        title: '歌曲',
                        duration: 182,
                    },
                ],
                pagination: { hasMore: true },
            }),
        );

        await expect(
            plugin.search('歌曲', 2, 'music', 'qq-music'),
        ).resolves.toMatchObject({
            isEnd: false,
            data: [
                {
                    id: 'qq-song-1',
                    platform: 'musicdou',
                    sourcePlatform: 'qq-music',
                    duration: 182,
                },
            ],
        });
        expect(apiRequest).toHaveBeenCalledWith(
            expect.objectContaining({
                method: 'GET',
                url: '/songs',
                params: {
                    q: '歌曲',
                    platform: 'qq-music',
                    limit: 20,
                    offset: 20,
                },
            }),
        );
        expect(axios.create).toHaveBeenCalledWith(
            expect.objectContaining({
                baseURL: 'https://music.example/api/v1/open',
                headers: expect.objectContaining({ 'X-MusicBean': 'test-key' }),
            }),
        );
    });

    it('分别读取账号歌单和收藏歌单，保留收藏状态', async () => {
        apiRequest
            .mockResolvedValueOnce(
                apiResponse({
                    items: [{ id: 'mine-1', name: '我的歌单', isOwner: true }],
                    pagination: { hasMore: false },
                }),
            )
            .mockResolvedValueOnce(
                apiResponse({
                    items: [
                        {
                            id: 'favorite-1',
                            name: '收藏歌单',
                            isFavorited: true,
                            owner: '其他用户',
                        },
                    ],
                    pagination: { hasMore: true },
                }),
            );

        await expect(plugin.getUserPlaylists(1)).resolves.toMatchObject({
            isEnd: true,
            data: [{ id: 'mine-1', title: '我的歌单' }],
        });
        expect(apiRequest).toHaveBeenNthCalledWith(
            1,
            expect.objectContaining({
                method: 'GET',
                url: '/playlists',
                params: { limit: 20, offset: 0 },
            }),
        );

        await expect(plugin.getFavoritePlaylists(2)).resolves.toMatchObject({
            isEnd: false,
            data: [
                {
                    id: 'favorite-1',
                    title: '收藏歌单',
                    isFavorited: true,
                    artist: '其他用户',
                },
            ],
        });
        expect(apiRequest).toHaveBeenNthCalledWith(
            2,
            expect.objectContaining({
                method: 'GET',
                url: '/playlists/favorites',
                params: { limit: 20, offset: 20 },
            }),
        );
    });

    it('使用幂等接口收藏公开歌单，并保留收藏列表返回的状态', async () => {
        apiRequest.mockResolvedValue({ status: 204 });

        await plugin.setPlaylistFavorite({ id: 'public-playlist' }, true);

        expect(apiRequest).toHaveBeenCalledWith(
            expect.objectContaining({
                method: 'POST',
                url: '/playlists/public-playlist/favorite',
            }),
        );
        await expect(
            plugin.isPlaylistFavorite({
                id: 'public-playlist',
                isFavorited: true,
            }),
        ).resolves.toBe(true);
        await expect(
            plugin.isPlaylistFavorite({ id: 'public-playlist' }),
        ).resolves.toBe(false);
    });

    it('取消收藏时明确报告 MusicDou 当前不支持该操作', async () => {
        await expect(
            plugin.setPlaylistFavorite(
                { id: 'favorite-playlist', isFavorited: true },
                false,
            ),
        ).rejects.toThrow('MusicDou API 暂不支持取消收藏歌单');
        expect(apiRequest).not.toHaveBeenCalled();
    });

    it('保留已有元数据，并在详情和播放请求中传递外部平台', async () => {
        apiRequest.mockResolvedValue(
            apiResponse({ id: 'qq-song-1', title: '  ', coverUrl: '' }),
        );

        const song = await plugin.getMusicInfo({
            id: 'qq-song-1',
            sourcePlatform: 'qq-music',
            title: '列表标题',
            artist: '歌手',
            album: '专辑',
            artwork: 'https://cdn.example/cover.jpg',
            duration: 180,
        });

        expect(song).toMatchObject({
            title: '列表标题',
            artist: '歌手',
            artwork: 'https://cdn.example/cover.jpg',
            duration: 180,
            sourcePlatform: 'qq-music',
        });
        expect(apiRequest).toHaveBeenCalledWith(
            expect.objectContaining({
                url: '/songs/qq-song-1',
                params: { platform: 'qq-music' },
            }),
        );

        await expect(
            plugin.getMediaSource(song, '320k'),
        ).resolves.toMatchObject({
            url: 'https://music.example/api/v1/open/songs/qq-song-1/stream?platform=qq-music',
            headers: { 'X-MusicBean': 'test-key' },
        });
    });

    it('用外部引用数组添加歌曲，允许同一批混合本地与外部歌曲', async () => {
        apiRequest.mockResolvedValue({ status: 204 });

        await plugin.addMusicToUserPlaylist({ id: 'playlist-1' }, [
            { id: '507f1f77bcf86cd799439011' },
            { id: 'qq-song-1', sourcePlatform: 'qq-music' },
        ]);

        expect(apiRequest).toHaveBeenCalledWith(
            expect.objectContaining({
                method: 'PATCH',
                url: '/playlists/playlist-1/songs',
                data: {
                    addSongs: [
                        {
                            id: '507f1f77bcf86cd799439011',
                            platform: 'local-database',
                        },
                        { id: 'qq-song-1', platform: 'qq-music' },
                    ],
                },
            }),
        );
    });

    it('创建歌单时省略未填写的可选字段', async () => {
        apiRequest.mockResolvedValue(
            apiResponse({ id: 'playlist-1', name: '新歌单' }),
        );

        await plugin.createUserPlaylist({ title: '新歌单' });

        expect(apiRequest).toHaveBeenCalledWith(
            expect.objectContaining({
                method: 'POST',
                url: '/playlists',
                data: { name: '新歌单' },
            }),
        );
    });

    it('收藏操作将外部平台作为查询参数传给 MusicDou', async () => {
        apiRequest.mockResolvedValue({ status: 204 });

        await plugin.setMusicFavorite(
            { id: 'qq-song-1', sourcePlatform: 'qq-music' },
            true,
        );

        expect(apiRequest).toHaveBeenCalledWith(
            expect.objectContaining({
                method: 'PUT',
                url: '/favorites/qq-song-1',
                params: { platform: 'qq-music' },
            }),
        );
    });

    it('详情无封面或歌词 URL 时安全回退', async () => {
        apiRequest.mockResolvedValue(
            apiResponse({ id: 'song-2', title: '无封面歌曲', coverUrl: '  ' }),
        );

        const song = await plugin.getMusicInfo({ id: 'song-2' });

        expect(song.artwork).toBe('');
        await expect(
            plugin.getLyric({ ...song, lyricsUrl: ' ' }),
        ).resolves.toBe(null);
        expect(axios.get).not.toHaveBeenCalled();
    });
});
