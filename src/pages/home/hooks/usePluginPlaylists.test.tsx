import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

import { usePluginPlaylists } from './usePluginPlaylists';

import type { Plugin } from '@/core/plugin';
import type { PaginationResponse, PlaylistItemBase } from '@/types';

jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (effect: () => void | (() => void)) =>
        jest
            .requireActual<typeof import('react')>('react')
            .useEffect(effect, [effect]),
}));
jest.mock('@/core/plugin', () => ({
    pluginQueryKey: (platform: string | undefined, ...rest: unknown[]) => [
        'plugin',
        platform,
        ...rest,
    ],
}));

let latest: ReturnType<typeof usePluginPlaylists> | undefined;

function Probe({ plugin, tab }: { plugin: Plugin; tab: 'local' | 'starred' }) {
    latest = usePluginPlaylists(plugin, tab, true);
    return null;
}

describe('usePluginPlaylists', () => {
    it('switching back to a fresh tab uses its cache, while refresh forces a request', async () => {
        const getUserPlaylists = jest.fn(
            async (
                page: number,
            ): Promise<PaginationResponse<PlaylistItemBase>> => ({
                data: page === 1 ? [{ platform: 'musicdou', id: 'a' }] : [],
                isEnd: page !== 1,
            }),
        );
        const getFavoritePlaylists = jest.fn(
            async (): Promise<PaginationResponse<PlaylistItemBase>> => ({
                data: [],
                isEnd: true,
            }),
        );
        const plugin = {
            platform: 'musicdou',
            hash: 'hash-1',
            supportedMethods: new Set([
                'getUserPlaylists',
                'getFavoritePlaylists',
            ]),
            methods: { getUserPlaylists, getFavoritePlaylists },
        } as unknown as Plugin;
        const queryClient = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });
        let renderer: TestRenderer.ReactTestRenderer;
        await act(async () => {
            renderer = TestRenderer.create(
                <QueryClientProvider client={queryClient}>
                    <Probe plugin={plugin} tab="local" />
                </QueryClientProvider>,
            );
        });
        await act(async () => {
            await Promise.resolve();
        });
        expect(getUserPlaylists).toHaveBeenCalledTimes(1);
        expect(getUserPlaylists.mock.calls[0]?.[0]).toBe(1);

        await act(async () => {
            renderer!.update(
                <QueryClientProvider client={queryClient}>
                    <Probe plugin={plugin} tab="starred" />
                </QueryClientProvider>,
            );
            await Promise.resolve();
        });
        expect(getFavoritePlaylists).toHaveBeenCalledTimes(1);

        await act(async () => {
            renderer!.update(
                <QueryClientProvider client={queryClient}>
                    <Probe plugin={plugin} tab="local" />
                </QueryClientProvider>,
            );
            await Promise.resolve();
        });
        expect(getUserPlaylists).toHaveBeenCalledTimes(1);

        await act(async () => {
            latest?.loadMore();
            await Promise.resolve();
        });
        expect(getUserPlaylists).toHaveBeenCalledTimes(2);
        expect(getUserPlaylists.mock.calls[1]?.[0]).toBe(2);

        await act(async () => {
            await latest?.refresh();
        });
        expect(getUserPlaylists).toHaveBeenCalledTimes(3);
        expect(getUserPlaylists.mock.calls[2]?.[0]).toBe(1);

        act(() => renderer!.unmount());
        queryClient.clear();
    });
});
