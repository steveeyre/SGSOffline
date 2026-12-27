import { useEffect, useRef, useState } from 'react'
import type { GameStateClientView, GeneralClientView, LogEntry } from 'sgsoffline-shared'
import type { FxHandle, LineTone } from '../../fx/FxLayer'
import { centerIn } from '../../fx/measure'
import type { Pt } from '../../fx/measure'
import {
    cardIdOfDisplayName, clipOfCard, clipOfDisplayName, DELAYED_EFFECT, DAMAGE_CLIP, DEATH_CLIP,
    EQUIP_LAND, FIRE_BOOM, FIRE_BURST, isEquipmentId, isSlashCard, JUDGE_BAD, JUDGE_GOOD, JUDGE_LOSE,
    JUDGE_WIN, NULLIFY_CLIP, REVIVE_CLIP, weaponClipOf,
} from '../../fx/effect-clips'
import type { ClipDef } from '../../fx/effect-clips'
import { cardNameOf } from '../../engine/card-utils'
import { getGeneralById, getSkillDefById, getSkillDefByName } from '../../engine/generals'
import { GENERAL_IMAGE } from '../../data/generalImages'
import { lineToneOf, hitTextureOf } from './card-tones'
import { parseJudge, parseJudgeCardFace } from './judge-parse'
import { isDelayedJudge, judgeVerdict } from './judge-verdict'
import type { SfxKind } from '../../audio/sfx'

/** 出牌 / 受伤 特效：给武将面板加指向或命中动画 */
export type PlayFxState = {
    kind: 'hit' | 'pointer'
    target: number
    from?: number
    card?: string
    key: number
}

/** 从手牌飞出的牌：出手瞬间在 GamePage 侧量好，避免状态更新后牌已卸载量不到。
    at 是采集时刻，超过 1.2s 视为过期（响应牌不会产生 use 事件，留着会串到下一次出牌）。 */
export type HandFlight = { from: Pt; card: HTMLElement; cardRect: { width: number; height: number }; at: number }

/** 一次事件批内复用测量结果：同一武将只量一次，避免反复读取布局 */
function makePointCache(fxRoot: HTMLDivElement) {
    const scope = fxRoot.closest('.game-main')
    const cache = new Map<number, Pt | null>()
    return (i: number): Pt | null => {
        if (cache.has(i)) return cache.get(i) ?? null
        const point = scope
            ? centerIn(scope.querySelector(`[data-general-index="${i}"]`), fxRoot)
            : null
        cache.set(i, point)
        return point
    }
}

/** 结构化技能事件里 skillName 可能是技能 id，也可能是日志里的中文技能名 */
function skillDefOf(skillName: string | undefined) {
    if (!skillName) return undefined
    return getSkillDefById(skillName) ?? getSkillDefByName(skillName)
}

/** 武将原画：觉醒 / 击杀演出用；没有原画的武将返回 undefined，动画只播原有部分 */
function artOf(general: GeneralClientView | undefined): string | undefined {
    return general ? GENERAL_IMAGE[general.generalId] : undefined
}

/** 把上手的那张杀记住：引擎的伤害事件不带属性，只能按「最近一次出的杀」近似映射。
    映射不到就回落普通伤害，绝不猜出一个错误属性。 */
function flavorOf(cardName: string | undefined): 'fire' | 'thunder' | undefined {
    if (cardName === 'fire_slash') return 'fire'
    if (cardName === 'thunder_slash') return 'thunder'
    return undefined
}

/** 技能横额配色：按技能描述里的关键词归类，归不进去就用中性的赭金 */
function categoryOfSkillDesc(desc: string | undefined): 'damage' | 'heal' | 'draw' | 'control' | 'skill' {
    if (!desc) return 'skill'
    if (/造成|伤害/.test(desc)) return 'damage'
    if (/回复|恢复.{0,2}体力/.test(desc)) return 'heal'
    if (/摸.{0,3}张|获得.{0,4}牌/.test(desc)) return 'draw'
    if (/弃置|判定|翻面|横置/.test(desc)) return 'control'
    return 'skill'
}

