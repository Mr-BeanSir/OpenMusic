import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { definePanel, showToast } from '@/components/overlay';
import { Button } from '@/components/ui/Button';
import { ChipRow } from '@/components/ui/ChipRow';
import { Icon } from '@/components/ui/Icon';
import { ListItem } from '@/components/ui/ListItem';
import { Loading } from '@/components/ui/Loading';
import { Text } from '@/components/ui/Text';
import {
    LOCAL_PLAYLIST_TITLE_MAX_LENGTH,
    playlist,
    useLocalPlaylists,
} from '@/core/playlist';
import {
    pluginQueryKey,
    usePluginsWithCollectionCapabilities,
} from '@/core/plugin';
import { layout, radius, space, useColors } from '@/design';
import { useT } from '@/i18n';
import { isLocalPlatform, LOCAL_MEDIA_PLATFORM, mediaKey } from '@/utils/media';
import { clampToMaxLength } from '@/utils/text';
import { LocalPlaylistRow } from '@/widgets/LocalPlaylistRow';
import { MediaRow } from '@/widgets/MediaRow';
import { showTextPromptPanel } from '@/widgets/overlays/TextPromptPanel';

import type { OverlayProps } from '@/components/overlay';
import type { MusicItem, PaginationResponse, PlaylistItemBase } from '@/types';

export interface AddToPlaylistInput {
    items: readonly MusicItem[];
    /** 「新建歌单」时预填的名称（如来源集合标题），用户可改 */
    suggestedPlaylistName?: string;
    /** 单曲入口：标出已包含这首歌的歌单（批量入口不标，哪怕只选了一首） */
    markAdded?: boolean;
}

