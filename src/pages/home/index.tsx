import { DrawerActions, useNavigation } from '@react-navigation/native';
import { FlashList } from '@shopify/flash-list';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppBar } from '@/components/layout/AppBar';
import { Screen } from '@/components/layout/Screen';
import { showToast } from '@/components/overlay';
import { Button } from '@/components/ui/Button';
import { ContentUnavailable } from '@/components/ui/ContentUnavailable';
import { Loading } from '@/components/ui/Loading';
import { useConfig } from '@/core/config';
import {
    LOCAL_PLAYLIST_TITLE_MAX_LENGTH,
    playlist,
    useLocalPlaylists,
    useStarredPlaylists,
} from '@/core/playlist';
import { usePluginsWithCollectionCapabilities } from '@/core/plugin';
import { layout, space } from '@/design';
import { isCompactHeight } from '@/hooks/useCompactHeight';
import { useT } from '@/i18n';
import { stash } from '@/infra/stash';
import { mediaKey, isLocalPlatform, LOCAL_MEDIA_PLATFORM } from '@/utils/media';
import { visiblePlatforms } from '@/utils/visiblePlatforms';
import { LocalPlaylistRow } from '@/widgets/LocalPlaylistRow';
import { MediaRow } from '@/widgets/MediaRow';
import { MusicBar } from '@/widgets/MusicBar';
import { showTextPromptPanel } from '@/widgets/overlays/TextPromptPanel';

import { HomeBottomInset } from './components/HomeBottomInset';
import { HomeEntries } from './components/HomeEntries';
import { PlaylistTabs, type PlaylistTab } from './components/PlaylistTabs';
import { SearchEntry } from './components/SearchEntry';
import { usePluginPlaylists } from './hooks/usePluginPlaylists';
import { getPluginPlaylistTabs } from './lib/playlistTabs';

import type { LocalPlaylist } from '@/core/playlist';
import type { PlaylistItemBase } from '@/types';

type PlaylistRowItem =
    | {
          kind: 'local';
          key: string;
          item: LocalPlaylist;
          onPress: () => void;
      }
    | {
          kind: 'remote';
          key: string;
          item: PlaylistItemBase;
          onPress: () => void;
      };

const EMPTY_HIDDEN_PLATFORMS: readonly string[] = [];

