import type { MusicItem } from '@/types';
import type { MusicItemOptionsSource } from '@/widgets/overlays/MusicItemOptionsPanel';

/** 构造批量管理页的序列化路由参数，插件 DTO 通过 stash 快照传递。 */
export function musicSelectionParamsFor(
    source: MusicItemOptionsSource,
    musicList: readonly MusicItem[],
    stash: (value: unknown) => string,
) {
    if (source.kind === 'localPlaylist') {
        return {
            kind: 'localPlaylist' as const,
            playlistId: source.playlistId,
        };
    }
    if (source.kind === 'pluginPlaylist') {
        return {
            kind: 'pluginPlaylist' as const,
            platform: source.playlist.platform,
            ticket: stash({
                playlist: source.playlist,
                musicList: [...musicList],
            }),
        };
    }
    return { kind: 'generic' as const, ticket: stash([...musicList]) };
}
