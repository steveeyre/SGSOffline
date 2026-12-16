// @ts-nocheck
/**
 * 清单 1.1 + 1.4 的同一个探针。
 *
 * 1.1 伤害牌目标「拆两层」的分歧率：
 *   现口径 = 引擎实际选的目标；两层口径 = 「击杀收益（这一张能不能打穿）」优先，
 *   其次「剩余血量」，最后「到达代价（目标身上有防具就扣分）」。
 *   两者在同一批单体伤害牌决策上逐条比对，分歧率 ≥5% 才值得烧 4800 局 A/B。
 *   注意 38.7%（放过更低血）是改动空间的上界，不是错误率 —— 所以要按分歧点的性质分桶：
 *   斩杀位没打（强信号）/ 目标带防具（代价解释）/ 干净目标没打（弱信号）。
 *
 * 1.4 技能桶放弃率抽查：流离 / 刚烈 / 反馈 三族被放弃时，把当时的手牌、血量、
 *   场上局面打出来，按「有没有牌可弃 / 有没有目标可转 / 有没有来源牌可拿」判是否合理。
 *
 * 用法（client 根目录）：
 *   node scripts/run-engine-checks.mjs checks/engine/_p9-probe.ts --games=40 --dump=8
 */
import { Faction, type GameState } from 'sgsoffline-shared'
import { loadPatchBank } from '../../src/engine/ai-variant'
import { runSelfPlayGame } from '../../src/engine/selfplay'
import { getAttackRange } from '../../src/engine/game-state'
import { getGeneralById } from '../../src/engine/generals'

function arg(name: string, fallback: string): string {
    const hit = process.argv.find((a) => a.startsWith(`--${name}=`))
    return hit ? hit.slice(name.length + 3) : fallback
}

const games = Number(arg('games', '40'))
const startSeed = Number(arg('start-seed', '7000'))
const dumpLimit = Number(arg('dump', '6'))
// 未解释分歧（现口径既不是主帅、也不是更少手牌、也不是防具/卖血）的逐条明细上限
const unexplainedLimit = Number(arg('unexplained', '0'))
const maxSteps = Number(arg('max-steps', '4000'))
// 1.4 全池普查用：--pool=brawl 走 401 将池，--skill-all=1 打全量技能表（不只流离/刚烈/反馈）
const poolArg = arg('pool', '')
const skillAll = arg('skill-all', '0') === '1'
const skillTableMin = Number(arg('skill-min', '3'))

// 与竞技场 --fast 一致：关搜索，保证可复现
const FAST_OFF = {
    macro_pimc: false, play_rollout: false, value_prior: false,
    respond_rollout: false, negate_rollout: false,
} as any
const errors = loadPatchBank({
    warm: { id: 'p9-warm', rules: [], experiments: FAST_OFF },
    cool: { id: 'p9-cool', rules: [], experiments: FAST_OFF },
})
if (errors.length) { console.error(errors); process.exit(2) }

// trace 里是 data 层英文 key，不是中文牌名（用中文匹配会得到假零）
const DAMAGE_CARDS = new Set(['attack', 'fire_slash', 'thunder_slash', 'duel', 'barbarians', 'arrows', 'fire_attack', 'shuiyan'])
const RANGE_LIMITED = new Set(['attack', 'fire_slash', 'thunder_slash'])
const ARMOR_SHIELD = new Set(['eight_trigrams', 'nioh_shield', 'vine'])
// 藤甲：普通杀/南蛮/万箭对它无效，命中率是 0，直接不进候选
const VINE_IMMUNE = new Set(['attack', 'barbarians', 'arrows'])
// 卖血 / 反击 / 转移类技能：打它要付代价，AI 回避它们是有理由的
const REVENGE_SKILLS = ['ganglie', 'fankui', 'liuli', 'yiji', 'fangzhu', 'beige', 'jianxiong', 'xingshang', 'yiji_jie']

interface Snap {
    hp: number[]
    faction: string[]
    alive: boolean[]
    armor: string[]
    hand: number[]
    handNames: string[][]
    actor: number
    generalIds: string[]
    role: string[]
    cardName: Map<string, string>
}

