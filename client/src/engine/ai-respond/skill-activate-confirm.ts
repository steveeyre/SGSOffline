/**
 * 技能发动确认的 AI 取值：这个技能要不要发动、要付哪几张牌作代价。按技能 id 分节，是 AI 响应侧最大的一块。
 *
 * 依赖从 `./deps` 取（见该文件里的活绑定），本文件不自己 import 结算层。
 */
import { zhimengTarget } from './shared'
import { aliveEnemies, equippedCards, equipCardValue, isDodge, isEnemy, isPeach, isSlash, lowestValueCardsWithEquip, myGenerals } from './deps'
import { keepValue, staticKeepValue } from '../ai-keep-context'
import { knownHand } from '../ai-memory'
import { effectiveDamage, damageSeverity, damageTriggerValue } from '../ai-damage'
import { slashNature } from '../ai-forecast'
import { isWeak } from '../ai-policy'
import { damageBackfire } from '../ai-synergy'
import { focusMargin, tauntPresetOf } from '../ai-taunt'
import { hongyuanPicks, hongyuanShouldActivate, jijiangOwnerChoice, jijiangVictimChoice, pickDimengPair, pickFankuiTransferCardId, planTuxi } from '../ai-respond-helpers'
import { findRennengLord, pickDinganFollowUpChoice, pickFuningPlan, pickTianxiangTarget, rennengSlotRanking, stealableEquipSlots } from '../general-playbook'
import { pickSkillOption } from '../ai-skill-option'
import { xiahuiLocksCard } from '../game-actions/legal-gates'
import { getCentralCards, kingdomOf } from '../game-actions/base'
import { isLordRole } from '../lord-role'
import { chengxiangAiPlan } from '../game-actions/caochong-sp-skills'
import { getAttackRange, getHandLimit } from '../game-state'
import { getGeneralById } from '../generals'
import { cardNameLengthOf } from '../card-name-length'
import type { PendingContext } from '../pending-context'
import { generalHasSkillMaybe as knowsSkill } from '../skill-state'
import { BasicCardName, CardCategory, CardSuit, EQUIP_SLOT_ORDER, EquipmentCardName, EquipSlot, SeatRole, TrickCardName } from 'sgsoffline-shared'
import type { Card, GameState } from 'sgsoffline-shared'

