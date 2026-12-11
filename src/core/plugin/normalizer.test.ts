import {
    methodNormalizers,
    normalizeCollectionCapabilities,
    normalizeMediaItem,
    normalizeSearchSources,
} from './normalizer';

import type { RecommendPlaylistTagsResult } from '@/types';

const spec = methodNormalizers.getRecommendPlaylistTags;

/** 直接驱动 getRecommendPlaylistTags 的入站归一化器（platform 于标签归一无关，传占位值） */
function normalize(raw: unknown): RecommendPlaylistTagsResult {
    return spec.normalizeResult!(raw, 'p') as RecommendPlaylistTagsResult;
}

describe('getRecommendPlaylistTags 归一化', () => {
    it('非数组 pinned / data、undefined、空对象 → 空数组', () => {
        expect(normalize(undefined)).toEqual({ pinned: [], data: [] });
        expect(normalize({})).toEqual({ pinned: [], data: [] });
        expect(normalize({ pinned: 'x', data: 42 })).toEqual({
            pinned: [],
            data: [],
        });
    });

    it('剔除无效 tag（非对象 / 缺 id / 空串 id / 非有限数字 id）', () => {
        const result = normalize({
            pinned: [
                { id: 'a', title: 'A' },
                { id: '' },
                { id: Number.NaN },
                { id: Number.POSITIVE_INFINITY },
                { title: '无 id' },
                null,
                'str',
                42,
            ],
        });
        expect(result.pinned).toEqual([{ id: 'a', title: 'A' }]);
    });

    it('有限数字 id 转字符串、保留扩展字段、不改入站对象', () => {
        const input = { id: 123, title: 'T', extra: 'keep' };
        const result = normalize({ pinned: [input] });
        expect(result.pinned).toEqual([
            { id: '123', title: 'T', extra: 'keep' },
        ]);
        // 入站对象不被 mutate
        expect(input.id).toBe(123);
    });

    it('字符串 id 的 tag 原样保留扩展字段', () => {
        const result = normalize({
            pinned: [{ id: 'x', title: 'X', foo: 1 }],
        });
        expect(result.pinned).toEqual([{ id: 'x', title: 'X', foo: 1 }]);
    });

    it('分组：null / primitive group 不抛错、title 仅取字符串、data 递归归一、剔无效 id', () => {
        const result = normalize({
            data: [
                null,
                'str',
                { title: 123, data: [{ id: 'x' }] },
                { title: '语种', data: [{ id: 'zh' }, { id: '' }] },
                { data: 'not-array' },
            ],
        });
        expect(result.data).toEqual([
            { title: undefined, data: [] },
            { title: undefined, data: [] },
            { title: undefined, data: [{ id: 'x' }] },
            { title: '语种', data: [{ id: 'zh' }] },
            { title: undefined, data: [] },
        ]);
    });
});

describe('normalizeMediaItem 归一化', () => {
    it('旧拼写 createAt → 补 canonical createdAt，且保留旧键', () => {
        const result = normalizeMediaItem({ id: 'a', createAt: 111 }, 'p');

        expect(result).toEqual({
            id: 'a',
            platform: 'p',
            createdAt: 111,
            createAt: 111,
        });
    });

    it('已有合法 createdAt → 不被 createAt 覆盖', () => {
        const result = normalizeMediaItem(
            { id: 'a', createdAt: 222, createAt: 111 },
            'p',
        );

        expect(result.createdAt).toBe(222);
    });

    it('createdAt 非有限数 → 用 createAt 补齐', () => {
        const result = normalizeMediaItem(
            { id: 'a', createdAt: 'nope', createAt: 111 },
            'p',
        );

        expect(result.createdAt).toBe(111);
    });

    it('createAt 非有限数 → 不补 createdAt', () => {
        expect(
            normalizeMediaItem({ id: 'a', createAt: Number.NaN }, 'p'),
        ).not.toHaveProperty('createdAt');
        expect(
            normalizeMediaItem({ id: 'a', createAt: '111' }, 'p'),
        ).not.toHaveProperty('createdAt');
    });

    it('两者都无 → 不凭空造 createdAt', () => {
        expect(normalizeMediaItem({ id: 'a' }, 'p')).not.toHaveProperty(
            'createdAt',
        );
    });

    it('两个别名都非法 → 移除脏 createdAt', () => {
        expect(
            normalizeMediaItem({ id: 'a', createdAt: 'bad' }, 'p'),
        ).not.toHaveProperty('createdAt');
    });
});