function snapOf(state: GameState): Snap {
    const cardName = new Map<string, string>()
    const s: Snap = { hp: [], faction: [], alive: [], armor: [], hand: [], handNames: [], actor: state.activeGeneralIndex, generalIds: [], role: [], cardName }
    for (const g of state.generals) {
        s.hp.push(g.hp)
        s.faction.push(String(g.faction))
        s.alive.push(g.hp > 0)
        s.armor.push(String(g.equip?.armor?.name ?? ''))
        s.generalIds.push(String(g.generalId))
        s.role.push(String(g.seatRole ?? ''))
        s.hand.push(g.hand.length)
        s.handNames.push(g.hand.map((c) => c.name))
        for (const card of g.hand) cardName.set(card.id, card.name)
    }
    return s
}

const st = {
    damageSingle: 0,
    // 口径对齐用的桶
    actualFriendly: 0,
    actualOutsideLegal: 0,
    compared: 0,
    // 分歧
    divergent: 0,
    divKill: 0,       // 两层想打的这个位置：一张就能打穿
    divKillVsFlank: 0, // 上面这些里，现口径打的不是主帅（更可能是真漏斩杀）
    divArmor: 0,      // 两层想打的位置带防具（现口径的回避有代价解释）
    divClean: 0,      // 两层想打的位置无防具、不是斩杀、也没有卖血技（弱信号）
    divRevenge: 0,    // 两层想打的位置带卖血/反击/转移技（现口径的回避有代价解释）
    divCmdFocus: 0,   // 现口径打的是敌方主帅（击杀主帅直接赢，血少不是唯一目标）
    divLowHand: 0,    // 现口径打的目标手牌更少（压手牌/防桃）
    divUnexplained: 0,
    gapSum: 0,
    // 参考：朴素「打最低血」与两层口径是否一致
    naiveSameAsTwoLayer: 0,
    dmg2: 0,          // 火杀打藤甲这类两点伤害的决策数
}
const divSamples: string[] = []
const unexplainedSamples: string[] = []
const skillStats = new Map<string, { asks: number; declined: number; noCard: number; noTarget: number; suspicious: number; unknown: number; declinedWithOptions: number }>()
// 全池普查：每个 skillId 的询问 / 放弃 / 其它取值，用来找出"没有分支、吃默认 decline"的技能
const allSkillStats = new Map<string, { asks: number; declined: number; confirm: number; other: number; withOpt: number }>()
const skillSamples: string[] = []
const errorsSeen: string[] = []
let playSeen = 0
let actCard = 0
const nameSeen = new Map<string, number>()

