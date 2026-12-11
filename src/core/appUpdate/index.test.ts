/**
 * AppUpdate 单测：GitHub release 解析、下载地址白名单、
 * 版本号严格校验（范围表达式不得被当成新版）、「已最新」与「取不到清单」的区分
 * 清单来自网络、不可信，故校验用例比正常路径多
 */
import axios from 'axios';

import { AppUpdate, changeLogFor, splitChangeLogTag } from '.';

const mockStorageCells = new Map<string, unknown>();
const mockGetOrCreateMMKV = jest.fn((_id: string) => ({}));
const mockGetObject = jest.fn((key: string) => mockStorageCells.get(key));
const mockSetObject = jest.fn((key: string, value: unknown) => {
    if (value === undefined) {
        mockStorageCells.delete(key);
    } else {
        mockStorageCells.set(key, value);
    }
    return true;
});
const mockCompareVersionsOverride = jest.fn();

jest.mock('compare-versions', () => {
    const actual =
        jest.requireActual<typeof import('compare-versions')>(
            'compare-versions',
        );
    return {
        ...actual,
        compareVersions: (...args: Parameters<typeof actual.compareVersions>) =>
            mockCompareVersionsOverride(...args) ??
            actual.compareVersions(...args),
    };
});

jest.mock('@/infra/storage', () => ({
    getOrCreateMMKV: (id: string) => mockGetOrCreateMMKV(id),
    getObject: (_store: unknown, key: string) => mockGetObject(key),
    setObject: (_store: unknown, key: string, value: unknown) =>
        mockSetObject(key, value),
}));

jest.mock('axios', () => ({
    __esModule: true,
    default: { get: jest.fn() },
}));

// 本机版本固定，让比对结果只取决于清单
jest.mock('@/infra/device', () => ({ appVersion: '1.0.0' }));

const mockedGet = axios.get as jest.MockedFunction<typeof axios.get>;

const LATEST_RELEASE_URL =
    'https://api.github.com/repos/Mr-BeanSir/OpenMusic/releases/latest';

function toGitHubRelease(data: Record<string, unknown>): unknown {
    const version = typeof data.version === 'string' ? data.version : '2.0.0';
    const body =
        typeof data.body === 'string'
            ? data.body
            : [
                  '## Release Notes',
                  '### 🐛 Bug Fixes | Bug 修复',
                  ...(Array.isArray(data.changeLog)
                      ? data.changeLog
                            .filter(
                                (line): line is string =>
                                    typeof line === 'string',
                            )
                            .map(
                                (line, index) =>
                                    `- [fix: ${line}](https://github.com/Mr-BeanSir/OpenMusic/pull/${
                                        index + 1
                                    })`,
                            )
                      : []),
              ].join('\n');
    const assets = Array.isArray(data.assets)
        ? data.assets
        : Array.isArray(data.download)
        ? data.download.map((url, index) => ({
              name: `OpenMusic-${index}.apk`,
              browser_download_url: url,
          }))
        : [];
    return {
        tag_name: version.startsWith('v') ? version : `v${version}`,
        draft: data.draft ?? false,
        prerelease: data.prerelease ?? false,
        html_url:
            data.html_url ??
            `https://github.com/Mr-BeanSir/OpenMusic/releases/tag/v${version.replace(
                /^v/u,
                '',
            )}`,
        body,
        assets,
    };
}

/** 使用 GitHub API 响应模拟器，传 undefined 表示请求失败。 */
function respondEach(dataByIndex: readonly unknown[]): void {
    mockedGet.mockImplementation((async () => {
        const data = dataByIndex[0];
        if (data === undefined) {
            throw new Error('network down');
        }
        return { data: toGitHubRelease(data as Record<string, unknown>) };
    }) as unknown as typeof axios.get);
}

/** 返回 GitHub Release 响应 */
function respondAll(data: unknown): void {
    respondEach([data, data, data]);
}

const validRelease = {
    version: '2.0.0',
    changeLog: ['修了一堆东西'],
    download: [
        'https://github.com/Mr-BeanSir/OpenMusic/releases/download/v2.0.0/OpenMusic.apk',
    ],
};

/** 恶意样本：正是要被协议白名单挡住的东西 */
// eslint-disable-next-line no-script-url
const SCRIPT_URL = 'javascript:alert(1)';

beforeEach(() => {
    mockedGet.mockReset();
    mockStorageCells.clear();
    mockGetOrCreateMMKV.mockClear();
    mockGetObject.mockClear();
    mockSetObject.mockClear();
    mockCompareVersionsOverride.mockReset();
});

