/**
 * 乱斗池“可参照补齐”批次的运行期 AI 决策补充。
 *
 * 覆盖原先仅命中 local-ai 费用表、但确认/选目标/选牌窗口缺少策略分支的变体武将技能：
 * SP鲁肃、SP袁绍、数张梁、SP公孙瓒、星颜良、SP司马懿、SP徐晃、星孙尚香、
 * 文聘-竞、SP文聘、谋黄盖、闪周瑜、星董允、星黄忠、谋张让、SP曹真等。
 */
import { BasicCardName, CardCategory, type Card, type GameState, type GeneralInstance } from 'sgsoffline-shared'
import type { PendingContext } from './pending-context'
import { equippedCards, equipCardValue, isEnemy, isSlash } from './ai-respond/deps'
import { keepValue } from './ai-keep-context'
import { getCentralCards } from './game-actions/base'
import { isDamageCard } from './game-actions/generals-shared'
import { computableTargets } from './game-actions/calc-puzzle'
import { cardUseInfoOutsideAction } from './legal-actions'

const actionsOf = (ctx: PendingContext): string[] =>
  (((ctx as any).options as { action?: string }[] | undefined) ?? []).map(o => String(o?.action ?? ''))

const colorOf = (c: Card): 'red' | 'black' | undefined => {
  const s = String(c.suit ?? '').toLowerCase()
  if (s === 'spade' || s === 'club') return 'black'
  if (s === 'heart' || s === 'diamond') return 'red'
  return undefined
}

const areaCards = (g: GeneralInstance | undefined): Card[] => {
  if (!g) return []
  const out: Card[] = [...(g.hand ?? [])]
  for (const c of Object.values((g.equip ?? {}) as Record<string, Card | undefined>)) if (c) out.push(c)
  if (Array.isArray((g as any).judgeZone)) out.push(...(g as any).judgeZone.filter(Boolean))
  if (Array.isArray((g as any).generalPile)) out.push(...(g as any).generalPile.filter(Boolean))
  return out
}

const findCardEverywhere = (state: GameState, id: string): Card | undefined => {
  for (const g of state.generals) {
    const hit = areaCards(g).find(c => c.id === id)
    if (hit) return hit
  }
  return undefined
}

const isFoe = (state: GameState, g: GeneralInstance | undefined, playerId: string) =>
  !!g && isEnemy(state, g, playerId)