/** 技能询问（SKILL_ACTIVATE_CONFIRM）：按 skillId 逐条给出 confirm/decline 与附带参数 */
export function respondSkillActivateConfirm(
    state: GameState,
    playerId: string,
    ctx: PendingContext,
    targetIndex: number,
    payload: any,
): void {
    const self = state.generals[targetIndex]
    const skillId = (ctx.skillId as string) ?? ''
    // 默认放弃；下列分支只在确有收益时改为 confirm
    payload.action = 'decline'

    // 先谋（SP郭嘉）：阳看牌堆顶并获得（牌堆非空即可），阴需要有手牌的敌人供弃牌
    if (skillId === 'guojia_sp_xianmou') {
        if (!self?.alive) return
        if (ctx.guojia_sp_xianmou_form === 'yin') {
            const hasFoeHand = state.generals.some((g) => g.alive && g !== self
                && isEnemy(state, g, playerId) && g.hand.length > 0)
            payload.action = hasFoeHand ? 'confirm' : 'decline'
        } else {
            payload.action = state.deck.length > 0 ? 'confirm' : 'decline'
        }
        return
    }

    // 张昌蒲·严教：给自己人分牌；没有队友时不给敌方送牌
    if (skillId === 'zhangchangpu_yanjiao') {
        if (!self?.alive) return
        const cands = ((ctx as any).targetCandidates as number[] | undefined) ?? []
        const allies = cands.filter((i) => {
            const g = state.generals[i]
            return !!g?.alive && g !== self && !isEnemy(state, g, playerId)
        })
        const pick = allies.sort((a, b) => state.generals[a].hand.length - state.generals[b].hand.length)[0]
        if (pick !== undefined) {
            payload.action = 'confirm'
            payload.targetIndices = [pick]
        }
        return
    }

    // 谋陆逊
    if (skillId === 'luxun_mou_junmou') {
        if (self?.alive && self.hand.length > 0
            && state.generals.some((g) => g.alive && g !== self)) payload.action = 'confirm'
        return
    }
    if (skillId === 'luxun_mou_junmou_option') {
        if (!self?.alive) return
        payload.action = self.hand.length <= 2 ? 'draw2' : 'draw1'
        return
    }
    if (skillId === 'luxun_mou_junmou_targets') {
        if (!self?.alive) return
        const cands = ((ctx as any).targetCandidates as number[] | undefined) ?? []
        const pool = cands.map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g !== self && !g.chained)
        const foes = pool.filter(({ g }) => isEnemy(state, g!, playerId))
        const pick = (foes.length > 0 ? foes : pool)
            .sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
        if (pick) {
            payload.action = 'confirm'
            payload.targetIndices = [pick.i]
        }
        return
    }
    if (skillId === 'luxun_mou_zhanyan_target') {
        if (!self?.alive) return
        const cands = ((ctx as any).targetCandidates as number[] | undefined) ?? []
        const foes = cands.filter((i) => {
            const g = state.generals[i]
            return !!g?.alive && isEnemy(state, g, playerId)
        })
        const picks = foes.length > 0 ? foes : cands.slice(0, 1)
        if (picks.length > 0) {
            payload.action = 'confirm'
            payload.targetIndices = picks
        }
        return
    }
    if (skillId === 'luxun_mou_zhanyan_pick') {
        if (!self?.alive) return
        const cands = ((ctx as any).candidateCardIds as string[] | undefined) ?? []
        payload.action = 'confirm'
        payload.cardIds = cands.filter((id) => self.hand.some((c) => c.id === id))
        return
    }

    // 新五将（乱斗池）
    if (skillId === 'chenlin_mou_zhuanwen') {
        const opts = ((ctx as any).options as Array<{ action?: string }> | undefined) ?? []
        const pick = opts.find((o) => o.action && o.action !== 'decline')
        if (self?.alive && pick) payload.action = pick.action!
        return
    }
    if (skillId === 'chenzhi_quanshi') {
        const qs = (ctx.chenzhi_quanshi_use as { yang?: boolean; x?: number } | undefined)
        if (!self?.alive || !qs) return
        if (qs.yang) payload.action = 'activate'
        else if (self.hand.length + Object.values(self.equip ?? {}).filter(Boolean).length > (qs.x ?? 1) + 1) payload.action = 'activate'
        return
    }
    if (skillId === 'chenzhi_chouxi') {
        const opts = ((ctx as any).options as Array<{ action?: string }> | undefined) ?? []
        const pick = opts.find((o) => (o.action ?? '').startsWith('use:'))
        if (self?.alive && pick) payload.action = pick.action!
        return
    }
    if (skillId === 'guanyu_mou_weishi') {
        const w = ctx.guanyu_mou_weishi_use as { kind?: string; ownerIndex?: number; userIndex?: number } | undefined
        if (!self?.alive || !w) return
        if (w.kind === 'invalidate') {
            if (self.hand.length > 0) payload.action = 'confirm'
            return
        }
        const wy = w as { ownerIndex?: number; userIndex?: number }
        const target = state.generals[wy.ownerIndex ?? -1]
        if (target?.alive) payload.action = 'confirm'
        return
    }
    if (skillId === 'guanyu_mou_juao') {
        if (!self?.alive) return
        const opts = ((ctx as any).options as Array<{ action?: string }> | undefined) ?? []
        if (opts.some((o) => o.action === 'slash')) payload.action = 'slash'
        else {
            const pick = opts.find((o) => (o.action ?? '').startsWith('trick:'))
            if (pick?.action) payload.action = pick.action
        }
        return
    }
    if (skillId === 'luotong_mou_juce') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    if (skillId === 'luotong_mou_kangming') {
        const opts = ((ctx as any).options as Array<{ action?: string }> | undefined) ?? []
        if (self?.alive && opts.some((o) => o.action === 'draw2')) payload.action = 'draw2'
        else if (self?.alive && opts.some((o) => o.action === 'show')) payload.action = 'show'
        return
    }
    // 邀作：被询问的其他角色——队友就交牌，敌方不交
    if (skillId === 'chenlin_mou_yaozuo') {
        const yzOwner = state.generals[(ctx.chenlin_mou_yaozuo_ownerIndex as number | undefined) ?? -1]
        const hasCard = !!self && (self.hand.length > 0 || Object.values(self.equip ?? {}).some(Boolean))
        if (self?.alive && yzOwner?.alive && !isEnemy(state, yzOwner, playerId) && hasCard) payload.action = 'confirm'
        return
    }

    // 问卦（徐氏）：己方角色（含徐氏本人）有牌就交给徐氏；敌方角色不给。
    if (skillId === 'xushi_wengua') {
        if (!self?.alive) return
        const wgHolder = state.generals[(ctx.xushi_holder_index as number) ?? -1]
        const wgHasCard = self.hand.length > 0 || Object.values(self.equip ?? {}).some(Boolean)
        if (wgHolder?.alive && !isEnemy(state, wgHolder, playerId) && wgHasCard) payload.action = 'confirm'
        return
    }
    // 问卦置顶/置底：默认置底，避免把牌立刻送回牌堆顶给下一手摸走。
    if (skillId === 'xushi_wengua_place') {
        if (self?.alive) payload.action = 'bottom'
        return
    }
    // 伏诛（徐氏）：对敌方男性角色结束阶段依次用牌堆中的【杀】，纯收益。
    if (skillId === 'xushi_fuzhu') {
        if (!self?.alive) return
        const fzTarget = state.generals[(ctx.xushi_fuzhu_target as number) ?? -1]
        if (fzTarget?.alive && isEnemy(state, fzTarget, playerId)) payload.action = 'confirm'
        return
    }
    // 惩凶（张布）：有牌数不小于 X 的其他角色就发动。
    if (skillId === 'zhangbu_chengxiong') {
        if (!self?.alive) return
        const cxX = Number(ctx.zhangbu_chengxiong_x ?? 1)
        const cxHasTarget = state.generals.some((g) => g.alive && g !== self
            && g.hand.length + Object.values(g.equip ?? {}).filter(Boolean).length >= cxX)
        if (cxHasTarget) payload.action = 'confirm'
        return
    }
    if (skillId === 'zhangbu_chengxiong_discard') {
        if (!self?.alive) return
        const cxTarget = state.generals[(ctx.zhangbu_chengxiong_target as number) ?? -1]
        if (cxTarget?.alive && (cxTarget.hand.length > 0 || Object.values(cxTarget.equip ?? {}).some(Boolean))) {
            payload.action = 'confirm'
        }
        return
    }
    // 妄专（张布）：伤害来源/受伤角色为张布时摸一张并令当前回合角色本回合非锁定技失效；
    // 当前回合角色是己方且不是张布时会误伤队友，放弃。
    if (skillId === 'zhangbu_wangzhuan') {
        if (!self?.alive) return
        const wzCurrent = state.generals[state.activeGeneralIndex]
        if (!wzCurrent || wzCurrent === self || isEnemy(state, wzCurrent, playerId)) payload.action = 'confirm'
        return
    }
    // 奉贽（SP朱治）：对敌人优先令其弃两张牌（不足两张则交一张牌）；对己方只让其交一张牌。
    if (skillId === 'zhuzhi_sp_fengzhi') {
        if (!self?.alive) return
        const ejOpts = (ctx.options as { action: string }[] | undefined) ?? []
        const ejTarget = state.generals[(ctx.zhuzhi_sp_fengzhi_target as number) ?? -1]
        const ejEnemy = !!ejTarget?.alive && isEnemy(state, ejTarget, playerId)
        if (ejEnemy && ejOpts.some((o) => o.action === 'discard')) payload.action = 'discard'
        else if (ejOpts.some((o) => o.action === 'take')) payload.action = 'take'
        else if (ejOpts.length > 0) payload.action = ejOpts[0].action
        return
    }

    // 抑挫（仓慈）：对敌人获得其一张牌（2 牌差）；对己方不发动。
    if (skillId === 'cangci_yicuo') {
        if (!self?.alive) return
        const ycOpts = ((ctx.options as { action: string }[] | undefined) ?? []).map(o => o.action)
        const ycTarget = state.generals[(ctx.cangci_yicuo_target as number) ?? -1]
        if (ycTarget?.alive && isEnemy(state, ycTarget, playerId)) {
            if (ycOpts.includes('take')) payload.action = 'take'
            else if (ycOpts.includes('discard')) payload.action = 'discard'
        }
        return
    }
    // 清约（仓慈）：能发动时已满足弃 2 条件，防止伤害一律发动。
    if (skillId === 'cangci_qingyue') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 抑盈（董和）：对敌人挂用牌税，对己方将手牌调整至体力上限。
    if (skillId === 'donghe_yiying') {
        if (!self?.alive) return
        const yyOpts = ((ctx.options as { action: string }[] | undefined) ?? []).map(o => o.action)
        const yyTarget = state.generals[(ctx.donghe_yiying_target as number) ?? -1]
        if (yyTarget?.alive && isEnemy(state, yyTarget, playerId)) {
            payload.action = yyOpts.includes('tax') ? 'tax' : (yyOpts[0] ?? 'adjust')
        } else {
            payload.action = yyOpts.includes('adjust') ? 'adjust' : (yyOpts[0] ?? 'tax')
        }
        return
    }
    // 抚恤（董和）：回合结束角色为己方（含自己）就发动；给牌阶段默认给己方，敌方不给。
    if (skillId === 'donghe_fuxu') {
        if (!self?.alive) return
        const fxTarget = state.generals[(ctx.donghe_fuxu_target as number) ?? -1]
        const fxStage = String(ctx.donghe_fuxu_stage ?? 'ask')
        const fxAlly = !!fxTarget?.alive && !isEnemy(state, fxTarget, playerId)
        if (fxStage === 'give') {
            const fxHasCard = self.hand.length > 0 || Object.values(self.equip ?? {}).some(Boolean)
            if (fxAlly && fxTarget !== self && fxHasCard) payload.action = 'confirm'
            return
        }
        if (fxAlly) payload.action = 'confirm'
        return
    }

    // 绮胄（势贺齐）：标记“应机”牌并累积后续摸牌，有目标就发动
    if (skillId === 'heqi_shi_qizhou') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 督佐（势程普）：不因此技能获得牌后可令一名角色获得火【杀】，一律发动
    if (skillId === 'chengpu_shi_duzuo') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 蔽扦（势程普）：令敌方受伤角色弃牌至体力值并减伤最优；其次令自己弃牌减伤
    if (skillId === 'chengpu_shi_biqian') {
        if (!self?.alive) return
        const bqOpts = ((ctx.options as { action: string }[] | undefined) ?? []).map(o => o.action)
        const bqTarget = state.generals[(ctx.chengpu_shi_biqian_target as number) ?? -1]
        const bqTargetEnemy = !!bqTarget?.alive && isEnemy(state, bqTarget, playerId)
        if (bqTargetEnemy && bqOpts.includes('target')) payload.action = 'target'
        else if (bqOpts.includes('self')) payload.action = 'self'
        else if (bqOpts.includes('target')) payload.action = 'target'
        else if (bqOpts.includes('confirm')) payload.action = 'confirm'
        return
    }

    // 催进（乐就）：弃一张牌令【杀】/【决斗】伤害+1，被抵消/防止时还能摸二反伤；有牌就发动
    if (skillId === 'lejiu_cuijin' && self?.alive) {
        const hasCost = self.hand.length + Object.values(self.equip ?? {}).filter(Boolean).length > 0
        if (hasCost) payload.action = 'confirm'
        return
    }

    // 赋绘（徐妏）：先定牌类别再定牌名；两个选项都只看引擎 ctx.options（已按剩余牌名过滤）。
    if (skillId === 'xuwen_fuhui_category') {
        const catOpts = ((ctx.options as { action: string }[] | undefined) ?? [])
        const catPick = catOpts.find(o => o.action === 'trick') ?? catOpts[0]
        if (catPick) payload.action = catPick.action
        return
    }
    if (skillId === 'xuwen_fuhui_name' && self?.alive) {
        const nameOpts = ((ctx.options as { action: string }[] | undefined) ?? []).map(o => o.action)
        const hasFoeInRange = state.generals.some(g => g.alive && g !== self
            && isEnemy(state, g, playerId) && getAttackRange(self, g, state.generals).inRange)
        const namePick = (self.hp < self.maxHp ? nameOpts.find(a => a === 'peach') : undefined)
            ?? (hasFoeInRange ? nameOpts.find(a => a === 'attack') : undefined)
            ?? nameOpts.find(a => a === 'dismantle' || a === 'duel' || a === 'steal' || a === 'fire_attack')
            ?? nameOpts.find(a => a === 'draw_two' || a === 'peach_garden' || a === 'barbarians' || a === 'arrows' || a === 'iron_chain')
            ?? nameOpts[0]
        if (namePick) payload.action = namePick
        return
    }
    if (skillId === 'xuwen_fuhui_draw') {
        payload.action = 'confirm'
        return
    }

    // 指誓（吉平）：回合结束时纯收益（摸牌并获得“指”/摸剩余次数张牌），永远发动
    if (skillId === 'jiping_zhishi') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 吉占（王荣）：摸牌阶段改为翻牌累加点数；替代正常摸 2 张，通常值得发动
    if (skillId === 'wangrong_jizhan_draw') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 吉占续翻：点数和 ≤ 16 时继续（再翻一张爆 21 的风险低），否则见好就收
    if (skillId === 'wangrong_jizhan_choice') {
        if (self?.alive) {
            const zs = self.wangrongJizhanSum ?? 0
            payload.action = zs <= 16 ? 'continue' : 'stop'
        }
        return
    }
    // 吉占点数和 = 21：对敌人造成 1 点伤害是纯收益
    if (skillId === 'wangrong_jizhan_damage') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 丰姿（王荣）：弃一张同类型手牌换此牌额外结算一次，通常值得
    if (skillId === 'wangrong_fengzi') {
        if (self?.alive && self.hand.length >= 2) payload.action = 'confirm'
        return
    }
    // 赋颂（王荣）：死亡时给体力上限更大的角色传技，队友优先吃吉占、敌人给丰姿
    if (skillId === 'wangrong_fusong') {
        payload.action = 'confirm'
        return
    }
    if (skillId === 'wangrong_fusong_choice') {
        if (self?.alive) payload.action = 'jizhan'
        return
    }
    // 秘备（王凌）：对方选择收回/换“密”——手里有牌就收回重扣（避免被对方按明牌压点）
    if (skillId === 'wangling_mibei_target_choice' || skillId === 'wangling_mibei_owner_choice') {
        if (!self?.alive) return
        const opts = ((ctx.options as { action: string }[] | undefined) ?? []).map(o => o.action)
        payload.action = self.hand.length > 0 && opts.includes('reclaim') ? 'reclaim' : 'replace'
        return
    }
    // 才鉴（辛宪英）：按候选顺序逐次猜（错了引擎会再问下一轮），保证最终猜中
    if (skillId === 'xinxianying_caijian_owner_guess') {
        const opts = ((ctx.options as { action: string }[] | undefined) ?? []).map(o => o.action)
        if (opts.length > 0) {
            const t = Number(ctx.xinxianying_caijian_try ?? 0)
            payload.action = opts[t % opts.length]
        }
        return
    }
    // 诫节（辛宪英）：给敌人选“造成伤害后弃牌”（压其爆发），给自己/队友选“受伤后摸牌”
    if (skillId === 'xinxianying_jieji_mode') {
        if (!self?.alive) return
        const jjTarget = state.generals[Number((ctx as any).xinxianying_jieji_target ?? -1)]
        payload.action = jjTarget?.alive && isEnemy(state, jjTarget, playerId) ? 'deal' : 'take'
        return
    }

    // 称象（SP曹冲）：摸一张已经到手（不可拒绝），要不要再弃牌换「取消目标」。
    // 只在能凑出算式、且代价不超过两张小牌时才弃；算式与具体牌一起提交。
    if (skillId === 'caochong_shu_chengxiang') {
        const cxValue = Number(ctx.caochong_shu_chengxiang_value ?? 0)
        const cxPlan = cxValue > 0 && self?.alive ? chengxiangAiPlan(self, cxValue) : null
        if (!cxPlan) return
        if (cxPlan.cardIds.length > 2) return
        payload.action = 'calc'
        payload.expr = cxPlan.expr
        payload.cardIds = cxPlan.cardIds
        return
    }

    // 刚烈（夏侯惇 标/界）：受到伤害后的判定反击——不耗牌、不耗血，判定不为红桃就让来源
    // 「弃两张牌或受 1 点伤害」。发动永远不亏，落进默认 decline 就是白放一次伤害：
    // 100 局探针里 178 次询问放弃 38 次（21.3%），没有一条能给出代价解释。
    // 例外：标刚烈逼的是「伤害来源」，来源可能是被【万箭齐发】波及的队友——逼队友弃牌
    // 等于自损，按来源阵营分流（`_skill-confirm-policy` 的「伤害来源是队友，不逼队友弃牌」）。
    // 界刚烈的判定对象是自己选的（ctx 里没有来源），照旧永远发动。
    if (skillId === 'xiahoudun_ganglie' || skillId === 'xiahoudun_jing_ganglie') {
        if (!self?.alive) return
        if (skillId === 'xiahoudun_ganglie') {
            const glAttacker = state.generals[Number(ctx.attackerGeneralIndex ?? -1)]
            if (glAttacker?.alive && !isEnemy(state, glAttacker, playerId)) return
        }
        payload.action = 'confirm'
        return
    }

    // 殷鉴（界程普）：有 ≥2 张牌不因使用或打出一次进弃牌堆，摸一张是纯收益，永远发动
    if (skillId === 'chengpu_jie_yinjian') {
        if (self?.alive) payload.action = 'accept'
        return
    }

    // 自守（刘表）：摸牌堆里同花色点数的牌一次全拿，代价是本回合不能对其他角色用牌。
    // n≥2 稳赚；n=1 只在手里已没牌可打时才换。
    if (skillId === 'liubiao_zishou') {
        if (!self?.alive) return
        const zsSuit = ctx.liubiao_zishou_suit as CardSuit | undefined
        const zsValue = Number(ctx.liubiao_zishou_value ?? 0)
        const zsCount = zsSuit === undefined
            ? 0
            : state.deck.filter(c => c.suit === zsSuit && c.value === zsValue).length
        if (zsCount >= 2 || (zsCount === 1 && self.hand.length <= 1)) payload.action = 'confirm'
        return
    }

    // 宗室（刘表）：本回合自己的伤害被防止，换判定/弃牌两阶段重铸（顺带不按上限弃牌）。
    // 只在残血或手牌溢出（本来就要弃牌）时发动——别为两次重铸丢掉整回合的输出。
    if (skillId === 'liubiao_zongshi') {
        if (!self?.alive) return
        if (self.hp <= 2 || self.hand.length > self.hp) payload.action = 'confirm'
        return
    }

    // 筑围（陆抗）：判定牌生效后获得此牌，纯收益；后续的 lukang_zhuwei_buff 是给当前回合角色
    // 加杀上限与手牌上限，可能帮到敌方，保持默认 decline，不在此一并放行。
    if (skillId === 'lukang_zhuwei') {
        if (self?.alive) payload.action = 'confirm'
        return
    }

    // 修好（邓芝）：每回合限一次，可防止这次伤害，换「伤害来源摸两张」——收益归**伤害来源**，
    // 不是归自己。所以只在伤害来源属于自方时放行；敌方打我，只有这一下会让我倒下才值得拿两张牌换命。
    if (skillId === 'dengzhi_xiuhao') {
        const xhAttacker = state.generals[(ctx.dengzhi_xiuhao_attackerIndex as number) ?? -1]
        const xhTarget = state.generals[(ctx.dengzhi_xiuhao_targetIndex as number) ?? -1]
        const xhAmount = (ctx.dengzhi_xiuhao_amount as number) || 1
        if (!self?.alive || !xhAttacker || !xhTarget) return
        const xhFriendly = xhAttacker.faction === self.faction
        const xhLethal = xhTarget.hp - xhAmount <= 0
        // 自方造成或自方承受：两张牌补给自方是正收益，唯一例外是这笔伤害本来能打死敌方。
        if (xhFriendly && !(xhTarget.faction !== self.faction && xhLethal)) {
            payload.action = 'confirm'
            return
        }
        // 敌方造成且会让我倒下：这时防住比让敌方摸两张更值。
        if (!xhFriendly && xhTarget.faction === self.faction && xhLethal) payload.action = 'confirm'
        return
    }

    // 行殇（曹婴）：其他角色死亡时获得其所有牌。纯收益，目标由引擎的 ctx 给出，不需要 AI 附参。
    if (skillId === 'caoying_xingshang') {
        if (self?.alive) payload.action = 'confirm'
        return
    }

    // 绝情（界张春华）：弃置伤害来源与受伤害角色各一张——只有能弃到敌方的牌时才值得发动
    if (skillId === 'zhangchunhua_jueqing') {
        const jqSrcIdx = ctx.zhangchunhua_jueqing_sourceIndex as number | undefined
        const jqVictimIdx = ctx.zhangchunhua_jueqing_victimIndex as number | undefined
        const jqSrc = jqSrcIdx === undefined ? undefined : state.generals[jqSrcIdx]
        const jqVictim = jqVictimIdx === undefined ? undefined : state.generals[jqVictimIdx]
        const jqEnemyOther = [jqSrc, jqVictim].find((g) => !!g && g !== self && g.faction !== self.faction)
        const jqEnemyHasCard = !!jqEnemyOther
            && (jqEnemyOther.hand.length > 0 || Object.values(jqEnemyOther.equip).some(Boolean))
        if (jqEnemyHasCard) payload.action = 'confirm'
        return
    }
    // 契心（刘瑾刘佩）：不因此技能使用基本牌或一次摸两张时，可再摸两张。handler 直接 draw 2。
    if (skillId === 'liujinliupei_qixin') {
        if (self?.alive) payload.action = 'confirm'
        return
    }

    // 天妒（郭嘉 / 界郭嘉 / 戏志才）：判定牌生效后获得此牌，纯收益、无代价，
    // 手牌溢出也只是「多一张可选再弃」，放弃这张等于白丢。12 局自对弈里 7 次询问全部 decline。
    if (skillId === 'guojia_tiandu' || skillId === 'guojia_jie_tiandu' || skillId === 'xizhicai_tiandu') {
        if (self?.alive) payload.action = 'confirm'
        return
    }

    // 兴作（阮瑀）：手里有牌、牌堆够三张就发（看牌堆底换牌；本回合结束阶段还多一次全手牌替换）
    if (skillId === 'ruanyu_xingzuo') {
        if (self?.alive && state.deck.length >= 3 && self.hand.length > 0) payload.action = 'confirm'
        return
    }

    // 弘雅（星诸葛瑾）：敌方的牌指向自己时发动（令其无效）；队友的牌不拦
    if (skillId === 'zhugejin_xing_hongya') {
        const hu = ctx.zhugejin_xing_hongya_use as { playerId: string } | undefined
        const huUser = hu ? state.generals.find((g) => g.playerId === hu.playerId) : undefined
        if (self?.alive && huUser && isEnemy(state, huUser, playerId)) payload.action = 'confirm'
        return
    }
    // 笔心（张芝）：声明还没用过的类别（基本牌优先，杀/桃/酒是最容易用出去的转化出口）
    if (skillId === 'zhangzhi_bixin' && self?.alive) {
        const bxOptions = (ctx.options as { action: string }[] | undefined) ?? []
        const declared = self.bixinDeclared ?? []
        const order = ['basic', 'trick', 'equip']
        const free = order
            .map(a => bxOptions.find(o => o.action === a))
            .find(o => !!o && !declared.includes(
                o.action === 'basic' ? CardCategory.BASIC
                    : o.action === 'trick' ? CardCategory.TRICK : CardCategory.EQUIPMENT))
        if (free) payload.action = free.action
        return
    }
    // 笔心：转化目标——受伤补【桃】，否则打【杀】；【酒】不主动选（浪费整类手牌）
    if (skillId === 'zhangzhi_bixin_basic' && self?.alive) {
        payload.action = self.hp < self.maxHp ? 'peach' : 'slash'
        return
    }

    // 踏浪（王浚）：与「手牌比你多 1 张」的角色交换手牌，可重复。每换一次净增一张，
    // 但代价是把自己这手牌交给对方——所以优先换队友；只在手牌平均价值很低（全是废牌）
    // 时才愿意跟敌人换，避免白送桃/闪/无懈。
    if (skillId === 'wangjun_talang_use') {
        if (!self?.alive) return
        const myIdx = state.generals.indexOf(self)
        const tlPool = state.generals.filter((g, i) =>
            g.alive && i !== myIdx && g.hand.length === self.hand.length + 1)
        if (tlPool.length === 0) return
        const tlAlly = tlPool.some((g) => !isEnemy(state, g, playerId))
        const tlAvg = self.hand.length === 0
            ? 0
            : self.hand.reduce((sum, c) => sum + keepValue(c), 0) / self.hand.length
        if (tlAlly || tlAvg <= 55) payload.action = 'talang_yes'
        return
    }

    // 神君（族荀淑）：把手里同名的手牌记为“神君”——这一步不花牌，只是登记一个转化出口。
    // 登记本身零成本：牌留在手里，只有真去发动【神君】时才一起折掉，而发动与否由出牌阶段的
    // 报价与选项评分把关。所以这里一律登记（好牌也登记：牌名本身就是个好出口），
    // 不再用「平均 ≤62 才登记」把好牌挡在外面——那样整条技能长期没牌可折。
    if (skillId === 'xunshu_zu_shenjun') {
        if (!self?.alive) return
        const sjIds = ctx.xunshu_zu_shenjun_ids ?? []
        const sjCards = sjIds
            .map((id) => self.hand.find((c) => c.id === id))
            .filter((c): c is Card => !!c)
        if (sjCards.length === 0) return
        payload.action = 'confirm'
        return
    }

    // 烈刃（界祝融）：使用【杀】指定目标后与其拼点。赢则获得其一张牌，没赢只是交换拼点的牌，
    // 牌数不亏，所以有手牌就发动。
    if (skillId === 'zhurong_lierend') {
        if (self?.alive && self.hand.length > 0) payload.action = 'confirm'
        return
    }

    // 济乡（闪甄姬）：替队友视为一张基本牌，自己弃一摸一、还给【称贤】加次数——净赚。
    // 替敌人挡刀没有意义，所以只在被帮助者不是敌人时发动。
    if (skillId === 'zhenji_shan_jixiang_ask') {
        const jxTarget = state.generals[Number(ctx.zhenji_shan_jixiang_target ?? -1)]
        if (self?.alive && jxTarget?.alive && !isEnemy(state, jxTarget, playerId)) payload.action = 'accept'
        return
    }

    // 带选项的技能不在 switch 之外提前收口：焰靖 / 勤慎 这类「既给 options、又在 switch 里有专属分支」
    // 的技能，一旦在这里先 return，下面 900 行的专属分支就永远执行不到（实测两者零触发）。
    // 现在顺序反过来——switch 里登记过的技能由分支决定，只有走到 default 的才回落到选项打分。

    // 清忠（鲁芝）：白摸两张，代价是本阶段结束时要和手牌最少的人换手牌。
    // 自己就是（并列）手牌最少的人时不换，纯赚；否则只在「最少的人是队友」时发，
    // 等于把牌送给队友，而不是喂给敌人。
    if (skillId === 'luzhi_qingzhong') {
        const qzOthers = state.generals.filter((g) => g.alive && g !== self)
        if (self?.alive && qzOthers.length > 0) {
            const qzMin = Math.min(...qzOthers.map((g) => g.hand.length))
            const qzAllyAtMin = qzOthers.some((g) => g.hand.length === qzMin && !isEnemy(state, g, playerId))
            if (self.hand.length <= qzMin || qzAllyAtMin) payload.action = 'confirm'
        }
        return
    }
    // 锦帆（星甘宁）：弃牌阶段把多余花色置“铃”，有手牌就发
    if (skillId === 'xingganning_jinfan') {
        if (self?.alive && self.hand.length > 0) payload.action = 'confirm'
        return
    }
    // 观星（诸葛亮）：看牌堆顶并调整顺序，牌堆有牌就发
    if (skillId === 'zhugeliang_guanxing') {
        if (self?.alive && state.deck.length > 0) payload.action = 'confirm'
        return
    }
    // 领戍（谋淳于琼）：白拿一张本回合进弃牌堆的牌
    if (skillId === 'chunyuqiong_mou_lingshu') {
        if (self?.alive && getCentralCards(state).length > 0) payload.action = 'confirm'
        return
    }
    // 擅专（曹爽）：①白压一张牌进判定区；②白摸一张，都发
    if (skillId === 'caoshuang_shanzhuan' || skillId === 'caoshuang_shanzhuan_end') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 劝封（羊徽瑜）：其他角色死亡时白拿技能并回血，发
    if (skillId === 'yanghuiyu_quanfeng_death') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 横征（界董卓）：放弃摸两张，换每名其他角色区域内各一张 —— 能拿两队（≥2 人）才划算
    if (skillId === 'dongzhuo_hengzheng') {
        const hzPickable = state.generals.filter((g) => g.alive && g !== self
            && (g.hand.length > 0 || equippedCards(g).length > 0 || g.judgeZone.length > 0))
        if (self?.alive && hzPickable.length >= 2) payload.action = 'confirm'
        return
    }
    // 突袭（界张辽）：摸牌阶段结束时弃废牌换敌人手里的牌，手牌富余且有敌人持牌才发动
    if (skillId === 'zhangliao_jie_tuxi') {
        const txFoes = state.generals.filter((g) => g.alive && g !== self
            && isEnemy(state, g, playerId) && g.hand.length > 0)
        if (self?.alive && self.hand.length >= 2 && txFoes.length > 0) payload.action = 'confirm'
        return
    }
    // 流矢②（曹性）：受伤后令当前回合角色本回合手牌上限-1，只对敌人有利
    if (skillId === 'caoxing_liushi_penalty') {
        const lsCurrent = state.generals[state.activeGeneralIndex]
        if (self?.alive && lsCurrent?.alive && isEnemy(state, lsCurrent, playerId)) payload.action = 'confirm'
        return
    }
    // 拒降（闪朱儁）：弃掉摸牌阶段外拿到的废牌，给己方当前回合角色换【杀】次数
    if (skillId === 'zhujun_shan_jujiang') {
        const jjCurrent = state.generals[state.activeGeneralIndex]
        const jjIds = (ctx.zhujun_shan_jujiang_cardIds as string[] | undefined) ?? []
        if (!self?.alive || !jjCurrent?.alive || jjIds.length === 0) return
        if (isEnemy(state, jjCurrent, playerId)) return
        const jjCards = jjIds.map(id => self.hand.find(c => c.id === id)).filter((c): c is Card => !!c)
        if (jjCards.length === 0) return
        if (jjCards.every(c => keepValue(c) <= 60)) payload.action = 'confirm'
        return
    }
    // 进谏（骆统）：造成伤害时+1，只在目标是敌方时值得；受伤害时的-1留给残血自救
    if (skillId === 'luotong_jinjian_atk') {
        const ljVictim = state.generals[(ctx.luotong_jinjian_targetIndex as number) ?? -1]
        if (self?.alive && ljVictim?.alive && isEnemy(state, ljVictim, playerId)) payload.action = 'confirm'
        return
    }
    if (skillId === 'luotong_jinjian_def') {
        if (self?.alive && (self.hp ?? 0) <= 2) payload.action = 'confirm'
        return
    }
    // 矜谨（SP秦朗）：让敌方伤害来源弃牌才值得发动
    if (skillId === 'qinlang_sp_jinjin') {
        const jjSrc = state.generals[(ctx.qinlang_sp_jinjin_sourceIndex as number) ?? -1]
        if (self?.alive && jjSrc?.alive && isEnemy(state, jjSrc, playerId)) payload.action = 'confirm'
        return
    }
    // 举才（界曹丕）：其他魏势力角色跳过阶段/回合时，令主公摸一张牌，白赚
    if (skillId === 'caopi_jie_jucai') {
        if (self?.alive) payload.action = 'confirm'
        return
    }
    // 激将（刘备 / 界刘备）：主公选有【杀】且出杀收益最大的蜀势力忠臣；忠臣再对收益最高的敌方目标出杀
    if (skillId === 'liubei_jijiang') {
        const jjOptions = ((ctx.options as { action: string }[] | undefined) ?? []).map(o => o.action)
        const jjStage = String(ctx.liubei_jijiang_stage ?? '')
        if (jjStage === 'owner') {
            const pickIdx = jijiangOwnerChoice(state, targetIndex)
            const pick = pickIdx === undefined ? undefined : `target:${pickIdx}`
            if (pick && jjOptions.includes(pick)) payload.action = pick
            return
        }
        if (jjStage === 'ally_use') {
            const ownerIdx = Number(ctx.liubei_jijiang_owner_index ?? -1)
            const slashId = typeof ctx.liubei_jijiang_slash_card_id === 'string'
                ? ctx.liubei_jijiang_slash_card_id : undefined
            const victimIdx = jijiangVictimChoice(state, targetIndex, ownerIdx, slashId)
            const pick = victimIdx === undefined ? undefined : `slash:${victimIdx}`
            if (pick && jjOptions.includes(pick)) payload.action = pick
            else if (jjOptions.includes('skip')) payload.action = 'skip'
            return
        }
        return
    }
    // 血途（杨奉·使命成功）：有己方受伤角色先回复，否则摸两张
    if (skillId === 'yangfeng_xuetu_option') {
        const xtOptions = ((ctx.options as { action: string }[] | undefined) ?? []).map(o => o.action)
        const xtNeedHeal = state.generals.some(g => g.alive && !isEnemy(state, g, playerId) && g.hp < g.maxHp)
        const xtChoice = xtNeedHeal ? 'heal' : 'draw'
        if (xtOptions.includes(xtChoice)) payload.action = xtChoice
        else if (xtOptions.length > 0) payload.action = xtOptions[0]
        return
    }
    // 横槊（曹操 / 界曹操）：手里有【杀】且存在敌方魏势力角色时，准备阶段对其出杀
    if (skillId === 'caocao_hengshuo') {
        const hasSlash = self?.alive && self.hand.some(c => isSlash(c))
        const hasFoeWei = !!self && state.generals.some(g => g.alive && g !== self
            && kingdomOf(g) === 'wei' && isEnemy(state, g, playerId))
        if (hasSlash && hasFoeWei) payload.action = 'confirm'
        return
    }
    // 立军（孙策 / 界孙策）：吴势力队友把已结算的杀交给同阵营孙策并摸一张牌；敌方孙策不交
    if (skillId === 'sunce_lijun') {
        const ljLord = state.generals[Number(ctx.sunce_lijun_lord_index ?? -1)]
        if (self?.alive && ljLord?.alive && !isEnemy(state, ljLord, playerId)) payload.action = 'give'
        return
    }
    // 魂姿（界孙策觉醒）：二选一必须作答；避免卖血猝死，优先回复体力，安全且队里有桃才摸牌
    if (skillId === 'sunce_jie_hunzi') {
        if (!self?.alive) return
        const teamPeach = myGenerals(state, playerId).some(({ g }) => g.alive && g.hand.some(isPeach))
        const safeDraw = self.hp > 1 || (teamPeach && self.hand.some(isDodge))
        payload.action = safeDraw ? 'draw' : 'recover'
        return
    }
    // 激昂②（界孙策）：失去1点体力获得弃牌堆的红杀/决斗；体力安全或有桃兜底才发动，避免猝死
    if (skillId === 'sunce_jiang_jie') {
        if (!self?.alive) return
        const jjCard = state.discard.find(c => c.id === ctx.sunce_jiang_jieCardId)
        if (!jjCard) return
        if (self.hp >= 3) payload.action = 'confirm'
        else if (self.hp >= 2 && myGenerals(state, playerId).some(({ g }) => g.alive && g.hand.some(isPeach))) {
            payload.action = 'confirm'
        }
        return
    }
    // 任能（孙权系列）：把装备交给同阵营主公；玩装备的忠臣优先送装备，其他忠臣传关键装备或给主公补手牌
    if (skillId === 'sunquan_renneng') {
        const rnOptions = ((ctx.options as { action: string }[] | undefined) ?? []).map(o => o.action)
        const rnLordIdx = Number(ctx.sunquan_renneng_lord_index ?? -1)
        const rnLord = state.generals[rnLordIdx]?.alive ? state.generals[rnLordIdx] : findRennengLord(state, targetIndex)
        const rnLordIndex = rnLord ? state.generals.indexOf(rnLord) : -1
        if (self?.alive && rnLord?.alive && !isEnemy(state, rnLord, playerId) && rnLordIndex >= 0) {
            const rnRank = rennengSlotRanking(state, targetIndex, rnLordIndex)
            const rnPick = rnRank.find(r => rnOptions.includes(`slot:${r.slot}`))
            if (rnPick) payload.action = `slot:${rnPick.slot}`
        }
        return
    }
    // 清俭（谋夏侯惇）：被弃者收回牌、自己摸一张，纯收益
    if (skillId === 'xiahoudun_mou_qingjian') {
        // 清俭：令被弃牌的角色拿回这张牌，然后自己摸一张。牌是从敌人手里掉的时，
        // 等于替对面把关键牌捡回去（自己虽摸一张，但把牌还给了敌人），只在队友身上发动。
        const qjDiscarder = state.generals[(ctx.xiahoudun_mou_qingjian_discarderIndex as number) ?? -1]
        if (qjDiscarder?.alive && !isEnemy(state, qjDiscarder, playerId)) payload.action = 'confirm'
        return
    }
    // 潜流（SP伏皇后）：观看牌堆底四张，纯收益（可能直接获得四张）
    if (skillId === 'fuhuanghou_sp_qianliu' || skillId === 'fuhuanghou_sp_qianliu_gain') {
        payload.action = 'confirm'
        return
    }
    // 集智（黄月英）：使用普通锦囊 / 打出无懈可击时摸一张，纯收益；
    // 集智②（界黄月英）弃基本牌换本回合手牌上限+1，只有本来就超上限才值得。
    if (skillId === 'huangyueying_jizhi') {
        if (ctx.huangyueying_jizhi_prompt || ctx.huangyueying_jizhi_drawAsk) {
            if (self?.alive && state.deck.length > 0) payload.action = 'confirm'
            return
        }
        if (ctx.huangyueying_jizhi_cardId && self?.alive && self.hand.length > getHandLimit(self, state.generals)) {
            payload.action = 'confirm'
        }
        return
    }
    // 定安（族荀彧）：后续二选一（必选）——敌人按收益选伤害/拆同名牌；队友尽量拆牌，无牌可拆才打伤害
    if (skillId === 'xunyu_zu_dingan_2') {
        const daVictim = state.generals[(ctx.xunyu_zu_dingan_targetIndex as number) ?? -1]
        if (!self?.alive || !daVictim?.alive) return
        const rawOptions = (ctx.options as { action: string; disabled?: boolean }[] | undefined) ?? []
        const canDiscard = daVictim.hand.length > 0
            && (rawOptions.length === 0 || rawOptions.some((o) => o.action === 'discard' && !o.disabled))
        if (!isEnemy(state, daVictim, playerId)) {
            payload.action = canDiscard ? 'discard' : 'damage'
        } else {
            const pick = pickDinganFollowUpChoice(daVictim, rawOptions.length > 0
                ? rawOptions
                : [{ action: 'damage' }, { action: 'discard', disabled: !canDiscard }])
            payload.action = pick ?? 'damage'
        }
        return
    }
    // 抚宁（族荀彧）：交牌换回血／调整到上限／转给队友，按 pickFuningPlan 统一判断
    if (skillId === 'xunyu_zu_funing') {
        const fnIdx = self ? state.generals.indexOf(self) : -1
        if (self?.alive && fnIdx >= 0 && pickFuningPlan(state, fnIdx)) payload.action = 'confirm'
        return
    }
    // 伤神（族荀粲）：可选【闪电】判定，收益是给受伤角色补至四张。
    // 分钗已锁定红桃时无风险；否则 1 血不赌，2 血以上且缺口≥2 或目标为友方才发动。
    if (skillId === 'xuncan_zu_shangshen') {
        const ssTarget = state.generals[(ctx.xuncan_zu_shangshen_targetIndex as number) ?? -1]
        if (!self?.alive || !ssTarget?.alive) return
        const ssDeficit = 4 - ssTarget.hand.length
        if (ssDeficit <= 0) return
        const ssFirst = self.fenchaiFirst !== undefined ? state.generals[self.fenchaiFirst] : undefined
        const ssSafeHeart = self.fenchaiSeen === true && ssFirst?.alive === true
        const ssFriendly = !isEnemy(state, ssTarget, playerId)
        if (ssSafeHeart || (self.hp >= 2 && (ssDeficit >= 2 || ssFriendly))) {
            payload.action = 'confirm'
        }
        return
    }
    // 清绝（族荀莳）：只弃 1 张时的二选一——队友手牌吃紧就交牌，否则优先补自己缺的花色
    if (skillId === 'xunshi_zu_qingjue_one_effect') {
        if (!self?.alive) return
        const missing = [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND]
            .filter(suit => !self.hand.some(c => c.suit === suit) && state.deck.some(c => c.suit === suit))
        const allyNeeds = state.generals.some(g => g.alive && g !== self
            && !isEnemy(state, g, playerId) && g.hand.length <= Math.max(1, g.hp - 1))
        payload.action = (!allyNeeds && missing.length > 0) ? 'gain' : 'give'
        return
    }
    // 从风（SP陆逊）：①纯赚；②只在牌的使用者是对手且其有牌时拆
    if (skillId === 'luxun_sp_congfeng') {
        const cfUser = state.generals[(ctx.luxun_sp_congfeng_userId as number) ?? -1]
        if (ctx.luxun_sp_congfeng_yang !== false) {
            // ①「与使用者各摸一张」：使用者是敌人时等于替对面补一张，只在非敌方（自己/队友）时发
            if (cfUser?.alive && !isEnemy(state, cfUser, playerId)) payload.action = 'confirm'
            return
        }
        if (cfUser?.alive && isEnemy(state, cfUser, playerId) && cfUser.hand.length > 0) payload.action = 'confirm'
        return
    }
    // 天启（志张角）：把牌摸至体力上限——只给队友补
    if (skillId === 'zhangjiao_zhi_tianqi_draw') {
        const tqVictim = state.generals[(ctx.zhangjiao_zhi_tianqi_targetIndex as number) ?? -1]
        if (tqVictim?.alive && !isEnemy(state, tqVictim, playerId)) payload.action = 'confirm'
        return
    }
    // 密图（SP伏皇后）：与指定角色拼点，赢的一方视为对另一方使用【杀】
    if (skillId === 'fuhuanghou_sp_mitu_ask') {
        const mtOwner = state.generals[(ctx.fuhuanghou_sp_mitu_ask_ownerIndex as number) ?? -1]
        const mtOpp = state.generals[(ctx.fuhuanghou_sp_mitu_opponentIndex as number) ?? -1]
        const mtBest = self?.hand.reduce((m, c) => Math.max(m, c.value ?? 0), 0) ?? 0
        if (self?.alive && mtOwner && mtOpp?.alive && !isEnemy(state, mtOwner, playerId)
            && mtBest >= 9) {
            payload.action = 'confirm'
        }
        return
    }
    // 诈夺（赵云）：能取到两张牌且扛得住【决斗】时发动
    if (skillId === 'zhaoyun_zhaduo') {
        const zdOthers = state.generals.filter((g) => g.alive && g !== self
            && (g.hand.length > 0 || Object.values(g.equip).some(Boolean) || g.judgeZone.length > 0))
        if (self?.alive && zdOthers.length >= 2 && (self.hp >= 3 || self.hand.length >= 2)) {
            payload.action = 'confirm'
        }
        return
    }
    // 佯北（曹仁）：背面朝上时翻回正面等于把「跳过下回合」变成正常回合，必定发动；
    // 正面朝上时翻面要跳一个回合，不换。目标一侧只有曹仁背面朝上、自己手牌很少时才拆。
    if (skillId === 'caoren_bangbei') {
        const bbOwnerIdx = ctx.caoren_bangbei_declineOwner as number | undefined
        if (bbOwnerIdx !== undefined) {
            const bbOwner = state.generals[bbOwnerIdx]
            if (self?.alive && self.hand.length > 0 && self.hand.length <= 2 && bbOwner?.flipped) {
                payload.action = 'confirm'
            }
            return
        }
        if (self?.flipped) payload.action = 'confirm'
        return
    }
    // 保城（严夫人）：把队友的【杀】改成【兵临城下】，亮出的♥还能让队友收下——只在目标是队友时发动
    if (skillId === 'yanfuren_baocheng') {
        const bcTarget = state.generals[(ctx.yanfuren_baocheng_targetIndex as number) ?? -1]
        if (bcTarget?.alive && !isEnemy(state, bcTarget, playerId)) payload.action = 'confirm'
        return
    }
    // 保城♡：亮出的♥给谁收——队友就收，敌人就不收
    if (skillId === 'yanfuren_baocheng_gain') {
        const bcHeartTarget = state.generals[(ctx.yanfuren_baocheng_targetIndex as number) ?? -1]
        if (bcHeartTarget?.alive && !isEnemy(state, bcHeartTarget, playerId)) payload.action = 'confirm'
        return
    }
    // 联对（李婉）：双向摸两张牌，纯收益
    if (skillId === 'liwan_liandui') {
        // 联对①：令上一张牌的使用者摸两张。使用者是敌人时等于给对手送两张，
        // 只在队友（或自己受益的那一段）身上发动。
        const ldPrev = state.generals[(ctx.liwan_liandui_targetIndex as number) ?? -1]
        if (ldPrev?.alive && !isEnemy(state, ldPrev, playerId)) payload.action = 'confirm'
        return
    }
    // 奇制（界王基）：拉一名非目标角色一起弃一再摸一，优先挑手牌最多的敌方
    if (skillId === 'wangji_jie_qizhi') {
        const qzCands = ((ctx.wangji_qizhi_jieCandidates as number[] | undefined) ?? [])
            .map((i) => ({ i, g: state.generals[i] }))
            .filter(({ g }) => !!g?.alive && g.hand.length > 0)
        const qzPick = qzCands.filter(({ g }) => isEnemy(state, g, playerId))
            .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
            ?? qzCands.sort((a, b) => a.g.hand.length - b.g.hand.length)[0]
        if (qzPick) {
            payload.action = 'confirm'
            payload.targetIndex = qzPick.i
        }
        return
    }
    // 请君（吕伯奢）：额外回合交给最弱的敌方——参与者各摸两张并设伏，
    // 未于该回合受伤的设伏角色还会对其使用一张【杀】；没有敌方时不发动，免得砍自己人
    if (skillId === 'lvboshe_qingjun') {
        const qjPick = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g, i }) => g.alive && i !== targetIndex && isEnemy(state, g, playerId))
            .sort((a, b) => (a.g.hp - b.g.hp) || (a.g.hand.length - b.g.hand.length))[0]
        if (qjPick) {
            payload.action = 'confirm'
            payload.targetIndex = qjPick.i
        }
        return
    }
    // 设伏（吕伯奢 / SP陈宫 / SP程昱）：扣置伏兵是纯收益，有牌就扣
    if (skillId === 'lvboshe_shefu' || skillId === 'chengong_sp_shefu' || skillId === 'chengyu_sp_shefu') {
        const total = (self?.hand.length ?? 0)
            + Object.values(self?.equip ?? {}).filter(Boolean).length
        if (total > 0) payload.action = 'confirm'
        return
    }
    // 设伏·令此牌无效：只封敌方用牌
    if (skillId === 'lvboshe_shefu_negate' || skillId === 'chengong_sp_shefu_negate'
        || skillId === 'chengyu_shefu_negate' || skillId === 'chengyu_sp_shefu_negate') {
        const user = state.generals[(ctx.shefuUserIndex as number) ?? -1]
        if (user?.alive && isEnemy(state, user, playerId)) payload.action = 'confirm'
        return
    }
    // 贲育（程昱 / SP程昱）：手牌数大于 X 时可弃牌调至 X 并对伤害来源造成 1 点伤害
    if (skillId === 'chengyu_benyu_discard' || skillId === 'chengyu_sp_benyu_discard') {
        const src = state.generals[(ctx.chengyu_benyu_sourceIndex as number) ?? -1]
        const byX = (ctx.chengyu_benyu_attackerHandCount as number) ?? 0
        if (src?.alive && isEnemy(state, src, playerId) && (self?.hand.length ?? 0) > byX) payload.action = 'confirm'
        return
    }
    // 贲育（SP程昱）：手牌数等于 X 时令伤害来源所有技能无效直至本回合结束，只对敌方发动
    if (skillId === 'chengyu_sp_benyu_seal') {
        const src = state.generals[(ctx.chengyu_benyu_sourceIndex as number) ?? -1]
        if (src?.alive && isEnemy(state, src, playerId)) payload.action = 'confirm'
        return
    }
    // 法恩（界陈群 / SP陈群）：令翻面/横置的角色摸一张牌，纯收益
    if (skillId === 'chenqun_sp_faen' || skillId === 'chenqun_faen') {
        // 法恩：令刚翻面/横置的角色摸一张。被翻面、横置的多半是敌人（被打控制），
        // 给对面补一张等于抵消控制收益，只在自己或队友身上发动。
        const feTarget = state.generals[(ctx[(skillId === 'chenqun_faen' ? 'chenqun_faen_targetIndex' : 'chenqun_faen_spTargetIndex')] as number) ?? -1]
        if (feTarget?.alive && !isEnemy(state, feTarget, playerId)) payload.action = 'confirm'
        return
    }
    // 别君（李婉）：①交给李婉一张手牌（队友才给）；②翻面防止伤害（伤害较大或残血时）
    if (skillId === 'liwan_biejun') {
        if (ctx.liwan_biejun_prevent) {
            const bjAmount = (ctx.liwan_biejun_amount as number) ?? 1
            if (self?.alive && (bjAmount >= 2 || self.hp <= 2)) payload.action = 'confirm'
            return
        }
        const bjOwner = state.generals[(ctx.liwan_biejun_ownerIndex as number) ?? -1]
        if (self?.alive && self.hand.length > 0 && bjOwner?.alive
            && !isEnemy(state, bjOwner, playerId)) {
            payload.action = 'confirm'
        }
        return
    }
    // 补益（界吴国太）：濒死的是自己或队友且其有手牌时尝试一次
    if (skillId === 'wuguotai_jie_buyi') {
        const byDying = state.generals[(ctx.wuguotai_jie_buyi_dyingIndex as number) ?? -1]
        if (byDying?.alive && byDying.hand.length > 0
            && (byDying === self || !isEnemy(state, byDying, playerId))) {
            payload.action = 'confirm'
        }
        return
    }
    // 威风（星张辽）：阳面加伤白赚；阴面只挑有牌的敌人偷一张
    if (skillId === 'zhangliao_xing_weifeng') {
        if (ctx.zhangliao_xing_weifeng_yang as boolean) {
            payload.action = 'confirm'
            return
        }
        const wfCands = ((ctx.zhangliao_xing_weifeng_targets as number[]) ?? [])
            .filter((i) => state.generals[i]?.alive && isEnemy(state, state.generals[i], playerId)
                && state.generals[i].hand.length + equippedCards(state.generals[i]).length > 0)
        if (wfCands.length > 0) payload.action = 'confirm'
        return
    }
    // 动虚（族陈泰）：没有被闪抵消的【杀】依然造成伤害，直接确认
    if (skillId === 'chentai_zu_dongxu_damage') {
        payload.action = 'confirm'
        return
    }
    // 恩怨①（法正）：获得队友牌后令其摸一张是白赚；牌来自敌人则不发动
    if (skillId === 'fazheng_enyuan_gain') {
        const eyDonor = state.generals[(ctx.fazheng_jie_enyuan_donorIndex as number) ?? -1]
        if (eyDonor?.alive && !isEnemy(state, eyDonor, playerId)) payload.action = 'confirm'
        return
    }
    // 叛侵（SP孟获）：弃牌数不大于目标数时还能执行蛮王最后一项，有牌就发动
    // 高视（族杨修）：纯摸牌收益，能发动就发动
    if (skillId === 'yangbiao_zu_jiannan_opt4') {
        // 间难选项四：有锦囊优先置顶（避免失去体力）；没有锦囊只能失去体力
        const opts = (ctx.options as { action?: string }[] | undefined) ?? []
        if (opts.some((o) => o.action === 'trick_top')) payload.action = 'trick_top'
        else payload.action = 'lose_hp'
        return
    }
    if (skillId === 'yangxiu_zu_gaoshi') {
        payload.action = 'confirm'
        return
    }
    // 连破（神司马懿）：额外回合是纯收益
    if (skillId === 'simayi_shen_lianpo') {
        payload.action = 'confirm'
        return
    }
    if (skillId === 'menghuo_sp_panqin') {
        if (((ctx.menghuo_panqin_count as number) ?? 0) > 0) payload.action = 'confirm'
        return
    }
    // 突围（闪张辽）：攻击范围内有能拿牌的敌人时发动
    if (skillId === 'zhangliao_shan_tuwei') {
        const twSelf = state.generals[targetIndex]
        const twFoe = !!twSelf && state.generals.some((g, i) => g.alive && i !== targetIndex
            && isEnemy(state, g, playerId)
            && getAttackRange(twSelf, g, state.generals).inRange
            && (g.hand.length > 0 || equippedCards(g).length > 0 || g.judgeZone.length > 0))
        if (twFoe) payload.action = 'confirm'
        return
    }
    // 博览（钟琰）：自己发动不付体力，否则代价 1 点体力换本阶段一个随机主动技
    if (skillId === 'zhongyan_bolan') {
        const blHolder = state.generals.find((g) => g.alive && knowsSkill(g, 'zhongyan_bolan'))
        const blFree = blHolder === self
        if ((blFree || (self?.hp ?? 0) >= 2) && (self?.hand.length ?? 0) > 0) payload.action = 'confirm'
        return
    }
    // 先著（闪张郃）：弃置牌造成伤害后，能主动使用就接回来
    if (skillId === 'zhanghe_shan_xianzhu_use') {
        const xzId = ctx.zhanghe_shan_xianzhu_use_cardId as string | undefined
        const xzCard = xzId ? state.discard.find((c) => c.id === xzId) : undefined
        if (xzCard && xzCard.name !== BasicCardName.DODGE && xzCard.name !== TrickCardName.NEGATE
            && !(xzCard.name === BasicCardName.PEACH && (self?.hp ?? 0) >= (self?.maxHp ?? 0))) {
            payload.action = 'confirm'
        }
        return
    }

    // 抚宁（SP赵俨）：前两次发动是净赚牌（摸二弃一 / 摸二弃二），之后停手
    if (skillId === 'zhaoyan_sp_funing') {
        const used = self && self.funingTurn === state.turnSerial ? (self.funingCount ?? 0) : 0
        if (used < 2) payload.action = 'confirm'
        return
    }
    // 同协②（赵俨）：只替己方挡下可能致命或残血的伤害
    if (skillId === 'zhaoyan_tongxie_damage') {
        const txTarget = state.generals[(ctx.zhaoyan_tongxie_damage_targetIndex as number) ?? -1]
        const txAmount = (ctx.zhaoyan_tongxie_damage_amount as number) ?? 1
        if (txTarget?.alive && !isEnemy(state, txTarget, playerId)
            && (txTarget.hp - txAmount <= 0 || txTarget.hp <= 2)) {
            payload.action = 'confirm'
        }
        return
    }

    // 王越·试锋：只对敌方伤害牌反击；改目标仅在敌方使用且自己能承受决斗时接受
    if (skillId === 'wangyue_shifeng') {
        const stage = ctx.wangyue_shifeng_stage
        const wyCaster = state.generals[(ctx.wangyue_shifeng_caster_index as number) ?? -1]
        if (!self?.alive || !wyCaster?.alive) return
        if (!isEnemy(state, wyCaster, playerId)) return
        if (stage === 'back_duel') {
            payload.action = 'confirm'
        } else if (stage === 'retarget') {
            if ((self.hp ?? 0) > 1 || self.hand.some(isSlash)) payload.action = 'confirm'
        }
        return
    }
    // 王越·剑道③：目标有基本牌且能响应（手里有【闪】）或濒死时才弃基本牌换响应资格
    if (skillId === 'wangyue_jiandao') {
        if (ctx.wangyue_jiandao_stage !== 'slash_choice' || !self?.alive) return
        const hasBasic = self.hand.some(c => c.category === CardCategory.BASIC)
        const hasDodge = self.hand.some(isDodge)
        if (hasBasic && (hasDodge || self.hp <= 1)) payload.action = 'discard_basic'
        else payload.action = 'no_dodge'
        return
    }

    // 乱斗版扩展（二）：无额外代价、只有收益的时机技直接确认
    // 注意：带 options 的技能不要放进来（xunyu_jieming / zhangzhao_guzheng / sunluyu_mumu /
    // simayi_shen_jizhi 会由默认分支走 pickSkillOption；硬报 confirm 会落成无效选项并放弃）
    const aiAutoConfirm = new Set([
        'xunyu_jieming_draw', 'caoren_jiewei_front', 'xiahouyuan_shebian',
        'wujing_heji',
        'xunyu_quhu', 'taishici_tianyi', 'gaoshun_xianzhen', 'zhurong_lierend',
        'yanliang_shuangxiong',
        'lusu_haoshi', 'zhoufei_kongsheng', 'caoren_jushou',
        'xiahoudun_qingjian', 'kuailiang_jiandjiang',
        'zhoufei_liangyin_out', 'zhoufei_liangyin_in',
        'sunshangxiang_jie_xiaoji', 'taishici_hanzhan_gain',
        'guanqiujian_hongju',
        // 乱斗版扩展（九）：纯收益时机技
        'hetaihou_qiluan', 'caochun_shanjia', 'caiwenji_sp_moshi',
        'chengyu_benyu_draw', 'chengyu_sp_benyu_draw', 'lifeng_tunchu', 'panjun_guanwei', 'xizhicai_chouce',
        'liuxie_tianming', 'liuxie_tianming_other', 'shamoke_jili', 'chenlin_bifa',
        // 乱斗扩充：拒战两段都是纯收益；周旋把牌置于武将牌上换后续摸牌
        'yanyan_jie_juzhan', 'zhanghe_sp_zhouxuan',
        // 族王氏：沉雅 / 简远只花重铸换牌，直接发动
        'wanghun_zu_chenya', 'wanglun_zu_jianyuan',
        // 新增武将：调度 / 调度给牌后使用 / 典财 / 弼政 / 澜疆都是纯收益
        'lvfan_diaodu', 'lvfan_diaodu_use', 'lvfan_diancai',
        'sunshao_bizheng', 'wuyan_lanjiang',
        // 陈珪：营图抢一张再交出一张，整体是净收益，且给装备还能触发从势
        'chengui_yingtu',
        // 周不疑：四论摸四再放回四张，只有收益
        'zhoubuyi_silun',
        // 界曹植：落英白拿判定/弃置牌；酒诗翻面回正面并摸锦囊（濒死那一问是保命）
        'caozhi_jie_luoying', 'caozhi_jie_jiushi_flip', 'caozhi_jie_jiushi_wine',
        // 贤膺摸二弃任意张、伪诚白摸一张、同协只赚不亏
        'qinlang_xianying', 'qinlang_xianying_end', 'jianggan_weicheng', 'zhaoyan_tongxie',
        // 新增武将：耽意按相同目标补牌，纯收益
        'xizheng_danyi',
        // 界步练师：死亡时对结束阶段指定的角色再次发动追忆，纯收益
        'bulianshi_zhuiyi_die',
        // 羊徽瑜：劝封②是濒死时的保命手段（加2体力上限并回复4点），能发就发
        'yanghuiyu_quanfeng',
        // 李丰 / 李严：输粮①把摸牌换成等量“粮”是净赚（粮来自武将牌），辅汉是限定技纯收益
        'lifeng_shuliang_draw', 'liyan_fuhan',
        // 谋郭嘉：遗计②每轮首次濒死摸两张并可再分牌，没有代价，一律发动
        'guojia_mou_yiji_dying',
        // 界夏侯渊：整辎回 1 点体力并复原武将牌，没有代价，一律发动
        'xiahouyuan_zhengzi',
        // SP关羽：武圣②展示目标手牌换本阶段无距离/不计次数的【杀】，净赚
        'guanyu_sp_wusheng',
        // 卫兹：烈节弃至多三张重摸并拆伤害来源，净赚
        'weizi_liejie',
        // 界孟获：再起令至多 X 名角色摸牌或回复体力，团队收益
        'menghuo_jie_zaiqi',
    ])
    if (aiAutoConfirm.has(skillId)) {
        payload.action = 'confirm'
        return
    }
    // 涅槃（界庞统）：限定技，濒死时弃置全部区域牌换 3 点体力与【覆火】—— 手里还有【桃】就先吃桃，留住限定技
    if (skillId === 'pangtong_jie_niepan') {
        if (!(self?.hand ?? []).some(isPeach)) payload.action = 'confirm'
        return
    }
    // 命定（张裕）：限定技，濒死时接管并清空技能——手里还有【桃】就先吃桃，留住限定技
    if (skillId === 'zhangyu_mingding') {
        if (!(self?.hand ?? []).some(isPeach)) payload.action = 'confirm'
        return
    }
    // 覆火（界庞统）：改为火焰伤害能触发自己的摸牌，目标是敌方就改
    if (skillId === 'pangtong_jie_fuhuo_convert') {
        const fuhuoVictim = state.generals[(ctx.pangtong_jie_fuhuo_targetIndex as number) ?? -1]
        if (fuhuoVictim?.alive && isEnemy(state, fuhuoVictim, playerId)) payload.action = 'confirm'
        return
    }
    // 连环（界庞统）：只给伤害类牌增加连环状态的敌方目标
    if (skillId === 'pangtong_jie_lianhuan') {
        const lianhuanCands = (ctx.candidateIndices as number[] | undefined) ?? []
        const lianhuanFoes = lianhuanCands.filter(i => isEnemy(state, state.generals[i], playerId))
        if (lianhuanFoes.length > 0) {
            payload.action = 'confirm'
            payload.targetIndices = lianhuanFoes
        }
        return
    }
    // 激昂（孙策 / 界孙策）：没有额外代价，发动
    if (skillId === 'sunce_jiang' || skillId === 'sunce_jie_jiang') {
        payload.action = 'confirm'
        return
    }
    // 复难（薛综）：普通版双方各换一张，发动；升级版只拿响应牌、是否回赠看对方是不是队友
    if (skillId === 'xuezong_funan') {
        const responderIdx = (ctx.xuezong_funan_responderIndex as number) ?? -1
        const responder = state.generals[responderIdx]
        if (ctx.xuezong_funan_upgraded) {
            payload.action = responder && !isEnemy(state, responder, playerId) ? 'confirm' : 'decline'
        } else {
            payload.action = 'confirm'
        }
        return
    }
    // 王粲：散文 / 七哀无代价纯收益；登楼初始确认发动（后续选牌/借刀目标走选项 AI）
    if (skillId === 'wangcan_sanwen' || skillId === 'wangcan_qiai') {
        payload.action = 'confirm'
        return
    }
    if (skillId === 'wangcan_denglou') {
        const stage = String(ctx.wangcan_denglou_stage ?? 'initial')
        if (stage === 'initial') {
            payload.action = 'confirm'
        } else if (ctx.wangcan_denglou_borrowPairs && Array.isArray(ctx.wangcan_denglou_borrowPairs)) {
            const first = ctx.wangcan_denglou_borrowPairs[0]
            if (Array.isArray(first) && first.length >= 2) payload.action = `pair:${first[0]}:${first[1]}`
        } else if (Array.isArray(ctx.wangcan_denglou_remaining)) {
            const first = (ctx.wangcan_denglou_remaining as { id?: string }[])[0]
            if (first?.id) payload.action = `use:${first.id}`
        }
        return
    }
    // 澜疆（吾彦）：自己或队友受益才响应
    if (skillId === 'wuyan_lanjiang_ask') {
        const ljOwner = state.generals[(ctx.wuyan_lanjiang_ownerIndex as number) ?? -1]
        if (ljOwner?.alive && !isEnemy(state, ljOwner, playerId)) payload.action = 'confirm'
        return
    }
    // 图射（刘焉）/ 星卜（谯周）：无额外代价的纯收益
    if (skillId === 'liuyan_tuyi' || skillId === 'qiaozhou_xingbu') {
        payload.action = 'confirm'
        return
    }
    // 新增武将：等力（体力相等摸一张）/ 尊嫡的移动装备，都是纯收益
    if (skillId === 'gaolan_dengli' || skillId === 'cuiyan_zundi_move') {
        payload.action = 'confirm'
        return
    }
    // 革制（族陈群）：伤害来源是敌人、且自己有牌可弃时发动
    if (skillId === 'chenqun_zu_gezhi') {
        const gzSource = state.generals[(ctx.chenqun_zu_gezhi_sourceIndex as number) ?? -1]
        if (gzSource?.alive && isEnemy(state, gzSource, playerId)
            && (self?.hand.length ?? 0) + equippedCards(self).length >= 2) {
            payload.action = 'confirm'
        }
        return
    }
    // 明典（族陈群）：手里有基本牌就重铸换牌
    if (skillId === 'chenqun_zu_mingdian') {
        if ((self?.hand ?? []).some(c => c.category === CardCategory.BASIC)) {
            payload.action = 'confirm'
        }
        return
    }
    // 雅俊②（崔琰）：手牌不至于打空时拼点
    if (skillId === 'cuiyan_yajun') {
        if ((self?.hand.length ?? 0) >= 2) payload.action = 'confirm'
        return
    }
    // 利驭（界吕布）：目标有非装备牌时拿牌不触发决斗；只有装备牌时不值得冒险
    if (skillId === 'lvbu_jie_liyu') {
        const liyuVictim = state.generals[(ctx.lvbu_liyu_targetIndex as number) ?? -1]
        const safe = !!liyuVictim && (liyuVictim.judgeZone.length > 0
            || liyuVictim.hand.some(c => c.category !== CardCategory.EQUIPMENT))
        if (safe) payload.action = 'confirm'
        return
    }
    if (skillId === 'lusu_jing_zhimeng') {
        // 智盟：优先与敌人换牌，把废牌塞过去（见 zhimengTarget）
        const zmPick = zhimengTarget(state, playerId, targetIndex, (ctx.candidateIndices as number[]) ?? [])
        if (zmPick !== undefined) payload.action = 'confirm'
        return
    }
    // 馈珠（李肃）：目标体力值最大且是队友，能补牌或手里有废牌时发动
    if (skillId === 'lisu_kuizhu') {
        const kzSelf = state.generals[targetIndex]
        const kzAlly = ((ctx.candidateIndices as number[]) ?? [])
            .map((i) => state.generals[i])
            .filter((g) => g?.alive && !isEnemy(state, g, playerId))
            .sort((a, b) => b.hand.length - a.hand.length)[0]
        if (kzSelf && kzAlly) {
            const cap = Math.min(5, kzAlly.hand.length)
            const drawGain = Math.max(0, cap - kzSelf.hand.length)
            const junk = kzSelf.hand.filter((c) => keepValue(c, kzSelf) < 55).length
            if (drawGain > 0 || junk > 0) payload.action = 'confirm'
        }
        return
    }
    if (skillId === 'doudizhu_feiyang' || skillId === 'huanle_feiyang') {
        // 飞扬：用两张最废的手牌换掉一张判定牌；濒死时不能把最后一张桃当废牌弃掉
        const fySelf = self
        if (fySelf && fySelf.judgeZone.length > 0 && fySelf.hand.length >= 2) {
            const junk = [...fySelf.hand].sort((a, b) => keepValue(a) - keepValue(b))
            const peaches = fySelf.hand.filter(isPeach).length
            const overflow = fySelf.hand.length - getHandLimit(fySelf, state.generals)
            const wouldDiscardPeach = junk.slice(0, 2).some(isPeach)
            if (!isWeak(fySelf) || !wouldDiscardPeach || peaches > 1 || overflow > 1) {
                payload.action = 'confirm'
            }
        }
        return
    }
    // 乱斗版扩展（七）：新增武将的发动决策
    if (skillId === 'hanhaoshihuan_shenduan' || skillId === 'zhaoyun_shan_zhendan_draw'
        || skillId === 'caoang_kangkai' || skillId === 'caoang_kangkai_use'
        || skillId === 'zhangjiao_jie_leiji') {
        payload.action = 'confirm'
        return
    }
    if (skillId === 'hanhaoshihuan_yonglue') {
        // 勇略：弃置敌方判定区的牌并视为使用【杀】
        const ylJudging = state.generals[ctx.hanhaoshihuan_yonglue_targetIndex as number]
        if (ylJudging?.alive && isEnemy(state, ylJudging, playerId)) payload.action = 'confirm'
        return
    }
    if (skillId === 'zhaoyun_shan_longlin') {
        // 龙临：只有对手杀自己（或队友）时才值得弃牌
        const llAttacker = state.generals[ctx.zhaoyun_shan_longlin_userIndex as number]
        if (llAttacker?.alive && isEnemy(state, llAttacker, playerId)
            && (self?.hand.length ?? 0) > 1) payload.action = 'confirm'
        return
    }
    if (skillId === 'zhaoyun_shan_longlin_duel') {
        // 龙临：对方主动拼决斗多半亏，手牌多时再上
        if ((self?.hand.length ?? 0) >= 3) payload.action = 'confirm'
        return
    }
    if (skillId === 'qinmi_jianzheng') {
        const jzAtk = state.generals[ctx.qinmi_jianzheng_attackerIndex as number]
        if (jzAtk && isEnemy(state, jzAtk, playerId)) payload.action = 'confirm'
        return
    }
    if (skillId === 'qinmi_tianbian') {
        // 天辩：牌堆顶对 AI 不可见，手里没有大牌时才赌牌堆顶
        const tbBest = Math.max(0, ...(self?.hand ?? []).map(c => c.value ?? 0))
        if (tbBest < 10) payload.action = 'confirm'
        return
    }
    if (skillId === 'qinmi_zhuandui_atk' || skillId === 'qinmi_zhuandui_def') {
        if ((self?.hand.length ?? 0) >= 2) payload.action = 'confirm'
        return
    }
    if (skillId === 'kanze_xiashu') {
        // 下书：手牌少时才值得交出去换牌
        if ((self?.hand.length ?? 0) <= 2) payload.action = 'confirm'
        return
    }
    // 乱斗版扩展（四）：新增武将的发动决策
    if (skillId === 'guohuai_jingce' || skillId === 'zhuhuan_fenli_discard') {
        payload.action = 'confirm'
        return
    }
    if (skillId === 'zhugezhan_zuilun') {
        // 罪论：有满足的选项才发动（否则要与一名角色各失去1点体力）
        if (((ctx.zhugezhan_zuilun_met as string[]) ?? []).length > 0) payload.action = 'confirm'
        return
    }
    if (skillId === 'zhangxiu_congjian') {
        if ((self?.hand.length ?? 0) > 1) payload.action = 'confirm'
        return
    }
    // 迂志（族钟会）：体力高于1时宁吃1点雷电伤害，留住保族
    if (skillId === 'zhonghui_zu_yuzhi') {
        const yzOptions = ((ctx.options as { action: string }[] | undefined) ?? [])
            .map((o) => o.action)
        if (self && self.hp <= 1 && yzOptions.includes('lose_baozu')) payload.action = 'lose_baozu'
        else if (yzOptions.includes('thunder')) payload.action = 'thunder'
        else payload.action = yzOptions[0]
        return
    }
    // 观骨（族钟琰）：选看几张——优先选自己手里“最容易凑出啸咏首用”的字数（1/2/4字），否则看满
    if (skillId === 'zhongyan_zu_guangu_count') {
        const opts = (ctx.options as { action?: string; amount?: number }[] | undefined) ?? []
        const lens = new Set((self?.hand ?? []).map(c => cardNameLengthOf(String(c.name))).filter(n => n > 0))
        const pref = [1, 2, 4, 3].find(n => lens.has(n) && opts.some(o => o.amount === n))
        const chosen = opts.find(o => o.amount === pref)
            ?? [...opts].sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0))[0]
        if (chosen?.action) payload.action = chosen.action
        return
    }
    // 挟术（族钟会）：已受伤、且手牌/装备够付代价时换牌
    if (skillId === 'zhonghui_zu_xieshu') {
        const xsDiscard = (ctx.zhonghui_zu_xieshu_discardCount as number) ?? 99
        const xsTotal = (self?.hand.length ?? 0) + (self ? equippedCards(self).length : 0)
        if (self && (self.maxHp - self.hp) >= 1 && xsTotal >= xsDiscard) {
            payload.action = 'confirm'
        }
        return
    }
    // 惶汗（族钟毓）：摸得多才赚；残血摸1弃2这类亏本买卖手牌不充裕时不做，能刷新保族除外
    if (skillId === 'zhongyu_zu_huanghan') {
        const hhDraw = (ctx.zhongyu_zu_huanghan_drawCount as number) ?? 0
        const hhDiscard = (ctx.zhongyu_zu_huanghan_discard as number) ?? 0
        const hhTotal = (self?.hand.length ?? 0) + (self ? equippedCards(self).length : 0)
        const hhRefresh = !!self && self.usedLimitedSkills.includes('zhongyu_zu_baozu')
        if (hhDraw >= hhDiscard || hhTotal >= hhDiscard + 2 || (hhRefresh && hhTotal >= hhDiscard)) {
            payload.action = 'confirm'
        }
        return
    }
    // 保族：同族濒死必救（限定技）
    if (skillId === 'zhonghui_zu_baozu' || skillId === 'zhongyu_zu_baozu'
        || skillId === 'zhongyao_zu_baozu' || skillId === 'zhongyan_zu_baozu') {
        const bzTarget = state.generals[(ctx.baozuTargetIndex as number) ?? -1]
        if (bzTarget && !isEnemy(state, bzTarget, playerId)) payload.action = 'confirm'
        return
    }
    // 诫厉（族钟繇）：看自己或队友的手牌再换牌
    if (skillId === 'zhongyao_zu_jieli') {
        if (((ctx.zhongyao_zu_jieli_candidateIndices as number[]) ?? []).length > 0) payload.action = 'confirm'
        return
    }
    // 承启（族钟繇）：牌名字数等于 X 时能额外摸一张，优先挑字数恰好等于 X 的牌名，再按常规优先级
    if (skillId === 'zhongyao_zu_chengqi') {
        const cqOptions = ((ctx.options as { action: string }[] | undefined) ?? [])
            .map((o) => o.action)
        const cqX = (ctx.zhongyao_zu_chengqi_nameLength as number) ?? 0
        const cqExact = cqOptions.filter(a => cardNameLengthOf(a) === cqX)
        const cqPrefer = ['peach', 'draw_two', 'duel', 'steal', 'dismantle',
            'fire_attack', 'attack', 'arrows', 'harvest', 'wine']
        const cqPool = cqExact.length > 0 ? cqExact : cqOptions
        payload.action = cqPrefer.find((a) => cqPool.includes(a)) ?? cqPool[0]
        return
    }
    switch (skillId) {
        case 'caocao_jianxiong': {
            // 奸雄：收回造成伤害的牌，无额外代价；界奸雄无伤害牌时也能拿本回合弃牌堆的牌
            const jxJie = self ? knowsSkill(self, 'caocao_jie_jianxiong') : false
            const jxPool = jxJie && getCentralCards(state).some(c => c.id !== ctx.damageCardId)
            if (typeof ctx.damageCardId === 'string' || jxPool) payload.action = 'confirm'
            break
        }
        case 'sunchen_zuowei': {
            // 作威：手牌数 >X 那档引擎直接令此牌不可响应、<X 那档直接摸两张，都不询问；
            // 只有「手牌数 == X」这一档会问「对一名其他角色造成1点伤害」——无代价，
            // 结算层（direct-damage.ts 的 SKILL_ACTIVATE_CONFIRM|sunchen_zuowei）自己挑最低血的敌方。
            if (self && state.generals.some((g) => g.alive && g !== self && g.faction !== self.faction)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'simayi_fankui': {
            // 反馈/藏器：敌方来源有牌就拿；队友来源只在能传递所需牌（缺闪/酒、杀多缺连弩）时发动。
            const sourceIndex = ctx.sourceGeneralIndex ?? -1
            const source = state.generals[sourceIndex]
            const hasSourceCards = !!source
                && (source.hand.length > 0 || equippedCards(source).length > 0)
            if (!source || !hasSourceCards) break
            if (isEnemy(state, source, playerId)) {
                payload.action = 'confirm'
            } else if (pickFankuiTransferCardId(state, targetIndex, sourceIndex)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'guojia_yiji':
        case 'guojia_jie_yiji': {
            // 遗计：摸2张并分配给任意角色（含自己）
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'xiahoudun_ganglie': {
            // 刚烈：判定非♥则伤害来源弃2牌或受1伤。判定本身无代价，但收益只对着敌方，
            // 队友误伤（万箭、借刀杀人）时发动等于逼队友弃牌，所以按来源敌对与否放行。
            const attacker = state.generals[ctx.attackerGeneralIndex ?? -1]
            if (state.deck.length > 0 && attacker?.alive && isEnemy(state, attacker, playerId)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'machao_tieqi':
        case 'machao_jie_tieqi': {
            // 铁骑：判定成功则目标不能出闪，只对敌方有利；被借刀杀人逼着砍队友时不应发动
            const tieqiTarget = state.generals[ctx.machao_tieqi_targetIndex ?? -1]
            if (state.deck.length > 0 && tieqiTarget?.alive && isEnemy(state, tieqiTarget, playerId)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'machao_mou_tieqi': {
            // 谋马超铁骑：封闪 + 非锁定技失效 + 谋弈，只对敌方有利
            const tieqiTarget = state.generals[ctx.machao_tieqi_targetIndex ?? -1]
            if (tieqiTarget?.alive && isEnemy(state, tieqiTarget, playerId)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'huangquan_jianji': {
            // 谏计：目标自己决定是否用掉刚摸到的牌
            payload.action = 'confirm'
            break
        }
        case 'xiahouyuan_shensu_1':
        case 'xiahouyuan_shensu_2': {
            // 神速：①跳过判定+摸牌、②弃一张装备牌，各换一张无距离限制的【杀】。
            // 手里有【杀】时这是拿摸牌阶段换 1 点额外伤害，只有能补刀（敌方残血）才划算；
            // 手里没【杀】时等于用摸牌阶段摸到一张杀，值得。②还要先有装备可弃。
            const ssSelf = state.generals[targetIndex]
            if (!ssSelf || state.deck.length === 0) break
            const ssHasSlash = ssSelf.hand.some(isSlash)
            const ssLethal = aliveEnemies(state, playerId).some(({ g }) => g.hp <= 1)
            const ssCanPayEquip = skillId !== 'xiahouyuan_shensu_2'
                || equippedCards(ssSelf).length > 0
                || ssSelf.hand.some((c) => c.category === CardCategory.EQUIPMENT)
            if (ssCanPayEquip && (!ssHasSlash || ssLethal)) payload.action = 'confirm'
            break
        }
        case 'huanggai_kurou_draw': {
            payload.action = 'confirm'
            break
        }
        case 'zhenji_luoshen': {
            // 判定只消耗牌堆顶一张牌，黑色直接进手牌，值得发动
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'zhenji_luoshen_continue': {
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'jiangwei_zhiji_choice': {
            payload.action = 'confirm'
            break
        }
        case 'zhangliao_shen_cuxi': {
            // 猝袭：其他角色回合开始时弃1张牌。只对敌人发动；目标1血时对方必选跳摸牌，
            // 神张辽摸2张；否则换1点伤害，需确认不触发对方卖血且自己有余牌可弃。
            if (!self?.alive) break
            const cuxiTarget = state.generals[Number(ctx.zhangliao_shen_cuxi_targetIndex ?? -1)]
            if (!cuxiTarget?.alive || !isEnemy(state, cuxiTarget, playerId)) break
            const cuxiPool = [...self.hand, ...equippedCards(self)]
            if (cuxiPool.length === 0) break
            if (cuxiTarget.hp <= 1) {
                payload.action = 'confirm'
                break
            }
            const cuxiDmg = damageSeverity(cuxiTarget, { state, source: self, amount: 1 })
            if (damageBackfire(cuxiTarget) > 0 || cuxiDmg < 8) break
            const cuxiLowHand = [...self.hand].sort((a, b) => staticKeepValue(a) - staticKeepValue(b))[0]
            if (self.hand.length >= 2 && cuxiLowHand && staticKeepValue(cuxiLowHand) <= 80) {
                payload.action = 'confirm'
            }
            break
        }
        case 'zhangliao_shen_duorui': {
            // 夺锐是锁定技：从可选装备栏里挑对目标最疼的一栏；已有装备按拆掉的收益，
            // 空栏按封锁未来装备的基准收益计算（诸葛连弩单独加权）。
            if (!self?.alive) break
            const duoruiTarget = state.generals[Number(ctx.zhangliao_shen_duorui_targetIndex ?? -1)]
            const duoruiOpts = ((ctx.options as Array<{ action?: string; disabled?: boolean }> | undefined) ?? [])
                .filter((o) => !o.disabled && typeof o.action === 'string' && o.action.startsWith('duorui:'))
            if (!duoruiTarget?.alive || duoruiOpts.length === 0) break
            const duoruiBase: Record<string, number> = {
                [EquipSlot.WEAPON]: 40,
                [EquipSlot.ARMOR]: 30,
                [EquipSlot.PLUS_HORSE]: 20,
                [EquipSlot.MINUS_HORSE]: 18,
            }
            let duoruiPick = ''
            let duoruiBest = -Infinity
            for (const opt of duoruiOpts) {
                const slot = String(opt.action).slice('duorui:'.length)
                const equip = duoruiTarget.equip[slot as EquipSlot]
                const value = (equip
                    ? (equip.name === EquipmentCardName.CROSSBOW ? 100 : equipCardValue(equip))
                    : 0) + (duoruiBase[slot] ?? 0)
                if (value > duoruiBest) {
                    duoruiBest = value
                    duoruiPick = String(opt.action)
                }
            }
            if (duoruiPick) payload.action = duoruiPick
            break
        }
        case 'guojia_mou_tiandu': {
            // 天妒（谋郭嘉）：阳面弃2牌当普通锦囊、阴面白拿判定牌。
            // 阳面手牌≥3 或手里至少有两张非保命牌时发动；阴面无代价，发动。
            if (!self?.alive) break
            if (self.tianduYang === false) {
                payload.action = 'confirm'
                break
            }
            const tdDefensive = (c: Card) => c.name === BasicCardName.PEACH
                || c.name === BasicCardName.DODGE || c.name === TrickCardName.NEGATE
            if (self.hand.length >= 3
                || self.hand.filter((c) => !tdDefensive(c)).length >= 2) {
                payload.action = 'confirm'
            }
            break
        }
        case 'zhugejin_hongyuan': {
            // 己方 3 人以上发动；仅 2 人时，另一名队友用牌能力强于自己才发动
            if (hongyuanShouldActivate(state, playerId, targetIndex)) payload.action = 'confirm'
            break
        }
        case 'zhugejin_mingzhe': {
            payload.action = 'confirm'
            break
        }
        case 'zhugejin_jie_hongyuan': {
            const hyCandidates = (ctx.zhugejin_hongyuan_candidates as number[]) ?? []
            if (hongyuanPicks(state, playerId, hyCandidates, true).length > 0) payload.action = 'confirm'
            break
        }
        case 'zhangliao_tuxi': {
            const tuxiMax = Number(ctx.zhangliao_tuxi_cap ?? ctx.maxTargets ?? 2) || 2
            const plan = planTuxi(state, playerId, targetIndex, { maxPicks: tuxiMax })
            if (plan.length > 0) {
                payload.action = 'confirm'
                payload.targetIndices = plan.map((p) => p.targetIndex)
                const ids = plan.map((p) => p.cardId ?? '')
                if (ids.some(Boolean)) payload.cardIds = ids
            }
            break
        }
        case 'zhangliao_mou_tuxi': {
            // 突袭（谋张辽）：把刚得的牌换成敌方手牌，没有成本；敌方都没手牌才放弃
            if (aliveEnemies(state, playerId).some(({ g }) => g.hand.length > 0)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'bulianshi_zhuiyi': {
            // 追忆：给最需要补牌/回血的己方，没有己方时给已损失体力最多的人
            const zyPool = state.generals
                .map((g, i) => ({ g, i }))
                .filter(({ g }) => g.alive && g !== self)
            if (zyPool.length === 0) break
            const zyNeed = (e: (typeof zyPool)[number]) => (e.g.maxHp - e.g.hp) * 10 - e.g.hand.length
            const zyMate = zyPool
                .filter(({ g }) => !isEnemy(state, g, playerId))
                .sort((a, b) => zyNeed(b) - zyNeed(a))[0]
            const zyPick = zyMate ?? [...zyPool].sort((a, b) => zyNeed(b) - zyNeed(a))[0]
            if (zyPick) {
                payload.action = 'confirm'
                payload.targetIndex = zyPick.i
            }
            break
        }
        case 'zhoufang_youdi': {
            // 诱敌：优先挑手牌最多的敌方；敌方都没牌时退到任意一名其他角色
            const ydPool = state.generals
                .map((g, i) => ({ g, i }))
                .filter(({ g }) => g.alive && g !== self)
            const ydFoe = ydPool
                .filter(({ g }) => isEnemy(state, g, playerId) && g.hand.length > 0)
                .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
            const ydPick = ydFoe ?? ydPool.sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
            if (ydPick) {
                payload.action = 'confirm'
                payload.targetIndex = ydPick.i
            }
            break
        }
        case 'yangzhong_zu_kudu': {
            // 苦渡：重铸最废的两张，把后续摸牌与额外回合交给己方
            const kdCards = self
                ? [...self.hand].sort((a, b) => keepValue(a) - keepValue(b)).slice(0, 2).map((c) => c.id)
                : []
            const kdPool = state.generals
                .map((g, i) => ({ g, i }))
                .filter(({ g }) => g.alive && g !== self)
            const kdAlly = kdPool
                .filter(({ g }) => !isEnemy(state, g, playerId))
                .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
            const kdPick = kdAlly ?? kdPool[0]
            if (kdCards.length === 2 && kdPick) {
                payload.action = 'confirm'
                payload.cardIds = kdCards
                payload.targetIndex = kdPick.i
            }
            break
        }
        case 'xuezong_jiexun': {
            // 诫训：首次发动给己方补牌；次数越多目标要弃的牌越多，之后改给手牌最多的敌方
            const jxUses = self?.jiexunUses ?? 0
            const jxPool = state.generals
                .map((g, i) => ({ g, i }))
                .filter(({ g }) => g.alive && g !== self)
            const jxWanted = jxPool.filter(({ g }) => jxUses === 0
                ? !isEnemy(state, g, playerId)
                : isEnemy(state, g, playerId))
            const jxPick = (jxWanted.length > 0 ? jxWanted : jxPool)
                .sort((a, b) => b.g.hand.length - a.g.hand.length)[0]
            if (jxPick) {
                payload.action = 'confirm'
                payload.targetIndex = jxPick.i
            }
            break
        }
        case 'yangzhong_zu_juetu_keep': {
            // 绝途：每种花色保留价值最高的一张，其余弃掉
            const juetuSuits = new Set<string>()
            const juetuKeep: string[] = []
            for (const c of [...(self?.hand ?? [])].sort((a, b) => keepValue(b) - keepValue(a))) {
                const s = String(c.suit)
                if (juetuSuits.has(s)) continue
                juetuSuits.add(s)
                juetuKeep.push(c.id)
            }
            if (juetuKeep.length > 0) {
                payload.action = 'confirm'
                payload.cardIds = juetuKeep
            }
            break
        }
        case 'sp_sunshangxiang_liangzhu': {
            const healer = state.generals[ctx.sp_sunshangxiang_liangzhu_healerIndex as number]
            payload.action = healer && !isEnemy(state, healer, playerId) ? 'target' : 'confirm'
            break
        }
        case 'luxun_jie_qianxun': {
            if (self && self.hand.length > 0) payload.action = 'confirm'
            break
        }
        case 'sunqian_qianya': {
            const candidates = (ctx.candidateIndices as number[]) ?? []
            const hasCard = !!self && (self.hand.length > 0
                || Object.values(self.equip ?? {}).some(Boolean))
            if (hasCard && candidates.length > 0) payload.action = 'confirm'
            break
        }
        case 'sunqian_jie_qianya_draw':
        case 'sunqian_qianya_draw': {
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'lidian_wangxi':
        case 'lidian_jie_wangxi': {
            // 忘隙：与伤害的另一方各摸一张（界版是自己摸两张再交其一张）。
            // 两种形态都是「自己 +1、对方 +1」，对方是敌人时等于白递一张，只有队友才赚。
            const wxOther = state.generals[ctx.otherIndex as number]
            if (state.deck.length > 0 && wxOther && !isEnemy(state, wxOther, playerId)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'xunyou_zhiyu':
        case 'xunyou_jie_zhiyu': {
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'litong_tuifeng':
        case 'litong_jie_tuifeng': {
            if (self && self.hand.length > 1) payload.action = 'confirm'
            break
        }
        case 'yanyan_juzhan': {
            payload.action = 'confirm'
            break
        }
        case 'madai_qianxi': {
            const qianxiTargets = (ctx.madai_qianxi_candidates as number[]) ?? []
            if (state.deck.length > 0 && qianxiTargets.length > 0) payload.action = 'confirm'
            break
        }
        case 'lidian_xunxun': {
            if (state.deck.length >= 2) payload.action = 'confirm'
            break
        }
        case 'lingtong_xuanfeng': {
            const xfTargets = (ctx.lingtong_xuanfeng_candidates as number[]) ?? []
            if (xfTargets.length > 0) payload.action = 'confirm'
            break
        }
        case 'caifuren_qieting': {
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'taishici_hanzhan': {
            // 酣战①：对手改为随机出牌，只有在对手是敌方时才划算
            const pinOpp = state.pindian
                ? state.generals[state.pindian.opponentIndex]
                : undefined
            if (pinOpp && isEnemy(state, pinOpp, playerId)) payload.action = 'confirm'
            break
        }
        case 'zhangfei_tishen': {
            // 替身：限定技，损失2点体力以上或濒死时才用
            if (self && (self.maxHp - self.hp >= 2 || self.hp <= 1)) payload.action = 'confirm'
            break
        }
        case 'wangyi_zhenlie':
        case 'wangyi_jie_zhenlie': {
            // 贞烈：失去1点体力令对方使用的牌无效，只对敌方的牌发动
            const zlSourceIdx = ctx.attackerIndex
            const zlSource = typeof zlSourceIdx === 'number' ? state.generals[zlSourceIdx] : undefined
            if (self && self.hp > 1 && zlSource && isEnemy(state, zlSource, playerId)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'jushou_jianying': {
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'yujin_mou_xiayuan': {
            // 狭援：弃两张手牌补回队友护甲，只在目标是友方时值得
            const xyTarget = state.generals[ctx.yujin_mou_xiayuan_targetIndex as number]
            if (xyTarget && !isEnemy(state, xyTarget, playerId)) payload.action = 'confirm'
            break
        }
        case 'yujin_mou_jieyue': {
            // 节钺：结束阶段白送队友1点护甲并可能收回一张牌
            payload.action = 'confirm'
            break
        }
        case 'caopi_jie_fangzhu':
        case 'simayi_shen_fangzhu': {
            // 极略·放逐（神司马懿）复用同一段结算，只是阶段键与文案不同
            const fzStage = ctx.caopi_jie_fangzhu_stage ?? ctx.simayi_shen_fangzhu_stage
            if (fzStage === 'choice') {
                // 被放逐者的二选一：手牌够弃、且血线吃紧时宁可翻面
                const lost = Math.max(0,
                    ((ctx.caopi_jie_fangzhu_lost ?? ctx.simayi_shen_fangzhu_lost) as number) ?? 0)
                const own = self ? self.hand.length + equippedCards(self).length : 0
                // 选项里「弃置」可能被引擎标成 disabled（牌不够 X）——置灰项一律不报
                const fzOpts = (ctx.options ?? []) as { action: string; disabled?: boolean }[]
                const fzDisabled = (a: string) => !!fzOpts.find(o => o.action === a)?.disabled
                payload.action = (!self || self.hp <= 1 || own < lost || own < lost + 2 || fzDisabled('discard'))
                    ? 'draw' : 'discard'
                break
            }
            if (skillId === 'simayi_shen_fangzhu') break
            // 发动者：场上有敌人就发
            const fzCands = (ctx.candidateIndices as number[]) ?? []
            if (fzCands.some(i => state.generals[i] && isEnemy(state, state.generals[i], playerId))) {
                payload.action = 'confirm'
            }
            break
        }
        case 'caopi_jie_xingshang': {
            // 行殇：能拿牌就拿牌，没牌可拿才回体力
            const xsOptions = (ctx.options as Array<{ action?: string }> | undefined) ?? []
            payload.action = xsOptions.some(o => o.action === 'take') ? 'take' : 'heal'
            break
        }
        case 'caiwenji_jie_beige': {
            // 悲歌：判定的四种效果（回血/摸两张/弃两张/翻面）全部落在受伤角色身上，自己还要弃一张牌。
            // 受伤的是敌人时等于替对面回血，只在自己或队友身上发动。
            const bgVictim = state.generals[(ctx.caiwenji_jie_beige_victimIndex as number) ?? -1]
            if (self && bgVictim?.alive && !isEnemy(state, bgVictim, playerId)
                && (self.hand.length > 0 || equippedCards(self).length > 0)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'zhoutai_fenji': {
            // 奋激：1点体力换队友两张牌
            if (self && self.hp > 1) payload.action = 'confirm'
            break
        }
        case 'xushu_zhuhai': {
            // 诛害：只对敌方补刀
            const zhTarget = state.generals[ctx.xushu_zhuhai_targetIndex as number]
            if (zhTarget?.alive && isEnemy(state, zhTarget, playerId)) payload.action = 'confirm'
            break
        }
        case 'guanping_jie_longyin': {
            // 龙吟：弃一张牌换回出杀次数；红【杀】关平自摸一张。
            // 只在「代价本身不值钱」或「红杀换一张牌」时发，别把手里最后一张【桃】/【闪】当成本
            if (!self || (self.hand.length === 0 && equippedCards(self).length === 0)) break
            const lyRedSlash = !!ctx.guanping_jie_longyin_red
            const lyCost = [...self.hand, ...equippedCards(self)]
                .sort((a: any, b: any) => keepValue(a) - keepValue(b))[0]
            if (lyCost && (keepValue(lyCost) <= 60 || (lyRedSlash && keepValue(lyCost) <= 80))) {
                payload.action = 'confirm'
            }
            break
        }
        case 'dongcheng_chengzhao': {
            payload.action = 'confirm'
            break
        }
        case 'jiangwei_mou_ranji': {
            // 燃己：优先拿【诈降】的摸牌收益，两选项都能选时也偏向诈降
            const rjOptions = (ctx.options as { action: string }[] | undefined) ?? []
            const rjPick = rjOptions.find((o) => o.action === 'zhaoxiang') ?? rjOptions[0]
            if (rjPick) payload.action = rjPick.action
            break
        }
        case 'jiangwei_mou_ranji_adjust': {
            // 燃己：缺血补血，否则补手牌
            payload.action = self && self.hp <= self.maxHp - 2 ? 'hp' : 'hand'
            break
        }
        case 'jiangwei_mou_kunfen': {
            // 困奋：1点体力换两张牌，受伤前才发动
            if (self && self.hp > 1) payload.action = 'loseHp'
            break
        }
        case 'setup_kingdom': {
            // 开局势力：优先保持武将牌上的固有势力，其余取第一个可选项
            const kdOptions = ((ctx.options as { action: string }[] | undefined) ?? []).map((o) => o.action)
            const kdNative = self ? getGeneralById(self.generalId)?.kingdom : undefined
            payload.action = kdNative && kdOptions.includes(kdNative) ? kdNative : kdOptions[0]
            break
        }
        case 'xiaoqiao_jie_hongyan': {
            // 红颜：男性角色的含花色技能，优先选能摸牌/回复这类纯收益的，其次取第一个
            const hy2Options = ((ctx.options as { action: string; desc?: string }[] | undefined) ?? [])
            const hy2Rank = (o: { desc?: string }) => {
                const d = o.desc ?? ''
                if (/摸|回复|回复体力/.test(d)) return 0
                if (/弃置|伤害/.test(d)) return 2
                return 1
            }
            const hy2Pick = [...hy2Options].sort((a, b) => hy2Rank(a) - hy2Rank(b))[0]
            if (hy2Pick) payload.action = hy2Pick.action
            break
        }
        case 'huban_huiyun': {
            // 晖云：优先让目标摸牌，其次手牌选项，最后展示牌重铸
            const hyOptions = ((ctx.options as { action: string }[] | undefined) ?? [])
                .map((o) => o.action)
            payload.action = hyOptions.includes('draw') ? 'draw'
                : hyOptions.includes('hand') ? 'hand'
                    : hyOptions[0]
            break
        }
        case 'xushao_pingjian': {
            // 评荐：随机三个技能，优先选已经实现且纯被动收益的
            const pjOptions = ((ctx.options as { action: string }[] | undefined) ?? [])
                .map((o) => o.action)
            const pjWanted = ['caocao_jianxiong', 'guojia_yiji', 'simayi_fankui',
                'sunce_jiang', 'sunce_jie_jiang', 'machao_tieqi', 'zhangfei_paoxiao']
            payload.action = pjOptions.find((a) => pjWanted.includes(a)) ?? pjOptions[0]
            break
        }
        case 'lvmeng_jie_botu': {
            // 博图：额外回合是纯收益，有次数就直接发动
            payload.action = 'confirm'
            break
        }
        case 'caomao_juetao': {
            // 决讨：体力为1时依次使用牌堆底的牌，选体力最低的敌方为目标
            const jtCandidates = (ctx.caomao_juetao_candidates as number[]) ?? []
            const jtEnemies = jtCandidates.filter((idx) =>
                state.generals[idx]?.alive && isEnemy(state, state.generals[idx], playerId))
            const jtPool = jtEnemies.length > 0 ? jtEnemies : jtCandidates
            if (jtPool.length === 0) break
            payload.action = 'confirm'
            payload.targetIndex = [...jtPool]
                .sort((a, b) => state.generals[a].hp - state.generals[b].hp)[0]
            break
        }
        case 'caomao_qianlong': {
            // 潜龙：已损失体力值换牌，牌堆有牌就是净赚
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'caiwenji_jie_duanchang': {
            // 断肠：被迫失去一个技能，优先失去列表最后（通常是最不关键的）
            const dcOptions = (ctx.options as { action: string }[] | undefined) ?? []
            if (dcOptions.length > 0) payload.action = dcOptions[dcOptions.length - 1].action
            break
        }
        case 'caiwenji_jie_duanchang_option': {
            // 断肠（新版二选一）：优先让击杀者失去一个技能，没有技能可失去时才弃牌
            const dcPickOptions = (ctx.options as { action: string }[] | undefined) ?? []
            if (dcPickOptions.length > 0) payload.action = dcPickOptions[0].action
            break
        }
        case 'caiwenji_jie_qvzhong': {
            // 曲终：手里有本回合弃置的牌就当【杀】用掉，优先取列表里第一张
            const qzOptions = (ctx.options as { action: string }[] | undefined) ?? []
            if (qzOptions.length > 0) payload.action = qzOptions[0].action
            break
        }
        case 'pangtong_sp_songsang': {
            // 送丧：限定技，回复体力/加上限并获得展骥，纯收益
            payload.action = 'confirm'
            break
        }
        case 'pangtong_sp_guolun_swap': {
            // 过论：用最不值钱的牌交换，净赚对方一张牌
            const glMine = self
                ? [...self.hand].sort((a, b) => keepValue(a) - keepValue(b))[0]
                : undefined
            if (glMine) {
                payload.action = 'confirm'
                payload.cardId = glMine.id
            }
            break
        }
        case 'lusu_jie_haoshi_guard': {
            // 好施（界鲁肃）：把一张牌交给己方鲁肃，团队内部转移，直接交
            const hgOwner = state.generals[ctx.lusu_jie_haoshi_guardOwnerIndex as number]
            if (hgOwner && !isEnemy(state, hgOwner, playerId)) payload.action = 'confirm'
            break
        }
        case 'feiyi_hezhong': {
            // 和衷（费祎）：展示并摸一张，纯赚
            payload.action = 'confirm'
            break
        }
        case 'liyan_duliang_choice': {
            // 督粮（李严）：牌堆还有牌就翻牌堆顶（基本牌交给目标），否则让其多摸一张
            payload.action = state.deck.length >= 2 ? 'peek' : 'draw'
            break
        }
        case 'feiyi_hezhong_mode': {
            // 和衷（费祎）：挑手里普通锦囊更容易对上的方向，都没有就不选
            const hzShown = (ctx.feiyi_hezhong_mode_shown as number) ?? 0
            const hzTricks = self ? self.hand.filter((c) => c.category === CardCategory.TRICK) : []
            const hzOptions = ((ctx.options as { action: string }[] | undefined) ?? [])
                .map((o) => o.action)
            if (hzOptions.includes('greater') && hzTricks.some((c) => c.value > hzShown)) {
                payload.action = 'greater'
            } else if (hzOptions.includes('less') && hzTricks.some((c) => c.value < hzShown)) {
                payload.action = 'less'
            } else {
                payload.action = 'skip'
            }
            break
        }
        case 'yuejin_xiaoguo': {
            // 骁果：弃一张手牌，令该角色选「弃装备且你摸一张」或「受1点伤害」。
            // 这是压对方的手段，用在队友身上等于逼队友弃装备或挨打——只对敌方发动。
            const xgTarget = state.generals[ctx.yuejin_xiaoguo_targetIndex as number]
            if (xgTarget?.alive && isEnemy(state, xgTarget, playerId)
                && (self?.hand.length ?? 0) > 0) payload.action = 'confirm'
            break
        }
        case 'diaochan_biyue': {
            // 闭月通常发；只有摸这一张会破坏队友的换牌配合时才放弃：
            // - 缔盟：队友（鲁肃）会把貂蝉当换牌对象，摸的牌会直接送给敌人；
            // - 清忠：本来最少手牌的是队友，摸一张后最少变成敌人，鲁肃会把牌送给敌人。
            const biyueParts = state.generals
                .map((g, index) => ({ index, g }))
                .filter(({ g }) => g.alive)
            const alliesForCoop = biyueParts.filter(({ g }) => !isEnemy(state, g, playerId))
            const enemiesForCoop = biyueParts.filter(({ g }) => isEnemy(state, g, playerId))
            const biyueHarmful = self ? biyueParts.some(({ index: mateIndex, g: mate }) => {
                if (mateIndex === targetIndex || isEnemy(state, mate, playerId)) return false
                if ((knowsSkill(mate, 'lusu_dimeng') || knowsSkill(mate, 'lusu_jie_dimeng'))
                    && mate.hand.length >= 2) {
                    const preview = biyueParts.map(({ index, g }) => ({
                        index,
                        g: { hand: index === targetIndex ? [...g.hand, { id: '__biyue_preview__' }] : g.hand },
                    }))
                    const pair = pickDimengPair(
                        preview.filter(({ index }) => alliesForCoop.some((a) => a.index === index)),
                        preview.filter(({ index }) => enemiesForCoop.some((e) => e.index === index)),
                        mateIndex,
                        mate.hand.length,
                    )
                    if (pair?.ally === targetIndex) return true
                }
                if (knowsSkill(mate, 'luzhi_qingzhong')) {
                    const others = biyueParts.filter(({ index }) => index !== mateIndex)
                    const minInfo = (selfHand: number) => {
                        const counts = others.map(({ index, g }) => ({
                            index, g, count: index === targetIndex ? selfHand : g.hand.length,
                        }))
                        const min = Math.min(...counts.map((entry) => entry.count))
                        const atMin = counts.filter((entry) => entry.count === min)
                        return { hasAllyMin: atMin.some(({ g }) => !isEnemy(state, g, playerId)) }
                    }
                    if (minInfo(self.hand.length).hasAllyMin && !minInfo(self.hand.length + 1).hasAllyMin) {
                        return true
                    }
                }
                return false
            }) : false
            if (!biyueHarmful && state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'zumao_yinbing': {
            // 引兵：把非基本牌置于武将牌上，受伤后移去一张并摸一张。
            // 只动手牌——把已装备的武器/防具也存进去等于自废装备，换来的只是受伤后摸一张，净亏。
            if (self && self.hand.some((c) => c.category !== CardCategory.BASIC)) payload.action = 'confirm'
            break
        }
        case 'daqiao_liuli': {
            // 流离：弃1牌，把这张杀转给攻击范围内的另一角色。
            // 优先转给攻击范围内的敌人；若大乔是被集火目标且范围内没有敌人，
            // 才考虑把伤害转给卖血队友（不卖血的队友挨刀纯亏）。
            const attacker = state.generals[ctx.attackerIndex ?? -1]
            if (!self) break
            const needed = Number(ctx.requiredDodges ?? 1)
            const focused = focusMargin(state, targetIndex) > 0
            // 弃掉武器后攻击范围会变为 1，需按弃牌后的范围判断能否转移
            const inRangeAfter = (card: Card, g: GameState['generals'][number]) => {
                const range = self.equip.weapon?.id === card.id ? 1 : (self.equip.weapon?.attackRange ?? 1)
                return getAttackRange(self, g, state.generals).distance <= range
            }
            const enemyTargetsFor = (card: Card) => state.generals.filter(
                (g) => g.alive && g !== self && g !== attacker && isEnemy(state, g, playerId) && inRangeAfter(card, g))
            const sellBloodTargetsFor = (card: Card) => focused
                ? state.generals.filter((g) => g.alive && g !== self && g !== attacker
                    && !isEnemy(state, g, playerId) && g.hp > 1 && damageBackfire(g) > 0 && inRangeAfter(card, g))
                : []
            const cards = [...self.hand, ...equippedCards(self)]
                .sort((a, b) => keepValue(a) - keepValue(b))
            const payEnemy = cards.find((card) => enemyTargetsFor(card).length > 0)
            const payAlly = focused ? cards.find((card) => sellBloodTargetsFor(card).length > 0) : undefined
            if (!payEnemy && !payAlly) break
            const dodge = [...self.hand].filter(isDodge).sort((a, b) => keepValue(a) - keepValue(b))[0]
            // 不用闪就得全额吃伤害；用闪则每张按 needed 张计（方天画戟等多段杀）。
            const dodgeCost = dodge ? keepValue(dodge) * Math.max(1, needed) : Number.POSITIVE_INFINITY
            let chosen: Card | undefined
            let chosenCost = Number.POSITIVE_INFINITY
            if (payEnemy) {
                const cost = keepValue(payEnemy)
                if (cost <= dodgeCost) {
                    chosen = payEnemy
                    chosenCost = cost
                }
            }
            if (payAlly) {
                const backfire = Math.max(...sellBloodTargetsFor(payAlly).map((g) => damageBackfire(g)))
                // 卖血队友把这一刀变成收益，折算后成本更低才值得牺牲队友体力。
                const cost = keepValue(payAlly) - backfire * 2
                if (cost <= dodgeCost && cost < chosenCost) {
                    chosen = payAlly
                    chosenCost = cost
                }
            }
            if (chosen) {
                payload.action = 'confirm'
                payload.cardId = chosen.id
            }
            break
        }
        case 'xiaoqiao_tianxiang':
        case 'xiaoqiao_jie_tianxiang': {
            // 天香：弃♥牌把伤害转出去。没有正收益目标且自己不会死时宁可自己吃伤害。
            if (!self) break
            const jie = skillId === 'xiaoqiao_jie_tianxiang'
            const isHeartLike = (c: Card) =>
                c.suit === CardSuit.HEART ||
                (c.suit === CardSuit.SPADE && knowsSkill(self, 'xiaoqiao_hongyan'))
            const hearts = (jie ? [...self.hand, ...equippedCards(self)] : self.hand).filter(isHeartLike)
            if (hearts.length === 0) break
            const cheapest = [...hearts].sort((a, b) => keepValue(a) - keepValue(b))[0]
            const amount = (ctx.damageAmount as number) || 1
            const targetChoice = pickTianxiangTarget(state, targetIndex, {
                attackerIndex: ctx.attackerIndex as number | undefined,
                damageAmount: amount,
                jie,
                discardedCard: jie ? cheapest : undefined,
            })
            if (!targetChoice) break
            // 用户口径：小乔只要有天香牌通常会转移伤害保住自己的血线。
            // 目标由 pickTianxiangTarget 挑：优先敌人（避开卖血收益高的敌人，能击杀/普通敌人更优）。
            payload.action = 'confirm'
            if (!jie) payload.cardId = cheapest.id
            break
        }
        case 'equip_stone_axe': {
            // 贯石斧：弃2张牌让杀命中，只在能斩杀或打主帅时值得
            const axeTarget = state.generals[ctx.targetIndex ?? -1]
            if (!self || !axeTarget?.alive) break
            const worthIt = axeTarget.hp <= 2 || isLordRole(axeTarget.seatRole)
            if (!worthIt) break
            const axeId = self.equip.weapon?.id
            const cardIds = lowestValueCardsWithEquip(self, 2, axeId ? [axeId] : [])
            if (cardIds.length === 2) {
                payload.action = 'confirm'
                payload.cardIds = cardIds
            }
            break
        }
        case 'equip_green_dragon': {
            // 青龙偃月刀：再出一张杀追杀（黠慧锁定的杀拿不出去）
            const slash = self?.hand.find((c) => isSlash(c) && !xiahuiLocksCard(self, c))
            if (slash) {
                payload.action = 'confirm'
                payload.cardId = slash.id
            }
            break
        }
        case 'equip_ice_sword': {
            // 寒冰剑：弃目标2张牌代替伤害。只在两种情形发动：
            //   1) 这一刀是敌人卖血收益（不希望造成伤害）；
            //   2) 能拆到明的高价值牌（关键装备、已知手牌中的桃/酒等）。
            // 其余情况直接造成伤害；只能拆1张牌或足以击杀时一律不发动。
            const iceTarget = state.generals[ctx.targetIndex ?? -1]
            if (!self || !iceTarget?.alive) break
            const iceAttack = ctx.attackCard as Card | undefined
            const iceNature = iceAttack ? slashNature(iceAttack) : 'normal'
            const iceDamageCtx = {
                state,
                source: self,
                amount: (ctx.killDamage as number) ?? 1,
                nature: iceNature,
                ignoresArmor: iceAttack?.ignoreArmor === true || (self.zhongyiCards?.length ?? 0) > 0,
            }
            const iceDamage = effectiveDamage(iceTarget, iceDamageCtx)
            if (iceTarget.hp <= iceDamage) break
            const stealableEquip = stealableEquipSlots(iceTarget)
            if (iceTarget.hand.length + stealableEquip.length < 2) break
            const isFoe = isEnemy(state, iceTarget, playerId)
            const sellBlood = isFoe && (damageBackfire(iceTarget) > 0
                || damageTriggerValue(iceTarget, iceDamageCtx) >= 8)
            const keyEquip = isFoe && stealableEquip.some((slot) => {
                const equip = iceTarget.equip[slot]
                return !!equip && (equip.name === EquipmentCardName.CROSSBOW
                    || equipCardValue(equip) >= 68)
            })
            const knownKeyHand = isFoe && knownHand(state, ctx.targetIndex!).some((c) =>
                c.name === BasicCardName.PEACH || c.name === BasicCardName.WINE
                || keepValue(c, iceTarget) >= 90)
            // 敌人是用牌能力强（嘲讽表 hand 系数高）且缺牌、血量健康的武将：
            // 弃掉两张未知手牌比打 1 点血更能打乱其后续回合。
            const strongLowHand = isFoe
                && iceTarget.hand.length > 0 && iceTarget.hand.length <= 2
                && iceTarget.hp >= 3 && iceTarget.hp > iceTarget.maxHp / 2
                && tauntPresetOf(iceTarget.generalId).hand >= 6
            if (sellBlood || keyEquip || knownKeyHand || strongLowHand) payload.action = 'confirm'
            break
        }
        case 'equip_kylin_bow': {
            // 麒麟弓：目标有马才发动（放弃同样造成伤害）。
            // 注意：confirm 后的 EQUIP_KYLIN_BOW_CHOICE 会先造伤再弹出自身 pending，
            // 若本次伤害直接打死目标，濒死询问会被误弹出导致卡死，因此致死的伤害一律放弃。
            const bowTarget = state.generals[ctx.targetIndex ?? -1]
            const bowDamage = (ctx.killDamage as number) ?? 1
            const bowNature = (ctx.attackCard as Card | undefined)?.nature
            const chainRisk = !!bowTarget?.chained && (bowNature === 'fire' || bowNature === 'thunder')
            if (bowTarget?.alive &&
                (bowTarget.equip.plus_horse || bowTarget.equip.minus_horse) &&
                bowTarget.hp > bowDamage &&
                !chainRisk) {
                payload.action = 'confirm'
            }
            break
        }
        case 'equip_kylin_bow_auto': {
            // 只有一匹马：auto 分支会先移除自身再结算，安全；同样避开致死与铁索传导
            const bowTarget = state.generals[ctx.targetIndex ?? -1]
            const bowDamage = (ctx.killDamage as number) ?? 1
            const bowNature = (ctx.attackCard as Card | undefined)?.nature
            const chainRisk = !!bowTarget?.chained && (bowNature === 'fire' || bowNature === 'thunder')
            if (bowTarget?.alive && bowTarget.hp > bowDamage && !chainRisk) payload.action = 'confirm'
            break
        }
        case 'equip_double_swords': {
            // 雌雄双股剑：有手牌才能逼对方弃牌，否则等于白送对方一张牌
            if ((self?.hand.length ?? 0) > 0) payload.action = 'confirm'
            break
        }
        case 'chengong_mingce': {
            // 明策：受牌者的选择 —— 能对敌方出杀就出杀，否则摸一张牌
            const mingceIdx = ctx.chengong_mingce_slashTargetIndex as number
            const mingceTarget = typeof mingceIdx === 'number' && mingceIdx >= 0
                ? state.generals[mingceIdx] : undefined
            payload.action = mingceTarget?.alive && isEnemy(state, mingceTarget, playerId)
                ? 'mingce_slash'
                : 'mingce_draw'
            break
        }
        case 'fuwan_moukui': {
            // 谋溃：摸一 / 弃一；无论选哪项，杀被闪抵消时都要还一张，故优先拆敌方关键牌
            const moukuiTarget = state.generals[ctx.fuwan_moukui_targetIndex ?? -1]
            const moukuiHasCard = !!moukuiTarget && moukuiTarget.alive &&
                (moukuiTarget.hand.length > 0 || equippedCards(moukuiTarget).length > 0)
            if (moukuiHasCard && isEnemy(state, moukuiTarget, playerId)) {
                payload.action = 'moukui_discard'
            } else {
                payload.action = 'moukui_draw'
            }
            break
        }
        case 'fuwan_jie_moukui': {
            // 谋溃（界伏完）：摸一 / 弃其一 / 都选；都选未造成伤害会失去1点体力，血量吃紧时不选
            const mkTarget = state.generals[ctx.fuwan_moukui_jingTargetIndex ?? -1]
            const mkSelf = state.generals[targetIndex]
            const mkOptions = (ctx.options as { action: string }[] | undefined) ?? []
            const mkHas = (a: string) => mkOptions.some((o) => o.action === a)
            if (mkTarget?.alive && isEnemy(state, mkTarget, playerId) && mkHas('moukui_jing_discard')) {
                const mkBoth = mkHas('moukui_jing_both') && (mkSelf?.hp ?? 3) > 2
                    && mkTarget.hand.length >= 2 && (mkSelf?.hand.length ?? 0) <= 2
                payload.action = mkBoth ? 'moukui_jing_both' : 'moukui_jing_discard'
            } else {
                payload.action = 'moukui_jing_draw'
            }
            break
        }
        case 'diaochan_jie_qiaoji': {
            // 巧计：手牌吃紧时取【离魂】换牌，否则取【离间】做控制
            const qjSelf = state.generals[targetIndex]
            payload.action = (qjSelf?.hand.length ?? 0) <= 2 ? 'lihun' : 'lijian'
            break
        }
        case 'xuchu_jie_luoyi': {
            // 裸衣：亮出牌堆顶 X 张（X=空白装备栏数，5 个栏全空时是 5 张），换基本牌/武器/【决斗】。
            // 亮到的张数决定放弃摸牌的代价是否划算：X=0 一张都拿不到、X=1 也基本白扔摸牌阶段，
            // 所以空白栏位 ≥2 才考虑发动。
            const luoyiSelf = state.generals[targetIndex]
            const luoyiEmpty = luoyiSelf
                ? EQUIP_SLOT_ORDER.filter((slot) => !luoyiSelf.equip[slot]).length
                : 0
            if (luoyiSelf && luoyiEmpty >= 2 &&
                (luoyiSelf.hand.some(c => isSlash(c) || c.name === TrickCardName.DUEL) ||
                    luoyiSelf.hand.length <= 2 || luoyiEmpty >= 3)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'caifuren_xianzhou': {
            // 献州：对方在「令蔡夫人回复」与「对其攻击范围内至多 X 名角色各造成 1 点伤害」中二选一，
            // 必须回合法选项而非 confirm（confirm 会让该选项按放弃处理）
            const xzOptions = ctx.options as { action: string; label: string }[] | undefined
            if (xzOptions && xzOptions.length > 0) {
                payload.action = pickSkillOption(state, self, playerId, skillId, xzOptions, ctx)
            }
            break
        }
        case 'wangping_feijun': {
            // 飞军：敌方王平且自己有装备时交装备，避免其摸两张
            const feijunUser = state.generals[ctx.wangping_feijun_userIndex ?? -1]
            const feijunSelf = state.generals[targetIndex]
            if (feijunUser && feijunSelf && isEnemy(state, feijunUser, playerId)
                && equippedCards(feijunSelf).length > 0) {
                payload.action = 'confirm'
            }
            break
        }
        case 'xiahoudun_jing_ganglie': {
            // 刚烈（竞）：先选一名其他角色再判定，红色1点伤害、黑色弃其一张牌，牌堆非空且有其他角色就发动
            const ganglieJingSelf = state.generals[targetIndex]
            const ganglieJingOther = state.generals.some((g) => g.alive && g !== ganglieJingSelf)
            if (state.deck.length > 0 && ganglieJingSelf?.alive && ganglieJingOther) {
                payload.action = 'confirm'
            }
            break
        }
        case 'wangyi_miji': {
            // 秘计：已受伤时摸 X 张，总是发动
            const mijiSelf = state.generals[targetIndex]
            if (mijiSelf && mijiSelf.hp < mijiSelf.maxHp) payload.action = 'confirm'
            break
        }
        case 'wangyi_miji_give': {
            // 秘计交牌：有队友就交
            const giver = state.generals[targetIndex]
            if (giver && myGenerals(state, playerId).some(({ g }) => g.alive && g !== giver)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'sunqian_shuomeng': {
            // 说盟：双方各出一张手牌拼点，牌差本来就是 0——不是「必然损一张」。
            // 赢 = 视为【无中生有】（净 +1）；没赢 = 被【过河拆桥】拆一张（净 -1），且拆哪张可控。
            // 拼点固定出最大点数牌（见 ai-respond-branches 的 SKILL_SHUOMENG_CARD），所以要按这张牌判断胜算。
            const speaker = state.generals[targetIndex]
            if (!speaker || speaker.hand.length === 0 || state.deck.length === 0) break
            const smMax = Math.max(...speaker.hand.map((c) => c.value))
            // ① 自己有 Q/K：基本稳赢，直接换【无中生有】
            if (smMax >= 12) {
                payload.action = 'confirm'
                break
            }
            // ② 对方手牌全是明牌且都比自己的小：可以确保赢
            const smSureWin = aliveEnemies(state, playerId).some(({ index }) => {
                const foe = state.generals[index]
                if (!foe || foe.hand.length === 0) return false
                const known = knownHand(state, index)
                return foe.hand.every((c) => c.value < smMax && known.some((k) => k.id === c.id))
            })
            if (smSureWin) {
                payload.action = 'confirm'
                break
            }
            // ③ 自己不是被集火对象：输了也只亏一张废牌，输赢都不算亏，可以试
            if (speaker.hp >= speaker.maxHp - 1 && speaker.hand.length >= 2) {
                payload.action = 'confirm'
            }
            break
        }
        case 'dingfeng_jie_duanbing': {
            // 短兵：重合目标里只要有自己的敌人就发动
            const overlap = (ctx.dingfeng_duanbing_overlapIndices as number[]) ?? []
            const foeIdx = new Set(aliveEnemies(state, playerId).map(({ index }) => index))
            if (overlap.some(i => foeIdx.has(i))) payload.action = 'confirm'
            break
        }
        case 'wangji_qizhi': {
            const candidates = (ctx.wangji_qizhi_candidates as number[]) ?? []
            if (candidates.length > 0) payload.action = 'confirm'
            break
        }
        case 'wangji_jinqu': {
            // 进趋：结束阶段摸两张，然后弃至 X 张（X = 本回合【奇制】次数）。
            // 发动后手牌变成 X 张，净变化 = X - 当前手牌；X=0 时摸完再全弃，等于白扔一轮手牌。
            const jqLimit = Math.max(0, ctx.wangji_jinqu_qizhiLimit ?? 0)
            if (jqLimit >= 1 && jqLimit >= (self?.hand.length ?? 0)) payload.action = 'confirm'
            break
        }
        case 'luxun_jie_lianying': {
            // 连营：令至多 X 名角色各摸一张。结算读 payload.targetIndices，不给就只有自己摸一张，
            // 等于白白浪费 X-1 个名额——按「自己 + 手牌最少的队友」补齐。
            if (state.deck.length > 0) {
                payload.action = 'confirm'
                const lyMax = Math.max(1, (ctx.luxun_jie_lianying_max as number) ?? 1)
                const lyMates = state.generals
                    .map((g, i) => ({ g, i }))
                    .filter(({ g, i }) => g.alive && i !== targetIndex && !isEnemy(state, g, playerId))
                    .sort((a, b) => a.g.hand.length - b.g.hand.length)
                payload.targetIndices = [targetIndex, ...lyMates.map((m) => m.i)].slice(0, lyMax)
            }
            break
        }
        case 'sunshangxiang_xiaoji': {
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'dengai_tuntian': {
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'pangde_jianchu': {
            // 鞬出：弃杀的目标一张牌，非基本牌则其不能闪；基本牌则其获得此【杀】。
            // 目标可能是被【借刀杀人】逼着砍的队友，那等于替对方拆牌，所以按敌我分流。
            const jcTarget = state.generals[ctx.pangde_jianchu_targetIndex as number]
            if (jcTarget && isEnemy(state, jcTarget, playerId)
                && (jcTarget.hand.length > 0 || equippedCards(jcTarget).length > 0)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'xuyou_shicai': {
            if (state.deck.length > 0 || state.discard.length > 0) payload.action = 'confirm'
            break
        }
        case 'guotu_jigong': {
            if (self && self.hand.length <= 2) payload.action = 'confirm'
            break
        }
        case 'luji_zhenglun': {
            if (self && self.hand.length >= 2) payload.action = 'confirm'
            break
        }
        case 'fazheng_jie_xuanhuo': {
            // 界法正眩惑：手牌够两张、场上有两名其他角色时才发动
            const xhSelf = state.generals[targetIndex]
            const xhOthers = state.generals.filter(g => g.alive && g !== xhSelf).length
            if (xhSelf && xhSelf.hand.length >= 2 && xhOthers >= 2) payload.action = 'confirm'
            break
        }
        case 'xiahoushi_qiaoshi': {
            // 樵拾：与当前回合角色各摸一张，然后手牌数不相等则本技能本轮失效。
            // 当前回合角色是敌人时，等于替对面补一张还把自己的技能搭进去，只在队友/自己回合发动。
            const qsPartner = state.generals[(ctx.xiahoushi_qiaoshi_partnerIndex as number) ?? -1]
            if (qsPartner?.alive && !isEnemy(state, qsPartner, playerId)) payload.action = 'confirm'
            break
        }
        case 'masu_zhiman': {
            const zhimanVictim = state.generals[ctx.masu_zhiman_targetIndex as number]
            if (zhimanVictim && isEnemy(state, zhimanVictim, playerId)
                && (zhimanVictim.hand.length > 0 || equippedCards(zhimanVictim).length > 0)) {
                payload.action = 'confirm'
            }
            break
        }
        // ══ 乱斗版扩展（五）：新增武将（确认类） ══
        case 'zhonghui_quanji': {
            // 权计：摸一张牌并把一张手牌变成“权”，只有收益
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'zhangchunhua_shangshi': {
            // 伤逝：手牌补至已损体力，无代价
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'zhangsong_qiangshi': {
            // 强识：有人有手牌就观看
            if (state.generals.some((g) => g.alive && g.hand.length > 0 && g !== self)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'fuhuanghou_zhuikong': {
            // 惴恐：赢则封锁对方本回合的目标；输则给一张牌并挨一刀
            const ckFoe = state.generals[ctx.fuhuanghou_zhuikong_opponentIndex as number]
            const ckCards = self?.hand ?? []
            const ckFoeCards = ckFoe?.hand ?? []
            if (ckFoe && ckCards.length > 0 && ckFoeCards.length > 0) {
                const myBig = Math.max(...ckCards.map((c) => c.value))
                const foeBig = Math.max(...ckFoeCards.map((c) => c.value))
                // 己方血少时更值得赌；对方可能有大牌时收敛
                if (myBig >= foeBig - 2 || (self?.hp ?? 3) <= 1) payload.action = 'confirm'
            }
            break
        }
        case 'caochong_renxin': {
            // 仁心：翻面+弃装备牌救濒死队友
            const rxTarget = state.generals[ctx.caochong_renxin_targetIndex as number]
            const rxSelf = state.generals[targetIndex]
            const rxHasEquip = !!rxSelf && (equippedCards(rxSelf).length > 0
                || rxSelf.hand.some((c) => c.category === CardCategory.EQUIPMENT))
            if (rxTarget && rxHasEquip && !isEnemy(state, rxTarget, playerId)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'caochong_chengxiang': {
            // 称象：亮牌后获得点数之和≤13的任意张，纯收益
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'caorui_huituo': {
            // 恢拓：令一名角色判定（红回血/黑摸牌），总有收益
            if (state.deck.length > 0) payload.action = 'confirm'
            break
        }
        case 'liufeng_xiansi': {
            // 陷嗣①：取其他角色各一张牌变成“逆”
            if (state.generals.some((g) => g.alive && g !== self
                && (g.hand.length > 0 || equippedCards(g).length > 0))) {
                payload.action = 'confirm'
            }
            break
        }
        case 'liufeng_xiansi_use': {
            // 陷嗣②：移去两张“逆”，视为对刘封使用【杀】
            const xsOwner = state.generals[ctx.liufeng_xiansi_ownerIndex as number]
            if (xsOwner && xsOwner.alive && isEnemy(state, xsOwner, playerId)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'zhanghe_qiaobian': {
            // 巧变：弃一张手牌跳过本阶段，按阶段判断收益
            if (!self || self.hand.length === 0) break
            const zbPhase = (ctx.zhanghe_qiaobian_phase as string) ?? ''
            const zbJunk = self.hand.filter((c) => !isSlash(c) && !isDodge(c) && !isPeach(c)).length
            if (zbPhase === 'judge') {
                // 判定阶段：判定区有自己的延时锦囊时跳过等于躲开
                if (self.judgeZone.length > 0) payload.action = 'confirm'
                break
            }
            if (zbPhase === 'draw') {
                // 摸牌阶段：换成两次偷手牌，手牌够付代价才做
                const zbVictims = state.generals.filter((g) => g.alive
                    && isEnemy(state, g, playerId) && g.hand.length > 0).length
                if (zbVictims > 0 && self.hand.length >= 2) payload.action = 'confirm'
                break
            }
            if (zbPhase === 'action') {
                // 出牌阶段：只在敌方有关键装备牌时跳过
                const zbFoeEquip = state.generals.some((g) => g.alive
                    && isEnemy(state, g, playerId) && equippedCards(g).length > 0)
                if (zbFoeEquip && zbJunk > 0) payload.action = 'confirm'
                break
            }
            if (zbPhase === 'discard') {
                // 弃牌阶段：反正要弃，不如弃一张直接跳过整个弃牌阶段
                if (self.hand.length > self.hp) payload.action = 'confirm'
                break
            }
            break
        }
        case 'huangfusong_yanjing': {
            // 焰靖：先付代价后收收益——跳过的是自己的下 X 个阶段，X 取目标杀伤后的体力值。
            // 只有能把目标打到 2 血及以下（X ≤ 2，代价可接）且有敌人在候选里才发动。
            const yjCands = ctx.huangfusong_yanjing_cands ?? []
            const yjValid = yjCands.some((i) => {
                const g = state.generals[i]
                return !!g?.alive && isEnemy(state, g, playerId) && g.hp <= 2
            })
            if (self?.alive && yjValid) payload.action = 'yanjing'
            break
        }
        case 'huangfusong_fenyue': {
            // 奋钺：阳面白摸两张；阴面白用一张手牌，手牌不为空才发
            if (!self?.alive) break
            const fyForm = ctx.huangfusong_fenyue_form ?? 'yang'
            if (fyForm === 'yang' || self.hand.length > 0) payload.action = 'fenyue'
            break
        }
        case 'dongbai_lianzhu': {
            // 连诛的目标侧二选一：给董白两张（＝我们摸两张）还是自己弃两张。
            // 董白是队友就送她摸牌；是敌人时手里够多、弃得起两张才弃，
            // 否则宁可她摸两张也不把自己的牌搭进去（弃牌的挑牌权在引擎手里，可能弃掉好牌）。
            const lzOwner = state.generals[ctx.dongbai_lianzhu_ownerIndex ?? -1]
            if (!self?.alive) break
            const lzAllyOwner = !!lzOwner && !isEnemy(state, lzOwner, playerId)
            payload.action = (!lzAllyOwner && self.hand.length >= 4) ? 'discard' : 'draw'
            break
        }
        case 'dongbai_lianzhu_free': {
            // 黠慧②：手里有黑牌才有代价，付得起就发（本回合限一次，条件已由引擎把关）
            const hasBlack = self?.hand.some((c) => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
            if (self?.alive && hasBlack) payload.action = 'lianzhu_free'
            break
        }
        case 'menghuo_mou_jixu_duel': {
            // 击虚后半：伤害已成立，把手里剩下的牌当【决斗】再来一刀（无距离、不耗次数）
            const jxFoe = state.generals.some((g) => g.alive && isEnemy(state, g, playerId))
            if (self?.alive && self.hand.length > 0 && jxFoe) payload.action = 'jixu_duel'
            break
        }
        case 'gaoding_manyi': {
            // 蛮异三选一：能打敌人就「伤害＋摸牌」两手抓（背水只是封住换势力，通常无碍），
            // 打不到敌人（候选里只有队友）就退成只摸两张。
            if (!self?.alive) break
            const myOptions = (ctx.options as { action: string }[] | undefined) ?? []
            const dmCands = ctx.gaoding_manyi_damageCands ?? []
            const drCands = ctx.gaoding_manyi_drawCands ?? []
            const myFoeHit = dmCands.some((i) => {
                const g = state.generals[i]
                return !!g?.alive && isEnemy(state, g, playerId)
            })
            if (myFoeHit && myOptions.some((o) => o.action === 'both')) payload.action = 'both'
            else if (myFoeHit) payload.action = 'damage'
            else if (drCands.length > 0 && myOptions.some((o) => o.action === 'draw')) payload.action = 'draw'
            break
        }
        case 'sunziliufang_qinshen': {
            // 勤慎：白摸 X 张（X 为本回合没进过弃牌堆的花色数），弹窗即代表 X ≥ 1，一律发
            if (self?.alive) payload.action = 'qinshen'
            break
        }
        case 'sunziliufang_weidang_use': {
            // 伪谠：沉底换上来的是自己用得出去的牌就接着用（相当于白赚一张的节奏）
            if (self?.alive) payload.action = 'weidang_use'
            break
        }
        case 'liuzhang_mou_jutu': {
            // 据土①：弃一张红牌换免伤。只在「这一下会进濒死」或「伤害≥2、自己手牌富裕」时换，
            // 手牌数＞体力才走得到这里，所以拿一张红牌不会把手牌打薄到别处吃亏。
            if (!self?.alive) break
            const jtAmount = (ctx.liuzhang_mou_jutu_amount as number) || 1
            if (self.hp - jtAmount <= 0) payload.action = 'confirm'
            else if (jtAmount >= 2 && self.hp - jtAmount <= 1) payload.action = 'confirm'
            break
        }
        case 'liuzhang_mou_jutu_draw': {
            // 据土②：白摸两张，纯收益
            if (self?.alive) payload.action = 'confirm'
            break
        }
        case 'yangfeng_mou_qijue': {
            // 歧抉：限定技，救自己或队友时发；救敌人等于给对面回两血，不发。
            if (!self?.alive) break
            const qjDying = state.generals[(ctx.yangfeng_mou_qijue_dyingIndex as number) ?? -1]
            if (qjDying && !isEnemy(state, qjDying, playerId)) payload.action = 'confirm'
            break
        }
        case 'yangfeng_mou_xieshi': {
            // 挟势：从本回合进弃牌堆的牌里挑一张最值当的。候选只在 option 的 `use:<cardId>` 里，
            // 牌面从弃牌堆按 id 找回（引擎结算时也是这么取的）。
            if (!self?.alive) break
            const xsOptions = ((ctx.options as { action: string }[] | undefined) ?? [])
                .map((o) => o.action)
                .filter((a) => a.startsWith('use:'))
            const xsCardOf = (action: string) => state.discard.find((c) => c.id === action.slice(4))
            const xsFoes = state.generals.filter((g) => g.alive && isEnemy(state, g, playerId))
            const xsPeach = xsOptions.find((a) => isPeach(xsCardOf(a) ?? ({} as Card)))
            if (xsPeach && self.hp < self.maxHp) {
                payload.action = xsPeach
                break
            }
            const xsSlash = xsOptions.find((a) => {
                const c = xsCardOf(a)
                if (!c || !isSlash(c)) return false
                return xsFoes.some((g) => getAttackRange(self, g, state.generals).inRange)
            })
            if (xsSlash) {
                payload.action = xsSlash
                break
            }
            // 拆/顺要有牌可拿，决斗/火攻/南蛮/万箭要有敌人，否则这一发是空转
            const xsDismantle = xsOptions.find((a) => {
                const c = xsCardOf(a)
                return !!c && (c.name === TrickCardName.DISMANTLE || c.name === TrickCardName.STEAL
                    || c.name === TrickCardName.TUIXIN)
                    && xsFoes.some((g) => g.hand.length > 0 || equippedCards(g).length > 0)
            })
            if (xsDismantle) {
                payload.action = xsDismantle
                break
            }
            const xsOffense = xsOptions.find((a) => {
                const c = xsCardOf(a)
                return !!c && (c.name === TrickCardName.DUEL || c.name === TrickCardName.FIRE_ATTACK
                    || c.name === TrickCardName.BARBARIANS || c.name === TrickCardName.ARROWS)
                    && xsFoes.length > 0
            })
            if (xsOffense) payload.action = xsOffense
            break
        }
        case 'laiyinger_xiaowu_dir': {
            // 绡舞：方向优先下家（首个目标常为敌方，可争「令自己摸牌较多」分支）
            payload.action = 'next'
            break
        }
        case 'laiyinger_xiaowu_pick': {
            // 绡舞：每名被选中的角色为自己选择；同阵营让来莺儿摸，敌方自己摸（体力>1 时）
            if (!self?.alive) break
            const xwOwner = state.generals[Number(ctx.laiyinger_xiaowu_owner ?? -1)]
            const xwSameSide = !!xwOwner && (xwOwner.faction === self.faction || xwOwner.playerId === self.playerId)
            payload.action = xwSameSide ? 'you' : (self.hp > 1 ? 'self' : 'you')
            break
        }
        case 'yuanshao_jie_luanji_skip': {
            payload.action = 'full'
            break
        }
        case 'ganfuren_zhijie': {
            // 智诫：展示当前出牌阶段角色一张手牌，之后其使用同类别牌会摸一弃X；只对己方发动
            if (!self?.alive) break
            const zjTarget = state.generals[(ctx.ganfuren_zhijie_target as number) ?? -1]
            if (zjTarget?.alive && zjTarget.hand.length > 0 && !isEnemy(state, zjTarget, playerId)) {
                payload.action = 'confirm'
            }
            break
        }
        case 'ganfuren_shushen': {
            // 淑慎：回复后让队友摸两张 / 一次获得至少两张后让受伤队友回血
            if (!self?.alive) break
            const ssKind = String(ctx.ganfuren_shushen_kind ?? 'heal')
            const ssCands = (ctx.ganfuren_shushen_candidates as number[] | undefined) ?? []
            if (ssKind === 'gain') {
                if (ssCands.some((i) => {
                    const g = state.generals[i]
                    return !!g?.alive && !isEnemy(state, g, playerId) && g.hp < g.maxHp
                })) payload.action = 'confirm'
            } else if (ssCands.some((i) => {
                const g = state.generals[i]
                return !!g?.alive && !isEnemy(state, g, playerId)
            })) {
                payload.action = 'confirm'
            }
            break
        }
        case 'taishici_sp_zhenfeng': {
            // 振锋：对敌人优先获得其一张手牌，其次弃置其区域一张牌；对自己人放弃
            if (!self?.alive) break
            const zfTarget = state.generals[(ctx.taishici_sp_zhenfeng_target as number) ?? -1]
            if (!zfTarget?.alive || !isEnemy(state, zfTarget, playerId)) break
            if (ctx.taishici_sp_zhenfeng_canGain && zfTarget.hand.length > 0) {
                payload.action = 'gain'
            } else if (ctx.taishici_sp_zhenfeng_canDiscard) {
                payload.action = 'discard'
            }
            break
        }
        case 'jiangwei_sp_youfu_ask': {
            payload.action = 'confirm'
            break
        }
        case 'jiangwei_sp_youfu_tiaoxin': {
            if (!self?.alive) break
            // 引擎只下发目标做得到的选项；按 options 选，避免在无牌可弃时报出会被拒的 discard
            const txOpts = ((ctx.options as { action?: string }[] | undefined) ?? []).map((o) => o.action)
            if (txOpts.includes('slash') && self.hand.some((c) => isSlash(c))) payload.action = 'slash'
            else if (txOpts.includes('discard')) payload.action = 'discard'
            break
        }
        case 'heyan_yaichai_choice': {
            if (!self?.alive) break
            payload.action = self.hand.length >= 3 ? 'forbid' : 'discard'
            break
        }
        case 'heyan_qingtan_suit': {
            const qtOwner = state.generals[Number(ctx.heyan_qingtan_owner ?? -1)]
            const qtCounts = new Map<string, number>()
            for (const sel of qtOwner?.heyanQingtanSelections ?? []) {
                const c = state.generals[sel.index]?.hand.find((h) => h.id === sel.cardId)
                if (c) qtCounts.set(String(c.suit), (qtCounts.get(String(c.suit)) ?? 0) + 1)
            }
            const qtBest = [...qtCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
            if (qtBest) payload.action = qtBest
            break
        }
        case 'wufu_zhonge_self':
        case 'wufu_zhonge_other': {
            payload.action = '1'
            break
        }
        case 'huangchengyan_zecai_ask': {
            payload.action = 'confirm'
            break
        }
        case 'yanfuren_sp_channi_duel': {
            payload.action = 'use'
            break
        }
        case 'pangdegong_heqia_ask': {
            payload.action = self && self.hand.length > 0 ? 'give' : 'decline'
            break
        }
        case 'pangdegong_heqia_use': {
            if (!self?.alive || self.hand.length === 0) break
            if (self.hp < self.maxHp) payload.action = 'peach'
            else if (aliveEnemies(state, playerId).length > 0) payload.action = 'attack'
            else if (((ctx.options as { action?: string }[] | undefined) ?? []).some((o) => o.action === 'wine')) payload.action = 'wine'
            break
        }
        case 'zhangmancheng_luecheng_end': {
            payload.action = 'use'
            break
        }
        case 'zhangmancheng_zhongji_ask': {
            payload.action = 'confirm'
            break
        }
        case 'weifeng_huozhong_choice': {
            if (!self?.alive) break
            const wfOwner = state.generals[Number(ctx.weifeng_huozhong_owner ?? -1)]
            if (self.hand.length > 0) payload.action = 'give'
            else {
                const donor = state.generals.find((g) => g.alive && g !== self && g !== wfOwner
                    && (g.hand.length > 0 || Object.values(g.equip).some(Boolean)))
                payload.action = donor ? 'gain' : 'give'
            }
            break
        }
        default: {
            // 没有专属分支的选项型技能：交给选项打分（能判出正收益才发动）
            const aiOptions = ctx.options as { action: string; label: string }[] | undefined
            if (aiOptions && aiOptions.length > 0) {
                payload.action = pickSkillOption(state, self, playerId, skillId, aiOptions, ctx)
            }
            break
        }
    }
    return
}

