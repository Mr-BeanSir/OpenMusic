/**
 * 应用更新检查：从 OpenMusic GitHub Releases API 读取最新正式版
 *
 * tag 是版本号，Release 正文是更新说明，附件和 Release 页面提供下载入口。
 * 网络响应不可信，校验 GitHub 地址、版本格式和更新文案长度后再交给 UI。
 */
import axios from 'axios';
import { compareVersions, validateStrict } from 'compare-versions';

import { appVersion } from '@/infra/device';
import { getObject, getOrCreateMMKV, setObject } from '@/infra/storage';
import { httpHostOf } from '@/utils/url';

/** 一次发布：版本号 + 更新说明 + GitHub 下载地址 */
export interface AppRelease {
    version: string;
    changeLog: readonly string[];
    downloadUrl: string;
}

/** Release 标题沿用作者原文，所有界面展示同一份更新说明。 */
export function changeLogFor(
    release: AppRelease,
    _locale: string,
): readonly string[] {
    return release.changeLog;
}

/** 发布脚本给每条加的类型前缀：中文【修复】，英文 [Fixed] */
const CHANGELOG_TAG =
    /^(?:【([^】]{1,8})】|\[([A-Z][A-Za-z ]{2,15})\])\s*(\S[\s\S]*)$/;

/** 拆出更新说明条目的类型前缀；没有前缀（旧清单、手写的条目）时 tag 为 null */
export function splitChangeLogTag(line: string): {
    tag: string | null;
    text: string;
} {
    const match = CHANGELOG_TAG.exec(line);
    const tag = match?.[1] ?? match?.[2];
    const text = match?.[3];
    return tag && text ? { tag, text } : { tag: null, text: line };
}

/** 检查结果：区分「已最新」与「取不到清单」，前者是结论、后者是失败 */
export type UpdateCheckResult =
    | { kind: 'upToDate' }
    | { kind: 'available'; release: AppRelease }
    | { kind: 'failed' };

/** 更新检查端口：UX 经此发起；由 app/container 注入实现 */
export interface IAppUpdate {
    /** 取清单并与当前版本比对；不抛错，失败以 `failed` 表达 */
    check(): Promise<UpdateCheckResult>;
    /** 距上次实际请求满 24 小时才检查；未到期返回 undefined */
    checkIfDue(): Promise<UpdateCheckResult | undefined>;
    /** 指定版本是否已被用户跳过；兼容 legacy 的「跳过版本及更低版本」语义 */
    isVersionSkipped(version: string): boolean;
    /** 设置或清除跳过版本 */
    setVersionSkipped(version: string, skipped: boolean): void;
}

/** 应用持久状态 store id 是冻结 wire，改名会破坏已有用户数据 */
const APP_PERSIST_STATUS_STORE_ID = 'App.PersistStatus';
const SKIPPED_VERSION_KEY = 'app.skipVersion';
const LAST_CHECK_AT_KEY = 'app.lastUpdateCheckAt';
const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

const LATEST_RELEASE_URL =
    'https://api.github.com/repos/Mr-BeanSir/OpenMusic/releases/latest';

/** 单源超时（ms）：连不上就尽快放弃，别让用户对着转圈等三次 TCP 超时 */
const REQUEST_TIMEOUT_MS = 8000;

/** 版本号长度上限：语义化版本再长也用不了这么多 */
const MAX_VERSION_LENGTH = 64;

/** 更新说明条数与单条长度上限：对话框里读的东西，不是发行公告全文 */
const MAX_CHANGELOG_LINES = 30;
const MAX_CHANGELOG_LINE_LENGTH = 200;

/** 下载地址长度上限 */
const MAX_URL_LENGTH = 2048;

/** 控制字符（除换行制表）：显示层不需要，混进来只会干扰排版或日志 */
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B-\u001F\u007F]/g;

function sanitizeLine(value: string): string {
    return value.replace(CONTROL_CHARS, '').trim();
}

/** 更新说明：非数组当空，只留字符串，条数与单条长度封顶，去掉空行 */
function sanitizeChangeLog(value: unknown, maxLength: number): string[] {
    return (Array.isArray(value) ? value : [])
        .filter((line): line is string => typeof line === 'string')
        .slice(0, MAX_CHANGELOG_LINES)
        .map(line => sanitizeLine(line).slice(0, maxLength))
        .filter(line => line.length > 0);
}

/** Release 页面与安装包链接都必须留在 GitHub。 */
function isAllowedGitHubUrl(value: unknown): value is string {
    if (typeof value !== 'string' || value.length > MAX_URL_LENGTH) {
        return false;
    }
    const trimmed = value.trim();
    return (
        trimmed.startsWith('https://') && httpHostOf(trimmed) === 'github.com'
    );
}

const RELEASE_NOTE_TAGS = new Map([
    ['✨ Features | 新功能', '新增'],
    ['🐛 Bug Fixes | Bug 修复', '修复'],
    ['⚡ Performance Improvements | 性能优化', '优化'],
]);

