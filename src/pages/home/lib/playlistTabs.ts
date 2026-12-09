import type { Plugin } from '@/core/plugin';

type PlaylistTab = 'local' | 'starred';
type PlaylistCapabilities = Pick<
    Plugin,
    'collectionCapabilities' | 'supportedMethods'
>;

function getPluginPlaylistTabs(plugin?: PlaylistCapabilities): PlaylistTab[] {
    if (!plugin) return [];

    const tabs: PlaylistTab[] = [];
    if (
        (plugin.collectionCapabilities?.mine === true &&
            plugin.supportedMethods.has('getUserPlaylists')) ||
        (plugin.collectionCapabilities?.favoriteMusic === true &&
            plugin.supportedMethods.has('getFavoriteMusic'))
    ) {
        tabs.push('local');
    }
    if (
        plugin.collectionCapabilities?.favorites === true &&
        plugin.supportedMethods.has('getFavoritePlaylists')
    ) {
        tabs.push('starred');
    }
    return tabs;
}

export { getPluginPlaylistTabs };
