import { useCallback } from 'react';

import { showToast } from '@/components/overlay';
import { LabeledIconButton } from '@/components/ui/LabeledIconButton';
import { playlist, useIsFavorite } from '@/core/playlist';
import { usePlugin } from '@/core/plugin';
import { useT } from '@/i18n';
import { usePluginMusicFavorite } from '@/widgets/hooks/usePluginMusicFavorite';

import type { MusicItem } from '@/types';

/** 按歌曲 platform 选择本地或插件收藏，更多菜单与播放页共用 */
export function MusicFavoriteAction({ item }: { item: MusicItem }) {
    const t = useT();
    const plugin = usePlugin(item.platform);
    const localFavorite = useIsFavorite(item);
    const remoteFavorite = usePluginMusicFavorite(item);
    const setRemoteFavorite = remoteFavorite.setFavorite;
    const useRemote =
        plugin?.collectionCapabilities?.favoriteMusic === true &&
        plugin.supportedMethods.has('isMusicFavorite') &&
        plugin.supportedMethods.has('setMusicFavorite');
    const isFavorited = useRemote ? remoteFavorite.isFavorite : localFavorite;
    const toggle = useCallback(() => {
        const operation = useRemote
            ? setRemoteFavorite(!isFavorited)
            : playlist.toggleFavorite(item);
        operation.catch(() =>
            showToast(t('feedback.operationFailed'), { type: 'error' }),
        );
    }, [isFavorited, item, setRemoteFavorite, t, useRemote]);

    return (
        <LabeledIconButton
            icon={isFavorited ? 'heart-filled' : 'heart'}
            tone={isFavorited ? 'primary' : 'text'}
            labelTone="text"
            label={
                isFavorited
                    ? t('musicItemOptionsPanel.actions.favorited')
                    : t('musicItemOptionsPanel.actions.favorite')
            }
            accessibilityLabel={
                isFavorited
                    ? t('musicItemOptionsPanel.a11y.unfavorite')
                    : t('musicItemOptionsPanel.actions.favorite')
            }
            selected={isFavorited}
            onPress={toggle}
        />
    );
}