describe('歌单插件方法归一化', () => {
    it('歌单详情保留 isOwner 字段并盖章 platform', () => {
        expect(
            methodNormalizers.getPlaylistInfo.normalizeResult?.(
                {
                    playlistItem: {
                        id: 'owned',
                        title: 'Owned playlist',
                        isOwner: true,
                    },
                    musicList: [],
                    isEnd: true,
                },
                'musicdou',
            ),
        ).toMatchObject({
            playlistItem: {
                id: 'owned',
                platform: 'musicdou',
                isOwner: true,
            },
        });
    });

    it('动态搜索源会归一化无效项并默认返回空列表', () => {
        expect(
            methodNormalizers.getSearchSources.normalizeResult?.(
                [
                    { id: 'songs', name: '歌曲', supportedTypes: ['music'] },
                    { id: 'bad', name: '', supportedTypes: ['music'] },
                ],
                'musicdou',
            ),
        ).toEqual([{ id: 'songs', name: '歌曲', supportedTypes: ['music'] }]);
        expect(methodNormalizers.getSearchSources.defaultResult()).toEqual([]);
    });

    it('搜索调用保留第四个搜索源参数', () => {
        expect(
            methodNormalizers.search.normalizeArgs?.(
                ['query', 2, 'music', 'catalog-a'],
                {},
            ),
        ).toEqual(['query', 2, 'music', 'catalog-a']);
        expect(
            methodNormalizers.search.normalizeArgs?.(['query', 2, 'music'], {}),
        ).toEqual(['query', 2, 'music']);
    });

    it('插件返回的个人歌单盖章 platform、清理分页游标并剔除无效项', () => {
        expect(
            methodNormalizers.getUserPlaylists.normalizeResult?.(
                {
                    isEnd: false,
                    data: [
                        { id: 'a', title: 'A', platform: 'spoofed' },
                        { title: 'bad' },
                    ],
                },
                'musicdou',
            ),
        ).toEqual({
            isEnd: false,
            data: [{ id: 'a', title: 'A', platform: 'musicdou' }],
        });
        expect(methodNormalizers.getUserPlaylists.defaultResult()).toEqual({
            isEnd: true,
            data: [],
        });
    });

    it('收藏单曲列表也规范化分页和 provider 身份', () => {
        expect(
            methodNormalizers.getFavoriteMusic.normalizeResult?.(
                { isEnd: 'false', data: [{ id: 10, title: 'Song' }] },
                'musicdou',
            ),
        ).toEqual({
            isEnd: true,
            data: [{ id: '10', title: 'Song', platform: 'musicdou' }],
        });
        expect(methodNormalizers.getFavoriteMusic.defaultResult()).toEqual({
            isEnd: true,
            data: [],
        });
    });

    it('远程单曲收藏态只接受 boolean true', () => {
        const normalizeFavorite =
            methodNormalizers.isMusicFavorite.normalizeResult!;
        expect(normalizeFavorite(true, 'musicdou')).toBe(true);
        expect(normalizeFavorite('true', 'musicdou')).toBe(false);
        expect(methodNormalizers.isMusicFavorite.defaultResult()).toBe(false);
    });

    it('远程歌单收藏态只接受 boolean true', () => {
        const normalizeFavorite =
            methodNormalizers.isPlaylistFavorite.normalizeResult!;
        expect(normalizeFavorite(true, 'musicdou')).toBe(true);
        expect(normalizeFavorite(1, 'musicdou')).toBe(false);
        expect(normalizeFavorite('true', 'musicdou')).toBe(false);
        expect(methodNormalizers.isPlaylistFavorite.defaultResult()).toBe(
            false,
        );
    });

    it('创建歌单结果盖章 platform，删除方法默认无返回值', () => {
        expect(
            methodNormalizers.createUserPlaylist.normalizeResult?.(
                { id: 'new', title: 'New' },
                'musicdou',
            ),
        ).toEqual({ id: 'new', title: 'New', platform: 'musicdou' });
        expect(
            methodNormalizers.deleteUserPlaylist.defaultResult(),
        ).toBeUndefined();
        expect(
            methodNormalizers.setMusicFavorite.normalizeResult?.(
                { unexpected: true },
                'musicdou',
            ),
        ).toBeUndefined();
    });

    it('可选远程歌单变更方法缺失时返回 void', () => {
        for (const method of [
            'updateUserPlaylist',
            'deleteUserPlaylist',
            'addMusicToUserPlaylist',
            'removeMusicFromUserPlaylist',
            'setMusicFavorite',
            'setPlaylistFavorite',
        ] as const) {
            expect(methodNormalizers[method].defaultResult()).toBeUndefined();
        }
    });
});