/** 首页资料库：平台与内容两级歌单标签、入口卡片和本地音乐播放栏 */
export default function HomeScreen() {
    const t = useT();
    const navigation = useNavigation();
    const queryClient = useQueryClient();
    const [tab, setTab] = useState<PlaylistTab>('local');
    const [activePlatform, setActivePlatform] = useState(LOCAL_MEDIA_PLATFORM);
    const local = useLocalPlaylists();
    const starred = useStarredPlaylists();
    const plugins = usePluginsWithCollectionCapabilities();
    const hiddenPlatforms =
        useConfig('playlist.hiddenPlatforms') ?? EMPTY_HIDDEN_PLATFORMS;
    const { width, height } = useWindowDimensions();
    const constrain =
        width > layout.listContentMaxWidth && !isCompactHeight(height);

    const platforms = useMemo(
        () =>
            visiblePlatforms(
                [
                    { platform: LOCAL_MEDIA_PLATFORM },
                    ...plugins.map(plugin => ({ platform: plugin.platform })),
                ],
                hiddenPlatforms,
            ).map(({ platform }) => ({
                key: platform,
                label: isLocalPlatform(platform)
                    ? t('home.playlists.localPlatform')
                    : platform,
            })),
        [hiddenPlatforms, plugins, t],
    );
    const selectedPlatform = platforms.some(item => item.key === activePlatform)
        ? activePlatform
        : platforms[0]?.key ?? '';
    useEffect(() => {
        if (activePlatform !== selectedPlatform) {
            setActivePlatform(selectedPlatform);
        }
    }, [activePlatform, selectedPlatform]);

    const selectedPlugin = plugins.find(
        plugin => plugin.platform === selectedPlatform,
    );
    const availableTabs: PlaylistTab[] = isLocalPlatform(selectedPlatform)
        ? ['local', 'starred']
        : getPluginPlaylistTabs(selectedPlugin);
    const selectedTab = availableTabs.includes(tab)
        ? tab
        : availableTabs[0] ?? 'local';
    useEffect(() => {
        if (tab !== selectedTab) {
            setTab(selectedTab);
        }
    }, [selectedTab, tab]);

    const pluginPlaylists = usePluginPlaylists(
        selectedPlugin,
        selectedTab,
        selectedPlatform !== '' && selectedPlugin !== undefined,
    );
    const {
        queryKey: pluginPlaylistsQueryKey,
        refresh: refreshPluginPlaylists,
        loadMore: loadMorePluginPlaylists,
    } = pluginPlaylists;
    const remote = selectedPlugin !== undefined;
    const canCreate = isLocalPlatform(selectedPlatform)
        ? selectedTab === 'local'
        : selectedTab === 'local' &&
          selectedPlugin?.supportedMethods.has('createUserPlaylist') === true;
    const canManage = isLocalPlatform(selectedPlatform)
        ? true
        : selectedTab === 'local' &&
          selectedPlugin?.supportedMethods.has('deleteUserPlaylist') === true;

    const rows: PlaylistRowItem[] = [];
    if (isLocalPlatform(selectedPlatform)) {
        if (selectedTab === 'local') {
            rows.push(
                ...local.map(item => ({
                    kind: 'local' as const,
                    key: item.id,
                    item,
                    onPress: () =>
                        navigation.navigate('PlaylistDetail', { id: item.id }),
                })),
            );
        } else {
            rows.push(
                ...starred.map(item => ({
                    kind: 'remote' as const,
                    key: mediaKey(item),
                    item,
                    onPress: () => {
                        const ticket = stash(item);
                        navigation.navigate('PluginPlaylistDetail', { ticket });
                    },
                })),
            );
        }
    } else {
        if (
            selectedTab === 'local' &&
            selectedPlugin?.collectionCapabilities?.favoriteMusic &&
            selectedPlugin.supportedMethods.has('getFavoriteMusic')
        ) {
            const favoriteSongsPlaylist: PlaylistItemBase = {
                platform: selectedPlugin.platform,
                id: 'favorite-music',
                title: t('media.favoritePlaylist'),
            };
            rows.push({
                kind: 'remote',
                key: mediaKey(favoriteSongsPlaylist),
                item: favoriteSongsPlaylist,
                onPress: () =>
                    navigation.navigate('PluginFavoriteMusic', {
                        platform: selectedPlugin.platform,
                    }),
            });
        }
        rows.push(
            ...pluginPlaylists.items.map(item => ({
                kind: 'remote' as const,
                key: mediaKey(item),
                item,
                onPress: () => {
                    const ticket = stash(item);
                    navigation.navigate('PluginPlaylistDetail', { ticket });
                },
            })),
        );
    }

    const renderItem = useCallback(
        ({ item }: { item: PlaylistRowItem }) => {
            const row =
                item.kind === 'local' ? (
                    <LocalPlaylistRow item={item.item} onPress={item.onPress} />
                ) : (
                    <MediaRow
                        type="playlist"
                        item={item.item}
                        onPress={item.onPress}
                        showPlatformTag={false}
                    />
                );
            return constrain ? (
                <View style={styles.constrained}>{row}</View>
            ) : (
                row
            );
        },
        [constrain],
    );

    const createPlaylist = useCallback(() => {
        showTextPromptPanel<string>({
            title: t('home.playlists.createPlaylist'),
            placeholder: t('home.playlists.playlistName'),
            maxLength: LOCAL_PLAYLIST_TITLE_MAX_LENGTH,
            onSubmit: async rawName => {
                const name = rawName.trim();
                if (!name) {
                    return { ok: false };
                }
                try {
                    if (isLocalPlatform(selectedPlatform)) {
                        const id = await playlist.createLocalPlaylist({
                            title: name,
                        });
                        setTab('local');
                        return { ok: true, result: id };
                    }
                    if (!selectedPlugin) {
                        return { ok: false };
                    }
                    const created =
                        await selectedPlugin.methods.createUserPlaylist({
                            title: name,
                        });
                    if (!created) {
                        throw new Error('插件未创建歌单');
                    }
                    await queryClient.invalidateQueries({
                        queryKey: pluginPlaylistsQueryKey,
                    });
                    return { ok: true, result: created.id };
                } catch {
                    showToast(t('feedback.operationFailed'), { type: 'error' });
                    return { ok: false };
                }
            },
        });
    }, [
        pluginPlaylistsQueryKey,
        queryClient,
        selectedPlatform,
        selectedPlugin,
        t,
    ]);

    const refreshPlaylists = useCallback(() => {
        refreshPluginPlaylists().catch(() => {});
    }, [refreshPluginPlaylists]);
    const loadMorePlaylists = useCallback(() => {
        loadMorePluginPlaylists();
    }, [loadMorePluginPlaylists]);

    const tabs = (
        <PlaylistTabs
            tab={selectedTab}
            onTab={setTab}
            onCreate={createPlaylist}
            platform={selectedPlatform}
            platforms={platforms}
            onPlatform={setActivePlatform}
            canCreate={canCreate}
            canManage={canManage}
            canRefresh={pluginPlaylists.canLoad}
            refreshing={pluginPlaylists.isRefetching}
            onRefresh={refreshPlaylists}
            availableTabs={availableTabs}
        />
    );

    const empty =
        platforms.length === 0 ? (
            <ContentUnavailable
                icon="list-music"
                title={t('home.playlists.noPlatforms')}
                action={{
                    label: t('home.playlists.manageVisibility'),
                    onPress: () => navigation.navigate('VisibilitySettings'),
                }}
                style={styles.empty}
            />
        ) : remote && pluginPlaylists.isLoading ? (
            <Loading variant="fullscreen" />
        ) : remote && pluginPlaylists.isError ? (
            <ContentUnavailable
                icon="triangle-alert"
                title={t('feedback.loadFailed')}
                action={{
                    label: t('common.retry'),
                    onPress: refreshPlaylists,
                }}
                style={styles.empty}
            />
        ) : (
            <ContentUnavailable
                icon="list-music"
                title={t('home.playlists.empty')}
                style={styles.empty}
            />
        );

    return (
        <Screen edges={[]}>
            <AppBar
                leading={{
                    icon: 'menu',
                    label: t('home.a11y.openDrawer'),
                    onPress: () =>
                        navigation.dispatch(DrawerActions.openDrawer()),
                }}
                center={
                    <SearchEntry
                        onPress={() => navigation.navigate('SearchPage')}
                    />
                }
            />
            <View style={styles.list}>
                <FlashList
                    data={rows}
                    keyExtractor={row => row.key}
                    getItemType={row => row.kind}
                    renderItem={renderItem}
                    onEndReached={
                        remote &&
                        pluginPlaylists.hasNextPage &&
                        !pluginPlaylists.isFetchNextPageError
                            ? loadMorePlaylists
                            : undefined
                    }
                    onEndReachedThreshold={0.5}
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.content}
                    ListHeaderComponent={
                        <View style={styles.header}>
                            <HomeEntries />
                            {platforms.length > 0 ? (
                                constrain ? (
                                    <View style={styles.constrained}>
                                        {tabs}
                                    </View>
                                ) : (
                                    tabs
                                )
                            ) : null}
                        </View>
                    }
                    ListEmptyComponent={empty}
                    ListFooterComponent={
                        <View>
                            {remote && pluginPlaylists.isFetchingNextPage ? (
                                <Loading style={styles.pageLoading} />
                            ) : remote &&
                              pluginPlaylists.isFetchNextPageError ? (
                                <Button
                                    variant="ghost"
                                    tone="neutral"
                                    size="sm"
                                    onPress={loadMorePlaylists}
                                    style={styles.retryPage}
                                >
                                    {t('common.retry')}
                                </Button>
                            ) : null}
                            <HomeBottomInset />
                        </View>
                    }
                />
            </View>
            <MusicBar />
        </Screen>
    );
}

const styles = StyleSheet.create({
    list: { flex: 1 },
    content: {
        paddingTop: space.md,
        paddingBottom: space.xl,
    },
    header: {
        gap: space.xl,
        paddingBottom: space.sm,
    },
    constrained: {
        width: '100%',
        maxWidth: layout.listContentMaxWidth,
        alignSelf: 'center',
    },
    empty: {
        paddingVertical: space['3xl'],
    },
    pageLoading: {
        justifyContent: 'center',
        paddingVertical: space.md,
    },
    retryPage: {
        alignSelf: 'center',
        marginVertical: space.sm,
    },
});