describe('AppUpdate 跳过版本', () => {
    it('使用 App.PersistStatus store', () => {
        const update = new AppUpdate();
        expect(update).toBeInstanceOf(AppUpdate);
        expect(mockGetOrCreateMMKV).toHaveBeenCalledWith('App.PersistStatus');
    });

    it('沿用 legacy app.skipVersion，并跳过该版本及更低版本', () => {
        mockStorageCells.set('app.skipVersion', '2.0.0');
        const update = new AppUpdate();

        expect(update.isVersionSkipped('2.0.0')).toBe(true);
        expect(update.isVersionSkipped('1.9.0')).toBe(true);
        expect(update.isVersionSkipped('2.1.0')).toBe(false);
    });

    it('可设置并清除跳过版本', () => {
        const update = new AppUpdate();

        update.setVersionSkipped('2.0.0', true);
        expect(mockStorageCells.get('app.skipVersion')).toBe('2.0.0');

        update.setVersionSkipped('2.0.0', false);
        expect(mockStorageCells.has('app.skipVersion')).toBe(false);
    });

    it('忽略损坏的持久值', () => {
        mockStorageCells.set('app.skipVersion', 'not-a-version');
        expect(new AppUpdate().isVersionSkipped('2.0.0')).toBe(false);
    });
});

