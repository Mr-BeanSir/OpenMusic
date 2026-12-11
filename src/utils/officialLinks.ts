/**
 * OpenMusic 官方地址：全部是编译期常量，不来自用户输入或插件
 * 「关于」页与相关浮层共用，故落在叶子层而非页面私有
 */
export const officialLinks = {
    /** 代码仓库首页 */
    repository: 'https://github.com/Mr-BeanSir/OpenMusic',
    /** Issue 区：报问题的去处 */
    issues: 'https://github.com/Mr-BeanSir/OpenMusic/issues',
    /** 开源协议全文（以仓库副本为准） */
    license: 'https://github.com/Mr-BeanSir/OpenMusic/blob/master/LICENSE',
} as const;