export function usePlayFx({
    fxRef, gameState, generals, log, sfx, setPlayBanner, handOrigin, mySeat,
}: {
    fxRef: { current: FxHandle | null }
    gameState: GameStateClientView
    generals: GeneralClientView[]
    log: LogEntry[]
    sfx: (kind: SfxKind) => void
    setPlayBanner: (banner: { name: string; key: number; actor?: number; variant?: 'center' | 'ticker' }) => void
    /** 自己刚出手的那张手牌：有了它，飞牌就从手牌位置起飞、用真实牌面 */
    handOrigin: { current: HandFlight | null }
    /** 自己（本地视角）在 generals 里的下标 */
    mySeat: number
}): PlayFxState | null {
    const [fx, setFx] = useState<PlayFxState | null>(null)
    const lastLogKey = useRef('')
    // 结构化事件：引擎直接告知谁对谁做了什么，优先于日志解析
    const lastFxSeq = useRef(0)
    const fxHandled = useRef(false)
    // 最近的出牌：伤害事件靠它推断火/雷属性
    const lastCardName = useRef<string | undefined>(undefined)
    // 这张杀是谁用什么武器打出的：命中时在目标身上放武器动作，没有武器就回落普通命中贴图
    const lastWeapon = useRef<ClipDef | undefined>(undefined)
    // 连斩：同一回合内同一击杀者再次击杀时，连杀字升级（连→双→三→四）
    const killTurn = useRef<{ turn: number; byActor: Map<number, number> } | null>(null)
    // 全局首杀：整局第一次击杀单独盖一枚「首杀」，之后按连杀数走
    const firstBloodDone = useRef(false)

    // 表现层：从施法者面板画一条引导线到目标，并让一张牌飞过去
    const castVisual = (
        fromIdx: number,
        target: number,
        name: string,
        tone: LineTone,
        pointAt: (i: number) => Pt | null,
        extra?: { from?: Pt; to?: Pt; flight?: HandFlight; clip?: ClipDef; center?: boolean },
    ) => {
        const fxRoot = fxRef.current?.root()
        if (!fxRoot || fromIdx < 0) return
        const from = extra?.from ?? pointAt(fromIdx)
        if (!from) return
        // 牌一律飞向牌桌正中；只有技能才把线指到目标身上
        const center = centerIn(fxRoot, fxRoot)
        const to = extra?.to ?? (extra?.center ? center : (target >= 0 ? pointAt(target) : center))
        if (!to) return
        const flight = extra?.flight
        // 一整组（线 + 飞牌 + 标签 + 落地特效）交给调度器：并发封顶，追不上就丢
        fxRef.current?.cast({
            from, to, tone, label: name,
            card: flight?.card ?? null,
            cardRect: flight?.cardRect,
            clip: extra?.clip,
        })
    }

    useEffect(() => {
        const list = gameState.fx ?? []
        const fresh = list.filter((e) => e.seq > lastFxSeq.current)
        if (fresh.length === 0) return
        lastFxSeq.current = list[list.length - 1].seq
        // 只有真正由结构化事件播放了动效才置 true；新增的 judge/heal/status 等只写动作流，
        // 若也置 true 会把同一条日志原有的判定/濒死演出吞掉。
        let handledFx = false
        const fxRoot = fxRef.current?.root()
        const panelPoint = fxRoot ? makePointCache(fxRoot) : () => null
        // 装备区位置：装备落桌的卡槽高亮要贴在自己的装备条上，而不是牌桌正中
        const equipPoint = (i: number): Pt | null => {
            if (!fxRoot) return null
            const zone = fxRoot.closest('.game-main')
                ?.querySelector(`[data-general-index="${i}"] .general-equip-zone`)
            return zone ? centerIn(zone as Element, fxRoot) : null
        }

        // 同一批事件中若目标已被 3 点以上伤害击毙，无双与击杀合并为一次特效
        const dyingTargets = new Set<number>()
        const heavyHits = new Set<number>()
        for (const e of fresh) {
            if (e.kind === 'damage' && (e.amount ?? 0) >= 3) {
                for (const t of e.targets ?? []) heavyHits.add(t)
            } else if (e.kind === 'death') {
                for (const t of e.targets ?? []) dyingTargets.add(t)
            }
        }

        // 同一批事件里，伤害紧跟技能还是用牌：技能伤害走评审保留的「半月斬」
        let batchSource: 'card' | 'skill' | null = null

        for (const e of fresh) {
            const targets = (e.targets ?? []).filter((t) => t >= 0)
            const target = targets[0] ?? -1
            // 判定翻牌：引擎的结构化 judge 事件带上判定牌，界面直接按牌面翻牌，
            // 不再只靠日志文本解析（延时锦囊的结果与翻牌合并为同一条事件）。
            if (e.kind === 'judge' && e.judgeCardName) {
                const face = parseJudgeCardFace(e.judgeCardName)
                const seat = e.actor !== undefined && e.actor >= 0 ? e.actor : -1
                if (face && seat >= 0) {
                    const at = panelPoint(seat)
                    if (at) {
                        const judgeName = e.judgeName ? cardNameOf(e.judgeName) : undefined
                        fxRef.current?.judgeReveal({ x: at.x, y: at.y - 52 }, { ...face, judgeName })
                        const isBaguaJudge = judgeName === '八卦阵' || judgeName === '八阵'
                        if (isBaguaJudge) fxRef.current?.inkClip({ key: 'baguaArray', at })
                        const verdict = judgeVerdict(judgeName, face.suit, face.value)
                        if (verdict) {
                            fxRef.current?.clipAt(
                                { x: at.x + 82, y: at.y - 40 }, verdict === 'good' ? JUDGE_GOOD : JUDGE_BAD, 600)
                            if (isBaguaJudge && verdict === 'good') {
                                fxRef.current?.inkClip({ key: 'fiveElementWheel', at, delay: 620 })
                            }
                            const center = fxRoot ? centerIn(fxRoot, fxRoot) : null
                            if (center && isDelayedJudge(judgeName)) {
                                fxRef.current?.clipAt(
                                    { x: center.x, y: center.y - 64 },
                                    verdict === 'good' ? JUDGE_WIN : JUDGE_LOSE, 900)
                            }
                        }
                        sfx('judge')
                        handledFx = true
                    }
                }
                continue
            }
            if (e.kind === 'damage' && (e.amount ?? 0) >= 3) {
                const at = target >= 0 ? panelPoint(target) : null
                if (!at || dyingTargets.has(target)) continue
                void fxRef.current?.killStrike({
                    from: e.actor !== undefined ? panelPoint(e.actor) : null,
                    at,
                    label: '无双',
                    tone: 'wushuang',
                })
                setFx({ kind: 'hit', target, from: e.actor, key: Date.now() })
                sfx('damage')
                handledFx = true
                continue
            }
            if (e.kind === 'death') {
                const at = target >= 0 ? panelPoint(target) : null
                if (!at) continue
                const killer = e.actor !== undefined ? generals[e.actor] : undefined
                const victim = target >= 0 ? generals[target] : undefined
                const enemyKill = !!killer && !!victim && killer.faction !== victim.faction
                const now = Date.now()
                let label = '阵亡'
                // 连杀数：敌方击杀才计数，同一回合内同一击杀者逐次累加
                let streak = 0
                if (enemyKill) {
                    const actor = e.actor!
                    const turn = gameState.turnSerial ?? 0
                    if (!killTurn.current || killTurn.current.turn !== turn) {
                        killTurn.current = { turn, byActor: new Map() }
                    }
                    const byActor = killTurn.current.byActor
                    const count = (byActor.get(actor) ?? 0) + 1
                    byActor.set(actor, count)
                    streak = count
                    label = count > 1 ? `连斩 ×${count}` : '击杀'
                }
                const wushuang = heavyHits.has(target)
                // 非击杀的阵亡用魂散蝴蝶；击杀的四层演出（墨盘 + 金印 + 连杀字 + 刀光）在 killStrike 里成套叠
                if (!enemyKill) fxRef.current?.clipAt(at, DEATH_CLIP, 0)
                const firstBlood = enemyKill && !firstBloodDone.current
                if (firstBlood) firstBloodDone.current = true
                void fxRef.current?.killStrike({
                    from: enemyKill ? panelPoint(e.actor!) : null,
                    at,
                    streak: enemyKill ? streak : undefined,
                    firstBlood,
                    label: wushuang ? `无双 · ${label}` : label,
                    tone: wushuang ? 'wushuang' : 'kill',
                    // 武将完成击杀时亮出击杀者原画；非击杀的阵亡不放
                    art: enemyKill && e.actor !== undefined ? artOf(generals[e.actor]) : undefined,
                })
                setFx({ kind: 'hit', target, from: e.actor, key: now })
                sfx('damage')
                handledFx = true
                continue
            }
            if (e.kind === 'damage') {
                const at = target >= 0 ? panelPoint(target) : null
                if (at) {
                    const weapon = lastWeapon.current
                    if (batchSource === 'skill') {
                        // 技能伤害：评审保留的「半月斬」
                        fxRef.current?.inkClip({ key: 'crescentCut', at })
                        void fxRef.current?.hit(at, 'damage')
                    } else if (weapon) {
                        // 持武器打出的杀：落点直接放武器本身的动作（诸葛连弩溅火星、青龙刀龙形…）
                        fxRef.current?.clipAt(at, weapon, 0)
                        void fxRef.current?.hit(at, 'damage', flavorOf(lastCardName.current))
                    } else {
                        // 其它来源的伤害：QS 的红色裂口垫在命中贴图之下，也有「受伤」的形
                        fxRef.current?.clipAt(at, DAMAGE_CLIP, 0)
                        void fxRef.current?.hit(
                            at, 'damage', flavorOf(lastCardName.current), hitTextureOf(lastCardName.current))
                    }
                }
                // 属性、武器与来源只认作一次：一张火杀打出的连段伤害不至于每一段都是火焰/同一把刀
                lastCardName.current = undefined
                lastWeapon.current = undefined
                batchSource = null
                handledFx = true
                continue
            }
            // 防具把整张牌挡掉（藤甲挡普通杀/万箭、仁王盾挡黑杀）：牌不结算、也没有伤害事件，
            // 就在被打那名武将身上叠一版「无效」，旁边挂防具名的纸签说明是谁挡的
            if (e.kind === 'nullify') {
                const at = target >= 0 ? panelPoint(target) : null
                if (at) {
                    const armor = e.cardName ? cardNameOf(e.cardName) : undefined
                    // 仁王盾用评审保留的「鏡壁」，其余防具仍走通用「无效」
                    if (e.cardName === 'nioh_shield') fxRef.current?.inkClip({ key: 'mirrorWard', at })
                    else fxRef.current?.clipAt(at, NULLIFY_CLIP, 0)
                    if (armor) fxRef.current?.skillTag({ x: at.x + 76, y: at.y - 44 }, armor)
                }
                sfx('skill')
                handledFx = true
                continue
            }
            if (e.actor === undefined) continue
            // 响应阶段打出的牌（闪 / 决斗·南蛮·借刀杀人里的杀 / 救人的桃）：不走引导线，
            // 直接在打出者面板上放这组牌自己的帧；救人的桃落在被救者身上
            if (e.kind === 'respond' && e.cardName) {
                batchSource = 'card'
                const at = (target >= 0 ? panelPoint(target) : null) ?? panelPoint(e.actor)
                const clip = clipOfCard(e.cardName)
                if (at && clip) fxRef.current?.clipAt(at, clip, 0)
                sfx('play')
                handledFx = true
                continue
            }
            if (e.kind === 'use' && e.cardName) {
                const name = cardNameOf(e.cardName)
                batchSource = 'card'
                lastCardName.current = e.cardName
                // 杀类记下出手者当前武器：命中那一下放武器动作，没有武器就维持普通命中贴图
                lastWeapon.current = isSlashCard(e.cardName)
                    ? weaponClipOf(generals[e.actor]?.equip?.weapon?.name)
                    : undefined
                // 群体锦囊另有全桌扫过的 canvas 效果；有专用帧的牌只在正中放自己的动画
                const clip = clipOfCard(e.cardName) ?? clipOfDisplayName(name)
                if (!clip) fxRef.current?.aoeCast(name)
                // 【无懈可击】单独走一套：冷青光带 + 飞牌，反制无懈时界面再放全屏闪白与「反制」大字
                if (name === '无懈可击') {
                    const from = panelPoint(e.actor)
                    const to = target >= 0 ? panelPoint(target) : (fxRoot ? centerIn(fxRoot, fxRoot) : null)
                    if (from && to) {
                        void fxRef.current?.negateCast({ from, to, counter: e.counter === true })
                    }
                    setPlayBanner({
                        name: e.counter ? '反制 · 无懈可击' : '无懈可击',
                        key: Date.now(),
                        actor: e.actor,
                        variant: 'ticker',
                    })
                    sfx('skill')
                    handledFx = true
                    continue
                }
                castVisual(e.actor, target, name, lineToneOf(e.cardName), panelPoint, (() => {
                    const raw = e.actor === mySeat ? handOrigin.current : null
                    // 无论用不用都清掉：过期的手牌坐标一旦复用，飞牌会从错误位置起飞
                    handOrigin.current = null
                    const flight = raw && Date.now() - raw.at < 1200 ? raw : null
                    return { from: flight?.from, flight: flight ?? undefined, clip, center: true }
                })())
                // 延时锦囊与闪电：牌落在正中之后，再在目标面板上补一层 `-effect` 光环
                const delayed = DELAYED_EFFECT[e.cardName]
                if (delayed && target >= 0) {
                    const at = panelPoint(target)
                    if (at) fxRef.current?.clipAt(at, delayed, 900)
                }
                // 评审保留的牌面专属动效
                if (e.cardName === 'arrows') {
                    // 萬劍雨：万箭齐发
                    fxRef.current?.inkClip({ key: 'swordRain' })
                } else if (e.cardName === 'peach_garden') {
                    // 殘櫻飄落：桃园结义
                    fxRef.current?.inkClip({ key: 'sakuraFall' })
                } else if (e.cardName === 'iron_chain' && e.recast !== true) {
                    // 墨鎖：铁索连环横置（重铸不横置，不播）
                    for (const t of targets) {
                        const at = panelPoint(t)
                        if (at) fxRef.current?.inkClip({ key: 'inkChains', at, delay: 360 })
                    }
                }
                // 火杀 / 火攻：牌落到正中之后整屏扫一道火弧，先起爆再铺火
                if (e.cardName === 'fire_slash' || e.cardName === 'fire_attack') {
                    fxRef.current?.screenClip(FIRE_BOOM, 280, 'fire')
                    fxRef.current?.screenClip(FIRE_BURST, 380, 'fire')
                }
                // 装备牌没有正中帧：改在自己的装备条上贴一圈卡槽高亮（正中只留牌名横额）
                if (!clip && isEquipmentId(e.cardName)) {
                    const at = equipPoint(e.actor)
                    if (at) fxRef.current?.clipAt(at, EQUIP_LAND, 0)
                }
                sfx('play')
                // 有落桌逐帧素材的牌用顶部小播报（不抢正中动画）；没有素材的牌仍在正中宣牌名
                setPlayBanner({
                    name,
                    key: Date.now(),
                    actor: e.actor,
                    variant: clip ? 'ticker' : 'center',
                })
                handledFx = true
            } else if (e.kind === 'awaken') {
                batchSource = 'skill'
                const at = e.actor !== undefined ? panelPoint(e.actor) : (fxRoot ? centerIn(fxRoot, fxRoot) : null)
                const def = skillDefOf(e.skillName)
                fxRef.current?.awakenCast({
                    at: at ?? undefined,
                    label: def?.name ?? e.skillName,
                    art: e.actor !== undefined ? artOf(generals[e.actor]) : undefined,
                })
                sfx('skill')
                handledFx = true
            } else if (e.kind === 'skill' && e.skillName) {
                batchSource = 'skill'
                const def = skillDefOf(e.skillName)
                const name = def?.name ?? e.skillName
                const desc = def?.description ?? ''
                castVisual(e.actor, target, name, 'skill', panelPoint)
                // 技能横额压在牌名标签之上：牌名是小标签，技能才配书法大字
                const category = categoryOfSkillDesc(def?.description)
                if (category !== 'skill' || name.length <= 4) {
                    fxRef.current?.skillCalligraphy(name, category)
                }
                // ── 评审保留的 InkFX 技能动效 ──
                const center = fxRoot ? centerIn(fxRoot, fxRoot) : null
                if (name === '设伏') {
                    // 天羅地網：设伏的无效效果（落在被无效的牌所在牌桌中央）
                    const at = center ?? (target >= 0 ? panelPoint(target) : null)
                    if (at) fxRef.current?.inkClip({ key: 'heavenNet', at })
                } else if (/封锁|无效|不能使用|不能打出|无法使用|不能响应/.test(desc)) {
                    // 十字劍氣：技能封锁 / 令牌无效类技能
                    const at = (target >= 0 ? panelPoint(target) : null) ?? panelPoint(e.actor)
                    if (at) fxRef.current?.inkClip({ key: 'crossSlash', at })
                }
                if (/观看/.test(desc)) {
                    // 星斗：观星类技能（技能描述含“观看”）
                    const at = panelPoint(e.actor)
                    if (at) fxRef.current?.inkClip({ key: 'starChart', at })
                }
                sfx('skill')
                handledFx = true
            }
        }
        fxHandled.current = handledFx
    }, [gameState.fx])

    useEffect(() => {
        const latest = log[log.length - 1]
        // 日志只保留最近 50 条，用时间戳+文本判断是否有新条目
        const logKey = latest ? `${latest.timestamp}|${latest.text}` : ''
        if (!latest || logKey === lastLogKey.current) return
        lastLogKey.current = logKey
        // 同一动作已由结构化事件播放过，不再重复处理
        if (fxHandled.current) {
            fxHandled.current = false
            return
        }
        // 拼点亮牌对比：日志形如「【A】与【B】拼点：7 vs 9，赢」「【技能】公开拼点：A（7）对【B】（9），A赢」，
        // 没有结构化动效，直接在正中宣一句，双方点数与胜负不必翻日志
        const pinAt = latest.text.indexOf('拼点：')
        if (pinAt >= 0 && latest.text.startsWith('【')) {
            setPlayBanner({ name: `拼点 ${latest.text.slice(pinAt + 3)}`, key: Date.now() })
            sfx('play')
            return
        }
        // 日志只负责补充结构化动效；语义信息由写入边界生成的 meta 提供
        const meta = latest.meta
        if (!meta) return
        const logRoot = fxRef.current?.root()
        const logPoint = logRoot ? makePointCache(logRoot) : () => null
        const logEquipPoint = (i: number): Pt | null => {
            if (!logRoot) return null
            const zone = logRoot.closest('.game-main')
                ?.querySelector(`[data-general-index="${i}"] .general-equip-zone`)
            return zone ? centerIn(zone as Element, logRoot) : null
        }
        if (meta.visual === 'use' && meta.actorSeat !== undefined && meta.cardName) {
            const target = meta.targetSeats?.[0] ?? -1
            setFx({ kind: 'pointer', target, from: meta.actorSeat, card: meta.cardName, key: Date.now() })
            const clip = clipOfDisplayName(meta.cardName)
            if (!clip) fxRef.current?.aoeCast(meta.cardName)
            castVisual(meta.actorSeat, target, meta.cardName, lineToneOf(meta.cardName), logPoint, { center: true, clip })
            // 装备（日志路径的「装备了X」）同样把卡槽高亮贴到自己的装备条上
            if (!clip && isEquipmentId(cardIdOfDisplayName(meta.cardName))) {
                const at = logEquipPoint(meta.actorSeat)
                if (at) fxRef.current?.clipAt(at, EQUIP_LAND, 0)
            }
            sfx('play')
            setPlayBanner({
                name: meta.cardName,
                key: Date.now(),
                actor: meta.actorSeat,
                variant: clip ? 'ticker' : 'center',
            })
            return
        }
        if (meta.flags?.includes('awaken') && meta.actorSeat !== undefined) {
            const def = skillDefOf(meta.skillName)
            fxRef.current?.awakenCast({
                at: logPoint(meta.actorSeat) ?? undefined,
                label: def?.name ?? meta.skillName,
                art: artOf(generals[meta.actorSeat]),
            })
            setFx({ kind: 'pointer', target: -1, from: meta.actorSeat, card: meta.skillName, key: Date.now() })
            sfx('skill')
            return
        }
        if (meta.visual === 'skill' && meta.actorSeat !== undefined && meta.skillName) {
            const target = meta.targetSeats?.[0] ?? -1
            setFx({ kind: 'pointer', target, from: meta.actorSeat, card: meta.skillName, key: Date.now() })
            castVisual(meta.actorSeat, target, meta.skillName, 'skill', logPoint)
            sfx('skill')
            return
        }
        if (meta.visual === 'damage') {
            const target = meta.targetSeats?.[0] ?? -1
            if (target >= 0) {
                setFx({ kind: 'hit', target, key: Date.now() })
                const at = logPoint(target)
                if (at) {
                    void fxRef.current?.hit(
                        at, 'damage', flavorOf(lastCardName.current), hitTextureOf(lastCardName.current))
                }
                lastCardName.current = undefined
                sfx('damage')
            }
            return
        }
        // 判定：牌面只在日志里，取得到花色点数就翻一张真牌；取不到（只写“判定红色”）就不翻
        const judge = parseJudge(latest.text)
        if (judge) {
            const seat = judge.seatName
                ? generals.findIndex((g) => (getGeneralById(g.generalId)?.name ?? g.generalId) === judge.seatName)
                : -1
            const at = seat >= 0 ? logPoint(seat) : null
            if (at) {
                fxRef.current?.judgeReveal({ x: at.x, y: at.y - 52 }, judge)
                const isBaguaJudge = judge.judgeName === '八卦阵' || judge.judgeName === '八阵'
                // 八卦陣：发动八卦阵判定时在判定者身上展开法阵
                if (isBaguaJudge) fxRef.current?.inkClip({ key: 'baguaArray', at })
                // 判定好坏：翻牌落定之后补一枚勾/叉；延时锦囊再在正中宣一句「赢 / 没赢」。
                // 表里没有的技能不给勾叉（见 judge-verdict），宁可不动也不误判
                const verdict = judgeVerdict(judge.judgeName, judge.suit, judge.value)
                if (verdict) {
                    fxRef.current?.clipAt(
                        { x: at.x + 82, y: at.y - 40 }, verdict === 'good' ? JUDGE_GOOD : JUDGE_BAD, 600)
                    // 五行輪轉：八卦阵判定生效（判红视为出闪）
                    if (isBaguaJudge && verdict === 'good') {
                        fxRef.current?.inkClip({ key: 'fiveElementWheel', at, delay: 620 })
                    }
                    const center = logRoot ? centerIn(logRoot, logRoot) : null
                    if (center && isDelayedJudge(judge.judgeName)) {
                        fxRef.current?.clipAt(
                            { x: center.x, y: center.y - 64 },
                            verdict === 'good' ? JUDGE_WIN : JUDGE_LOSE, 900)
                    }
                }
                sfx('judge')
                return
            }
        }
        // 濒死：日志里是「【A】进入濒死状态！」，在求助者身上落一束救援光柱
        // （只认紧随武将名之后的濒死，避免把「可发动【遗计】（濒死）」这类技能提示当成濒死）
        const dyingText = /^【(.+?)】(?:进入)?濒死/.exec(latest.text)
        if (dyingText) {
            const seat = generals.findIndex(
                (g) => (getGeneralById(g.generalId)?.name ?? g.generalId) === dyingText[1])
            const at = seat >= 0 ? logPoint(seat) : null
            if (at) {
                fxRef.current?.clipAt(at, REVIVE_CLIP, 0)
                sfx('heal')
                return
            }
        }
        // 技能结算明细：没有结构化事件，只在发动者面板旁挂一枚纸签，
        // 让「这一下是某个技能带来的」不用翻日志也能看见；发声交给结构化 skill 事件，这里不出声
        if (meta.skillDetail && meta.skillName && meta.actorSeat !== undefined) {
            const at = logPoint(meta.actorSeat)
            if (at) {
                fxRef.current?.skillTag({ x: at.x + 92, y: at.y - 48 }, meta.skillName)
                // 五行輪：设伏发动（结束阶段扣置伏兵 / 记录牌名）
                if (meta.skillName === '设伏' && /扣置|记录牌名/.test(latest.text)) {
                    fxRef.current?.inkClip({ key: 'fiveElements', at })
                }
            }
        }
    }, [log])

    useEffect(() => {
        if (!fx) return
        const timer = setTimeout(() => setFx(null), 900)
        return () => clearTimeout(timer)
    }, [fx?.key])

    return fx
}
