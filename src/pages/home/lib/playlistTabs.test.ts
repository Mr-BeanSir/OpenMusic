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
    it('把自有歌单和单曲“我喜欢”放在“我的”标签', () => {
        expect(
            getPluginPlaylistTabs(
                plugin({ mine: true, favoriteMusic: true }, [
                    'getUserPlaylists',
                    'getFavoriteMusic',
                ]),
            ),
        ).toEqual(['local']);
    });

    it('只有支持读取收藏歌单时才显示“收藏”标签', () => {
        expect(
            getPluginPlaylistTabs(
                plugin({ favorites: true }, ['getFavoritePlaylists']),
            ),
        ).toEqual(['starred']);
        expect(
            getPluginPlaylistTabs(
                plugin({ favorites: true }, ['getFavoriteMusic']),
            ),
        ).toEqual([]);
    });
});
