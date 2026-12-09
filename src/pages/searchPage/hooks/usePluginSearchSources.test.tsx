import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

import { usePluginSearchSources } from './usePluginSearchSources';

import type { Plugin } from '@/core/plugin';

jest.mock('@/core/plugin', () => ({
    pluginQueryKey: (platform: string | undefined, ...parts: unknown[]) => [
        'plugin',
        platform,
        ...parts,
    ],
}));

let latest: ReturnType<typeof usePluginSearchSources> | undefined;

function Probe({ plugin }: { plugin: Plugin }) {
    latest = usePluginSearchSources(plugin);
    return null;
}

describe('usePluginSearchSources', () => {
    it('loads dynamic sources once per cache lifetime and refreshes on request', async () => {
        const getSearchSources = jest.fn(async () => [
            { id: 'one', name: 'One', supportedTypes: ['music'] },
        ]);
        const plugin = {
            platform: 'musicdou',
            hash: 'hash-1',
            supportedMethods: new Set(['search', 'getSearchSources']),
            methods: { getSearchSources },
        } as unknown as Plugin;
        const queryClient = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });
        let renderer: TestRenderer.ReactTestRenderer;
        await queryClient.fetchQuery({
            queryKey: ['plugin', 'musicdou', 'searchSources', 'hash-1'],
            queryFn: getSearchSources,
            staleTime: 5 * 60 * 1000,
        });

        await act(async () => {
            renderer = TestRenderer.create(
                <QueryClientProvider client={queryClient}>
                    <Probe plugin={plugin} />
                </QueryClientProvider>,
            );
        });
        expect(getSearchSources).toHaveBeenCalledTimes(1);
        expect(latest?.sources).toEqual([
            { id: 'one', name: 'One', supportedTypes: ['music'] },
        ]);

        await act(async () => {
            renderer!.update(
                <QueryClientProvider client={queryClient}>
                    <Probe plugin={plugin} />
                </QueryClientProvider>,
            );
        });
        expect(getSearchSources).toHaveBeenCalledTimes(1);

        await act(async () => {
            await latest?.refresh();
        });
        expect(getSearchSources).toHaveBeenCalledTimes(2);

        act(() => renderer!.unmount());
        queryClient.clear();
    });
});
