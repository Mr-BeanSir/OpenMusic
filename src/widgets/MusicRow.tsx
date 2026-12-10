import { StyleSheet, View } from 'react-native';

import { Box } from '@/components/ui/Box';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { ListItem } from '@/components/ui/ListItem';
import { MediaCover } from '@/components/ui/MediaCover';
import { Tag } from '@/components/ui/Tag';
import { Text } from '@/components/ui/Text';
import { useHasLocalFile } from '@/core/mediaMeta';
import { player, useIsCurrentMusic } from '@/core/player';
import { borderWidth, radius, space, useColors } from '@/design';
import { useT } from '@/i18n';
import { isLocalPlatform } from '@/utils/media';
import { firstNonBlank } from '@/utils/text';
import { formatDurationLabel } from '@/utils/time';

import type { MusicItem } from '@/types';

interface MusicRowProps {
    item: MusicItem;
    /** 点按行为；缺省播放该曲，搜索页注入 clickMusicInSearch 感知的处理器 */
    onPress?: (item: MusicItem) => void;
    /** 尾部「更多」处理器；提供则渲染 ellipsis-vertical，由调用方打开条目级 ActionSheet */
    onMore?: (item: MusicItem) => void;
    /** 搜索结果等已提供来源选择器的列表可隐藏行内平台标签 */
    showPlatformTag?: boolean;
    /** 搜索结果无封面时不占用占位图槽，其余歌曲列表固定展示槽位 */
    showArtworkPlaceholder?: boolean;
}

/**
 * player-aware 的单曲行：封面、标题、时长与歌曲信息共用一套布局
 */
export function MusicRow({
    item,
    onPress,
    onMore,
    showPlatformTag = true,
    showArtworkPlaceholder = true,
}: MusicRowProps) {
    const t = useT();
    const colors = useColors();
    const isCurrent = useIsCurrentMusic(item);
    /**
     * 「已下载」标志：**非本地来源** + 设备上有文件
     *
     * 判据是条目级而非页面级——本地音乐里扫描来的歌无须标注（它们本来就是设备上的文件），
     * 而下载来的歌身份是插件，这个标志说的正是「它已经落到本机了」，在哪一页都成立
     *
     * 只表达「有 / 无」两态：排队中、下载中这些中间态转瞬即逝，扫读列表时并不关心
     *
     * 依据是播放锚点而非下载记录，故与面板里的 `isDownloaded`（记录为 done）不是同一回事：
     * 插件来源的文件若被手动拷进扫描目录并扫到，同样算「已在本机」
     */
    const hasLocalFile = useHasLocalFile({
        platform: item.platform,
        id: item.id,
    });
    const showDownloadedMark = !isLocalPlatform(item.platform) && hasLocalFile;

    // 插件 DTO 不可信：展示字段非字符串 / 全空白一律当缺失，避免整列表崩溃
    const title = firstNonBlank(item.title) ?? t('media.unknownTitle');
    // 副标题「歌手 - 专辑」；歌手缺失回退未知歌手（副标题恒有一行），专辑缺失不留多余连接符
    const artist = firstNonBlank(item.artist) ?? t('media.unknownArtist');
    const album = firstNonBlank(item.album);
    const artwork = firstNonBlank(item.artwork);
    const subtitle = [artist, album].filter(Boolean).join(' - ');
    const durationLabel = formatDurationLabel(
        Number.isFinite(item.duration) ? item.duration : 0,
    );
    // 行读屏名含未截断的平台（Tag 自身 a11y 隐藏）；分隔符对齐设计走查稿
    // 已下载标志是纯图标，其含义必须进读屏名，否则这条信息对读屏用户不存在
    const a11yLabel = [
        title,
        durationLabel,
        subtitle,
        item.platform,
        showDownloadedMark ? t('musicRow.a11y.downloaded') : '',
    ]
        .filter(Boolean)
        .join('，');

    return (
        <ListItem
            selected={isCurrent}
            leading={
                artwork || showArtworkPlaceholder ? (
                    <MediaCover
                        source={artwork}
                        fallbackIcon="list-music"
                        size={48}
                        radius={radius.sm}
                    />
                ) : undefined
            }
            title={
                <Box row align="center" gap="xs">
                    <Text
                        size="md"
                        color={isCurrent ? 'onPrimarySoft' : 'text'}
                        numberOfLines={1}
                        style={styles.title}
                    >
                        {title}
                    </Text>
                    {showPlatformTag ? (
                        <View style={styles.tagSlot}>
                            <Tag label={item.platform} />
                        </View>
                    ) : null}
                </Box>
            }
            subtitle={
                <Box row align="center" gap="xs">
                    <View
                        style={[
                            styles.durationTag,
                            { borderColor: colors.warning },
                        ]}
                    >
                        <Text size="xs" color="warning" numberOfLines={1}>
                            {durationLabel}
                        </Text>
                    </View>
                    <Text
                        size="xs"
                        color="textSecondary"
                        numberOfLines={1}
                        style={styles.subtitleText}
                    >
                        {subtitle || artist}
                    </Text>
                    {showDownloadedMark ? (
                        <Icon name="circle-check" size="xs" color="success" />
                    ) : null}
                </Box>
            }
            trailing={
                onMore != null ? (
                    <IconButton
                        icon="ellipsis-vertical"
                        edgeAlign="end"
                        accessibilityLabel={t('musicRow.a11y.more', {
                            title,
                        })}
                        onPress={() => onMore(item)}
                    />
                ) : undefined
            }
            accessibilityLabel={a11yLabel}
            onPress={() => {
                if (onPress) {
                    onPress(item);
                } else {
                    // 播放失败由 player 的 onError 通道统一处理（按 autoStopWhenError 停 / 跳），行层 fire-and-forget
                    player.play(item).catch(() => {});
                }
            }}
        />
    );
}

const styles = StyleSheet.create({
    durationTag: {
        flexShrink: 0,
        borderWidth: borderWidth.hairline,
        borderRadius: radius.sm,
        paddingHorizontal: space.xs,
    },
    // 副标题让位给尾部的已下载标志：文字可压缩，图标不被挤出行外
    subtitleText: {
        flexShrink: 1,
    },
    title: {
        flex: 1,
        minWidth: 0,
    },
    tagSlot: {
        maxWidth: '33%',
        flexShrink: 1,
    },
});
