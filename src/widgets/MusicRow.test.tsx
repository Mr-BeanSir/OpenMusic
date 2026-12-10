/**
 * 插件返回的歌曲字段不可信：非字符串 / 全空白不得让行崩溃，一律回落到缺省文案
 * 组件替换成字符串宿主，只核传给它们的 props
 */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { MusicRow } from './MusicRow';

import type { MusicItem } from '@/types';

jest.mock('@/components/ui/Box', () => ({ Box: 'Box' }));
jest.mock('@/components/ui/Icon', () => ({ Icon: 'Icon' }));
jest.mock('@/components/ui/IconButton', () => ({ IconButton: 'IconButton' }));
jest.mock('@/components/ui/MediaCover', () => ({ MediaCover: 'MediaCover' }));
// 行容器把各槽位原样渲染出来，才能核到槽位里的宿主
jest.mock('@/components/ui/ListItem', () => {
    const { createElement } = jest.requireActual('react');
    return {
        ListItem: (props: Record<string, unknown>) =>
            createElement(
                'ListItem',
                { accessibilityLabel: props.accessibilityLabel },
                props.leading,
                props.title,
                props.subtitle,
                props.trailing,
            ),
    };
});
jest.mock('@/components/ui/Tag', () => ({ Tag: 'Tag' }));
jest.mock('@/components/ui/Text', () => ({ Text: 'Text' }));
jest.mock('@/core/mediaMeta', () => ({ useHasLocalFile: () => false }));
jest.mock('@/core/player', () => ({
    player: { play: jest.fn(() => Promise.resolve()) },
    useIsCurrentMusic: () => false,
}));
jest.mock('@/design', () => ({
    borderWidth: { hairline: 1 },
    radius: { sm: 4 },
    space: { xs: 4 },
    useColors: () => ({ warning: '#d80' }),
}));
jest.mock('@/utils/time', () => ({
    formatDurationLabel: (seconds: number) => `duration:${seconds}`,
}));
jest.mock('@/i18n', () => ({
    useT: () => (key: string, params?: Record<string, unknown>) =>
        `${key}${params ? JSON.stringify(params) : ''}`,
}));

function render(
    item: MusicItem,
    showPlatformTag?: boolean,
    showArtworkPlaceholder?: boolean,
): ReactTestRenderer {
    let renderer!: ReactTestRenderer;
    act(() => {
        renderer = create(
            <MusicRow
                item={item}
                onMore={() => {}}
                showPlatformTag={showPlatformTag}
                showArtworkPlaceholder={showArtworkPlaceholder}
            />,
        );
    });
    return renderer;
}

it('标题 / 歌手 / 专辑为非字符串时不崩溃并回落', () => {
    const item = {
        platform: 'p',
        id: '1',
        title: { text: 'x' },
        artist: 0,
        album: ['a'],
    } as unknown as MusicItem;
    const renderer = render(item);
    const texts = renderer.root
        .findAllByType('Text' as never)
        .map(node => node.props.children);
    expect(texts).toEqual([
        'media.unknownTitle',
        'duration:0',
        'media.unknownArtist',
    ]);
    expect(
        renderer.root.findByType('IconButton' as never).props
            .accessibilityLabel,
    ).toBe('musicRow.a11y.more{"title":"media.unknownTitle"}');
});

it('有效字段去空白后展示，副标题按「歌手 - 专辑」拼', () => {
    const item = {
        platform: 'p',
        id: '1',
        title: ' 歌 ',
        artist: ' 手 ',
        album: ' 专 ',
    } as unknown as MusicItem;
    const renderer = render(item);
    const texts = renderer.root
        .findAllByType('Text' as never)
        .map(node => node.props.children);
    expect(texts).toEqual(['歌', 'duration:0', '手 - 专']);
});

it('搜索结果行可隐藏平台标签，歌手后仍显示时长', () => {
    const item = {
        platform: 'musicdou',
        id: '1',
        title: '歌',
        artist: '歌手',
        album: '',
        duration: 182,
        artwork: '',
    };
    const renderer = render(item as MusicItem, false);

    expect(renderer.root.findAllByType('Tag' as never)).toHaveLength(0);
    expect(
        renderer.root
            .findAllByType('Text' as never)
            .map(node => node.props.children),
    ).toEqual(['歌', 'duration:182', '歌手']);
});

it('搜索结果无封面时不展示封面占位，其他歌曲行固定展示占位封面槽', () => {
    const item = {
        platform: 'musicdou',
        id: '1',
        title: '歌',
        artist: '歌手',
        album: '',
        duration: 182,
        artwork: '',
    } as MusicItem;

    const searchRenderer = render(item, false, false);
    expect(
        searchRenderer.root.findAllByType('MediaCover' as never),
    ).toHaveLength(0);

    const playlistRenderer = render(item);
    expect(
        playlistRenderer.root.findByType('MediaCover' as never).props,
    ).toMatchObject({ fallbackIcon: 'list-music', size: 48 });
});