describe('AppUpdate.check', () => {
    const DAY_MS = 24 * 60 * 60 * 1000;

    it('未满 24 小时时 checkIfDue 不发请求', async () => {
        const now = 2_000_000_000_000;
        jest.spyOn(Date, 'now').mockReturnValue(now);
        mockStorageCells.set('app.lastUpdateCheckAt', now - DAY_MS + 1);
        respondAll(validRelease);

        await expect(new AppUpdate().checkIfDue()).resolves.toBeUndefined();
        expect(mockedGet).not.toHaveBeenCalled();

        jest.restoreAllMocks();
    });

    it('满 24 小时时 checkIfDue 发起检查并刷新时间', async () => {
        const now = 2_000_000_000_000;
        jest.spyOn(Date, 'now').mockReturnValue(now);
        mockStorageCells.set('app.lastUpdateCheckAt', now - DAY_MS);
        respondAll(validRelease);

        await expect(new AppUpdate().checkIfDue()).resolves.toMatchObject({
            kind: 'available',
        });
        expect(mockedGet).toHaveBeenCalledTimes(1);
        expect(mockStorageCells.get('app.lastUpdateCheckAt')).toBe(now);

        jest.restoreAllMocks();
    });

    it('手动 check 刷新时间，随后自动检查受频控', async () => {
        const now = 2_000_000_000_000;
        jest.spyOn(Date, 'now').mockReturnValue(now);
        respondAll(validRelease);
        const update = new AppUpdate();

        await update.check();
        await expect(update.checkIfDue()).resolves.toBeUndefined();
        expect(mockedGet).toHaveBeenCalledTimes(1);

        jest.restoreAllMocks();
    });

    it('网络失败仍记录本次尝试时间', async () => {
        const now = 2_000_000_000_000;
        jest.spyOn(Date, 'now').mockReturnValue(now);
        mockedGet.mockRejectedValue(new Error('network down'));

        await expect(new AppUpdate().check()).resolves.toEqual({
            kind: 'failed',
        });
        expect(mockStorageCells.get('app.lastUpdateCheckAt')).toBe(now);

        jest.restoreAllMocks();
    });

    it('未来时间戳不阻止自动检查', async () => {
        const now = 2_000_000_000_000;
        jest.spyOn(Date, 'now').mockReturnValue(now);
        mockStorageCells.set('app.lastUpdateCheckAt', now + DAY_MS);
        respondAll(validRelease);

        await expect(new AppUpdate().checkIfDue()).resolves.toMatchObject({
            kind: 'available',
        });
        expect(mockedGet).toHaveBeenCalledTimes(1);

        jest.restoreAllMocks();
    });

    it('记录检查时间失败时 resolve failed，不同步抛错或访问网络', async () => {
        mockSetObject.mockImplementationOnce(() => {
            throw new Error('storage down');
        });
        respondAll(validRelease);

        await expect(new AppUpdate().check()).resolves.toEqual({
            kind: 'failed',
        });
        expect(mockedGet).not.toHaveBeenCalled();
    });

    it('内部检查意外抛错时仍 resolve failed', async () => {
        respondAll(validRelease);
        mockCompareVersionsOverride.mockImplementation(() => {
            throw new Error('compare failed');
        });

        await expect(new AppUpdate().check()).resolves.toEqual({
            kind: 'failed',
        });
    });

    it('远端版本更高时报告可更新，并原样带出清单', async () => {
        respondAll(validRelease);
        await expect(new AppUpdate().check()).resolves.toEqual({
            kind: 'available',
            release: {
                version: '2.0.0',
                changeLog: ['【修复】修了一堆东西'],
                downloadUrl:
                    'https://github.com/Mr-BeanSir/OpenMusic/releases/download/v2.0.0/OpenMusic.apk',
            },
        });
    });

    it('远端版本不高于本机时报告已最新', async () => {
        respondAll({ ...validRelease, version: '1.0.0' });
        await expect(new AppUpdate().check()).resolves.toEqual({
            kind: 'upToDate',
        });
    });

    it('直接请求 OpenMusic 的 GitHub latest release', async () => {
        respondAll(validRelease);
        const update = new AppUpdate();
        await update.check();
        expect(mockedGet).toHaveBeenCalledWith(
            LATEST_RELEASE_URL,
            expect.objectContaining({
                headers: { Accept: 'application/vnd.github+json' },
            }),
        );
    });

    it('从 Release 正文提取用户分类并忽略开发类条目', async () => {
        respondAll({
            ...validRelease,
            body: [
                '## Release Notes',
                '### ✨ Features | 新功能',
                '- [feat(plugin): 支持远程收藏 (#12)](https://github.com/Mr-BeanSir/OpenMusic/pull/12)',
                '### 🐛 Bug Fixes | Bug 修复',
                '- [fix: 修复刷新失败](https://github.com/Mr-BeanSir/OpenMusic/commit/abc)',
                '### 👷 Build System | 构建',
                '- [build: update Android toolchain](https://github.com/Mr-BeanSir/OpenMusic/commit/def)',
            ].join('\n'),
        });

        await expect(new AppUpdate().check()).resolves.toMatchObject({
            release: {
                changeLog: ['【新增】支持远程收藏', '【修复】修复刷新失败'],
            },
        });
    });

    it('检查完成后释放在途请求，后续调用重新检查', async () => {
        respondAll(validRelease);
        const update = new AppUpdate();

        await update.check();
        await update.check();

        expect(mockedGet).toHaveBeenCalledTimes(2);
    });

    it('GitHub 不可访问时报告失败，而不是谎称已最新', async () => {
        mockedGet.mockRejectedValue(new Error('network down'));
        await expect(new AppUpdate().check()).resolves.toEqual({
            kind: 'failed',
        });
    });

    it('响应不包含正式版标记或版本 tag 时拒绝', async () => {
        respondAll({ ...validRelease, prerelease: true });
        await expect(new AppUpdate().check()).resolves.toEqual({
            kind: 'failed',
        });
    });

    it('容忍版本号的前导 v', async () => {
        respondAll({ ...validRelease, version: 'v2.0.0' });
        await expect(new AppUpdate().check()).resolves.toMatchObject({
            release: { version: '2.0.0' },
        });
    });

    describe('版本号严格校验', () => {
        // compareVersions 对这些**不抛错反而判为更新**，只靠 try/catch 兜不住
        it.each(['999.x', '^999.0.0', '>=999.0.0', '~9.9.9', '不是版本号'])(
            '拒绝 %s 这类非具体版本，不报虚假更新',
            async version => {
                respondAll({ ...validRelease, version });
                await expect(new AppUpdate().check()).resolves.toEqual({
                    kind: 'failed',
                });
            },
        );

        it('拒绝超长版本号', async () => {
            respondAll({ ...validRelease, version: `2.0.${'9'.repeat(100)}` });
            await expect(new AppUpdate().check()).resolves.toEqual({
                kind: 'failed',
            });
        });
    });

    describe('下载地址', () => {
        it('过滤掉非 https 的地址（含明文 http）', async () => {
            respondAll({
                ...validRelease,
                html_url: 'https://example.com/release',
                download: [
                    SCRIPT_URL,
                    'intent://evil',
                    'http://example.com/plain.apk',
                    'https://github.com/Mr-BeanSir/OpenMusic/releases/download/v2.0.0/ok.apk',
                ],
            });
            await expect(new AppUpdate().check()).resolves.toMatchObject({
                release: {
                    downloadUrl:
                        'https://github.com/Mr-BeanSir/OpenMusic/releases/download/v2.0.0/ok.apk',
                },
            });
        });

        it('过滤掉 Release 页面和附件中的非 GitHub 地址', async () => {
            respondAll({
                ...validRelease,
                html_url: 'https://example.com/release',
                download: ['https://example.com/app.apk'],
            });
            await expect(new AppUpdate().check()).resolves.toEqual({
                kind: 'failed',
            });
        });

        it('过滤掉超长地址', async () => {
            respondAll({
                ...validRelease,
                html_url: 'https://example.com/release',
                download: [`https://github.com/${'a'.repeat(3000)}.apk`],
            });
            await expect(new AppUpdate().check()).resolves.toEqual({
                kind: 'failed',
            });
        });

        it('仅选择一个 APK 下载地址，优先选择 universal 安装包', async () => {
            respondAll({
                ...validRelease,
                assets: [
                    {
                        name: 'OpenMusic-v2.0.0-arm64-v8a.apk',
                        browser_download_url:
                            'https://github.com/Mr-BeanSir/OpenMusic/releases/download/v2.0.0/arm64.apk',
                    },
                    {
                        name: 'OpenMusic-v2.0.0-universal.apk',
                        browser_download_url:
                            'https://github.com/Mr-BeanSir/OpenMusic/releases/download/v2.0.0/universal.apk',
                    },
                    {
                        name: 'OpenMusic-v2.0.0-x86.apk',
                        browser_download_url:
                            'https://github.com/Mr-BeanSir/OpenMusic/releases/download/v2.0.0/x86.apk',
                    },
                ],
            });
            const result = await new AppUpdate().check();
            expect(result).toMatchObject({
                kind: 'available',
                release: {
                    downloadUrl:
                        'https://github.com/Mr-BeanSir/OpenMusic/releases/download/v2.0.0/universal.apk',
                },
            });
        });
    });

    describe('更新说明', () => {
        it('丢掉非字符串项与空行', async () => {
            respondAll({
                ...validRelease,
                changeLog: ['一行', 42, null, '   '],
            });
            await expect(new AppUpdate().check()).resolves.toMatchObject({
                release: { changeLog: ['【修复】一行'] },
            });
        });

        it('条数与单条长度都封顶，撑不爆对话框', async () => {
            respondAll({
                ...validRelease,
                changeLog: Array.from({ length: 500 }, () => 'x'.repeat(5000)),
            });
            const result = await new AppUpdate().check();
            const changeLog =
                result.kind === 'available' ? result.release.changeLog : [];
            expect(changeLog).toHaveLength(30);
            expect(changeLog[0]).toHaveLength(200);
        });

        it('剔除控制字符', async () => {
            respondAll({
                ...validRelease,
                changeLog: ['前\u0000中\u001F后'],
            });
            await expect(new AppUpdate().check()).resolves.toMatchObject({
                release: { changeLog: ['【修复】前中后'] },
            });
        });

        it('PR 标题原文用于所有界面，更新说明限制条数和长度', async () => {
            respondAll({
                ...validRelease,
                changeLog: ['a\u0000b', '  '],
            });
            const result = await new AppUpdate().check();
            const release =
                result.kind === 'available' ? result.release : undefined;
            expect(release?.changeLog).toEqual(['【修复】ab']);
            expect(changeLogFor(release!, 'en-US')).toEqual(['【修复】ab']);
        });
    });

    it('解析 Release 标题中的 Markdown 转义方括号', async () => {
        respondAll({
            ...validRelease,
            body: [
                '## Release Notes',
                '### ✨ Features | 新功能',
                '- [feat: 支持歌曲 \\[现场\\] 标签](https://github.com/Mr-BeanSir/OpenMusic/pull/21)',
            ].join('\n'),
        });

        await expect(new AppUpdate().check()).resolves.toMatchObject({
            release: {
                changeLog: ['【新增】支持歌曲 [现场] 标签'],
            },
        });
    });
});

