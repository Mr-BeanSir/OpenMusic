import { updatePatch } from './updatePatch';

import type { PlaylistItemBase } from '@/types';

describe('updatePatch', () => {
    const item: PlaylistItemBase = {
        platform: 'musicdou',
        id: 'playlist-1',
        title: '旧标题',
        description: '旧描述',
        isPublic: false,
    };

    it('returns only changed fields and trims the title', () => {
        expect(updatePatch(item, ' 新标题 ', '旧描述', false)).toEqual({
            title: '新标题',
        });
    });

    it('clears an empty description and updates visibility', () => {
        expect(updatePatch(item, '旧标题', '', true)).toEqual({
            description: null,
            isPublic: true,
        });
    });
});
