import type { PlaylistItemBase, UpdateUserPlaylistInput } from '@/types';

export function updatePatch(
    item: PlaylistItemBase,
    title: string,
    description: string,
    isPublic: boolean,
): UpdateUserPlaylistInput {
    const patch: UpdateUserPlaylistInput = {};
    const nextTitle = title.trim();
    if (nextTitle !== (typeof item.title === 'string' ? item.title : '')) {
        patch.title = nextTitle;
    }
    if (
        description !==
        (typeof item.description === 'string' ? item.description : '')
    ) {
        patch.description = description || null;
    }
    if (isPublic !== (item.isPublic === true)) {
        patch.isPublic = isPublic;
    }
    return patch;
}