describe('插件歌单和搜索能力声明归一化', () => {
    it('规范化歌单列表能力，并将旧 mine / favorites 映射到新字段', () => {
        expect(
            normalizeCollectionCapabilities({
                mine: true,
                favorites: true,
                favoriteMusic: true,
            }),
        ).toEqual({
            myPlaylists: true,
            favoritePlaylists: true,
        });
        expect(
            normalizeCollectionCapabilities({ mine: true, favorites: false }),
        ).toEqual({
            myPlaylists: true,
            favoritePlaylists: undefined,
        });

        expect(
            normalizeCollectionCapabilities({
                myPlaylists: true,
                favoritePlaylists: true,
                favoritePlaylist: false,
                favoriteMusic: true,
                favorites: true,
            }),
        ).toEqual({
            myPlaylists: true,
            favoritePlaylists: true,
        });

        expect(
            normalizeCollectionCapabilities({ favorites: 1 }),
        ).toBeUndefined();
        expect(
            normalizeCollectionCapabilities({
                favoritePlaylist: true,
                favoriteMusic: true,
            }),
        ).toBeUndefined();
    });

    it('清理重复 ID、空名称和无效搜索类型', () => {
        expect(
            normalizeSearchSources([
                {
                    id: ' catalog ',
                    name: ' Catalog ',
                    supportedTypes: ['music'],
                },
                { id: 'catalog', name: 'duplicate', supportedTypes: ['album'] },
                { id: 'empty', name: 'Empty', supportedTypes: ['invalid'] },
                { id: 'missing-name', name: ' ', supportedTypes: ['artist'] },
            ]),
        ).toEqual([
            { id: 'catalog', name: 'Catalog', supportedTypes: ['music'] },
        ]);
    });
});

describe('列表结果的不可信形状', () => {
    it('search：非数组 data 当空数组，丢弃 null / 非对象 / 缺有效 id 的条目', () => {
        const search = methodNormalizers.search.normalizeResult!;
        expect(search({ isEnd: false, data: { a: 1 } }, 'p')).toEqual({
            isEnd: false,
            data: [],
        });
        expect(
            search(
                {
                    data: [
                        null,
                        'str',
                        { title: '缺 id' },
                        { id: '' },
                        { id: Number.NaN },
                        { id: 7, title: '数字 id' },
                        { id: 'a' },
                    ],
                },
                'p',
            ),
        ).toEqual({
            isEnd: true,
            data: [
                { id: '7', title: '数字 id', platform: 'p' },
                { id: 'a', platform: 'p' },
            ],
        });
    });

    it('getTopLists：非数组结果与 null 分组不抛错', () => {
        const topLists = methodNormalizers.getTopLists.normalizeResult!;
        expect(topLists({ title: 'x' }, 'p')).toEqual([]);
        expect(
            topLists(
                [null, { title: 'g', data: 'x' }, { data: [{ id: 1 }] }],
                'p',
            ),
        ).toEqual([
            { title: 'g', data: [] },
            { data: [{ id: '1', platform: 'p' }] },
        ]);
    });

    it('详情头不是对象时视为缺省，musicList 非数组当空数组', () => {
        const album = methodNormalizers.getAlbumInfo.normalizeResult!;
        expect(album({ albumItem: 'x', musicList: 3 }, 'p')).toEqual({
            isEnd: true,
            albumItem: undefined,
            musicList: [],
        });
    });

    it('importMusicItem：缺有效 id 返回 null', () => {
        const importItem = methodNormalizers.importMusicItem.normalizeResult!;
        expect(importItem({ title: 'x' }, 'p')).toBeNull();
        expect(importItem({ id: 'a' }, 'p')).toEqual({
            id: 'a',
            platform: 'p',
        });
    });
});
