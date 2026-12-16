/**
 * 自对弈可复现性门禁（S5 的踏脚石）。
 *
 * 起因：S5 第三批发现「同一条命令跑两次，同一颗种子打出 94 / 232 个决策」。
 * 追下来有两层原因：
 *   1. 工作区在动——别的会话正在改 `src/engine`，每次运行都重新 bundle，
 *      两次跑的根本不是同一份代码；
 *   2. 即便代码不动，也需要一条硬约束来保证「同种子两次完全一致」，否则任何
 *      性能数字、任何 A/B 胜率都失去意义（无法判断差异来自改动还是运气）。
 *
 * 这个门禁只做第 2 件事：同一进程里同种子跑两遍，动作序列哈希必须逐位相同。
 * 为了让门禁跑得动，用 `maxSteps` 截短对局（前 260 步已经足够暴露分叉）。
 * 失败时把两遍的哈希与源码指纹一起打出来，便于判断是不是树动了。
 */
import { createHash } from 'node:crypto'
import { readdirSync, statSync } from 'node:fs'
import { Faction } from 'sgsoffline-shared'
import { buildMatch as _unused, check, finishChecks } from '../harness'
import { runSelfPlayGame } from '../../src/engine/selfplay'

void _unused

function sourceFingerprint(): string {
    const digest = createHash('sha1')
    const walk = (dir: string): void => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const full = `${dir}/${entry.name}`
            if (entry.isDirectory()) {
                walk(full)
                continue
            }
            if (!entry.name.endsWith('.ts')) continue
            const st = statSync(full)
            digest.update(`${full}:${st.size}:${Math.round(st.mtimeMs)}\n`)
        }
    }
    walk('src/engine')
    return digest.digest('hex').slice(0, 12)
}

const SEED = 7000
const MAX_STEPS = 260

function playOnce(): { hash: string, decisions: number, winner: string | null } {
    const digest = createHash('sha1')
    let decisions = 0
    const result = runSelfPlayGame(SEED, Faction.WARM, {
        maxSteps: MAX_STEPS,
        poolVersion: 'brawl',
        onDecision: (trace) => {
            decisions += 1
            const chosen = trace.play?.candidates.find((c) => c.chosen)
            const key = chosen?.act
                ? JSON.stringify(chosen.act)
                : (trace.skill ? `skill:${trace.skill.skillId}`
                    : (trace.respond ? `resp:${trace.respond.pendingType}:${trace.respond.chosen}` : 'none'))
            digest.update(`${decisions}|${trace.step}|${trace.activeIndex}|${key}\n`)
        },
    })
    return { hash: digest.digest('hex').slice(0, 12), decisions, winner: result.winner ?? null }
}

const srcBefore = sourceFingerprint()
const a = playOnce()
const b = playOnce()
const srcAfter = sourceFingerprint()

check('截短对局仍然有实质内容（不是一开局就结束）', a.decisions > 20, `${a.decisions} 个决策`)
check(
    '同种子两遍决策数一致',
    a.decisions === b.decisions,
    `${a.decisions} vs ${b.decisions}`,
)
check(
    '同种子两遍动作序列逐位一致',
    a.hash === b.hash,
    `${a.hash} vs ${b.hash}`,
)
check('两遍胜负一致', a.winner === b.winner, `${a.winner} vs ${b.winner}`)

// 源码指纹只作提示，不作断言：两遍都在这一个进程里、加载的是同一份 bundle，
// 所以文件在跑动中被别人改过也不会影响上面三条结论。
// 它影响的是「跨进程比较」——那要靠 `probe:perf` 记录里的 `srcHash` 判同。
console.log(`  note 源码指纹 ${srcBefore}${srcBefore === srcAfter ? '' : ` → ${srcAfter}（跑动中工作区被改动过）`}`)

finishChecks('自对弈可复现性：同种子同哈希')