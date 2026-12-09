import { useFocusEffect } from '@react-navigation/native';
import {
    useInfiniteQuery,
    useQueryClient,
    type InfiniteData,
} from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { pluginQueryKey, type Plugin } from '@/core/plugin';
import { mediaKey } from '@/utils/media';

import type { PaginationResponse, PlaylistItemBase } from '@/types';

const PLAYLIST_STALE_TIME = 5 * 60 * 1000;

type PlaylistTab = 'local' | 'starred';

function pluginPlaylistQueryKey(
    plugin: Plugin | undefined,
    tab: PlaylistTab,
): unknown[] {
    return pluginQueryKey(
        plugin?.platform,
        'collectionPlaylists',
        plugin?.hash,
        tab,
    );
}

function usePluginPlaylists(
    plugin: Plugin | undefined,
    tab: PlaylistTab,
    enabled: boolean,
) {
    const queryClient = useQueryClient();
    const method =
        tab === 'local' ? 'getUserPlaylists' : 'getFavoritePlaylists';
    const canLoad =
        enabled && plugin !== undefined && plugin.supportedMethods.has(method);
    const queryKey = useMemo(
        () => pluginPlaylistQueryKey(plugin, tab),
        [plugin, tab],
    );
    const queryFn = useCallback(
        ({ pageParam }: { pageParam: number }) => {
            if (!plugin) {
                return Promise.resolve({ isEnd: true, data: [] });
            }
            return tab === 'local'
                ? plugin.methods.getUserPlaylists(pageParam)
                : plugin.methods.getFavoritePlaylists(pageParam);
        },
        [plugin, tab],
    );
    const query = useInfiniteQuery({
        queryKey,
        initialPageParam: 1,
        queryFn,
        enabled: canLoad,
        staleTime: PLAYLIST_STALE_TIME,
        getNextPageParam: (lastPage, allPages) =>
            lastPage.isEnd === false ? allPages.length + 1 : undefined,
    });
    const {
        refetch,
        fetchNextPage,
        isStale,
        isLoading,
        isError,
        isRefetching,
        hasNextPage,
        isFetchingNextPage,
        isFetchNextPageError,
    } = query;

    const items = useMemo(() => {
        const seen = new Set<string>();
        const result: PlaylistItemBase[] = [];
        for (const page of query.data?.pages ?? []) {
            for (const item of page.data ?? []) {
                const key = mediaKey(item);
                if (seen.has(key)) {
                    continue;
                }
                seen.add(key);
                result.push(item);
            }
        }
        return result;
    }, [query.data]);

    const refresh = useCallback(async () => {
        if (!canLoad) {
            return;
        }
        queryClient.setQueryData<
            InfiniteData<PaginationResponse<PlaylistItemBase>, number>
        >(queryKey, previous =>
            previous
                ? {
                      pages: previous.pages.slice(0, 1),
                      pageParams: previous.pageParams.slice(0, 1),
                  }
                : previous,
        );
        await refetch();
    }, [canLoad, queryClient, queryKey, refetch]);
    const loadMore = useCallback(() => {
        fetchNextPage({ cancelRefetch: false }).catch(() => {});
    }, [fetchNextPage]);

    useFocusEffect(
        useCallback(() => {
            if (canLoad && isStale) {
                refresh().catch(() => {});
            }
        }, [canLoad, isStale, refresh]),
    );

    return {
        items,
        canLoad,
        isLoading,
        isError,
        isRefetching,
        hasNextPage,
        isFetchingNextPage,
        isFetchNextPageError,
        loadMore,
        refresh,
        queryKey,
    };
}

export { pluginPlaylistQueryKey, usePluginPlaylists };
