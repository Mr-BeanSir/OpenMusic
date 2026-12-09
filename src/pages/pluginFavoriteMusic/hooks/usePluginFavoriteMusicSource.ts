import { useInfiniteQuery } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { pluginQueryKey, usePlugin } from '@/core/plugin';
import { useT } from '@/i18n';
import { mediaKey } from '@/utils/media';

import type { MusicItem, PaginationResponse } from '@/types';
import type { MusicCollectionSource } from '@/widgets/musicCollectionDetail/types';
import type { MusicItemOptionsSource } from '@/widgets/overlays/MusicItemOptionsPanel';

const EMPTY_LIST: readonly MusicItem[] = [];
const GENERIC_ITEM_OPTIONS: MusicItemOptionsSource = { kind: 'generic' };

/** 插件收藏单曲列表：分页由插件映射平台接口，歌曲项继续使用播放器通用行为 */
function usePluginFavoriteMusicSource(platform: string): MusicCollectionSource {
    const t = useT();
    const plugin = usePlugin(platform);
    const canLoad = plugin?.supportedMethods.has('getFavoriteMusic') ?? false;
    const queryKey = useMemo(
        () => pluginQueryKey(platform, 'collectionFavoriteMusic', plugin?.hash),
        [platform, plugin?.hash],
    );
    const {
        data,
        isLoading,
        isLoadingError,
        hasNextPage,
        isFetchingNextPage,
        isFetchNextPageError,
        fetchNextPage,
        refetch,
    } = useInfiniteQuery({
        queryKey,
        enabled: canLoad,
        initialPageParam: 1,
        queryFn: ({ pageParam }) =>
            plugin
                ? plugin.methods.getFavoriteMusic(pageParam)
                : Promise.resolve({ isEnd: true, data: [] }),
        getNextPageParam: (last: PaginationResponse<MusicItem>, pages) =>
            last.isEnd === false ? pages.length + 1 : undefined,
        staleTime: 5 * 60 * 1000,
    });

    const musicList = useMemo(() => {
        const seen = new Set<string>();
        const result: MusicItem[] = [];
        for (const page of data?.pages ?? []) {
            for (const item of page.data ?? []) {
                const key = mediaKey(item);
                if (seen.has(key)) {
                    continue;
                }
                seen.add(key);
                result.push(item);
            }
        }
        return result.length > 0 ? result : EMPTY_LIST;
    }, [data]);
    const loadMore = useCallback(() => {
        fetchNextPage({ cancelRefetch: false }).catch(() => {});
    }, [fetchNextPage]);
    const firstPage = data?.pages[0];
    const initialFailed =
        !canLoad ||
        isLoadingError ||
        (data !== undefined && firstPage === undefined);

    return {
        kind: 'playlist',
        header: {
            fallbackIcon: 'heart',
            title: t('media.favoritePlaylist'),
            details: [],
        },
        musicList,
        listState: isLoading ? 'loading' : initialFailed ? 'error' : 'ready',
        retryInitialLoad: initialFailed
            ? () => {
                  refetch().catch(() => {});
              }
            : undefined,
        pagination: canLoad
            ? {
                  hasMore: hasNextPage,
                  isLoadingMore: isFetchingNextPage,
                  hasLoadMoreError: isFetchNextPageError,
                  loadMore,
              }
            : undefined,
        overflowActions: [],
        itemOptionsSource: GENERIC_ITEM_OPTIONS,
    };
}

export { usePluginFavoriteMusicSource };
