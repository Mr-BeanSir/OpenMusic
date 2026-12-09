import { stash } from '@/infra/stash';
import { showConfirmDialog } from '@/widgets/overlays/ConfirmDialog';

import { getSelectionSource, releaseSnapshot } from './sources';

import type { Plugin } from '@/core/plugin';
import type { MusicItem, PlaylistItemBase } from '@/types';

jest.mock('@/core/history', () => ({ history: {} }));
jest.mock('@/core/localMusic', () => ({ localMusic: {} }));
jest.mock('@/core/playlist', () => ({ playlist: {} }));
jest.mock('@/widgets/overlays/ConfirmDialog', () => ({
    showConfirmDialog: jest.fn(async () => true),
}));

describe('插件歌单曲目选择来源', () => {
    afterEach(() => {
        jest.clearAllMocks();
    });

    it('批量移除已加载曲目并刷新歌单详情缓存', async () => {
        const playlist: PlaylistItemBase = {
            platform: 'musicdou',
            id: 'playlist-1',
            title: 'My list',
        };
        const songs: MusicItem[] = [
            {
                platform: 'musicdou',
                id: 'song-1',
                title: 'Song',
                artist: 'Artist',
                album: '',
                artwork: '',
                duration: 1,
            },
        ];
        const ticket = stash({ playlist, musicList: songs });
        const removeMusicFromUserPlaylist = jest.fn(async () => undefined);
        const changed = jest.fn(async () => undefined);
        const plugin = {
            supportedMethods: new Set(['removeMusicFromUserPlaylist']),
            methods: { removeMusicFromUserPlaylist },
        } as unknown as Plugin;
        const source = getSelectionSource(
            { kind: 'pluginPlaylist', ticket, platform: 'musicdou' },
            plugin,
            changed,
        );

        await expect(source.loadInitial()).resolves.toEqual(songs);
        await expect(source.remove?.(songs)).resolves.toBe(true);
        expect(showConfirmDialog).toHaveBeenCalledTimes(1);
        expect(removeMusicFromUserPlaylist).toHaveBeenCalledWith(playlist, [
            { platform: 'musicdou', id: 'song-1' },
        ]);
        expect(changed).toHaveBeenCalledTimes(1);
        releaseSnapshot(ticket);
    });
});
