jest.mock('cheerio', () => ({}));
jest.mock('webdav', () => ({}));
jest.mock('@/infra/device', () => ({
    appVersion: '1.0.0-test',
    os: 'android',
}));

import { compile, createSandboxEnv } from './sandbox';

describe('plugin sandbox supportedMethods', () => {
    it('识别远程歌单读取、新建和删除方法', () => {
        const { supportedMethods } = compile(
            `
            module.exports = {
                platform: 'collection-plugin',
                async getSearchSources() { return []; },
                async getUserPlaylists() { return []; },
                async getFavoritePlaylists() { return []; },
                async getFavoriteMusic() { return []; },
                async createUserPlaylist() { return null; },
                async updateUserPlaylist() {},
                async deleteUserPlaylist() {},
                async addMusicToUserPlaylist() {},
                async removeMusicFromUserPlaylist() {},
                async isMusicFavorite() { return false; },
                async setMusicFavorite() {},
                async setPlaylistFavorite() {},
                async isPlaylistFavorite() { return false; },
            };
            `,
            createSandboxEnv(() => ({})),
        );

        expect(supportedMethods).toEqual(
            expect.arrayContaining([
                'getSearchSources',
                'getUserPlaylists',
                'getFavoritePlaylists',
                'getFavoriteMusic',
                'createUserPlaylist',
                'updateUserPlaylist',
                'deleteUserPlaylist',
                'addMusicToUserPlaylist',
                'removeMusicFromUserPlaylist',
                'isMusicFavorite',
                'setMusicFavorite',
                'setPlaylistFavorite',
                'isPlaylistFavorite',
            ]),
        );
    });

    it('只实现旧名 getRecommendSheetsByTag（没有标签方法）→ 照样识别出推荐歌单能力', () => {
        const { supportedMethods } = compile(
            `
            module.exports = {
                platform: 'legacy-recommend',
                async getRecommendSheetsByTag() {
                    return { isEnd: true, data: [] };
                },
            };
            `,
            createSandboxEnv(() => ({})),
        );

        expect(supportedMethods).toContain('getRecommendPlaylistsByTag');
        expect(supportedMethods).not.toContain('getRecommendPlaylistTags');
    });
});
