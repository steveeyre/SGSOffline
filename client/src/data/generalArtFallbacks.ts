/**
 * 共用原画的登记表：武将确实没有自己的原画、直接复用另一名武将的图时，在这里逐条登记。
 *
 * 存在的意义是把「没图」从静默复用变成显式登记：
 * `checks/repo/_images-check.ts` 要求每个 `GENERAL_IMAGE` 条目的文件名要么等于自己的 id，
 * 要么出现在这张表里——新加武将忘了配图会直接红，而不是悄悄继承本体图。
 *
 * 形态（界 / 神 / 闪 / 势 / 星 / 族）写在 id 里，属于武将 id 的一部分：
 * 闪赵云是 `zhaoyun_shan`、神赵云是 `zhaoyun_shen`，原画文件名同样等于 id，
 * 都是各自的专属图。同源武将（赵云 / 界赵云 / 闪赵云 / 神赵云）各有一张自己的图，不算复用。
 *
 * 补画之后：把 `<id>.webp` 放进 `client/public/generals/`、改 `generalImages.ts` 指向自己，
 * 再删掉这张表里的对应行。
 */
export const GENERAL_ART_FALLBACK: Readonly<Record<string, string>> = {
    /** 界郝昭（id 沿用 haozhao）：补图时直接落了界版原画 haozhao_jie.webp */
    haozhao: 'haozhao_jie',
    /** SP 曹冲 / SP 关平：暂无专属原画，先借界版（补图后改回自己的 id 并删掉这两行） */
    caochong_shu: 'caochong_jie',
    guanping_sp: 'guanping_jie',
    /** 2026-12-21 第三/四批：吉平 / 王凌等暂无专属原画，先借已有原画（数张梁 12-22 已补专属图 shu_zhangliang.webp，移出本表） */
    jiping: 'caochong_jie',
    wangling: 'xunyu',
    zhangfei_sp: 'zhangfei',
    zhangren: 'zhangliao',
    simazhao: 'simayi',
    /** 士燮：暂无专属原画，先借群势力武将原画（补图后改回自己的 id 并删掉此行） */
    shixie: 'zhangjiao',
    /** 谋庞统：暂无专属原画，先借界庞统原画（补图后改回自己的 id 并删掉此行） */
    pangtong_mou: 'pangtong_jie',
    /** 傅肜：暂无专属原画，先借关羽原画（补图后改回自己的 id 并删掉此行） */
    furong: 'guanyu',
    /** 刘宏 / 张宝 / 夏侯霸：暂无专属原画，先借已有原画（补图后改回自己的 id 并删掉对应行） */
    liuhong: 'liubei',
    zhangbao: 'zhangjiao',
    xiahouba: 'xiahouyuan',
    /** 祖逖 / 卢植：暂无专属原画，先借已有原画（补图后改回自己的 id 并删掉对应行） */
    zuti: 'zhangfei',
    luzhi_lu: 'luzhi',
    xiahouhui: 'zhenji',
    guohuai_sp: 'guohuai_jie',
    hanfu: 'liubei',
    yanjun: 'luxun_sp',
    luxun: 'luxun_jie',
    zhouyu_shan: 'zhouyu_shan',
    dongyun_xing: 'dongyun_xing',
    huangzhong_xing: 'huangzhong_xing',
    zhangrang_mou: 'zhangrang_mou',
    duanwei: 'duanwei',
    zhangchunhua_sp: 'zhangchunhua_sp',
}