function AddToPlaylistPanelView({
    payload,
    close,
}: OverlayProps<AddToPlaylistInput, void>) {
    const { items, suggestedPlaylistName, markAdded } = payload;
    const t = useT();
    const colors = useColors();
    const queryClient = useQueryClient();
    const localPlaylists = useLocalPlaylists();
    const installedPlugins = usePluginsWithCollectionCapabilities();
    const plugins = useMemo(
        () =>
            installedPlugins.filter(
                plugin =>
                    plugin.collectionCapabilities?.myPlaylists === true &&
                    plugin.supportedMethods.has('getUserPlaylists') &&
                    plugin.supportedMethods.has('addMusicToUserPlaylist'),
            ),
        [installedPlugins],
    );
    const platforms = useMemo(
        () => [
            {
                key: LOCAL_MEDIA_PLATFORM,
                label: t('home.playlists.localPlatform'),
            },
            ...plugins.map(plugin => ({
                key: plugin.platform,
                label: plugin.platform,
            })),
        ],
        [plugins, t],
    );
    const [activePlatform, setActivePlatform] = useState(LOCAL_MEDIA_PLATFORM);
    const selectedPlatform = platforms.some(
        platform => platform.key === activePlatform,
    )
        ? activePlatform
        : LOCAL_MEDIA_PLATFORM;
    const plugin = plugins.find(item => item.platform === selectedPlatform);
    useEffect(() => {
        if (selectedPlatform !== activePlatform) {
            setActivePlatform(selectedPlatform);
        }
    }, [activePlatform, selectedPlatform]);

    const pendingRef = useRef(false);
    const single = markAdded && items.length === 1 ? items[0] : undefined;
    const [addedIds, setAddedIds] = useState<ReadonlySet<string>>(new Set());
    useEffect(() => {
        if (!single || !isLocalPlatform(selectedPlatform)) {
            return;
        }
        let alive = true;
        playlist
            .getPlaylistIdsContaining(single)
            .then(ids => alive && setAddedIds(ids))
            .catch(() => undefined);
        return () => {
            alive = false;
        };
    }, [selectedPlatform, single]);

    const queryKey = useMemo(
        () =>
            pluginQueryKey(
                plugin?.platform,
                'collectionPlaylists',
                plugin?.hash,
                'local',
            ),
        [plugin],
    );
    const canLoad = plugin !== undefined;
    const query = useInfiniteQuery({
        queryKey,
        enabled: canLoad,
        initialPageParam: 1,
        queryFn: ({
            pageParam,
        }): Promise<PaginationResponse<PlaylistItemBase>> =>
            plugin
                ? plugin.methods.getUserPlaylists(pageParam)
                : Promise.resolve({ isEnd: true, data: [] }),
        getNextPageParam: (last, pages) =>
            last.isEnd === false ? pages.length + 1 : undefined,
        staleTime: 5 * 60 * 1000,
    });
    const pluginPlaylists = useMemo(() => {
        const seen = new Set<string>();
        const result: PlaylistItemBase[] = [];
        for (const page of query.data?.pages ?? []) {
            for (const item of page.data ?? []) {
                const key = mediaKey(item);
                if (!seen.has(key)) {
                    seen.add(key);
                    result.push(item);
                }
            }
        }
        return result;
    }, [query.data]);
    const fetchNextPage = query.fetchNextPage;
    const loadMore = useCallback(() => {
        fetchNextPage({ cancelRefetch: false }).catch(() => {});
    }, [fetchNextPage]);

    const addLocal = async (id: string) => {
        if (addedIds.has(id)) {
            showToast(t('addToPlaylistPanel.alreadyIn'), { type: 'info' });
            return;
        }
        if (pendingRef.current) {
            return;
        }
        pendingRef.current = true;
        try {
            const { added, duplicates, invalid } =
                await playlist.addMusicToLocalPlaylist(id, items);
            if (added > 0) {
                showToast(
                    invalid > 0
                        ? t('addToPlaylistPanel.addedPartial', { count: added })
                        : t('addToPlaylistPanel.added', { count: added }),
                    { type: invalid > 0 ? 'warning' : 'success' },
                );
                close();
                return;
            }
            if (invalid === 0 && duplicates > 0) {
                showToast(t('addToPlaylistPanel.allExist'), { type: 'info' });
                close();
                return;
            }
            showToast(t('feedback.operationFailed'), { type: 'error' });
        } catch {
            showToast(t('feedback.operationFailed'), { type: 'error' });
        } finally {
            pendingRef.current = false;
        }
    };

    const addRemote = async (playlistItem: PlaylistItemBase) => {
        if (!plugin || pendingRef.current) {
            return;
        }
        pendingRef.current = true;
        try {
            await plugin.methods.addMusicToUserPlaylist(playlistItem, items);
            await queryClient.invalidateQueries({ queryKey });
            showToast(t('addToPlaylistPanel.added', { count: items.length }), {
                type: 'success',
            });
            close();
        } catch {
            showToast(t('feedback.operationFailed'), { type: 'error' });
        } finally {
            pendingRef.current = false;
        }
    };

    const createAndAdd = async () => {
        if (pendingRef.current) {
            return;
        }
        pendingRef.current = true;
        const defaultName =
            suggestedPlaylistName === undefined
                ? undefined
                : clampToMaxLength(
                      suggestedPlaylistName.trim(),
                      LOCAL_PLAYLIST_TITLE_MAX_LENGTH,
                  );
        const created = await showTextPromptPanel<string>({
            title: t('addToPlaylistPanel.createNew'),
            placeholder: t('addToPlaylistPanel.playlistName'),
            defaultValue: defaultName,
            selectTextOnFocus: true,
            maxLength: LOCAL_PLAYLIST_TITLE_MAX_LENGTH,
            onSubmit: async rawName => {
                const title = rawName.trim();
                if (!title) {
                    return { ok: false };
                }
                if (isLocalPlatform(selectedPlatform)) {
                    try {
                        const id = await playlist.createLocalPlaylist({
                            title,
                        });
                        try {
                            const { added } =
                                await playlist.addMusicToLocalPlaylist(
                                    id,
                                    items,
                                );
                            showToast(
                                added > 0
                                    ? t('addToPlaylistPanel.added', {
                                          count: added,
                                      })
                                    : t('addToPlaylistPanel.createdAddFailed'),
                                { type: added > 0 ? 'success' : 'error' },
                            );
                        } catch {
                            showToast(
                                t('addToPlaylistPanel.createdAddFailed'),
                                {
                                    type: 'error',
                                },
                            );
                        }
                        return { ok: true, result: id };
                    } catch {
                        showToast(t('feedback.operationFailed'), {
                            type: 'error',
                        });
                        return { ok: false };
                    }
                }
                if (
                    !plugin ||
                    !plugin.supportedMethods.has('createUserPlaylist')
                ) {
                    return { ok: false };
                }
                let createdPlaylist: PlaylistItemBase | null;
                try {
                    createdPlaylist = await plugin.methods.createUserPlaylist({
                        title,
                    });
                } catch {
                    showToast(t('feedback.operationFailed'), { type: 'error' });
                    return { ok: false };
                }
                if (!createdPlaylist) {
                    showToast(t('feedback.operationFailed'), { type: 'error' });
                    return { ok: false };
                }
                await queryClient.invalidateQueries({ queryKey });
                try {
                    await plugin.methods.addMusicToUserPlaylist(
                        createdPlaylist,
                        items,
                    );
                    showToast(
                        t('addToPlaylistPanel.added', { count: items.length }),
                        {
                            type: 'success',
                        },
                    );
                } catch {
                    showToast(t('addToPlaylistPanel.createdAddFailed'), {
                        type: 'error',
                    });
                }
                return { ok: true, result: createdPlaylist.id };
            },
        });
        pendingRef.current = false;
        if (created !== undefined) {
            close();
        }
    };

    const canCreate =
        isLocalPlatform(selectedPlatform) ||
        plugin?.supportedMethods.has('createUserPlaylist') === true;

    return (
        <View style={styles.root}>
            <Text
                size="xl"
                weight="bold"
                lineHeight="tight"
                style={styles.title}
            >
                {t('addToPlaylistPanel.title')}
            </Text>
            {platforms.length > 1 ? (
                <View style={styles.platforms}>
                    <ChipRow
                        items={platforms}
                        activeKey={selectedPlatform}
                        onSelect={setActivePlatform}
                    />
                </View>
            ) : null}
            <ScrollView style={styles.body}>
                {canCreate ? (
                    <ListItem
                        leading={
                            <View
                                style={[
                                    styles.thumb,
                                    styles.thumbFallback,
                                    { backgroundColor: colors.surfaceVariant },
                                ]}
                            >
                                <Icon name="plus" size="md" color="text" />
                            </View>
                        }
                        title={
                            <Text size="md">
                                {t('addToPlaylistPanel.createNew')}
                            </Text>
                        }
                        onPress={createAndAdd}
                        accessibilityLabel={t('addToPlaylistPanel.createNew')}
                    />
                ) : null}
                {isLocalPlatform(selectedPlatform)
                    ? localPlaylists.map(item => (
                          <LocalPlaylistRow
                              key={item.id}
                              item={item}
                              added={addedIds.has(item.id)}
                              onPress={() => addLocal(item.id)}
                          />
                      ))
                    : pluginPlaylists.map(item => (
                          <MediaRow
                              key={mediaKey(item)}
                              type="playlist"
                              item={item}
                              onPress={() => addRemote(item)}
                          />
                      ))}
                {plugin && query.isLoading ? (
                    <Loading style={styles.loading} />
                ) : null}
                {plugin && query.isError ? (
                    <Button
                        variant="ghost"
                        tone="neutral"
                        onPress={() => query.refetch().catch(() => {})}
                        style={styles.more}
                    >
                        {t('common.retry')}
                    </Button>
                ) : query.hasNextPage ? (
                    <Button
                        variant="ghost"
                        tone="neutral"
                        loading={query.isFetchingNextPage}
                        disabled={query.isFetchingNextPage}
                        onPress={loadMore}
                        style={styles.more}
                    >
                        {t('common.more')}
                    </Button>
                ) : null}
            </ScrollView>
        </View>
    );
}

/** 加入歌单 picker：列本地与支持添加曲目的插件歌单；选择后即写入并关闭 */
export const showAddToPlaylistPanel = definePanel(AddToPlaylistPanelView);

const styles = StyleSheet.create({
    root: {
        flexGrow: 1,
        flexShrink: 1,
    },
    title: {
        paddingHorizontal: space.lg,
        paddingBottom: space.md,
    },
    platforms: {
        flexGrow: 0,
        marginBottom: space.xs,
    },
    body: {
        flexGrow: 1,
        flexShrink: 1,
    },
    loading: {
        justifyContent: 'center',
        paddingVertical: space.md,
    },
    more: {
        alignSelf: 'center',
        marginVertical: space.sm,
    },
    thumb: {
        width: layout.mediaThumbnail,
        height: layout.mediaThumbnail,
        borderRadius: radius.md,
    },
    thumbFallback: {
        alignItems: 'center',
        justifyContent: 'center',
    },
});
