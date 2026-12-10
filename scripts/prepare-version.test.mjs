import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
    EXIT_ALREADY_PREPARED,
    normalizeVersion,
    validateReleaseVersion,
} from './release/prepare-version.mjs';

const SCRIPT = fileURLToPath(new URL('./release/prepare-version.mjs', import.meta.url));

test('normalizeVersion strips a leading v and validates strict semver', () => {
    assert.equal(normalizeVersion(' v1.2.3-beta.1 '), '1.2.3-beta.1');
    assert.throws(() => normalizeVersion('1.2'));
    assert.throws(() => normalizeVersion('1.2.3+build'));
});

test('validates newer, already prepared, and older versions', () => {
    assert.deepEqual(validateReleaseVersion('1.0.2', '1.0.1'), {
        version: '1.0.2',
        prepared: false,
    });
    assert.deepEqual(validateReleaseVersion('1.0.1', '1.0.1'), {
        version: '1.0.1',
        prepared: true,
    });
    assert.throws(
        () => validateReleaseVersion('1.0.0', '1.0.1'),
        /低于当前版本/,
    );
});

test('CLI returns 4 when the requested version is already prepared', () => {
    const directory = mkdtempSync(join(tmpdir(), 'prepare-version-'));
    const packagePath = join(directory, 'package.json');
    writeFileSync(packagePath, JSON.stringify({ version: '1.0.1' }));
    try {
        const result = spawnSync(
            process.execPath,
            [SCRIPT, '--version', '1.0.1', '--package', packagePath],
            { encoding: 'utf8' },
        );
        assert.equal(result.status, EXIT_ALREADY_PREPARED, result.stderr);
        assert.match(result.stdout, /prepared=true/);
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
});
