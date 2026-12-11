import mockReact, { type ComponentType } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { showAddToPlaylistPanel } from './AddToPlaylistPanel';

import type { LocalPlaylist } from '@/core/playlist';
import type { Plugin } from '@/core/plugin';
import type { MusicItem, PlaylistItemBase } from '@/types';

const mockPlaylist = {
    addMusicToLocalPlaylist: jest.fn(),
    createLocalPlaylist: jest.fn(),
    getPlaylistIdsContaining: jest.fn(),
};
const mockInvalidateQueries = jest.fn(async () => undefined);
const mockFetchNextPage = jest.fn(async () => undefined);
const mockRefetch = jest.fn(async () => undefined);
const mockShowToast = jest.fn();
const mockLocalPlaylists: LocalPlaylist[] = [
    {
        platform: '本地',
        id: 'local-1',
        kind: 'user',
        title: 'Local list',
        musicCount: 0,
        createdAt: 1,
        hasCustomArtwork: false,
    },
];
const mockPluginPlaylists: PlaylistItemBase[] = [
    { platform: 'musicdou', id: 'remote-1', title: 'Remote list' },
];
const mockPlugin = {
    platform: 'musicdou',
    hash: 'musicdou-hash',
    collectionCapabilities: { myPlaylists: true },
    supportedMethods: new Set([
        'getUserPlaylists',
        'addMusicToUserPlaylist',
        'createUserPlaylist',
    ]),
    methods: {
        addMusicToUserPlaylist: jest.fn(async () => undefined),
        createUserPlaylist: jest.fn(async () => null),
        getUserPlaylists: jest.fn(async () => ({
            isEnd: true,
            data: mockPluginPlaylists,
        })),
    },
} as unknown as Plugin;

jest.mock('@tanstack/react-query', () => ({
    useInfiniteQuery: (options: unknown) => {
        mockQueryOptions = options as Record<string, unknown>;
        return mockQuery;
    },
    useQueryClient: () => ({ invalidateQueries: mockInvalidateQueries }),
}));
let mockQueryOptions: Record<string, unknown> = {};
const mockQuery = {
    data: {
        pages: [{ isEnd: true, data: mockPluginPlaylists }],
        pageParams: [1],
    },
    isLoading: false,
    isError: false,
    isFetchingNextPage: false,
    hasNextPage: true,
    fetchNextPage: mockFetchNextPage,
    refetch: mockRefetch,
};
jest.mock('@/core/playlist', () => ({
    LOCAL_PLAYLIST_TITLE_MAX_LENGTH: 120,
    playlist: {
        addMusicToLocalPlaylist: (...args: unknown[]) =>
            mockPlaylist.addMusicToLocalPlaylist(...args),
        createLocalPlaylist: (...args: unknown[]) =>
            mockPlaylist.createLocalPlaylist(...args),
        getPlaylistIdsContaining: (...args: unknown[]) =>
            mockPlaylist.getPlaylistIdsContaining(...args),
    },
    useLocalPlaylists: () => mockLocalPlaylists,
}));
jest.mock('@/core/plugin', () => ({
    pluginQueryKey: (platform: string | undefined, ...parts: unknown[]) => [
        'plugin',
        platform,
        ...parts,
    ],
    usePluginsWithCollectionCapabilities: () => [mockPlugin],
}));
jest.mock('@/components/overlay', () => ({
    definePanel: (component: unknown) => component,
    showToast: (...args: unknown[]) => mockShowToast(...args),
}));
jest.mock('@/components/ui/Button', () => ({
    Button: (props: Record<string, unknown>) =>
        mockReact.createElement('Button', props),
}));
jest.mock('@/components/ui/ChipRow', () => ({
    ChipRow: (props: Record<string, unknown>) =>
        mockReact.createElement('ChipRow', props),
}));
jest.mock('@/components/ui/Icon', () => ({
    Icon: (props: Record<string, unknown>) =>
        mockReact.createElement('Icon', props),
}));
jest.mock('@/components/ui/ListItem', () => ({
    ListItem: (props: Record<string, unknown>) =>
        mockReact.createElement('ListItem', props),
}));
jest.mock('@/components/ui/Loading', () => ({
    Loading: (props: Record<string, unknown>) =>
        mockReact.createElement('Loading', props),
}));
jest.mock('@/components/ui/Text', () => ({
    Text: (props: Record<string, unknown>) =>
        mockReact.createElement('Text', props),
}));
jest.mock('@/design', () => ({
    layout: { mediaThumbnail: 48 },
    radius: { md: 8 },
    space: { lg: 16, md: 12, sm: 8, xs: 4 },
    useColors: () => ({ surfaceVariant: 'surfaceVariant' }),
}));
jest.mock('@/i18n', () => ({
    useT: () => (key: string, params?: Record<string, unknown>) =>
        `${key}${params ? JSON.stringify(params) : ''}`,
}));
jest.mock('@/utils/media', () => ({
    LOCAL_MEDIA_PLATFORM: '本地',
    isLocalPlatform: (platform: string) => platform === '本地',
    mediaKey: (item: { platform: string; id: string }) =>
        JSON.stringify([item.platform, item.id]),
}));
jest.mock('@/utils/text', () => ({
    clampToMaxLength: (value: string) => value,
}));
jest.mock('@/widgets/LocalPlaylistRow', () => ({
    LocalPlaylistRow: (props: Record<string, unknown>) =>
        mockReact.createElement('LocalPlaylistRow', props),
}));
jest.mock('@/widgets/MediaRow', () => ({
    MediaRow: (props: Record<string, unknown>) =>
        mockReact.createElement('MediaRow', props),
}));
jest.mock('@/widgets/overlays/TextPromptPanel', () => ({
    showTextPromptPanel: jest.fn(),
}));

