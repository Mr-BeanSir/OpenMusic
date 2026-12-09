import { SEARCH_TYPES } from './searchTypes';

import type { SearchType } from './searchTypes';
import type { Plugin } from '@/core/plugin';
import type { PluginSearchSource } from '@/types';

function getSearchTypes(
    plugin: Plugin,
    source?: Pick<PluginSearchSource, 'supportedTypes'>,
): SearchType[] {
    return SEARCH_TYPES.filter(
        type =>
            (plugin.supportedSearchTypes === undefined ||
                plugin.supportedSearchTypes.includes(type)) &&
            (source === undefined || source.supportedTypes.includes(type)),
    );
}

function getSearchSources(
    plugin: Plugin,
    declaredSources: readonly PluginSearchSource[] = plugin.searchSources ?? [],
): readonly PluginSearchSource[] {
    return declaredSources.filter(
        source => getSearchTypes(plugin, source).length > 0,
    );
}

function canSearchPlugin(plugin: Plugin): boolean {
    if (plugin.supportedMethods.has('getSearchSources')) {
        return true;
    }
    return plugin.searchSources && plugin.searchSources.length > 0
        ? getSearchSources(plugin).length > 0
        : getSearchTypes(plugin).length > 0;
}

export { canSearchPlugin, getSearchSources, getSearchTypes };
