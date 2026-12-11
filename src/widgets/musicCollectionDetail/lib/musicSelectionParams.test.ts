import { musicSelectionParamsFor } from './musicSelectionParams';

import type { MusicItem } from '@/types';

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

describe('musicSelectionParamsFor', () => {
    it('opens local playlists with their editable playlist id', () => {
        const stash = jest.fn(() => 'ticket');

        expect(
            musicSelectionParamsFor(
                { kind: 'localPlaylist', playlistId: 'local-1' },
                songs,
                stash,
            ),
        ).toEqual({ kind: 'localPlaylist', playlistId: 'local-1' });
        expect(stash).not.toHaveBeenCalled();
    });

    it('preserves plugin playlist context for batch editing', () => {
        const stash = jest.fn(() => 'ticket');
        const playlist = {
            platform: 'musicdou',
            id: 'playlist-1',
            title: 'My playlist',
        };

        expect(
            musicSelectionParamsFor(
                { kind: 'pluginPlaylist', playlist },
                songs,
                stash,
            ),
        ).toEqual({
            kind: 'pluginPlaylist',
            platform: 'musicdou',
            ticket: 'ticket',
        });
        expect(stash).toHaveBeenCalledWith({ playlist, musicList: songs });
    });

    it('opens other collections with a read-only song snapshot', () => {
        const stash = jest.fn(() => 'ticket');

        expect(
            musicSelectionParamsFor({ kind: 'generic' }, songs, stash),
        ).toEqual({ kind: 'generic', ticket: 'ticket' });
        expect(stash).toHaveBeenCalledWith(songs);
    });
});
