import {
    canSearchPlugin,
    getSearchSources,
    getSearchTypes,
} from './searchSources';

import type { Plugin } from '@/core/plugin';

function plugin(overrides: Partial<Plugin> = {}): Plugin {
    return {
        platform: 'p',
        hash: 'h',
        state: 'ready',
        supportedMethods: new Set(['search']),
        methods: {} as Plugin['methods'],
        load: () => Promise.resolve(),
        ...overrides,
    } as Plugin;
}

describe('搜索源能力筛选', () => {
    it('旧插件沿用全局搜索类型声明', () => {
        const source = plugin({ supportedSearchTypes: ['music', 'playlist'] });

        expect(getSearchTypes(source)).toEqual(['music', 'playlist']);
        expect(canSearchPlugin(source)).toBe(true);
    });

    it('搜索源类型与插件类型取交集', () => {
        const source = plugin({
            supportedSearchTypes: ['music', 'album'],
            searchSources: [
                { id: 'one', name: 'One', supportedTypes: ['music', 'artist'] },
                { id: 'two', name: 'Two', supportedTypes: ['artist'] },
            ],
        });

        expect(getSearchSources(source).map(item => item.id)).toEqual(['one']);
        expect(getSearchTypes(source, source.searchSources?.[0])).toEqual([
            'music',
        ]);
        expect(canSearchPlugin(source)).toBe(true);
    });

    it('全部搜索源都没有可展示类型时不参与搜索', () => {
        const source = plugin({
            searchSources: [
                { id: 'lyric', name: 'Lyrics', supportedTypes: ['lyric'] },
            ],
        });

        expect(canSearchPlugin(source)).toBe(false);
    });

    it('动态搜索源插件在来源加载前仍可显示为搜索插件', () => {
        const source = plugin({
            supportedMethods: new Set(['search', 'getSearchSources']),
        });

        expect(canSearchPlugin(source)).toBe(true);
        expect(getSearchSources(source)).toEqual([]);
    });

    it('动态搜索源按各来源声明的类型筛选', () => {
        const source = plugin({
            supportedMethods: new Set(['search', 'getSearchSources']),
        });

        expect(
            getSearchSources(source, [
                { id: 'songs', name: '歌曲', supportedTypes: ['music'] },
                { id: 'albums', name: '专辑', supportedTypes: ['album'] },
            ]),
        ).toEqual([
            { id: 'songs', name: '歌曲', supportedTypes: ['music'] },
            { id: 'albums', name: '专辑', supportedTypes: ['album'] },
        ]);

        expect(
            getSearchTypes(source, {
                supportedTypes: ['music', 'playlist'],
            }),
        ).toEqual(['music', 'playlist']);
    });
});
