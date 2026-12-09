/**
 * 竞技场结论的唯一口径（纯函数，便于断言）。
 *
 * 三件事必须分清，混在一起就会得出错结论：
 *  1. **基线对称性校验**：完全没有补丁内容时跑，胜率必须贴着 50%；
 *  2. **实验没命中**：补丁写了内容、但整批一次都没触发 —— 这不是「无差异」，是「没测到」；
 *  3. **真实效果**：命中了、样本够，才谈显著更强/更弱。
 *
 * 曾经把 (2) 当成 (1)：只带 `experiments` 的开关补丁在没有命中时被判成「基线对称性正常」，
 * 于是一次根本没生效的实验被记进了 Elo 阶梯当零点。
 */
export interface ArenaVerdictInput {
    /** 有效对局数（胜+负） */
    decided: number
    /** 未正常结束的对局数 */
    failures: number
    /** 补丁是否真的写了内容（rules 或 experiments 非空） */
    hasPatchContent: boolean
    /** 显式要求跑基线校验（--calibrate） */
    calibrate?: boolean
    /** 处理组命中次数（只算补丁自己的 rules / experiments） */
    candidateHits: number
    winRate: number
    pValue: number
}

export type ArenaVerdictKind = 'inconclusive' | 'baseline' | 'no-hits' | 'candidate'

export interface ArenaVerdict {
    kind: ArenaVerdictKind
    text: string
}

export function arenaVerdict(input: ArenaVerdictInput): ArenaVerdict {
    const { decided, failures, hasPatchContent, calibrate, candidateHits, winRate, pValue } = input
    if (decided === 0 || failures > 0) {
        return { kind: 'inconclusive', text: '无法判定（有对局未正常结束）' }
    }
    const baseline = calibrate === true || (calibrate === undefined && !hasPatchContent)
    if (baseline) {
        return pValue < 0.05
            ? { kind: 'baseline', text: '基线不对称！空补丁下胜率显著偏离 50%，说明种子或座位存在系统偏差，先查这个' }
            : { kind: 'baseline', text: '基线对称性正常（空补丁下无显著偏离，可作为对照组）' }
    }
    if (candidateHits === 0) {
        return {
            kind: 'no-hits',
            text: '无法判定：处理组在整批对局里一次都没命中（无测量面）——补丁没生效，不是「无差异」',
        }
    }
    if (pValue < 0.05) {
        const pp = ((winRate - 0.5) * 100).toFixed(1)
        return winRate > 0.5
            ? { kind: 'candidate', text: `显著更强（+${pp} 个百分点）` }
            : { kind: 'candidate', text: `显著更弱（${pp} 个百分点）` }
    }
    return { kind: 'candidate', text: '无显著差异（样本不足以区分，加大 --games 再试）' }
}
