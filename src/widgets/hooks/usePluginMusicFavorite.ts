import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { pluginQueryKey, usePlugin } from '@/core/plugin';
import { mediaKey } from '@/utils/media';

import type { MusicItem } from '@/types';

/** 远程单曲收藏状态：按歌曲缓存，写入目标状态后更新当前项与列表缓存 */
export function usePluginMusicFavorite(item: MusicItem) {
    const { platform } = item;
    const plugin = usePlugin(platform);
    const queryClient = useQueryClient();
    const supported =
        plugin?.collectionCapabilities?.favoriteMusic === true &&
        plugin.supportedMethods.has('isMusicFavorite') &&
        plugin.supportedMethods.has('setMusicFavorite');
    const queryKey = useMemo(
        () =>
            pluginQueryKey(
                platform,
                'favoriteMusicStatus',
                plugin?.hash,
                mediaKey(item),
            ),
        [item, platform, plugin?.hash],
    );
    const query = useQuery({
        queryKey,
        enabled: supported,
        staleTime: 60_000,
        queryFn: () =>
            plugin
                ? plugin.methods.isMusicFavorite(item)
                : Promise.resolve(false),
    });
    const setFavorite = useCallback(
        async (favorite: boolean) => {
            if (!plugin || !supported) {
                return;
            }
            await plugin.methods.setMusicFavorite(item, favorite);
            queryClient.setQueryData(queryKey, favorite);
            await queryClient.invalidateQueries({
                queryKey: pluginQueryKey(
                    platform,
                    'collectionFavoriteMusic',
                    plugin.hash,
                ),
            });
        },
        [item, platform, plugin, queryClient, queryKey, supported],
    );
    return {
        supported,
        isFavorite: query.data ?? false,
        setFavorite,
    };
}
