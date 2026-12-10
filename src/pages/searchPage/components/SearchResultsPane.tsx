import { useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ContentUnavailable } from '@/components/ui/ContentUnavailable';
import { Icon } from '@/components/ui/Icon';
import { Loading } from '@/components/ui/Loading';
import { Tabs } from '@/components/ui/Tabs';
import { Text } from '@/components/ui/Text';
import { useSearchablePlugins } from '@/core/plugin';
import { layout, radius, space, useColors } from '@/design';
import { useT } from '@/i18n';
import { showActionSheetPanel } from '@/widgets/overlays/ActionSheetPanel';

import { usePluginSearchSources } from '../hooks/usePluginSearchSources';
import { openAfterKeyboardDismiss } from '../lib/openAfterKeyboardDismiss';
import { canSearchPlugin, getSearchTypes } from '../lib/searchSources';
import { SEARCH_TYPES } from '../lib/searchTypes';

import { SearchResults } from './SearchResults';

import type { SearchType } from '../lib/searchTypes';

/** 搜索结果范围：先选插件，再选插件内的搜索源和媒体类型 */
export function SearchResultsPane({
    query,
    showResults = true,
}: {
    query: string;
    showResults?: boolean;
}) {
    const t = useT();
    const navigation = useNavigation();
    const colors = useColors();
    const installedPlugins = useSearchablePlugins();
    const plugins = useMemo(
        () => installedPlugins.filter(canSearchPlugin),
        [installedPlugins],
    );
    const [activePluginPlatform, setActivePluginPlatform] = useState<string>();
    const [activeSourceId, setActiveSourceId] = useState<string>();
    const [type, setType] = useState<SearchType>('music');
    const plugin =
        plugins.find(item => item.platform === activePluginPlatform) ??
        plugins[0];
    const dynamicSources =
        plugin?.supportedMethods.has('getSearchSources') === true;
    const {
        sources: searchSources,
        isLoading: isLoadingSources,
        isError: isSourceError,
        refresh: refreshSources,
    } = usePluginSearchSources(plugin);
    const activeSource =
        searchSources.find(source => source.id === activeSourceId) ??
        searchSources[0];
    const awaitingDynamicSources =
        dynamicSources &&
        isLoadingSources &&
        searchSources.length === 0 &&
        (plugin?.searchSources?.length ?? 0) === 0;
    const types = useMemo(() => {
        if (!plugin) {
            return SEARCH_TYPES.slice();
        }
        return awaitingDynamicSources
            ? []
            : getSearchTypes(plugin, activeSource);
    }, [activeSource, awaitingDynamicSources, plugin]);
    const activeType = types.includes(type) ? type : types[0] ?? 'music';
    const sourceId = activeSource?.id;

    useEffect(() => {
        if (plugin && plugin.platform !== activePluginPlatform) {
            setActivePluginPlatform(plugin.platform);
        }
        if (!plugin && activePluginPlatform !== undefined) {
            setActivePluginPlatform(undefined);
        }
    }, [activePluginPlatform, plugin]);
    useEffect(() => {
        if (activeType !== type) {
            setType(activeType);
        }
    }, [activeType, type]);
    useEffect(() => {
        if (activeSource && activeSource.id !== activeSourceId) {
            setActiveSourceId(activeSource.id);
        }
        if (!activeSource && activeSourceId !== undefined) {
            setActiveSourceId(undefined);
        }
    }, [activeSource, activeSourceId]);

    const openPluginPicker = useCallback(() => {
        openAfterKeyboardDismiss(() => {
            showActionSheetPanel({
                items: plugins.map(item => ({
                    label: item.platform,
                    selected: item.platform === plugin?.platform,
                    onPress: () => {
                        setActivePluginPlatform(item.platform);
                        setActiveSourceId(undefined);
                    },
                })),
            });
        });
    }, [plugin?.platform, plugins]);
    const openSourcePicker = useCallback(() => {
        openAfterKeyboardDismiss(() => {
            showActionSheetPanel({
                items: searchSources.map(source => ({
                    label: source.name,
                    selected: source.id === activeSource?.id,
                    onPress: () => setActiveSourceId(source.id),
                })),
            });
        });
    }, [activeSource?.id, searchSources]);

    const noSource = (
        <ContentUnavailable
            icon="search"
            title={t('search.noSource')}
            description={t('search.noSourceHint')}
            action={{
                label: t('common.managePlugins'),
                onPress: () => navigation.navigate('PluginManager'),
            }}
            style={styles.fill}
        />
    );

    const selectors = plugin ? (
        <View style={styles.selectors}>
            <ScopeButton
                label={t('search.plugin')}
                value={plugin.platform}
                accessibilityLabel={t('search.a11y.selectPlugin')}
                backgroundColor={colors.surfaceVariant}
                onPress={openPluginPicker}
            />
            {searchSources.length > 1 ? (
                <ScopeButton
                    label={t('search.searchSource')}
                    value={activeSource?.name ?? ''}
                    accessibilityLabel={t('search.a11y.selectSearchSource')}
                    backgroundColor={colors.surfaceVariant}
                    onPress={openSourcePicker}
                />
            ) : null}
        </View>
    ) : null;

    if (!showResults) {
        return <View style={styles.selectorOnly}>{selectors}</View>;
    }
    if (awaitingDynamicSources) {
        return <Loading variant="fullscreen" />;
    }
    if (
        dynamicSources &&
        isSourceError &&
        searchSources.length === 0 &&
        (plugin?.searchSources?.length ?? 0) === 0
    ) {
        return (
            <ContentUnavailable
                icon="triangle-alert"
                title={t('feedback.loadFailed')}
                action={{
                    label: t('common.retry'),
                    onPress: () => {
                        refreshSources().catch(() => {});
                    },
                }}
                style={styles.fill}
            />
        );
    }
    if (!plugin || types.length === 0) {
        return noSource;
    }

    return (
        <View style={styles.fill}>
            {selectors}
            <Tabs
                items={types.map(key => ({
                    key,
                    label: t(`media.type.${key}`),
                }))}
                value={activeType}
                onChange={setType}
            />
            <SearchResults
                key={`${plugin.platform}:${
                    activeSource?.id ?? ''
                }:${activeType}`}
                source={plugin}
                sourceId={sourceId}
                type={activeType}
                query={query}
            />
        </View>
    );
}

function ScopeButton({
    label,
    value,
    accessibilityLabel,
    backgroundColor,
    onPress,
}: {
    label: string;
    value: string;
    accessibilityLabel: string;
    backgroundColor: string;
    onPress: () => void;
}) {
    const colors = useColors();
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${accessibilityLabel}: ${value}`}
            onPress={onPress}
            style={({ pressed }) => [
                styles.selector,
                { backgroundColor: pressed ? colors.ripple : backgroundColor },
            ]}
        >
            <Text size="xs" color="textSecondary" numberOfLines={1}>
                {label}
            </Text>
            <View style={styles.selectorValue}>
                <Text size="sm" weight="medium" numberOfLines={1}>
                    {value}
                </Text>
                <Icon name="chevron-down" size="xs" color="textSecondary" />
            </View>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    fill: { flex: 1 },
    selectorOnly: {
        flexGrow: 0,
    },
    selectors: {
        flexDirection: 'row',
        gap: space.sm,
        paddingHorizontal: layout.screenGutter,
        paddingVertical: space.sm,
    },
    selector: {
        flex: 1,
        minWidth: 0,
        gap: 2,
        paddingHorizontal: space.md,
        paddingVertical: space.sm,
        borderRadius: radius.md,
    },
    selectorValue: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: space.xs,
    },
});