/** 确认/选项窗口的参照 AI；返回 true 表示已处理该 skillId。 */
export function handleReferenceVariantConfirm(
  state: GameState,
  playerId: string,
  ctx: PendingContext,
  self: GeneralInstance | undefined,
  _targetIndex: number,
  payload: any,
): boolean {
  const sid = String(ctx.skillId ?? '')
  const opts = actionsOf(ctx)
  if (!self) return false

  // SP鲁肃【赈济】：五谷收益覆盖 3 人以上时发动；后续获得本回合中央牌有牌就确认
  if (sid === 'lusu_sp_zhenji') {
    if ((ctx as any).lusu_sp_zhenji_stage === 'gain') {
      if (getCentralCards(state).length > 0) payload.action = 'activate'
      return true
    }
    const alive = state.generals.filter(g => g.alive).length
    if (alive >= 3 && opts.includes('activate')) payload.action = 'activate'
    return true
  }
  // SP袁绍【会盟】：手牌非空时明置，争取同花色后的重铸/转移机会
  if (sid === 'yuanshao_sp_huimeng') {
    if (self.alive && self.hand.length > 0 && opts.includes('activate')) payload.action = 'activate'
    return true
  }
  // SP袁绍【会盟】后续选择：敌方牌则优先转移，己方牌则重铸
  if (sid === 'yuanshao_sp_huimeng_choice') {
    const user = state.generals[Number((ctx as any).yuanshao_sp_huimeng_userIndex ?? -1)]
    const card = findCardEverywhere(state, String((ctx as any).yuanshao_sp_huimeng_cardId ?? ''))
    if (user && isFoe(state, user, playerId) && opts.includes('transfer')) payload.action = 'transfer'
    else if (opts.includes('recast')) payload.action = 'recast'
    else if (opts.includes('decline')) payload.action = 'decline'
    return true
  }
  // SP公孙瓒【趫猛】：摸一明置一，触发即发动
  if (sid === 'gongsunzan_sp_qiaomeng_ask') {
    if (self.alive && opts.includes('confirm')) payload.action = 'confirm'
    return true
  }
  // SP司马懿【伏枭】：敌方牌指定自己时翻面抵消；己方牌不发动
  if (sid === 'simayi_sp_fuxiao') {
    const user = state.generals[Number((ctx as any).simayi_sp_fuxiao_userIndex ?? -1)]
    if (self.alive && user && isFoe(state, user, playerId) && opts.includes('activate')) payload.action = 'activate'
    return true
  }
  // SP司马懿【蓄逆】：有蓄谋牌或有人判定区有牌时翻正发动
  if (sid === 'simayi_sp_xuying') {
    const xumou = (self as any).xumouCards?.length ?? 0
    const hasJudge = state.generals.some(g => g.alive && g !== self && ((g.judgeZone?.length ?? 0) > 0))
    if (self.alive && (xumou > 0 || hasJudge) && opts.includes('activate')) payload.action = 'activate'
    return true
  }
  // SP司马懿【蓄谋】：逐张处理堆顶蓄谋牌——能用就使用（桃看血线、杀/锦囊看敌方目标、装备直接上），否则置入弃牌堆
  if (sid === 'simayi_sp_xumou') {
    if (!opts.includes('use')) {
      payload.action = opts.includes('discard') ? 'discard' : 'decline'
      return true
    }
    const card = findCardEverywhere(state, String((ctx as any).simayi_sp_xumou_cardId ?? ''))
    if (!self.alive || !card) {
      payload.action = opts.includes('discard') ? 'discard' : 'decline'
      return true
    }
    const targets = cardUseInfoOutsideAction(state, self, card).targets ?? []
    let use = false
    if (card.category === CardCategory.BASIC) {
      if (card.name === BasicCardName.PEACH) use = self.hp < self.maxHp
      else if (card.name === BasicCardName.WINE) use = false
      else use = targets.some(i => isFoe(state, state.generals[i], playerId))
    } else if (card.category === CardCategory.EQUIPMENT) {
      use = true
    } else {
      use = targets.length === 0 || targets.some(i => isFoe(state, state.generals[i], playerId))
    }
    payload.action = use ? 'use' : (opts.includes('discard') ? 'discard' : 'decline')
    return true
  }
  // SP司马懿【蓄逆】①：回复体力改为摸蓄谋牌堆顶两张——血线危险时保命，安全时优先拿牌
  if (sid === 'simayi_sp_xuying_heal') {
    const pile = (self as any).xumouCards?.length ?? 0
    if (self.alive && pile > 0 && self.hp >= 2 && opts.includes('xumou')) payload.action = 'xumou'
    else if (opts.includes('decline')) payload.action = 'decline'
    return true
  }
  // 王必【炴营】：三张全是自己的牌时可以依次蓄谋之（判定阶段还能再用，收益更高）
  if (sid === 'wangbi_yingying_xumou') {
    if (self.alive && opts.includes('xumou')) payload.action = 'xumou'
    else if (opts.includes('recast')) payload.action = 'recast'
    return true
  }
  // 王必【炴营】失去基本牌者：对敌方王必可当火杀/火攻反制，对己方王必放弃
  if (sid === 'wangbi_yingying_use') {
    const wangbi = state.generals.find(g => g.alive
      && (g.generalId === 'wangbi' || (g.acquiredSkills ?? []).includes('wangbi_yingying')))
    const hostile = !!wangbi && isFoe(state, wangbi, playerId)
    if (self.alive && hostile && self.hand.length > 0 && opts.includes('fire_slash')) payload.action = 'fire_slash'
    else if (opts.includes('decline')) payload.action = 'decline'
    return true
  }
  // 文聘-竞/文聘【守御】：只救己方；濒死必无效，否则血量安全时转移来牌并摸一
  if (sid === 'wenpin_yushou') {
    const target = state.generals[Number((ctx as any).wenpin_yushou_targetIndex ?? -1)]
    if (!self.alive || !target?.alive || isFoe(state, target, playerId)) return true
    if (target.hp <= 1 || self.hp <= 2) payload.action = 'nullify'
    else if (opts.includes('transfer')) payload.action = 'transfer'
    else if (opts.includes('nullify')) payload.action = 'nullify'
    return true
  }
  // SP文聘【庇部】：只替己方挡刀，敌方目标不救
  if (sid === 'wenpin_sp_bibu_confirm') {
    const target = state.generals[Number((ctx as any).wenpin_sp_bibu_target ?? -1)]
    if (self.alive && target?.alive && !isFoe(state, target, playerId) && opts.includes('confirm')) {
      payload.action = 'confirm'
    }
    return true
  }
  // 谋黄盖【烈计】：手牌有伤害牌时发动加伤
  if (sid === 'huanggai_mou_lieji') {
    if (self.alive && self.hand.some(isDamageCard) && opts.includes('confirm')) payload.action = 'confirm'
    return true
  }
  // 闪周瑜【劫火】：手里有伤害牌才发动，避免伤害被他人抢走导致使命失败
  if (sid === 'zhouyu_shan_jiehuo') {
    if (self.alive && self.hand.some(isDamageCard) && opts.includes('confirm')) payload.action = 'confirm'
    return true
  }
  // 闪周瑜【灭虢】：有手牌才发动额外回合，否则会使命失败
  if (sid === 'zhouyu_shan_mieguo') {
    if (self.alive && self.hand.length > 0 && opts.includes('confirm')) payload.action = 'confirm'
    return true
  }
  // 星董允【弼士】：只给己方，且能正好把手牌补到体力值时才交牌触发额外回合
  if (sid === 'dongyun_xing_bishi') {
    const target = state.generals[Number((ctx as any).dongyun_xing_bishi_target ?? -1)]
    if (self.alive && target?.alive && !isFoe(state, target, playerId) && opts.includes('confirm')) {
      const need = target.hp - target.hand.length
      if (need >= 1 && need <= areaCards(self).length) payload.action = 'confirm'
    }
    return true
  }
  // 星董允【正听】：敌方手牌重复多则“keep”拆牌，否则手牌不亏时“gain”偷花色
  if (sid === 'dongyun_xing_zhengting') {
    const target = state.generals[Number((ctx as any).dongyun_xing_zhengting_target ?? -1)]
    if (!self.alive || !target?.alive) return true
    const dup = (g: GeneralInstance) => g.hand.length - new Set(g.hand.map(c => c.suit)).size
    if (opts.includes('keep') && dup(target) > dup(self)) payload.action = 'keep'
    else if (opts.includes('gain') && target.hand.length > 0 && self.hand.length >= target.hand.length) payload.action = 'gain'
    else if (opts.includes('decline')) payload.action = 'decline'
    return true
  }
  // 星黄忠【义释】：只对敌方发动，减伤换装备
  if (sid === 'huangzhong_xing_yishi') {
    const target = state.generals[Number((ctx as any).huangzhong_xing_yishi_target ?? -1)]
    if (self.alive && target?.alive && isFoe(state, target, playerId)
      && equippedCards(target).length > 0 && opts.includes('confirm')) payload.action = 'confirm'
    return true
  }
  // 谋张让【赂存】：残血先回血；否则按敌方手牌/装备状态选拆、偷、杀、决斗、火攻
  if (sid === 'zhangrang_mou_lucun') {
    const foes = state.generals.filter(g => g.alive && g !== self && isFoe(state, g, playerId))
    if (!self.alive || foes.length === 0) return true
    const hasCards = (g: GeneralInstance) => areaCards(g).length > 0
    if (self.hp < self.maxHp && opts.includes('peach')) payload.action = 'peach'
    else if (opts.includes('steal') && foes.some(g => g.hand.length >= 2)) payload.action = 'steal'
    else if (opts.includes('dismantle') && foes.some(hasCards)) payload.action = 'dismantle'
    else if (opts.includes('attack') && foes.some(g => g.hp <= 1)) payload.action = 'attack'
    else if (opts.includes('duel') && foes.length > 0) payload.action = 'duel'
    else if (opts.includes('fire_attack') && foes.some(g => g.hand.length > 0)) payload.action = 'fire_attack'
    else if (opts.includes('attack') && foes.length > 0) payload.action = 'attack'
    else if (opts.includes('decline')) payload.action = 'decline'
    return true
  }
  // 谋张让【蜕生】：能回收历史赂存牌优先 opt2，否则 opt1 全手牌置赂；无牌可转则不发动
  if (sid === 'zhangrang_mou_tuisheng') {
    if (!self.alive) return true
    const hist = new Set(((self as any).zhangrangMouLucunHistory ?? []) as string[])
    const recoverable = state.discard.some(c => hist.has(c.name))
    if (opts.includes('opt2') && recoverable) payload.action = 'opt2'
    else if (opts.includes('opt1') && self.hand.length > 0) payload.action = 'opt1'
    else if (opts.includes('decline')) payload.action = 'decline'
    return true
  }
  // SP曹真【司敌】：其他角色出牌前只对敌方移“司”封锁；自己回合放置非基本牌时直接接受
  if (sid === 'caozhen_sp_sidi') {
    if (!self.alive) return true
    const mode = String((ctx as any).caozhen_sp_sidi_mode ?? 'start')
    if (mode === 'actionStart') {
      const active = state.generals[Number((ctx as any).caozhen_sp_sidi_actionIndex ?? -1)]
      if (active?.alive && isFoe(state, active, playerId) && ((self as any).generalPile?.length ?? 0) > 0
        && opts.includes('accept')) payload.action = 'accept'
      return true
    }
    const nonBasic = areaCards(self).some(c => c.category !== CardCategory.BASIC)
    if (nonBasic && opts.includes('accept')) payload.action = 'accept'
    return true
  }
  // 星孙尚香【闺忌】：出牌阶段结束时，对手牌更多时才换回
  if (sid === 'sunshangxiang_xing_guiji_back') {
    const actor = state.generals[Number((ctx as any).sunshangxiang_xing_guiji_actor ?? -1)]
    if (self.alive && actor?.alive && actor.hand.length > self.hand.length && opts.includes('yes')) payload.action = 'yes'
    return true
  }
  // SP鲁肃【盟谟】：只有满足发动条件（存在手牌不多于自己的敌人）时才让 AI 选用
  if (sid === 'lusu_sp_mengmo' || sid === 'lvdai_qinguo') {
    // 盟谟本身是主动技，无确认窗口；走到这里保留给通用选项逻辑
    return false
  }
  return false
}

