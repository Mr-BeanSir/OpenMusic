import { mediaKey } from '@/utils/media';

import { getPlaylistEditorSource } from './sources';

import type { Plugin } from '@/core/plugin';
import type { PlaylistItemBase } from '@/types';

jest.mock('@/core/playlist', () => ({ playlist: {} }));
jest.mock('@/widgets/overlays/ConfirmDialog', () => ({
    showConfirmDialog: jest.fn(async () => true),
}));

describe('插件自有歌单管理', () => {
    it('读取自有歌单、禁用重排并调用插件删除后刷新缓存', async () => {
        const items: PlaylistItemBase[] = [
            { platform: 'musicdou', id: 'a', title: 'A' },
            { platform: 'musicdou', id: 'b', title: 'B' },
        ];
        const getUserPlaylists = jest.fn(async (_page: number) => ({
            data: items,
            isEnd: true,
        }));
        const deleteUserPlaylist = jest.fn(
            async (_item: PlaylistItemBase) => undefined,
        );
        const changed = jest.fn(async () => undefined);
        const plugin = {
            platform: 'musicdou',
            supportedMethods: new Set([
                'getUserPlaylists',
                'deleteUserPlaylist',
            ]),
            methods: { getUserPlaylists, deleteUserPlaylist },
        } as unknown as Plugin;
        const source = getPlaylistEditorSource(
            'local',
            'musicdou',
            plugin,
            changed,
        );
        const rows = await source.loadInitial();

        expect(rows.map(row => row.key)).toEqual(items.map(mediaKey));
        expect(source.reorder).toBeUndefined();
        await expect(source.remove(rows)).resolves.toBe(true);
        expect(deleteUserPlaylist.mock.calls.map(([item]) => item.id)).toEqual([
            'a',
            'b',
        ]);
        expect(changed).toHaveBeenCalledTimes(1);
    });

    it('批量删除部分失败后也刷新远程快照', async () => {
        const deleteUserPlaylist = jest
            .fn<Promise<void>, [PlaylistItemBase]>()
            .mockResolvedValueOnce(undefined)
            .mockRejectedValueOnce(new Error('network'));
        const changed = jest.fn(async () => undefined);
        const plugin = {
            platform: 'musicdou',
            supportedMethods: new Set([
                'getUserPlaylists',
                'deleteUserPlaylist',
            ]),
            methods: {
                getUserPlaylists: async () => ({ data: [], isEnd: true }),
                deleteUserPlaylist,
            },
        } as unknown as Plugin;
        const source = getPlaylistEditorSource(
            'local',
            'musicdou',
            plugin,
            changed,
        );
        const rows = [
            {
                key: 'musicdou:a',
                title: 'A',
                playlist: { platform: 'musicdou', id: 'a' },
            },
            {
                key: 'musicdou:b',
                title: 'B',
                playlist: { platform: 'musicdou', id: 'b' },
            },
        ];

        await expect(source.remove(rows)).rejects.toThrow('network');
        expect(changed).toHaveBeenCalledTimes(1);
    });
});
