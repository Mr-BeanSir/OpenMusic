import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AppBar } from '@/components/layout/AppBar';
import { Screen } from '@/components/layout/Screen';
import { ListItem } from '@/components/ui/ListItem';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import { useConfig, config } from '@/core/config';
import { usePluginsWithCollectionCapabilities } from '@/core/plugin';
import { layout, space } from '@/design';
import { useBackAction } from '@/hooks/useBackAction';
import { useT } from '@/i18n';
import { LOCAL_MEDIA_PLATFORM } from '@/utils/media';

const EMPTY_HIDDEN_PLATFORMS: readonly string[] = [];

/** 管理首页歌单区的平台可见性 */
export default function VisibilitySettingsScreen() {
    const t = useT();
    const back = useBackAction();
    const plugins = usePluginsWithCollectionCapabilities();
    const hiddenPlatforms =
        useConfig('playlist.hiddenPlatforms') ?? EMPTY_HIDDEN_PLATFORMS;
    const hiddenSet = useMemo(
        () => new Set(hiddenPlatforms),
        [hiddenPlatforms],
    );
    const platforms = useMemo(
        () => [LOCAL_MEDIA_PLATFORM, ...plugins.map(plugin => plugin.platform)],
        [plugins],
    );

    const setVisible = (platform: string, visible: boolean) => {
        const next = new Set(hiddenPlatforms);
        if (visible) {
            next.delete(platform);
        } else {
            next.add(platform);
        }
        config.set('playlist.hiddenPlatforms', [...next]);
    };

    return (
        <Screen edges={['bottom']}>
            <AppBar title={t('visibilitySettings.title')} leading={back} />
            <ScrollView contentContainerStyle={styles.content}>
                <Text size="sm" color="textSecondary" style={styles.heading}>
                    {t('visibilitySettings.platforms')}
                </Text>
                <View style={styles.rows}>
                    {platforms.map(platform => {
                        const visible = !hiddenSet.has(platform);
                        const label = visible
                            ? t('visibilitySettings.hidePlatform', { platform })
                            : t('visibilitySettings.showPlatform', {
                                  platform,
                              });
                        return (
                            <ListItem
                                key={platform}
                                title={<Text size="md">{platform}</Text>}
                                trailing={
                                    <Switch
                                        dense
                                        checked={visible}
                                        onChange={value =>
                                            setVisible(platform, value)
                                        }
                                        accessibilityLabel={label}
                                    />
                                }
                            />
                        );
                    })}
                </View>
            </ScrollView>
        </Screen>
    );
}

const styles = StyleSheet.create({
    content: {
        paddingVertical: space.md,
    },
    heading: {
        paddingHorizontal: layout.screenGutter,
        paddingBottom: space.sm,
    },
    rows: {
        gap: space.xs,
    },
});
