import { visiblePlatforms } from './visiblePlatforms';

describe('visiblePlatforms', () => {
    const platforms = [
        { platform: '本地' },
        { platform: 'musicdou' },
        { platform: 'new-plugin' },
    ];

    it('未配置隐藏项时全部显示', () => {
        expect(visiblePlatforms(platforms, [])).toEqual(platforms);
    });

    it('只过滤显式隐藏的平台，新启用平台默认显示', () => {
        expect(visiblePlatforms(platforms, ['本地'])).toEqual([
            { platform: 'musicdou' },
            { platform: 'new-plugin' },
        ]);
    });
});