/** 选目标窗口的参照 AI；返回 true 表示已处理该 skillId。 */
export function handleReferenceVariantTarget(
  state: GameState,
  playerId: string,
  ctx: PendingContext,
  targetIndex: number,
  candidates: number[],
  payload: any,
): boolean {
  const sid = String(ctx.skillId ?? '')
  const alive = (idxs: number[]) => idxs.map(i => ({ i, g: state.generals[i] }))
    .filter(({ g }) => !!g?.alive)

  // SP鲁肃【盟谟】：优先交换手牌、装备区与判定区牌最多的敌人，拿收益最大
  if (sid === 'lusu_sp_mengmo_target') {
    const pool = alive(candidates)
    const foes = pool.filter(({ g }) => isFoe(state, g, playerId))
    const pick = [...(foes.length > 0 ? foes : pool)]
      .sort((a, b) => areaCards(b.g).length - areaCards(a.g).length || a.i - b.i)[0]
    if (pick) payload.targetIndex = pick.i
    return true
  }
  // SP袁绍【会盟】转移目标：优先把敌方牌转给另一名敌方，选手牌最少/最残者
  if (sid === 'yuanshao_sp_huimeng_target') {
    const pool = alive(candidates)
    const foes = pool.filter(({ g }) => isFoe(state, g, playerId))
    const pick = [...(foes.length > 0 ? foes : pool)]
      .sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
    if (pick) payload.targetIndex = pick.i
    return true
  }
  // SP徐晃【长驱】：看敌方偶数手牌且含可对邻居使用的牌者，优先手牌多/残血
  if (sid === 'xuhuang_sp_changqu') {
    const pool = alive(candidates)
    const usable = (g: GeneralInstance) =>
      g.hand.filter(c => c.category === CardCategory.TRICK || isSlash(c)).length
    const scored = pool.map(({ i, g }) => ({ i, g, u: usable(g) }))
    const foes = scored.filter(({ g }) => isFoe(state, g, playerId) && g.hand.length % 2 === 0)
    const pick = [...(foes.length > 0 ? foes : scored.filter(({ g }) => g.hand.length % 2 === 0))]
      .sort((a, b) => b.u - a.u || b.g.hand.length - a.g.hand.length || a.g.hp - b.g.hp || a.i - b.i)[0]
    if (pick) payload.targetIndex = pick.i
    return true
  }
  // SP徐晃【长驱】选邻居：优先敌方，残血优先
  if (sid === 'xuhuang_sp_changqu_side' || sid === 'huanggai_mou_quzhou' || sid === 'shu_zhangliang_jijun_damage') {
    const pool = alive(candidates)
    const foes = pool.filter(({ g }) => isFoe(state, g, playerId))
    const pick = [...(foes.length > 0 ? foes : pool)]
      .sort((a, b) => a.g.hp - b.g.hp || a.g.hand.length - b.g.hand.length || a.i - b.i)[0]
    if (pick) payload.targetIndex = pick.i
    return true
  }
  // 星孙尚香【闺忌】：优先给手牌较多的己方男性补牌；无己方则选敌方手牌最少者
  if (sid === 'sunshangxiang_xing_guiji_target') {
    const pool = alive(candidates)
    const allies = pool.filter(({ g }) => !isFoe(state, g, playerId))
    const foes = pool.filter(({ g }) => isFoe(state, g, playerId))
    const pick = allies.length > 0
      ? [...allies].sort((a, b) => b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
      : [...foes].sort((a, b) => a.g.hand.length - b.g.hand.length || a.i - b.i)[0] ?? pool[0]
    if (pick) payload.targetIndex = pick.i
    return true
  }
  // 闪周瑜【香饵】：优先给自己/己方缺血者回血，避免给敌方
  if (sid === 'zhouyu_shan_xianger') {
    const pool = alive(candidates)
    const good = pool.filter(({ g }) => !isFoe(state, g, playerId))
    const selfHit = pool.find(({ g }) => g === state.generals[targetIndex])
    if (selfHit && selfHit.g.hp < selfHit.g.maxHp) payload.targetIndex = selfHit.i
    else if (good.length > 0) {
      const pick = [...good].sort((a, b) => (b.g.maxHp - b.g.hp) - (a.g.maxHp - a.g.hp) || a.i - b.i)[0]
      payload.targetIndex = pick.i
    } else if (pool.length > 0) {
      const pick = [...pool].sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
      payload.targetIndex = pick.i
    }
    return true
  }
  // 闪周瑜【灭虢】：拿牌目标选敌方区域牌最多者
  if (sid === 'zhouyu_shan_mieguo_target') {
    const pool = alive(candidates)
    const foes = pool.filter(({ g }) => isFoe(state, g, playerId))
    const pick = [...(foes.length > 0 ? foes : pool)]
      .sort((a, b) => areaCards(b.g).length - areaCards(a.g).length || a.i - b.i)[0]
    if (pick) payload.targetIndex = pick.i
    return true
  }
  // 闪周瑜【灭虢】被拿走牌的角色指定保护名单：先保自己，再保队友
  if (sid === 'zhouyu_shan_mieguo_designate') {
    const chosen = new Set<number>(((ctx as any).zhouyu_shan_mieguo_chosen as number[] | undefined) ?? [])
    const pool = alive(candidates).filter(({ i }) => !chosen.has(i))
    const selfPick = pool.find(({ i }) => i === targetIndex)
    const allies = pool.filter(({ g }) => !isFoe(state, g, playerId))
    const pick = selfPick ?? [...allies].sort((a, b) => b.g.hp - a.g.hp || a.i - b.i)[0] ?? pool[0]
    if (pick) payload.targetIndex = pick.i
    return true
  }
  // 星董允【正听】：优先选敌方手牌最多者拆牌
  if (sid === 'dongyun_xing_zhengting_target') {
    const pool = alive(candidates)
    const foes = pool.filter(({ g }) => isFoe(state, g, playerId))
    const pick = [...(foes.length > 0 ? foes : pool)]
      .sort((a, b) => b.g.hand.length - a.g.hand.length || a.i - b.i)[0]
    if (pick) payload.targetIndex = pick.i
    return true
  }
  // 谋张让【赂存】：按虚拟牌类型选目标
  if (sid === 'zhangrang_mou_lucun_target') {
    const pool = alive(candidates)
    const foes = pool.filter(({ g }) => isFoe(state, g, playerId))
    const pool2 = foes.length > 0 ? foes : pool
    const act = String((ctx as any).zhangrang_mou_lucun_action ?? '')
    const pick = act === 'dismantle' || act === 'steal' || act === 'fire_attack'
      ? [...pool2].sort((a, b) => areaCards(b.g).length - areaCards(a.g).length || a.i - b.i)[0]
      : [...pool2].sort((a, b) => a.g.hp - b.g.hp || a.i - b.i)[0]
    if (pick) payload.targetIndex = pick.i
    return true
  }
  return false
}

/** 选牌窗口的参照 AI；返回 true 表示已处理该 skillId。 */
export function handleReferenceVariantPick(
  state: GameState,
  playerId: string,
  ctx: PendingContext,
  self: GeneralInstance | undefined,
  pool: Card[],
  candidates: string[],
  pickCount: number,
  payload: any,
): boolean {
  const sid = String(ctx.skillId ?? '')
  if (!self) return false

  // 会盟使用者侧：敌方 SP袁绍 要求同时明置时坚决不明置；己方则可明置最低价值一张
  if (sid === 'yuanshao_sp_huimeng_user') {
    const owner = state.generals[Number((ctx as any).yuanshao_sp_huimeng_targetIndex ?? -1)]
    if (!owner || isFoe(state, owner, playerId) || pool.length === 0) {
      payload.cardIds = []
      return true
    }
    payload.cardIds = [pool.slice().sort((a, b) => keepValue(a, self) - keepValue(b, self))[0].id]
    return true
  }
  // 星颜良【骁决】重铸：手牌多时不重铸以免锁死可用牌；手牌少时重铸最低价值一张
  if (sid === 'yanliang_xing_xiaojue_recast') {
    if (self.hand.length > 2 || pool.length === 0) payload.action = 'decline'
    else payload.cardIds = [pool.slice().sort((a, b) => keepValue(a, self) - keepValue(b, self))[0].id]
    return true
  }
  // SP徐晃【长驱】：候选牌在目标手里而非自己手里，选价值最高、最适合借刀杀人的牌
  if (sid === 'xuhuang_sp_changqu_pick') {
    const owner = state.generals[Number((ctx as any).xuhuang_sp_changqu_ownerIndex ?? -1)]
    const cards = areaCards(owner).filter(c => candidates.includes(c.id))
    if (cards.length > 0) {
      const pick = cards.slice().sort((a, b) =>
        keepValue(b, owner) - keepValue(a, owner) || equipCardValue(b) - equipCardValue(a))[0]
      payload.cardIds = [pick.id]
      return true
    }
    return true
  }
  // 闪周瑜【灭虢】：候选牌在受害者区域，拿最多三张价值最高的牌
  if (sid === 'zhouyu_shan_mieguo_pick') {
    const cards = candidates.map(id => findCardEverywhere(state, id)).filter((c): c is Card => !!c)
    const sorted = cards.slice().sort((a, b) => keepValue(b, self) - keepValue(a, self) || equipCardValue(b) - equipCardValue(a))
    payload.cardIds = sorted.slice(0, Math.max(1, Math.min(3, sorted.length))).map(c => c.id)
    return true
  }
  // 星黄忠【义释】：候选装备在目标装备区，优先拿价值最高的装备
  if (sid === 'huangzhong_xing_yishi_pick') {
    const target = state.generals[Number((ctx as any).huangzhong_xing_yishi_target ?? -1)]
    const eq = equippedCards(target).filter(c => candidates.includes(c.id))
    if (eq.length > 0) {
      const pick = eq.slice().sort((a, b) => equipCardValue(b) - equipCardValue(a) || keepValue(b, self) - keepValue(a, self))[0]
      payload.cardIds = [pick.id]
      return true
    }
    return true
  }
  // 星董允【弼士】：正好补到目标手牌=体力值，交最低价值牌，凑不够则不交
  if (sid === 'dongyun_xing_bishi_give') {
    const target = state.generals[Number((ctx as any).dongyun_xing_bishi_target ?? -1)]
    if (!target?.alive) return true
    const need = target.hp - target.hand.length
    if (need <= 0) {
      payload.action = 'decline'
      return true
    }
    const own = areaCards(self).filter(c => candidates.includes(c.id))
    const sorted = own.slice().sort((a, b) => keepValue(a, self) - keepValue(b, self))
    payload.cardIds = sorted.slice(0, Math.min(need, sorted.length)).map(c => c.id)
    return true
  }
  // 星董允【正听】keep 阶段：每种花色保留价值最高的一张，不能按默认选最低价值
  if (sid === 'dongyun_xing_zhengting_keep_self' || sid === 'dongyun_xing_zhengting_keep_target') {
    const bySuit = new Map<string, Card>()
    for (const c of pool) {
      const prev = bySuit.get(String(c.suit))
      if (!prev || keepValue(c, self) > keepValue(prev, self)) bySuit.set(String(c.suit), c)
    }
    payload.cardIds = [...bySuit.values()].map(c => c.id)
    return true
  }
  // 谋张让【蜕生】无选牌窗口；【赂存】无选牌窗口
  // 数张梁【集军】：枚举 2-4 张弃牌，优先凑出 53/24 伤害，其次 36/10 摸牌，最后保留低价值牌
  if (sid === 'shu_zhangliang_jijun_pick') {
    const cards = pool.filter(c => candidates.length === 0 || candidates.includes(c.id))
    if (cards.length < 2) return true
    const best: { score: number; value: number; ids: string[] } = { score: -1, value: 0, ids: [] }
    const maxK = Math.min(4, cards.length)
    const visit = (start: number, picked: Card[]) => {
      if (picked.length >= 2) {
        const hit = computableTargets(picked.map(c => c.value ?? 0), [10, 24, 36, 53])
        let score = 0
        if (hit.has(53)) score += 100
        if (hit.has(24)) score += 60
        if (hit.has(36)) score += 30
        if (hit.has(10)) score += 20
        const value = picked.reduce((s, c) => s + keepValue(c, self), 0)
        if (score > best.score
          || (score === best.score && score > 0 && (picked.length < best.ids.length
            || (picked.length === best.ids.length && value < best.value)))) {
          best.score = score; best.value = value; best.ids = picked.map(c => c.id)
        }
      }
      if (picked.length >= maxK) return
      for (let i = start; i < cards.length; i++) visit(i + 1, [...picked, cards[i]])
    }
    visit(0, [])
    if (best.ids.length > 0) {
      payload.cardIds = best.ids
      return true
    }
    return true
  }
  // SP曹真【司敌】：出牌阶段移除“司”时优先选能封锁目标手牌最多颜色的那张；放置时用最低价值非基本牌
  if (sid === 'caozhen_sp_sidi_pick') {
    const mode = String((ctx as any).caozhen_sp_sidi_mode ?? 'start')
    if (mode === 'actionStart') {
      const active = state.generals[Number((ctx as any).caozhen_sp_sidi_actionIndex ?? -1)]
      const pile = ((self as any).generalPile ?? []) as Card[]
      const cands = pile.filter(c => candidates.includes(c.id))
      if (cands.length > 0) {
        const score = (c: Card) => {
          const col = colorOf(c)
          if (!col || !active) return 0
          return active.hand.filter(h => colorOf(h) === col).length
        }
        const pick = cands.slice().sort((a, b) => score(b) - score(a))[0]
        payload.cardIds = [pick.id]
        return true
      }
    } else {
      const own = [...self.hand, ...equippedCards(self)].filter(c => candidates.includes(c.id))
        .filter(c => c.category !== CardCategory.BASIC)
      if (own.length > 0) {
        const pick = own.slice().sort((a, b) => keepValue(a, self) - keepValue(b, self))[0]
        payload.cardIds = [pick.id]
        return true
      }
    }
    return true
  }
  // 星黄忠【骑射】：把最低价值的装备牌当【酒】用
  if (sid === 'huangzhong_xing_qishe_pick') {
    const eq = pool.filter(c => c.category === CardCategory.EQUIPMENT)
    if (eq.length > 0) {
      payload.cardIds = [eq.slice().sort((a, b) => keepValue(a, self) - keepValue(b, self))[0].id]
      return true
    }
    return true
  }
  return false
}