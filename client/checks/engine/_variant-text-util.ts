/**
 * 变体技能文本对账用的小工具（哈希 + 差异量级分类）。
 *
 * 生成脚本（_variant-text-gen.ts）与检查（_variant-check.ts）共用这一份实现，
 * 避免两边算法漂移导致快照「看起来对、实际对不上」。
 */
import { createHash } from 'node:crypto'

export type VariantVerdict = 'number' | 'wording' | 'rewrite'

/** 描述文本的短哈希（sha1 前 12 位），用于发现文本漂移 */
export function hashDesc(text: string): string {
    return createHash('sha1').update(text).digest('hex').slice(0, 12)
}

/** 把数字与常见数字表述统一成 #，用于判断「只差数值」 */
function normalizeNumbers(text: string): string {
    return text
        .replace(/[0-9一二三四五六七八九十两半]/g, '#')
        .replace(/[，。、；：！？,.;:!?\s]/g, '')
}

function levenshtein(a: string, b: string): number {
    const m = a.length
    const n = b.length
    let prev = Array.from({ length: n + 1 }, (_, j) => j)
    for (let i = 1; i <= m; i += 1) {
        const cur: number[] = [i]
        for (let j = 1; j <= n; j += 1) {
            cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
        }
        prev = cur
    }
    return prev[n]
}

/** 两段描述的相似度（0~1） */
export function similarity(a: string, b: string): number {
    return 1 - levenshtein(a, b) / Math.max(1, a.length, b.length)
}

/**
 * 按文本机械分类变体与基技能的差异量级：
 * - number：只差数值；wording：相似度 >= 0.6 的改写；rewrite：机制层面重做。
 */
export function classifyVerdict(baseText: string, variantText: string): VariantVerdict {
    if (normalizeNumbers(baseText) === normalizeNumbers(variantText)) return 'number'
    return similarity(baseText, variantText) >= 0.6 ? 'wording' : 'rewrite'
}