for (let i = 0; i < games; i += 1) {
    const seed = startSeed + i
    let snap: Snap | null = null
    let live: GameState | null = null
    try {
        runSelfPlayGame(seed, i % 2 === 0 ? Faction.WARM : Faction.COOL, {
            maxSteps,
            poolVersion: poolArg ? (poolArg as any) : undefined,
            onSnapshot: (state) => { snap = snapOf(state); live = state },
            onDecision: (trace) => {
                const row = snap
                if (trace.play && row) {
                    playSeen += 1
                    const chosen = trace.play.candidates.find((c) => c.chosen && c.act)
                    const act = chosen?.act
                    if (act && act.kind === 'card') {
                        actCard += 1
                        const nm = row.cardName.get(act.cardId) ?? ''
                        nameSeen.set(nm, (nameSeen.get(nm) ?? 0) + 1)
                        const name = row.cardName.get(act.cardId) ?? ''
                        const targets = act.targetIndices ?? []
                        if (DAMAGE_CARDS.has(name) && targets.length === 1) {
                            st.damageSingle += 1
                            const actual = targets[0]
                            const actorFaction = row.faction[row.actor]
                            if (row.faction[actual] === actorFaction) { st.actualFriendly += 1 }
                            // 候选敌人：活着 + 不同阵营
                            const enemies: number[] = []
                            for (let k = 0; k < row.hp.length; k += 1) {
                                if (!row.alive[k] || row.faction[k] === actorFaction) continue
                                enemies.push(k)
                            }
                            const actorG = live?.generals[row.actor]
                            const legal = enemies.filter((k) => {
                                if (VINE_IMMUNE.has(name) && row.armor[k] === 'vine') return false
                                if (!RANGE_LIMITED.has(name)) return true
                                const g = live?.generals[k]
                                if (!actorG || !g) return false
                                return !!getAttackRange(actorG, g, live!.generals).inRange
                            })
                            if (!legal.includes(actual)) { st.actualOutsideLegal += 1; return }
                            // 藤甲：火焰伤害 +1。火杀、火攻都是火焰伤害；普通杀/南蛮/万箭本就不进候选
                            const dmgOf = (k: number) => ((name === 'fire_slash' || name === 'fire_attack') && row.armor[k] === 'vine' ? 2 : 1)
                            if (legal.some((k) => dmgOf(k) === 2)) st.dmg2 += 1
                            const scoreOf = (k: number) => {
                                const d = dmgOf(k)
                                const kill = row.hp[k] <= d ? 10000 : 0
                                const remain = (row.hp[k] - d) * -10
                                const cost = ARMOR_SHIELD.has(row.armor[k]) ? 20 : 0
                                return kill + remain - cost
                            }
                            let pick = legal[0]
                            for (const k of legal) {
                                if (scoreOf(k) > scoreOf(pick) || (scoreOf(k) === scoreOf(pick) && row.hp[k] < row.hp[pick])) pick = k
                            }
                            // 朴素口径：直接打血最少的
                            let naive = legal[0]
                            for (const k of legal) if (row.hp[k] < row.hp[naive]) naive = k
                            if (naive === pick) st.naiveSameAsTwoLayer += 1
                            st.compared += 1
                            if (pick !== actual) {
                                st.divergent += 1
                                const d = dmgOf(pick)
                                const pickSkills = (getGeneralById(row.generalIds[pick])?.skills ?? []).map((sk: any) => String(sk.id))
                                const revenge = pickSkills.some((id: string) => REVENGE_SKILLS.some((r) => id.endsWith(r)))
                                if (row.hp[pick] <= d) { st.divKill += 1; if (row.role[actual] !== 'commander') st.divKillVsFlank += 1 }
                                else if (ARMOR_SHIELD.has(row.armor[pick])) st.divArmor += 1
                                else if (revenge) st.divRevenge += 1
                                else if (row.role[actual] === 'commander') { st.divCmdFocus += 1; st.divClean += 1 }
                                else if (row.hand[actual] + 1 <= row.hand[pick]) { st.divLowHand += 1; st.divClean += 1 }
                                else { st.divUnexplained += 1; st.divClean += 1
                                    if (unexplainedSamples.length < unexplainedLimit) {
                                        const distOf = (k: number) => {
                                            const gg = live?.generals[k]
                                            const ag = live?.generals[row.actor]
                                            if (!gg || !ag) return -1
                                            return getAttackRange(ag, gg, live!.generals).distance
                                        }
                                        const describe = (k: number) => {
                                            const sk = (getGeneralById(row.generalIds[k])?.skills ?? [])
                                                .map((s: any) => String(s.id)).join('/')
                                            const jz = ((live?.generals[k] as any)?.judgeZone ?? [])
                                                .map((c: any) => c.name).join('/')
                                            const flips = (live?.generals[k] as any)?.flipped ? ' 翻面' : ''
                                            return `座位${k} ${row.generalIds[k]} hp${row.hp[k]} 手${row.hand[k]}`
                                                + `${row.armor[k] ? ' ' + row.armor[k] : ''} 距${distOf(k)}`
                                                + `${jz ? ' 判' + jz : ''}${flips} 技[${sk}]`
                                        }
                                        unexplainedSamples.push(
                                            `seed ${seed} ${name} 使用者 ${row.generalIds[row.actor]}`
                                            + ` hp${row.hp[row.actor]} 手${row.hand[row.actor]}\n`
                                            + `    现打 ${describe(actual)}\n`
                                            + `    两层 ${describe(pick)}\n`
                                            + `    可打 ${legal.map((k) => `${k}:hp${row.hp[k]}/手${row.hand[k]}/距${distOf(k)}`).join('  ')}`,
                                        )
                                    } }
                                st.gapSum += row.hp[actual] - row.hp[pick]
                                if (divSamples.length < dumpLimit) {
                                    divSamples.push(
                                        `seed ${seed} ${name} 现打 座位${actual}(hp${row.hp[actual]}${row.armor[actual] ? '/' + row.armor[actual] : ''})` +
                                        ` → 两层想打 座位${pick}(hp${row.hp[pick]}${row.armor[pick] ? '/' + row.armor[pick] : ''})` +
                                        ` 敌血 ${legal.map((k) => `${k}:${row.hp[k]}`).join(' ')}`)
                                }
                            }
                        }
                    }
                }
                if (trace.skill) {
                    const id = String(trace.skill.skillId)
                    const chosenAll = String(trace.skill.chosen ?? '')
                    const declinedAll = !chosenAll || /decline|cancel|pass|^no$|^none$/i.test(chosenAll)
                    const all = allSkillStats.get(id) ?? { asks: 0, declined: 0, confirm: 0, other: 0, withOpt: 0 }
                    all.asks += 1
                    if (trace.skill.hasOptions) all.withOpt += 1
                    if (declinedAll) all.declined += 1
                    else if (/confirm/i.test(chosenAll)) all.confirm += 1
                    else all.other += 1
                    allSkillStats.set(id, all)
                    const family = id.includes('liuli') ? 'liuli' : id.includes('ganglie') ? 'ganglie' : id.includes('fankui') ? 'fankui' : ''
                    if (!family) return
                    const chosen = String(trace.skill.chosen ?? '')
                    const declined = !chosen || /decline|cancel|pass|^no$|^none$/i.test(chosen)
                    const entry = skillStats.get(family) ?? { asks: 0, declined: 0, noCard: 0, noTarget: 0, suspicious: 0, unknown: 0, declinedWithOptions: 0 }
                    entry.asks += 1
                    if (declined) {
                        entry.declined += 1
                        if (trace.skill.hasOptions) entry.declinedWithOptions += 1
                        const row = snap
                        const me = row?.actor ?? -1
                        const handN = me >= 0 ? row.hand[me] : 0
                        // 粗判：流离的放弃只有两种合理理由——手里没牌可弃、或攻击范围内没有「敌人」可转
                        // （转给队友等于替他挨这一刀）。探针拿不到距离和敌友，只能判前者；
                        // 后者由分支里的日志量过：100 局 97 次询问，37 次范围内只有队友、11 次范围内无人，全部合理。
                        if (family === 'liuli') {
                            if (handN === 0) entry.noCard += 1
                            else entry.unknown += 1
                        } else if (family === 'ganglie') {
                            // 刚烈无代价，理论上没有放弃的理由
                            entry.suspicious += 1
                        } else {
                            entry.unknown += 1
                        }
                        if (skillSamples.length < dumpLimit * 3 && row) {
                            skillSamples.push(
                                `seed ${seed} ${id} chosen=${chosen || '(空)'} 我 hp${row.hp[me]}/手${handN}[${(row.handNames[me] ?? []).join(',')}]` +
                                ` 场上 hp ${row.hp.map((h, k) => `${k}:${h}${row.alive[k] ? '' : '†'}(${row.hand[k]}手)`).join(' ')}` +
                                ` options=[${(trace.skill.options ?? []).slice(0, 4).join('|')}]`)
                        }
                    }
                    skillStats.set(family, entry)
                }
            },
        })
    } catch (err) {
        // 卡死局跳过
        errorsSeen.push(`${seed}: ${String((err as Error)?.message ?? err)}`)
    }
}

