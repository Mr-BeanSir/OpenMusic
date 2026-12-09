import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { pluginQueryKey, type Plugin } from '@/core/plugin';

import { getSearchSources } from '../lib/searchSources';

const SEARCH_SOURCES_STALE_TIME = 5 * 60 * 1000;

function usePluginSearchSources(plugin: Plugin | undefined) {
    const isDynamic = plugin?.supportedMethods.has('getSearchSources') === true;
    const query = useQuery({
        queryKey: pluginQueryKey(
            plugin?.platform,
            'searchSources',
            plugin?.hash,
        ),
        queryFn: () =>
            plugin ? plugin.methods.getSearchSources() : Promise.resolve([]),
        enabled: isDynamic,
        staleTime: SEARCH_SOURCES_STALE_TIME,
    });
    const sources = useMemo(
        () =>
            plugin
                ? getSearchSources(
                      plugin,
                      query.data ?? plugin.searchSources ?? [],
                  )
                : [],
        [plugin, query.data],
    );
    const hasStaticFallback = (plugin?.searchSources?.length ?? 0) > 0;

    return {
        sources,
        isLoading: isDynamic && query.isPending && !hasStaticFallback,
        isError: isDynamic && query.isError && !hasStaticFallback,
        refresh: query.refetch,
    };
}

export { usePluginSearchSources };
