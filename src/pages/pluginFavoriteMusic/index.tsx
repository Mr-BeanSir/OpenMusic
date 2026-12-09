import { useRoute, type RouteProp } from '@react-navigation/native';

import { Screen } from '@/components/layout/Screen';
import { MusicBar } from '@/widgets/MusicBar';
import { MusicCollectionDetail } from '@/widgets/musicCollectionDetail/MusicCollectionDetail';

import { usePluginFavoriteMusicSource } from './hooks/usePluginFavoriteMusicSource';

/** 插件收藏单曲路由参数 */
export interface PluginFavoriteMusicParams {
    platform: string;
}

export default function PluginFavoriteMusicScreen() {
    const route =
        useRoute<
            RouteProp<
                { PluginFavoriteMusic: PluginFavoriteMusicParams },
                'PluginFavoriteMusic'
            >
        >();
    const source = usePluginFavoriteMusicSource(route.params.platform);

    return (
        <Screen edges={[]} statusBar={false}>
            <MusicCollectionDetail source={source} />
            <MusicBar />
        </Screen>
    );
}
