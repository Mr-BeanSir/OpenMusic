import { getPluginPlaylistTabs } from './playlistTabs';

import type { Plugin } from '@/core/plugin';

function plugin(
    capabilities: Plugin['collectionCapabilities'],
    methods: string[],
): Plugin {
    return {
        platform: 'musicdou',
        hash: 'hash',
        state: 'ready',
        collectionCapabilities: capabilities,
        supportedMethods: new Set(methods) as Plugin['supportedMethods'],
        methods: {} as Plugin['methods'],
        load: () => Promise.resolve(),
    };
}

describe('首页插件歌单标签', () => {
    it('声明 myPlaylists 后显示“我的”标签，不依赖列表方法是否存在', () => {
        expect(
            getPluginPlaylistTabs(plugin({ myPlaylists: true }, [])),
        ).toEqual(['local']);
    });

    it('声明 favoritePlaylists 后显示“收藏”标签，不依赖列表方法是否存在', () => {
        expect(
            getPluginPlaylistTabs(plugin({ favoritePlaylists: true }, [])),
        ).toEqual(['starred']);
    });

    it('没有列表声明时不因实现收藏操作方法而显示平台标签', () => {
        expect(
            getPluginPlaylistTabs(
                plugin(undefined, [
                    'getUserPlaylists',
                    'getFavoritePlaylists',
                    'getFavoriteMusic',
                    'setPlaylistFavorite',
                ]),
            ),
        ).toEqual([]);
    });

    it('声明任意一个列表能力即显示对应的平台标签', () => {
        expect(
            getPluginPlaylistTabs(
                plugin({ myPlaylists: true, favoritePlaylists: true }, []),
            ),
        ).toEqual(['local', 'starred']);
    });
});