function releaseNotesFromBody(value: unknown): string[] {
    if (typeof value !== 'string') {
        return [];
    }
    const lines: string[] = [];
    let tag: string | undefined;
    for (const line of value.split(/\r?\n/u)) {
        const heading = line.match(/^###\s+(.+)$/u);
        if (heading) {
            const title = heading[1];
            tag = title ? RELEASE_NOTE_TAGS.get(title) : undefined;
            continue;
        }
        const item = line.match(
            /^[-*+]\s+\[((?:\\\]|\\\[|[^\]])+)\]\(https:\/\/github\.com\/[^)\s]+\)\s*$/u,
        );
        const itemTitle = item?.[1];
        const activeTag = tag;
        if (!activeTag || !itemTitle) {
            continue;
        }
        const title = sanitizeLine(
            itemTitle.replaceAll('\\[', '[').replaceAll('\\]', ']'),
        )
            .replace(/\s+\(#\d+\)$/u, '')
            .replace(/^(?:feat|fix|perf)(?:\([^()]+\))?!?:\s*/iu, '');
        if (title) {
            lines.push(`【${activeTag}】${title}`);
        }
    }
    return sanitizeChangeLog(lines, MAX_CHANGELOG_LINE_LENGTH);
}

/**
 * 校验并规整 GitHub Release 响应
 * 版本号走 `validateStrict`——`compareVersions` 对 `999.x`、`^999.0.0` 这类
 * 范围表达式**不抛错反而判为更新**，只靠 try/catch 兜不住虚假更新提示
 */
function parseRelease(data: unknown): AppRelease | null {
    if (typeof data !== 'object' || data === null) {
        return null;
    }
    const raw = data as Record<string, unknown>;
    if (
        raw.draft !== false ||
        raw.prerelease !== false ||
        typeof raw.tag_name !== 'string'
    ) {
        return null;
    }
    // 发布方可能写成 v1.2.3；前导 v 是书写习惯，不是版本号的一部分
    const version = sanitizeLine(raw.tag_name).replace(/^v/i, '');
    if (version.length > MAX_VERSION_LENGTH || !validateStrict(version)) {
        return null;
    }
    const assets = Array.isArray(raw.assets) ? raw.assets : [];
    const apkAssets = assets.filter(
        (asset): asset is Record<string, unknown> =>
            typeof asset === 'object' &&
            asset !== null &&
            typeof asset.name === 'string' &&
            /\.apk$/iu.test(asset.name) &&
            isAllowedGitHubUrl(asset.browser_download_url),
    );
    const primaryAsset =
        apkAssets.find(asset =>
            /-universal\.apk$/iu.test(asset.name as string),
        ) ?? apkAssets[0];
    const downloadUrl =
        typeof primaryAsset?.browser_download_url === 'string'
            ? primaryAsset.browser_download_url.trim()
            : '';
    if (!downloadUrl) {
        return null;
    }
    return {
        version,
        changeLog: releaseNotesFromBody(raw.body),
        downloadUrl,
    };
}

export class AppUpdate implements IAppUpdate {
    readonly #store = getOrCreateMMKV(APP_PERSIST_STATUS_STORE_ID);
    #checkInFlight: Promise<UpdateCheckResult> | undefined;

    check(): Promise<UpdateCheckResult> {
        if (!this.#checkInFlight) {
            try {
                setObject(this.#store, LAST_CHECK_AT_KEY, Date.now());
            } catch {
                return Promise.resolve({ kind: 'failed' });
            }
            const inFlight = this.#performCheck()
                .catch((): UpdateCheckResult => ({ kind: 'failed' }))
                .finally(() => {
                    if (this.#checkInFlight === inFlight) {
                        this.#checkInFlight = undefined;
                    }
                });
            this.#checkInFlight = inFlight;
        }
        return this.#checkInFlight;
    }

    checkIfDue(): Promise<UpdateCheckResult | undefined> {
        let lastCheckAt: unknown;
        try {
            lastCheckAt = getObject<unknown>(this.#store, LAST_CHECK_AT_KEY);
        } catch {
            return Promise.resolve({ kind: 'failed' });
        }
        if (typeof lastCheckAt === 'number' && Number.isFinite(lastCheckAt)) {
            const elapsed = Date.now() - lastCheckAt;
            if (elapsed >= 0 && elapsed < CHECK_INTERVAL_MS) {
                return Promise.resolve(undefined);
            }
        }
        return this.check();
    }

    async #performCheck(): Promise<UpdateCheckResult> {
        const release = await this.#fetchRelease();
        if (release === null) {
            return { kind: 'failed' };
        }
        return compareVersions(release.version, appVersion) > 0
            ? { kind: 'available', release }
            : { kind: 'upToDate' };
    }

    isVersionSkipped(version: string): boolean {
        let skippedVersion: unknown;
        try {
            skippedVersion = getObject<unknown>(
                this.#store,
                SKIPPED_VERSION_KEY,
            );
        } catch {
            return false;
        }
        return (
            typeof skippedVersion === 'string' &&
            validateStrict(skippedVersion) &&
            compareVersions(skippedVersion, version) >= 0
        );
    }

    setVersionSkipped(version: string, skipped: boolean): void {
        try {
            setObject(
                this.#store,
                SKIPPED_VERSION_KEY,
                skipped ? version : undefined,
            );
        } catch {
            // 跳过偏好写入失败不应打断弹窗交互
        }
    }

    async #fetchRelease(): Promise<AppRelease | null> {
        try {
            const { data } = await axios.get<unknown>(LATEST_RELEASE_URL, {
                timeout: REQUEST_TIMEOUT_MS,
                headers: { Accept: 'application/vnd.github+json' },
            });
            return parseRelease(data);
        } catch {
            return null;
        }
    }
}

/** 裸对象 live-binding，UX 直接 appUpdate.check()；由 app/container 装配 */
export let appUpdate: IAppUpdate;

/** 仅 app/container 调：装配 appUpdate 单例 */
export function provideAppUpdate(instance: IAppUpdate): void {
    appUpdate = instance;
}
