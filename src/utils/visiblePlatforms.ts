/** 从平台列表中移除用户隐藏的平台，未配置的平台保持可见 */
function visiblePlatforms<T extends { platform: string }>(
    platforms: readonly T[],
    hiddenPlatforms: readonly string[],
): T[] {
    const hidden = new Set(hiddenPlatforms);
    return platforms.filter(platform => !hidden.has(platform.platform));
}

export { visiblePlatforms };