describe('changeLogFor', () => {
    const release = {
        version: '2.0.0',
        changeLog: ['【修复】中文'],
        downloadUrl:
            'https://github.com/Mr-BeanSir/OpenMusic/releases/download/v2.0.0/OpenMusic.apk',
    };

    it('简体、繁体中文界面显示中文', () => {
        expect(changeLogFor(release, 'zh-CN')).toEqual(['【修复】中文']);
        expect(changeLogFor(release, 'zh-TW')).toEqual(['【修复】中文']);
    });

    it('所有语言均显示 Release 中的标题原文', () => {
        expect(changeLogFor(release, 'en-US')).toEqual(['【修复】中文']);
    });
});

describe('splitChangeLogTag', () => {
    it('拆出中文【】与英文 [] 前缀', () => {
        expect(splitChangeLogTag('【修复】歌词不显示')).toEqual({
            tag: '修复',
            text: '歌词不显示',
        });
        expect(splitChangeLogTag('[Fixed] Lyrics missing')).toEqual({
            tag: 'Fixed',
            text: 'Lyrics missing',
        });
        expect(splitChangeLogTag('【破坏性变更】甲')).toEqual({
            tag: '破坏性变更',
            text: '甲',
        });
    });

    it('没有前缀、前缀后没有正文、方括号不是类型词时原样返回', () => {
        for (const line of [
            '修复歌词不显示',
            '【修复】',
            '[#727] 歌词',
            '[a](https://x) 链接',
            '【一二三四五六七八九】过长',
        ]) {
            expect(splitChangeLogTag(line)).toEqual({ tag: null, text: line });
        }
    });
});
