import { useNavigation } from '@react-navigation/native';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import { ChipRow } from '@/components/ui/ChipRow';
import { IconButton, iconButtonEdgeInset } from '@/components/ui/IconButton';
import { Tabs } from '@/components/ui/Tabs';
import { Text } from '@/components/ui/Text';
import { layout, space } from '@/design';
import { useT } from '@/i18n';
import { LOCAL_MEDIA_PLATFORM } from '@/utils/media';
import { showActionSheetPanel } from '@/widgets/overlays/ActionSheetPanel';
import { promptImportMediaFromPlugins } from '@/widgets/overlays/importMedia';

import type { ActionSheetItem } from '@/widgets/overlays/ActionSheetPanel';

export type PlaylistTab = 'local' | 'starred';

/** 歌单区头：本地 / 收藏 Tab + 新建 + 导入菜单；Tab 受控，当前态由 home 页持有 */
export function PlaylistTabs({
    tab,
    onTab,
    onCreate,
    platform,
    platforms,
    onPlatform,
    canCreate,
    canManage,
    canRefresh,
    refreshing,
    onRefresh,
    availableTabs,
}: {
    tab: PlaylistTab;
    onTab: (tab: PlaylistTab) => void;
    onCreate: () => void;
    platform: string;
    platforms: readonly { key: string; label: string }[];
    onPlatform: (platform: string) => void;
    canCreate: boolean;
    canManage: boolean;
    canRefresh: boolean;
    refreshing: boolean;
    onRefresh: () => void;
    availableTabs: readonly PlaylistTab[];
}) {
    const t = useT();
    const navigation = useNavigation();
    // ⋮ 菜单：本地平台与支持删除的插件提供批量管理；导入入口始终可用
    const openOverflowMenu = useCallback(() => {
        const items: ActionSheetItem[] = [];
        if (canManage) {
            items.push({
                icon: 'list-checks' as const,
                label: t('home.playlists.batchManage'),
                onPress: () =>
                    navigation.navigate('PlaylistEditor', {
                        tab,
                        platform:
                            platform === LOCAL_MEDIA_PLATFORM
                                ? undefined
                                : platform,
                    }),
            });
        }
        items.push(
            {
                icon: 'import' as const,
                label: t('importMedia.music'),
                separatorBefore: canManage,
                onPress: () => promptImportMediaFromPlugins('music'),
            },
            {
                icon: 'import' as const,
                label: t('importMedia.playlist'),
                onPress: () => promptImportMediaFromPlugins('playlist'),
            },
        );
        showActionSheetPanel({
            items,
        });
    }, [canManage, navigation, platform, t, tab]);
    return (
        <View style={styles.container}>
            <View style={styles.platformRow}>
                <ChipRow
                    items={platforms}
                    activeKey={platform}
                    onSelect={onPlatform}
                />
            </View>
            <View style={styles.head}>
                {availableTabs.length > 1 ? (
                    <Tabs
                        align="start"
                        items={availableTabs.map(key => ({
                            key,
                            label: t(
                                key === 'local'
                                    ? 'home.playlists.local'
                                    : 'home.playlists.starred',
                            ),
                        }))}
                        value={tab}
                        onChange={onTab}
                    />
                ) : (
                    <Text size="md" weight="medium">
                        {t(
                            tab === 'local'
                                ? 'home.playlists.local'
                                : 'home.playlists.starred',
                        )}
                    </Text>
                )}
                <View style={styles.actions}>
                    {canCreate ? (
                        <IconButton
                            icon="plus"
                            accessibilityLabel={t('home.a11y.createPlaylist')}
                            onPress={onCreate}
                        />
                    ) : null}
                    <IconButton
                        icon="ellipsis-vertical"
                        accessibilityLabel={t('common.more')}
                        onPress={openOverflowMenu}
                    />
                    <IconButton
                        icon="refresh-cw"
                        accessibilityLabel={t('home.a11y.refreshPlaylists')}
                        disabled={!canRefresh}
                        busy={refreshing}
                        onPress={onRefresh}
                    />
                </View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        gap: space.sm,
    },
    platformRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
    },
    head: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingLeft: layout.screenGutter,
        paddingRight: iconButtonEdgeInset(layout.screenGutter),
    },
    actions: {
        flexDirection: 'row',
        alignItems: 'center',
    },
});
