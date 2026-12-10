import { useNavigation } from '@react-navigation/native';
import { Platform } from 'react-native';

import { useHistory } from '@/core/history';
import { useT } from '@/i18n';
import { firstNonBlank } from '@/utils/text';

import { EntryCards } from './EntryCards';

import type { EntryCardItem } from './EntryCards';

/**
 * 首页入口：本地音乐、最近播放、榜单与推荐歌单按使用频率排列。
 * 下载管理在侧边栏；最近播放占据它原来的网格位置，并显示最近曲目。
 * 本地音乐仅 Android 可用，不可用时不占位。
 */
export function HomeEntries() {
    const t = useT();
    const navigation = useNavigation();
    const history = useHistory();
    const items: EntryCardItem[] = [];
    if (Platform.OS === 'android') {
        items.push({
            key: 'localMusic',
            label: t('localMusic.title'),
            icon: 'folder-open',
            a11yLabel: t('home.a11y.openLocalMusic'),
            onPress: () => navigation.navigate('LocalMusic'),
        });
    }
    const recent = history
        .slice(0, 3)
        .map(item => firstNonBlank(item.title) ?? t('media.unknownTitle'))
        .join(' · ');
    items.push({
        key: 'history',
        label: t('history.title'),
        subtitle: recent || t('history.empty'),
        icon: 'history',
        a11yLabel: t('home.a11y.openHistory'),
        onPress: () => navigation.navigate('History'),
    });
    items.push(
        {
            key: 'topList',
            label: t('topList.title'),
            icon: 'trophy',
            a11yLabel: t('home.a11y.openTopList'),
            onPress: () => navigation.navigate('TopList'),
        },
        {
            key: 'recommend',
            label: t('recommendPlaylists.title'),
            icon: 'flame',
            a11yLabel: t('home.a11y.openRecommendPlaylists'),
            onPress: () => navigation.navigate('RecommendPlaylists'),
        },
    );
    return <EntryCards items={items} />;
}
