#!/usr/bin/env node

import { readFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { compareVersions, validateStrict } from 'compare-versions';

class InputError extends Error {}

export const EXIT_ALREADY_PREPARED = 4;

export function normalizeVersion(raw) {
    const version = String(raw ?? '').trim().replace(/^v/i, '');
    if (!validateStrict(version) || version.includes('+')) {
        throw new InputError(`版本号不合法：${raw}`);
    }
    return version;
}

export function validateReleaseVersion(rawVersion, currentVersion) {
    const version = normalizeVersion(rawVersion);
    const current = normalizeVersion(currentVersion);
    const order = compareVersions(version, current);
    if (order < 0) {
        throw new InputError(`新版本 ${version} 低于当前版本 ${current}`);
    }
    return { version, prepared: order === 0 };
}

function parseArgs(argv) {
    const args = {};
    for (let index = 0; index < argv.length; index += 2) {
        const key = argv[index];
        if (!key.startsWith('--') || argv[index + 1] === undefined) {
            throw new InputError(`参数格式错误：${key}`);
        }
        args[key.slice(2)] = argv[index + 1];
    }
    return args;
}

function run(args) {
    if (!args.version || !args.package) {
        throw new InputError('缺少 --version 或 --package');
    }
    const packageVersion = JSON.parse(readFileSync(args.package, 'utf8')).version;
    const result = validateReleaseVersion(args.version, packageVersion);
    process.stdout.write(`version=${result.version}\nprepared=${result.prepared}\n`);
    return result.prepared ? EXIT_ALREADY_PREPARED : 0;
}

const entry = process.argv[1];
if (
    entry &&
    pathToFileURL(realpathSync(new URL(import.meta.url))).href ===
        pathToFileURL(realpathSync(entry)).href
) {
    try {
        process.exit(run(parseArgs(process.argv.slice(2))));
    } catch (error) {
        process.stderr.write(`${error.message}\n`);
        process.exit(1);
    }
}