const pct = (a: number, b: number) => (b === 0 ? '—' : `${(a / b * 100).toFixed(1)}%`)
console.log(`局数 ${games}（种子 ${startSeed}–${startSeed + games - 1}，fast）`)
console.log('')
console.log('【1.1 伤害牌目标：两层口径 vs 现口径】')
console.log(`  带 play 轨迹的决策 ${playSeen}，其中带牌动作 ${actCard}，异常局 ${errorsSeen.length}`)
console.log(`  牌名分布 ${[...nameSeen.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n, c]) => `${n || '(未解析)'}:${c}`).join(' ')}`)
if (errorsSeen.length) for (const e of errorsSeen.slice(0, 5)) console.log('    ' + e)
console.log(`  单体伤害牌决策        ${st.damageSingle}`)
console.log(`  打到同阵营            ${st.actualFriendly}（${pct(st.actualFriendly, st.damageSingle)}）`)
console.log(`  现目标不在"我方可达"内 ${st.actualOutsideLegal}（口径外的，剔除）`)
console.log(`  可比较决策            ${st.compared}`)
console.log(`  两层与现口径一致      ${st.compared - st.divergent}（${pct(st.compared - st.divergent, st.compared)}）`)
console.log(`  分歧                  ${st.divergent}（${pct(st.divergent, st.compared)}）← 决策线：≥5% 才上 A/B`)
console.log(`    其中 斩杀位没打      ${st.divKill}（现打的不是主帅 ${st.divKillVsFlank}）`)
console.log(`    其中 目标带防具      ${st.divArmor}`)
console.log(`    其中 目标带卖血技    ${st.divRevenge}`)
console.log(`    其中 干净目标没打    ${st.divClean}（现口径另有解释：主帅 ${st.divCmdFocus} / 手牌更少 ${st.divLowHand} / 未解释 ${st.divUnexplained}）`)
console.log(`  分歧平均血差          ${st.divergent ? (st.gapSum / st.divergent).toFixed(2) : '—'} 点`)
console.log(`  两层口径 == 朴素打最低血 ${st.naiveSameAsTwoLayer}（${pct(st.naiveSameAsTwoLayer, st.compared)}）`)
console.log(`  火杀打藤甲（2 点伤害）决策 ${st.dmg2}`)
if (divSamples.length) {
    console.log('  分歧样本：')
    for (const line of divSamples) console.log('    ' + line)
}
if (unexplainedSamples.length) {
    console.log('')
    console.log(`【未解释分歧逐条明细：${unexplainedSamples.length} 条】`)
    for (const line of unexplainedSamples) console.log('  ' + line)
}
console.log('')
console.log('【1.4 技能桶放弃率抽查：流离 / 刚烈 / 反馈】')
for (const [family, v] of [...skillStats.entries()].sort()) {
    console.log(`  ${family.padEnd(9)} 询问 ${String(v.asks).padStart(4)}  放弃 ${String(v.declined).padStart(3)}（${pct(v.declined, v.asks)}）` +
        `  合理: 无牌可弃 ${v.noCard} / 无目标 ${v.noTarget}  可疑 ${v.suspicious}  待判 ${v.unknown}  带选项表的放弃 ${v.declinedWithOptions}`)
}
if (skillSamples.length) {
    console.log('  样本：')
    for (const line of skillSamples) console.log('    ' + line)
}
if (skillAll) {
    const rows = [...allSkillStats.entries()].filter(([id, v]) => v.asks >= skillTableMin && !['', 'undefined'].includes(id))
    const totalAsks = rows.reduce((a, [, v]) => a + v.asks, 0)
    const totalDeclined = rows.reduce((a, [, v]) => a + v.declined, 0)
    console.log('')
    console.log(`【1.4 全池技能普查：池=${poolArg || 'default'}，询问≥${skillTableMin} 的 skillId ${rows.length} 个】`)
    console.log(`  合计询问 ${totalAsks}  放弃 ${totalDeclined}（${pct(totalDeclined, totalAsks)}）`)
    console.log('  ── 按放弃次数排序（全量）')
    for (const [id, v] of rows.sort((a, b) => b[1].declined - a[1].declined || b[1].asks - a[1].asks)) {
        console.log(`    ${id.padEnd(28)} 询问 ${String(v.asks).padStart(4)}  放弃 ${String(v.declined).padStart(4)}（${pct(v.declined, v.asks).padStart(6)}）  确认 ${String(v.confirm).padStart(4)}  带选项 ${String(v.withOpt).padStart(4)}  其它 ${v.other}`)
    }
}
