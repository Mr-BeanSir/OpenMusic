import type { Plugin } from '@/core/plugin';

type PlaylistTab = 'local' | 'starred';
type PlaylistCapabilities = Pick<Plugin, 'collectionCapabilities'>;

function getPluginPlaylistTabs(plugin?: PlaylistCapabilities): PlaylistTab[] {
    if (!plugin) return [];

    const tabs: PlaylistTab[] = [];
    if (plugin.collectionCapabilities?.myPlaylists === true) {
        tabs.push('local');
    }
    if (plugin.collectionCapabilities?.favoritePlaylists === true) {
        tabs.push('starred');
    }
    return tabs;
}

export { getPluginPlaylistTabs };