const Panel = showAddToPlaylistPanel as unknown as ComponentType<{
    payload: { items: readonly MusicItem[]; markAdded?: boolean };
    close: () => void;
}>;

beforeEach(() => {
    jest.clearAllMocks();
    mockPlaylist.getPlaylistIdsContaining.mockResolvedValue(new Set());
    mockPlaylist.addMusicToLocalPlaylist.mockResolvedValue({
        added: 1,
        duplicates: 0,
        invalid: 0,
    });
    mockQueryOptions = {};
    mockQuery.data = {
        pages: [{ isEnd: true, data: mockPluginPlaylists }],
        pageParams: [1],
    };
});

function findByType(renderer: ReactTestRenderer, type: string, key: string) {
    return renderer.root.findAllByType(type as never).find(node => {
        const item = node.props.item as PlaylistItemBase | undefined;
        return String(
            node.props.accessibilityLabel ??
                node.props.children ??
                item?.title ??
                '',
        ).includes(key);
    });
}

it('选择插件歌单后调用插件加入、失效列表缓存并支持翻页', async () => {
    const item = {
        platform: 'musicdou',
        id: 'song-1',
        title: 'Song',
        artist: 'Artist',
        album: '',
        artwork: '',
        duration: 1,
    } as MusicItem;
    const close = jest.fn();
    let renderer!: ReactTestRenderer;
    await act(async () => {
        renderer = create(<Panel payload={{ items: [item] }} close={close} />);
    });
    const platforms = renderer.root.findByType('ChipRow' as never);
    await act(async () => platforms.props.onSelect('musicdou'));
    const remoteRow = findByType(renderer, 'MediaRow', 'Remote list')!;
    const queryFn = mockQueryOptions.queryFn as (input: {
        pageParam: number;
    }) => Promise<unknown>;
    await expect(queryFn({ pageParam: 2 })).resolves.toMatchObject({
        data: mockPluginPlaylists,
    });
    expect(mockPlugin.methods.getUserPlaylists).toHaveBeenCalledWith(2);
    await act(async () => remoteRow.props.onPress());

    expect(mockPlugin.methods.addMusicToUserPlaylist).toHaveBeenCalledWith(
        mockPluginPlaylists[0],
        [item],
    );
    expect(mockInvalidateQueries).toHaveBeenCalledWith({
        queryKey: [
            'plugin',
            'musicdou',
            'collectionPlaylists',
            'musicdou-hash',
            'local',
        ],
    });
    expect(close).toHaveBeenCalledTimes(1);

    const more = findByType(renderer, 'Button', 'common.more')!;
    await act(async () => more.props.onPress());
    expect(mockFetchNextPage).toHaveBeenCalledTimes(1);
    await act(async () => renderer.unmount());
});

it('保留本地歌单加入流程', async () => {
    const item = {
        platform: 'musicdou',
        id: 'song-1',
        title: 'Song',
        artist: 'Artist',
        album: '',
        artwork: '',
        duration: 1,
    } as MusicItem;
    const close = jest.fn();
    let renderer!: ReactTestRenderer;
    await act(async () => {
        renderer = create(<Panel payload={{ items: [item] }} close={close} />);
    });
    const localRow = renderer.root.findByType('LocalPlaylistRow' as never);
    await act(async () => localRow.props.onPress());

    expect(mockPlaylist.addMusicToLocalPlaylist).toHaveBeenCalledWith(
        'local-1',
        [item],
    );
    expect(close).toHaveBeenCalledTimes(1);
    await act(async () => renderer.unmount());
});
