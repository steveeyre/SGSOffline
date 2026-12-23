/**
 * 界面「这个技能本回合还能点几次」的唯一口径。
 *
 * 原来这张表硬编码在 `view-skill-row.tsx` 里，默认 1，只有 7 个技能登记过。
 * 结果是「文本写限两次 → 按钮发一次就灰」（探针实测 8 条），而文本没写上限的又被
 * 默认 1 误灰（33 条）。这里改成**先读技能文本**，只有文本读不出来的才落表。
 *
 * 判定优先级：显式覆盖表 > 文本解析 > 1
 *
 * 文本能读出来的三种写法：
 *   `出牌阶段限两次` / `每轮限一次`      → 直接是 N
 *   `出牌阶段各限一次`                  → 文本列两项，两项各一次，总 2
 * 读不出来、必须落表的五种：
 *   按目标计数（每名角色 / 每种牌名 / 每种类别）——总次数取决于场上人数或牌名，不是常数
 *   上限可增长（`发动次数上限+1`）
 *   可重置（`视为未发动过`）
 *   弃牌换收益（牌够就一直能发）
 *   文本只说"出牌阶段"没写次数
 *
 * 新增技能漏登记会被 `_max-uses-sync-check.ts` 抓到：只要文本能解析出 N 而这里给的值小于 N，就红。
 */

/** 显式覆盖：文本解析不出来的，在这里登记并写明理由；null = 无限发动（没有次数上限） */
export const MAX_USES_OVERRIDE: Record<string, number | null> = {
    // 界大乔【国色】写「出牌阶段每项限一次」：两项各 1 次，分别由阶段桶与状态阻断器裁决；
    // 基础 id 登记 1，供阶段限次探针按「每项上限」读取
    daqiao_guose: 1,
    // 文本「出牌阶段限两次（每名角色每阶段限一次）」：总两次，按目标再各限一次
    dianwei_jie_qiangxi: 2,
    wenyang_zhuifeng: 2,
    zhuran_danshou: 4,
    zhonghui_paiyi: 2,
    // 弃牌换收益，只要牌够就一直能发，文本不给次数：理论上无限
    cenhun_jishe: null,
    xiahoushi_yanyu: null,
    huanggai_kurou: null,
    // 按目标计数：每种类别的牌每回合一次 / 每名角色每阶段一次（品第），
    // 每阶段每名角色限一次（颂词）——总次数取决于类别数与场上人数，不由界面/引擎硬性截断
    chenqun_pindi: null,
    chenlin_songci: null,
    // 上限可增长 / 可重置 / 体力变化后重开，不是固定上限
    zhongyu_jiesi: null,
    jianggan_daoshu: null,
    zhangyu_xiangchen: null,
}

const CN_NUM: Record<string, number> = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6 }

/**
 * 文本里的次数是不是**动态**的：能涨、能重置、能改档。
 * 这类技能的固定上限在文本里根本没有，按第一个数字取值等于把「界怀异的第二次」误拒。
 * 判为动态之后的处理是「不设固定上限（null）」，界面不按次数灰按钮，引擎也不拿文本档硬拦，
 * 交给技能自己的字段。
 */
export function hasDynamicSkillLimit(desc: string): boolean {
    if (!desc) return false
    // 「上限+1」「视为未发动过」「改为“限两次”」「成功后本阶段可再次发动」「转换技（阴阳两面）」
    // 都属于同一个技能的可用次数不止文本开头那一个数字
    if (/发动次数上限\s*\+\s*\d|视为未发动|改为[“"]|再次发动|转换技|复原此技能/.test(desc)) return true
    // 「体力值变化后可再次发动」（张裕【相谶】）：文本开头的「限一次」会被体力变化重开，不是固定上限
    if (/体力(?:值)?变化(?:后|之后)[^。；]*发动/.test(desc)) return true
    // 同一段描述里出现两次以上「限N次」，通常是分档写法（修改一 / 修改二 / 两种情况各一次）
    return (desc.match(/限[一二两三四五六\d]次/g) ?? []).length >= 2
}

/**
 * 从技能描述里读出"本回合最多发动几次"。
 * 读不出来返回 undefined，由调用方决定回落到多少（界面回落到 1）。
 */
export function declaredSkillUses(desc: string): number | undefined {
    if (!desc) return undefined
    // 动态上限：文本里的 N 不是最终上限
    if (hasDynamicSkillLimit(desc)) return undefined
    // 按目标、按牌名、按类别、按颜色计数：这些 N 是"每个维度"的限额，不是回合总额。
    // 「出牌阶段各限一次」也在这里 —— 徐庶【荐言】的"各"是「类别或颜色」各一次
    // （基本/锦囊/装备 × 红/黑 共 5 种），不是"两个选项各一次"，总量读不出来。
    if (/每名角色|每种牌名|每种类别|每个目标|每项|各限[一二两三四五六\d]次/.test(desc)) return undefined
    const m = desc.match(/出牌阶段限[一二两三四五六\d]次/) ?? desc.match(/每轮限[一二两三四五六\d]次/)
    if (!m) return undefined
    const ch = m[0].replace(/[出牌阶段每轮限次]/g, '')
    return CN_NUM[ch] ?? (/^\d$/.test(ch) ? Number(ch) : undefined)
}

/**
 * 界面按钮的 maxUses：有限次数返回正整数，理论上无限发动返回 null。
 *
 * 只有两种情况给出具体次数：覆盖表登记过的、文本能明确读出 N 的。
 * **其余一律 null = 不限次** —— 因为文本没写次数上限就代表不限次，
 * 此时把按钮灰掉才是错的（界刘备【仁德】文本只写「出牌阶段，你可以…」，
 * 按默认 1 灰掉会让「连续给两轮牌」这种正常操作点不动）。
 *
 * null 不是「界面不介入」的托词：它就是「没有次数上限」这条规则本身。
 * 按目标 / 按牌名计数的真实限额由技能自己的字段与引擎裁决。
 */
export function skillMaxUses(skillId: string, desc?: string): number | null {
    const override = MAX_USES_OVERRIDE[skillId]
    if (override !== undefined) return override
    return declaredSkillUses(desc ?? '') ?? null
}
