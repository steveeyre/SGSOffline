/**
 * 第一百零八批：乱斗池“可参照补齐”96 将的运行期 AI 回归断言（修复前会失败）。
 * 重点锁定此前仅命中 local-ai 费用表、缺少确认/选目标/选牌策略分支的技能：
 * SP鲁肃、SP袁绍、数张梁、SP公孙瓒、星颜良、SP司马懿、SP徐晃、星孙尚香、
 * 文聘-竞、SP文聘、谋黄盖、闪周瑜、星董允、星黄忠、谋张让、SP曹真等。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, Faction, TrickCardName, TrickType, TurnPhase } from 'sgsoffline-shared'
import { respondSkillActivateConfirm, respondSkillPickCard, respondChooseTarget } from '../../src/engine/ai-respond-branches'
import { buildMatch as build, card, check, finishChecks } from '../harness'

console.log('[第一百零八批：可参照补齐 96 将运行期 AI 回归]')

function prep(seed: number, firstId: string) {
  const s = build([firstId, 'caocao', 'guojia'], ['sunquan', 'machao', 'zhouyu'], seed)
  s.activeGeneralIndex = 0
  s.activePlayerFaction = Faction.COOL
  s.turnPhase = TurnPhase.ACTION
  s.turnSerial = seed
  s.roundSerial = 1
  s.pendingResponseQueue = []
  s.discard = []
  s.deck = []
  for (const g of s.generals) {
    g.hp = g.maxHp
    g.hand = []
    g.judgeZone = []
    g.equip = {} as any
    g.skillsUsedThisTurn = []
    ;(g as any).generalPile = []
  }
  return s
}
const atk = (id: string, v = 7, suit = CardSuit.SPADE) => card(id, BasicCardName.ATTACK, suit, v)
const peach = (id: string) => card(id, BasicCardName.PEACH, CardSuit.HEART, 6)
const dodge = (id: string) => card(id, BasicCardName.DODGE, CardSuit.DIAMOND, 2)
const trick = (id: string, name = TrickCardName.DRAW_TWO, suit = CardSuit.HEART) =>
  card(id, name, suit, 8, CardCategory.TRICK, { trickType: TrickType.INSTANT })
const equip = (id: string, name = EquipmentCardName.EIGHT_TRIGRAMS, slot = EquipSlot.ARMOR) =>
  card(id, name, CardSuit.SPADE, 5, CardCategory.EQUIPMENT, { equipSlot: slot })

// SP鲁肃【赈济】：存活≥3 时发动；获得阶段中央区有牌时确认
{
  const s = prep(148001, 'lusu_sp')
  const ai = s.generals[0].playerId
  const p: any = {}
  respondSkillActivateConfirm(s, ai, { skillId: 'lusu_sp_zhenji', options: [{ action: 'activate' }, { action: 'decline' }] } as any, 0, p)
  check('参照AI：SP鲁肃【赈济】存活≥3 时选择发动', p.action === 'activate', p)
  const central = atk('zj-central')
  ;(central as any).centralTurn = s.turnSerial
  s.discard.push(central)
  const p2: any = {}
  respondSkillActivateConfirm(s, ai, { skillId: 'lusu_sp_zhenji', lusu_sp_zhenji_stage: 'gain', options: [{ action: 'activate' }, { action: 'decline' }] } as any, 0, p2)
  check('参照AI：SP鲁肃【赈济】获得阶段中央区有牌时确认获得', p2.action === 'activate', p2)

  // 盟谟选目标：优先敌方区域牌最多者，不选先出现的牌少敌人
  s.generals[3].hand = [atk('mm-e1')]
  s.generals[4].hand = [atk('mm-e2a'), dodge('mm-e2b'), peach('mm-e2c')]
  s.generals[5].hand = [atk('mm-e3')]
  const pt: any = {}
  respondChooseTarget(s, ai, { skillId: 'lusu_sp_mengmo_target', candidateIndices: [3, 4, 5] } as any, 0, pt)
  check('参照AI：SP鲁肃【盟谟】优先交换区域牌最多的敌人', pt.targetIndex === 4, pt)
}

// SP袁绍【会盟】：确认明置、敌方牌转移、敌方使用者不明置
{
  const s = prep(148002, 'yuanshao_sp')
  const ai = s.generals[0].playerId
  s.generals[0].hand = [atk('hm-self')]
  const p: any = {}
  respondSkillActivateConfirm(s, ai, { skillId: 'yuanshao_sp_huimeng', options: [{ action: 'activate' }, { action: 'decline' }] } as any, 0, p)
  check('参照AI：SP袁绍【会盟】有手牌时明置发动', p.action === 'activate', p)
  // 己方为使用者时选重铸；敌方为目标时转移
  const pAlly: any = {}
  respondSkillActivateConfirm(s, ai, {
    skillId: 'yuanshao_sp_huimeng_choice', yuanshao_sp_huimeng_userIndex: 1,
    yuanshao_sp_huimeng_cardId: 'x', options: [{ action: 'recast' }, { action: 'transfer' }, { action: 'decline' }],
  } as any, 0, pAlly)
  check('参照AI：SP袁绍【会盟】己方使用牌时选择重铸', pAlly.action === 'recast', pAlly)
  // 敌方使用者要求同时明置：坚决不明置（空数组），修复前兜底会硬选一张
  s.generals[3].hand = [atk('hm-enemy')]
  const pp: any = {}
  respondSkillPickCard(s, s.generals[3].playerId, {
    skillId: 'yuanshao_sp_huimeng_user', minCount: 0, count: 1,
    yuanshao_sp_huimeng_targetIndex: 0, candidateCardIds: ['hm-enemy'],
  } as any, 3, pp)
  check('参照AI：SP袁绍【会盟】敌方使用者不明置手牌', Array.isArray(pp.cardIds) && pp.cardIds.length === 0, pp)
  // 转移目标优先敌方残血
  s.generals[3].hp = 4; s.generals[3].hand = [atk('t-a')]
  s.generals[4].hp = 1; s.generals[4].hand = [atk('t-b')]
  const pt: any = {}
  respondChooseTarget(s, ai, { skillId: 'yuanshao_sp_huimeng_target', candidateIndices: [3, 4] } as any, 0, pt)
  check('参照AI：SP袁绍【会盟】转移目标优先敌方残血', pt.targetIndex === 4, pt)
}

// 数张梁【集军】：选牌枚举凑 53（7×7+4），不再只按默认最低价值选
{
  const s = prep(148003, 'shu_zhangliang')
  const ai = s.generals[0].playerId
  s.generals[0].hand = [
    atk('jj-7a', 7), atk('jj-7b', 7), atk('jj-4', 4), atk('jj-1', 1), atk('jj-2', 2),
  ]
  const p: any = {}
  respondSkillPickCard(s, ai, {
    skillId: 'shu_zhangliang_jijun_pick', count: 4, minCount: 2,
    candidateCardIds: s.generals[0].hand.map(c => c.id),
  } as any, 0, p)
  check('参照AI：数张梁【集军】选牌优先凑出 53（7×7+4，必要时可加 1 凑 36）',
    Array.isArray(p.cardIds) && p.cardIds.length >= 3 && p.cardIds.length <= 4
    && ['jj-7a', 'jj-7b', 'jj-4'].every(id => p.cardIds.includes(id)), p)
}

// SP公孙瓒【趫猛】/星颜良【骁决】
{
  const s = prep(148004, 'gongsunzan_sp')
  const ai = s.generals[0].playerId
  const p: any = {}
  respondSkillActivateConfirm(s, ai, { skillId: 'gongsunzan_sp_qiaomeng_ask', options: [{ action: 'confirm' }, { action: 'decline' }] } as any, 0, p)
  check('参照AI：SP公孙瓒【趫猛】触发即确认发动', p.action === 'confirm', p)

  const s2 = prep(148005, 'yanliang_xing')
  s2.generals[0].hand = [atk('xj-1'), atk('xj-2'), atk('xj-3')]
  const p2: any = {}
  respondSkillPickCard(s2, s2.generals[0].playerId, {
    skillId: 'yanliang_xing_xiaojue_recast', count: 3, candidateCardIds: ['xj-1', 'xj-2', 'xj-3'],
  } as any, 0, p2)
  check('参照AI：星颜良【骁决】手牌多时放弃重铸，避免锁死可用牌', p2.action === 'decline', p2)
}

// SP司马懿【伏枭】/【蓄逆】
{
  const s = prep(148006, 'simayi_sp')
  const ai = s.generals[0].playerId
  const p: any = {}
  respondSkillActivateConfirm(s, ai, {
    skillId: 'simayi_sp_fuxiao', simayi_sp_fuxiao_userIndex: 3,
    options: [{ action: 'activate' }, { action: 'decline' }],
  } as any, 0, p)
  check('参照AI：SP司马懿【伏枭】敌方牌指定自己时发动翻面抵消', p.action === 'activate', p)
  ;(s.generals[0] as any).xumouCards = [trick('xy-card')]
  const p2: any = {}
  respondSkillActivateConfirm(s, ai, { skillId: 'simayi_sp_xuying', options: [{ action: 'activate' }, { action: 'decline' }] } as any, 0, p2)
  check('参照AI：SP司马懿【蓄逆】有蓄谋牌时翻正发动收回', p2.action === 'activate', p2)
}

// SP徐晃【长驱】：选偶数手牌且含可用牌的敌人；选牌从目标手牌取最高价值
{
  const s = prep(148007, 'xuhuang_sp')
  const ai = s.generals[0].playerId
  s.generals[3].hand = [atk('cq-a'), atk('cq-b'), atk('cq-c')] // 3 奇数
  s.generals[4].hand = [atk('cq-d'), trick('cq-t'), dodge('cq-e'), peach('cq-f')] // 4 偶数有锦囊
  const pt: any = {}
  respondChooseTarget(s, ai, { skillId: 'xuhuang_sp_changqu', candidateIndices: [3, 4] } as any, 0, pt)
  check('参照AI：SP徐晃【长驱】优先观看偶数手牌且含可出牌的敌人', pt.targetIndex === 4, pt)
  const owner = s.generals[4]
  owner.hand = [atk('cq-use-slash', 7), peach('cq-use-peach'), trick('cq-use-trick')]
  const pp: any = {}
  respondSkillPickCard(s, ai, {
    skillId: 'xuhuang_sp_changqu_pick', count: 1,
    xuhuang_sp_changqu_ownerIndex: 4,
    candidateCardIds: owner.hand.map(c => c.id),
  } as any, 0, pp)
  check('参照AI：SP徐晃【长驱】选牌能读取目标手牌并选出最高价值牌（修复前候选池为空）',
    Array.isArray(pp.cardIds) && pp.cardIds.length === 1 && pp.cardIds[0] === 'cq-use-peach', pp)
  s.generals[3].hp = 3; s.generals[4].hp = 1
  const ps: any = {}
  respondChooseTarget(s, ai, { skillId: 'xuhuang_sp_changqu_side', candidateIndices: [3, 4] } as any, 0, ps)
  check('参照AI：SP徐晃【长驱】选择上/下家目标优先残血敌人', ps.targetIndex === 4, ps)
}

// 星孙尚香【闺忌】：优先给己方男性补牌，交换回来时手牌更多才换回
{
  const s = prep(148008, 'sunshangxiang_xing')
  const ai = s.generals[0].playerId
  s.generals[1].hand = [atk('gj-ally')]
  s.generals[3].hand = [atk('gj-enemy')]
  const pt: any = {}
  respondChooseTarget(s, ai, { skillId: 'sunshangxiang_xing_guiji_target', candidateIndices: [3, 1] } as any, 0, pt)
  check('参照AI：星孙尚香【闺忌】选目标优先己方男性而非先出现敌人', pt.targetIndex === 1, pt)
  s.generals[0].hand = [atk('gj-a')]
  s.generals[1].hand = [atk('gj-b1'), atk('gj-b2')]
  const pb: any = {}
  respondSkillActivateConfirm(s, ai, {
    skillId: 'sunshangxiang_xing_guiji_back', sunshangxiang_xing_guiji_actor: 1,
    options: [{ action: 'yes' }, { action: 'decline' }],
  } as any, 0, pb)
  check('参照AI：星孙尚香【闺忌】再次交换时若对方手牌更多则换回', pb.action === 'yes', pb)
}

// 文聘-竞【守御】/ SP文聘【庇部】
{
  const s = prep(148009, 'wenpin_jing')
  const ai = s.generals[0].playerId
  s.generals[1].hp = 2
  s.generals[0].hp = 4; s.generals[0].hand = [atk('sy-pay')]
  const p: any = {}
  respondSkillActivateConfirm(s, ai, {
    skillId: 'wenpin_yushou', wenpin_yushou_targetIndex: 1, wenpin_yushou_userId: 3,
    wenpin_yushou_cardId: 'x', options: [{ action: 'transfer' }, { action: 'nullify' }],
  } as any, 0, p)
  check('参照AI：文聘-竞【守御】保护己方低血目标、血量安全时转移来牌', p.action === 'transfer', p)

  const s2 = prep(148010, 'wenpin_sp')
  const ai2 = s2.generals[0].playerId
  const p2: any = {}
  respondSkillActivateConfirm(s2, ai2, {
    skillId: 'wenpin_sp_bibu_confirm', wenpin_sp_bibu_target: 1,
    options: [{ action: 'confirm' }, { action: 'decline' }],
  } as any, 0, p2)
  check('参照AI：SP文聘【庇部】己方成为目标时确认弃牌改目标', p2.action === 'confirm', p2)
}

// 谋黄盖【烈计】/ 闪周瑜【劫火】【灭虢】
{
  const s = prep(148011, 'huanggai_mou')
  const ai = s.generals[0].playerId
  s.generals[0].hand = [atk('lj-dmg')]
  const p: any = {}
  respondSkillActivateConfirm(s, ai, { skillId: 'huanggai_mou_lieji', options: [{ action: 'confirm' }, { action: 'decline' }] } as any, 0, p)
  check('参照AI：谋黄盖【烈计】手牌有伤害牌时确认加伤', p.action === 'confirm', p)

  const s2 = prep(148012, 'zhouyu_shan')
  const ai2 = s2.generals[0].playerId
  s2.generals[0].hand = [atk('jh-dmg')]
  const p2: any = {}
  respondSkillActivateConfirm(s2, ai2, { skillId: 'zhouyu_shan_jiehuo', options: [{ action: 'confirm' }, { action: 'decline' }] } as any, 0, p2)
  check('参照AI：闪周瑜【劫火】手牌有伤害牌时发动', p2.action === 'confirm', p2)
  const p3: any = {}
  respondSkillActivateConfirm(s2, ai2, { skillId: 'zhouyu_shan_mieguo', options: [{ action: 'confirm' }, { action: 'decline' }] } as any, 0, p3)
  check('参照AI：闪周瑜【灭虢】有手牌时发动额外回合', p3.action === 'confirm', p3)
  // 香饵：自己受伤时优先给自己回血，而非先出现敌人
  s2.generals[0].hp = 2
  const pt: any = {}
  respondChooseTarget(s2, ai2, { skillId: 'zhouyu_shan_xianger', candidateIndices: [3, 0, 1] } as any, 0, pt)
  check('参照AI：闪周瑜【香饵】优先给自己/己方缺血者而非敌方', pt.targetIndex === 0, pt)
  // 灭虢拿牌：候选在受害者区域，选至多三张最高价值
  s2.generals[3].hand = [peach('mg-peach'), atk('mg-a')]
  s2.generals[3].equip = { [EquipSlot.WEAPON]: card('mg-weapon', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON }) } as any
  const pp: any = {}
  respondSkillPickCard(s2, ai2, {
    skillId: 'zhouyu_shan_mieguo_pick', count: 3, minCount: 1,
    zhouyu_shan_mieguo_victimIndex: 3,
    candidateCardIds: ['mg-peach', 'mg-a', 'mg-weapon'],
  } as any, 0, pp)
  check('参照AI：闪周瑜【灭虢】能从受害者区域选牌（修复前候选池为空）',
    Array.isArray(pp.cardIds) && pp.cardIds.length === 3 && pp.cardIds.includes('mg-peach'), pp)
  const pd: any = {}
  respondChooseTarget(s2, s2.generals[3].playerId, {
    skillId: 'zhouyu_shan_mieguo_designate', candidateIndices: [0, 1, 3],
    zhouyu_shan_mieguo_ownerIndex: 0, zhouyu_shan_mieguo_remaining: 1, zhouyu_shan_mieguo_chosen: [],
  } as any, 3, pd)
  check('参照AI：闪周瑜【灭虢】被指定保护名单的受害者先保自己', pd.targetIndex === 3, pd)
}

// 星董允【弼士】/【正听】
{
  const s = prep(148013, 'dongyun_xing')
  const ai = s.generals[0].playerId
  s.generals[0].hand = [atk('bs-1'), atk('bs-2')]
  s.generals[1].hand = [atk('bs-target')]
  s.generals[1].hp = 3
  const p: any = {}
  respondSkillActivateConfirm(s, ai, {
    skillId: 'dongyun_xing_bishi', dongyun_xing_bishi_target: 1,
    options: [{ action: 'confirm' }, { action: 'decline' }],
  } as any, 0, p)
  check('参照AI：星董允【弼士】可正好把己方手牌补到体力值时确认', p.action === 'confirm', p)
  const pp: any = {}
  respondSkillPickCard(s, ai, {
    skillId: 'dongyun_xing_bishi_give', dongyun_xing_bishi_target: 1,
    count: 2, minCount: 1, candidateCardIds: ['bs-1', 'bs-2'],
  } as any, 0, pp)
  check('参照AI：星董允【弼士】交牌凑够目标手牌=体力值所需张数',
    Array.isArray(pp.cardIds) && pp.cardIds.length === 2, pp)
  // 正听：敌方手牌重复多时选 keep 拆牌
  s.generals[3].hand = [atk('zt-e1'), atk('zt-e2'), atk('zt-e3')]
  const pz: any = {}
  respondSkillActivateConfirm(s, ai, {
    skillId: 'dongyun_xing_zhengting', dongyun_xing_zhengting_target: 3,
    options: [{ action: 'keep' }, { action: 'gain' }, { action: 'decline' }],
  } as any, 0, pz)
  check('参照AI：星董允【正听】敌方重复花色多时选拆牌 keep', pz.action === 'keep', pz)
  // keep_self 每种花色保留高价值牌（不能按默认最低选成两张同花色）
  s.generals[0].hand = [
    atk('zt-2', 2, CardSuit.SPADE), atk('zt-3', 3, CardSuit.SPADE),
    atk('zt-4', 4, CardSuit.HEART),
  ]
  const pk: any = {}
  respondSkillPickCard(s, ai, {
    skillId: 'dongyun_xing_zhengting_keep_self', dongyun_xing_zhengting_target: 3,
    count: 2, minCount: 2, candidateCardIds: ['zt-2', 'zt-3', 'zt-4'],
  } as any, 0, pk)
  check('参照AI：星董允【正听】每种花色保留高价值牌',
    Array.isArray(pk.cardIds) && pk.cardIds.length === 2 && pk.cardIds.includes('zt-3') && pk.cardIds.includes('zt-4'), pk)
}

// 星黄忠【义释】/【骑射】
{
  const s = prep(148014, 'huangzhong_xing')
  const ai = s.generals[0].playerId
  s.generals[3].equip = { [EquipSlot.WEAPON]: card('ys-w', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON }) } as any
  const p: any = {}
  respondSkillActivateConfirm(s, ai, {
    skillId: 'huangzhong_xing_yishi', huangzhong_xing_yishi_target: 3,
    options: [{ action: 'confirm' }, { action: 'decline' }],
  } as any, 0, p)
  check('参照AI：星黄忠【义释】对带装备的敌方发动减伤换装备', p.action === 'confirm', p)
  const pp: any = {}
  respondSkillPickCard(s, ai, {
    skillId: 'huangzhong_xing_yishi_pick', huangzhong_xing_yishi_target: 3,
    count: 1, minCount: 1, candidateCardIds: ['ys-w'],
  } as any, 0, pp)
  check('参照AI：星黄忠【义释】能从目标装备区选牌（修复前候选池为空）',
    Array.isArray(pp.cardIds) && pp.cardIds[0] === 'ys-w', pp)
  s.generals[0].hand = [equip('qs-e1', EquipmentCardName.EIGHT_TRIGRAMS, EquipSlot.ARMOR)]
  const pq: any = {}
  respondSkillPickCard(s, ai, {
    skillId: 'huangzhong_xing_qishe_pick', count: 1, minCount: 1, candidateCardIds: ['qs-e1'],
  } as any, 0, pq)
  check('参照AI：星黄忠【骑射】选装备牌当【酒】', Array.isArray(pq.cardIds) && pq.cardIds[0] === 'qs-e1', pq)
}

// 谋张让【赂存】/【蜕生】
{
  const s = prep(148015, 'zhangrang_mou')
  const ai = s.generals[0].playerId
  s.generals[0].hp = 2
  s.generals[3].hand = [atk('lc-e1'), atk('lc-e2')]
  const p: any = {}
  respondSkillActivateConfirm(s, ai, {
    skillId: 'zhangrang_mou_lucun',
    options: [{ action: 'attack' }, { action: 'peach' }, { action: 'steal' }, { action: 'dismantle' }, { action: 'duel' }, { action: 'fire_attack' }, { action: 'decline' }],
  } as any, 0, p)
  check('参照AI：谋张让【赂存】残血优先视为使用【桃】', p.action === 'peach', p)
  // 不满血时按敌方牌数选偷/拆目标
  s.generals[3].hand = [atk('lc-t1')]
  s.generals[4].hand = [atk('lc-t2a'), atk('lc-t2b'), dodge('lc-t2c')]
  const pt: any = {}
  respondChooseTarget(s, ai, {
    skillId: 'zhangrang_mou_lucun_target', zhangrang_mou_lucun_action: 'dismantle', candidateIndices: [3, 4],
  } as any, 0, pt)
  check('参照AI：谋张让【赂存】拆牌目标优先区域牌最多的敌人', pt.targetIndex === 4, pt)
  ;(s.generals[0] as any).zhangrangMouLucunHistory = [BasicCardName.ATTACK]
  s.discard = [atk('lc-history')]
  s.generals[0].hand = [atk('lc-hand')]
  const p2: any = {}
  respondSkillActivateConfirm(s, ai, {
    skillId: 'zhangrang_mou_tuisheng',
    options: [{ action: 'opt1' }, { action: 'opt2' }, { action: 'decline' }],
  } as any, 0, p2)
  check('参照AI：谋张让【蜕生】弃牌堆有历史赂存牌时选回收 opt2', p2.action === 'opt2', p2)
}

// SP曹真【司敌】
{
  const s = prep(148016, 'caozhen_sp')
  const ai = s.generals[0].playerId
  s.generals[0].hand = [atk('sd-hand'), trick('sd-trick')]
  const p: any = {}
  respondSkillActivateConfirm(s, ai, {
    skillId: 'caozhen_sp_sidi', caozhen_sp_sidi_mode: 'start',
    options: [{ action: 'accept' }, { action: 'decline' }],
  } as any, 0, p)
  check('参照AI：SP曹真【司敌】非基本牌可放时接受放置', p.action === 'accept', p)
  ;(s.generals[0] as any).generalPile = [
    card('sd-red', TrickCardName.DRAW_TWO, CardSuit.HEART, 8, CardCategory.TRICK, { trickType: TrickType.INSTANT }),
    card('sd-black', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: TrickType.INSTANT }),
  ]
  s.generals[3].hand = [atk('sd-e-red1', 7, CardSuit.HEART), atk('sd-e-red2', 8, CardSuit.DIAMOND), dodge('sd-e-red3')]
  const p2: any = {}
  respondSkillActivateConfirm(s, ai, {
    skillId: 'caozhen_sp_sidi', caozhen_sp_sidi_mode: 'actionStart', caozhen_sp_sidi_actionIndex: 3,
    options: [{ action: 'accept' }, { action: 'decline' }],
  } as any, 0, p2)
  check('参照AI：SP曹真【司敌】敌方出牌阶段开始且已有“司”时确认封锁', p2.action === 'accept', p2)
  const pp: any = {}
  respondSkillPickCard(s, ai, {
    skillId: 'caozhen_sp_sidi_pick', caozhen_sp_sidi_mode: 'actionStart', caozhen_sp_sidi_actionIndex: 3,
    count: 1, candidateCardIds: ['sd-red', 'sd-black'],
  } as any, 0, pp)
  check('参照AI：SP曹真【司敌】移“司”选能封锁敌方手牌主色的红牌（修复前牌堆不在手牌池）',
    Array.isArray(pp.cardIds) && pp.cardIds[0] === 'sd-red', pp)
}

finishChecks('可参照补齐 96 将运行期 AI 回归')