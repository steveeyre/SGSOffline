import { Faction, GamePhase, SkillType } from 'sgsoffline-shared'
import { getGeneralById } from '../../src/engine/generals'
import { skillSynergyWeight, synergyWeight } from '../../src/engine/general-meta'
import {
    drawOddities, ODDITY_CHOICES, oddityCatalog, oddityScore, pickOddity,
} from '../../src/engine/oddity'
import { createPairMatch, pairConfirmPick, setupPairPlay } from '../../src/modes/HappyPair/pair-match'
import { aiPairDraft } from '../../src/modes/HappyPair/pair-draft'
import { createLandlordMatch, landlordConfirmPick, setupLandlordPlay } from '../../src/modes/FightTheLandlord/landlord-match'
import { aiLandlordDraft } from '../../src/modes/FightTheLandlord/landlord-draft'
import { assert, finishChecks } from '../harness'

console.log('[奇技：目录与抽取]')
const catalog = oddityCatalog()
assert(catalog.length > 200, `目录覆盖乱斗池技能（实际 ${catalog.length} 项）`)
assert(catalog.every((o) => !!getGeneralById(o.sourceGeneralId)), '每项奇技都能追溯到原武将')
assert(catalog.every((o) => o.type !== SkillType.AWAKENED), '目录不含觉醒技')
assert(catalog.some((o) => o.type === SkillType.LIMITED), '目录收录限定技')
assert(['luji_huaiyu', 'zhanghuyuechen_xijue', 'mizhu_jujia']
    .every((id) => catalog.some((o) => o.skillId === id)), '目录收录怀橘/袭爵/巨贾')
assert(['doudizhu_feiyang', 'doudizhu_bahu', 'doudizhu_qiangyi']
    .every((id) => !catalog.some((o) => o.skillId === id)), '地主三专技（飞扬/跋扈/强易）不入池')
assert(catalog.some((o) => o.skillId === 'lingju_fenxin'),
    '焚心入池（描述提到主公技，但本身不是主公技）')
assert(catalog.some((o) => o.skillId === 'fazheng_jie_xuanhuo'),
    '界法正眩惑入池（摸牌阶段结束时结算）')
assert(catalog.some((o) => o.skillId === 'xiaoqiao_jie_piaoling'),
    '界小乔飘零入池（结束阶段判定）')
assert(catalog.every((o) => o.description.length > 0), '奇技都带技能描述')

const drawn = drawOddities([])
assert(drawn.length === ODDITY_CHOICES, `一次抽 ${ODDITY_CHOICES} 个候选（实际 ${drawn.length}）`)
assert(new Set(drawn.map((o) => o.skillId)).size === drawn.length, '同一次抽取不重复')
const excluded = drawn.map((o) => o.skillId)
const drawn2 = drawOddities(excluded)
assert(drawn2.every((o) => !excluded.includes(o.skillId)), '排除列表生效')

const scored = pickOddity(catalog)
assert(!!scored && Number.isFinite(oddityScore(scored)), '规则 AI 能在目录里挑出一个奇技')

console.log('[奇技：与武将自带技能的联动评分]')
const duwu = catalog.find((o) => o.skillId === 'zhugeke_duwu')
assert(!!duwu, '目录含黩武')
const duwuBase = oddityScore(duwu!)
assert(oddityScore(duwu!, ['zhangchunhua_shangshi']) >= duwuBase + 10,
    '黩武 + 伤逝的联动分明显高于裸分')
assert(oddityScore(duwu!, ['zhangfei_paoxiao']) === duwuBase,
    '无配合的技能不产生联动分')
const paoxiao = catalog.find((o) => o.skillId === 'zhangfei_jie_paoxiao')
assert(!!paoxiao, '目录含咆哮')
const comboPick = pickOddity([paoxiao!, duwu!], ['zhangchunhua_shangshi'])
assert(comboPick?.skillId === 'zhugeke_duwu', '规则 AI 优先挑与自带技能联动的奇技')
assert(skillSynergyWeight('zhugeke_duwu', 'zhangchunhua_shangshi') === 12, '技能级联动表可查')
assert(skillSynergyWeight('dianwei_jie_qiangxi', 'jiaxu_jie_weimu') === 14,
    '界/竞形态按基础技能 id 归一')
assert(skillSynergyWeight('zhugeke_duwu', 'zhangfei_paoxiao') === 0, '未登记的组合返回 0')
assert(skillSynergyWeight('machao_tieqi', 'lukang_zhuwei') === 8,
    '铁骑判定牌可被筑围收回')
assert(skillSynergyWeight('sunquan_zhiheng', 'dengai_tuntian') === 8,
    '制衡弃【杀】触发屯田')
assert(skillSynergyWeight('zhenji_luoshen', 'zhangjiao_guidao') === 10,
    '鬼道改判让洛神连续判定')
assert(skillSynergyWeight('huanggai_kurou', 'huanggai_zhaxiang') === 12,
    '苦肉 + 诈降（单人/双将）')
assert(skillSynergyWeight('jiangwei_tiaoxin', 'zhangjiao_leiji') === 8,
    '挑衅逼杀 → 出闪触发雷击')
assert(skillSynergyWeight('sunquan_zhiheng', 'zhouyu_jie_yingzi') === 6,
    '制衡吃多摸牌（界英姿归一）')
assert(skillSynergyWeight('zhangfei_paoxiao', 'mizhu_jujia') === 8,
    '咆哮吃多摸牌（巨贾）')
assert(synergyWeight('caocao_jie', 'xiaoqiao') === 6,
    '组队：曹操 + 小乔天香回收 AOE')
assert(synergyWeight('zhugejin', 'zhenji_jie') === 5,
    '组队：诸葛瑾 + 甄姬改判')
assert(synergyWeight('jiaxu_jie', 'weiyan') === 5,
    '组队：乱武 + 出杀收益（魏延）')
assert(synergyWeight('daqiao_jie', 'zhangjiao_jie') === 5,
    '组队：国色 + 改判')
assert(synergyWeight('diaochan_jie', 'lvbu_jie') === 5,
    '组队：离间 + 决斗收益')
assert(synergyWeight('ganning_jie', 'luxun_jie') === 5,
    '组队：甘宁拆界陆逊触发谦逊')
assert(synergyWeight('luxun_jie', 'zhongyao') === 5,
    '组队：谦逊 + 佐定补牌')
assert(skillSynergyWeight('jiangwei_zhiji', 'zhugeliang_kongcheng') === 8,
    '单人：志继空手牌与空城同回合成立')
assert(skillSynergyWeight('zhenji_luoshen', 'guojia_tiandu') === 8,
    '单人：天妒回收洛神判定牌')
assert(skillSynergyWeight('xiahoudun_ganglie', 'guojia_jie_tiandu') === 6,
    '单人：天妒回收刚烈判定牌（界形态归一）')
assert(skillSynergyWeight('sunshangxiang_xiaoji', 'sunquan_zhiheng') === 6,
    '单人：制衡弃置装备区的牌触发枭姬')
assert(skillSynergyWeight('sunshangxiang_xiaoji', 'huanggai_kurou') === 6,
    '单人：苦肉弃置装备区的牌触发枭姬')
assert(synergyWeight('zhangliao_jie', 'ganning_jie') === 4,
    '组队：偷牌/拆牌互相配合打空手牌')
assert(synergyWeight('ganning_jie', 'haozhao') === 4,
    '组队：拆牌 + 镇骨压手牌')
assert(synergyWeight('caocao_jie', 'zhurong_jie') === 4,
    '组队：曹操奸雄 + 祝融巨象回收 AOE')
assert(synergyWeight('caocao', 'xunyou') === 5,
    '组队：曹操奸雄 + 荀攸奇策')
assert(synergyWeight('huatuo_jie', 'guojia_jie') === 5,
    '组队：华佗保卖血将（界形态）')
assert(synergyWeight('zhanghe_jie', 'sunshangxiang_jie') === 6,
    '组队：巧变移动装备触发枭姬')
assert(synergyWeight('lvfan', 'sunshangxiang_jie') === 6,
    '组队：吕范调度装备触发枭姬')
assert(synergyWeight('lidian_jie', 'xunyu') === 5,
    '组队：李典忘隙与卖血将互哺')
assert(synergyWeight('huanggai_jie', 'zhouyu_jie') === 5,
    '组队：界黄盖 + 界周瑜')
assert(synergyWeight('xuchu_jie', 'diaochan') === 6,
    '组队：裸衣 + 离间决斗')
assert(synergyWeight('xuchu_jie', 'caorui') === 6,
    '组队：裸衣 + 明鉴多一刀')
assert(synergyWeight('zhangzhaozhanghong_jie', 'sunshangxiang_jie') === 6,
    '组队：直谏换装触发枭姬')
assert(synergyWeight('yufan', 'sunshangxiang_jie') === 5,
    '组队：直言送装备给孙尚香')
assert(synergyWeight('huatuo', 'simayi') === 4,
    '组队：华佗保卖血将（司马懿）')
assert(synergyWeight('lidian_jie', 'wangyi') === 4,
    '组队：李典忘隙补卖血将（王异）')
assert(skillSynergyWeight('xuchu_jie_luoyi', 'yanliang_shuangxiong') === 12,
    '单人：裸衣 + 双雄反复决斗')
assert(skillSynergyWeight('xuchu_jie_luoyi', 'litong_tuifeng') === 8,
    '单人：裸衣 + 多刀技能')
assert(synergyWeight('wangji', 'dengai') === 6,
    '组队：奇制弃牌触发屯田')
assert(synergyWeight('wangji', 'luxun_jie') === 6,
    '组队：奇制弃牌配合界陆逊')
assert(synergyWeight('lusu_jie', 'caorui') === 4,
    '组队：界鲁肃 + 明鉴给牌')
assert(synergyWeight('fazheng_jie', 'xunyu') === 5,
    '组队：界法正 + 补牌将')
assert(synergyWeight('caorui', 'fuwan') === 5,
    '组队：明鉴 + 出杀收益')
assert(synergyWeight('liushan_jie', 'huangyueying') === 5,
    '组队：放权 + 回合内强将')
assert(synergyWeight('panjun', 'sunquan') === 5,
    '组队：观微 + 出牌阶段高收益')
assert(synergyWeight('huatuo', 'xizhicai') === 5,
    '组队：华佗保卖血将（戏志才）')
assert(skillSynergyWeight('dingfeng_duanbing', 'fuwan_moukui') === 8,
    '单人：短兵多目标 + 谋溃')
assert(skillSynergyWeight('huanggai_zhaxiang', 'gaolan_jungong') === 8,
    '单人：峻攻失去体力 + 诈降摸牌')
assert(synergyWeight('zhoufei_jie', 'dengai') === 5,
    '组队：良姻 + 屯田置牌')
assert(synergyWeight('zhoufei_jie', 'zhoutai') === 5,
    '组队：良姻 + 周泰')
assert(synergyWeight('zhoufei_jie', 'guanqiujian') === 5,
    '组队：良姻 + 毌丘俭')
assert(synergyWeight('zhoufei_jie', 'liufeng_jie') === 5,
    '组队：良姻 + 界刘封')
assert(synergyWeight('zhoufei_jie', 'zhanghe_shan') === 5,
    '组队：良姻 + 闪张郃')
assert(synergyWeight('guanping', 'zhouyu_jie') === 5,
    '组队：龙吟 + 多摸牌武将')
assert(synergyWeight('sunxiu_jie', 'sunshangxiang_jie') === 5,
    '组队：界孙休 + 孙尚香')
assert(synergyWeight('zhuran_jie', 'xunyu') === 5,
    '组队：界朱然 + 补牌将')
assert(skillSynergyWeight('maliang_zishu', 'zhouyu_yingzi') === 6,
    '单人：自书 + 额外摸牌（英姿归一）')
assert(skillSynergyWeight('xizhicai_chouce', 'zhangjiao_guidao') === 8,
    '单人：筹策判定 + 鬼道改判')
assert(skillSynergyWeight('zhoufei_liangyin', 'dengai_tuntian') === 6,
    '单人：良姻 + 屯田')
assert(skillSynergyWeight('tianfeng_shi_sijian', 'liubei_rende') === 8,
    '单人：死谏打空手牌 + 仁德给牌')
assert(skillSynergyWeight('guanping_longyin', 'mizhu_jujia') === 8,
    '单人：龙吟 + 巨贾多摸')
assert(synergyWeight('manchong_jie', 'caozhi_jie') === 5,
    '组队：峻刑翻面 + 酒诗')
assert(synergyWeight('caocao', 'menghuo_sp') === 5,
    '组队：奸雄 + SP孟获南蛮')
assert(synergyWeight('lvmeng_mou', 'xunyu') === 5,
    '组队：谋吕蒙 + 补牌将')
assert(synergyWeight('lingtong_jie', 'duyu') === 5,
    '组队：界凌统 + 杜预')
assert(synergyWeight('peixiu', 'guojia') === 5,
    '组队：裴秀 + 补牌将')
assert(skillSynergyWeight('lvmeng_mou_keji', 'mizhu_jujia') === 8,
    '单人：谋克己 + 巨贾')
assert(skillSynergyWeight('lingtong_xuanfeng', 'lukang_keshou') === 8,
    '单人：旋风 + 恪守')
assert(skillSynergyWeight('xuchu_jie_luoyi', 'liuchen_zhanjue') === 10,
    '单人：裸衣 + 战绝决斗')

console.log('[奇技：欢乐成双建局]')
const pair = createPairMatch(Faction.COOL, 4321, false, true)
const pp = pair.pairPick!
assert(pair.oddityMode === true, 'state.oddityMode 已标记')
assert(pp.oddities?.[0].length === ODDITY_CHOICES && pp.oddities?.[3].length === ODDITY_CHOICES,
    '人类两席各抽到 3 个奇技候选')
assert(pp.oddities?.[1].length === 0 && pp.oddities?.[2].length === 0,
    'AI 席位暂不抽候选（玩家先选、电脑后选）')
assert(pp.oddityPicked?.join(',') === ',,,', '奇技尚未选定')
assert([0, 3].every((i) => {
    const own = new Set(pp.pools[i].flatMap((g) => g.skills.map((s) => s.id)))
    return pp.oddities![i].every((o) => !own.has(o.skillId))
}), '候选不含本席位武将已有技能')
const humanCandidates = [...pp.oddities![0], ...pp.oddities![3]].map((o) => o.skillId)
assert(new Set(humanCandidates).size === humanCandidates.length, '人类两席候选之间不重复')

console.log('[奇技：欢乐成双确认选将]')
const badPick = pairConfirmPick(pair, 0, pp.pools[0][0].id, 'not_a_real_skill')
assert('error' in badPick, '提交不存在的奇技被拒绝')

const humanSkill0 = pp.oddities![0][0].skillId
const humanSkill3 = pp.oddities![3][0].skillId
const firstPick = pairConfirmPick(pair, 0, pp.pools[0][0].id, humanSkill0)
assert(!('error' in firstPick), '1 号位武将与奇技一并提交')
assert(pp.oddityPicked![1] === null && pp.oddityPicked![2] === null, '玩家选完前 AI 尚未选奇技')
const last = pairConfirmPick(pair, 3, pp.pools[3][0].id, humanSkill3)
assert(!('error' in last), '4 号位武将与奇技一并提交')
assert(pair.phase === GamePhase.GENERAL_PICK, '人类两席选完后仍在等 AI')
aiPairDraft(pair, () => setupPairPlay(pair))
assert(pp.oddityPicked!.every((id) => id !== null), 'AI 在玩家之后补齐奇技')
assert(new Set(pp.oddityPicked!).size === 4, '四席奇技互不重复')
assert(pair.phase === GamePhase.PLAYING, '四席选定后进入对局')
assert(pair.generals[0].acquiredSkills.includes(humanSkill0), '1 号位获得选中奇技')
assert(pair.generals[3].acquiredSkills.includes(humanSkill3), '4 号位获得选中奇技')
assert(pair.generals[1].acquiredSkills.length === 1 && pair.generals[2].acquiredSkills.length === 1,
    'AI 两席各获得 1 个奇技')
assert(pair.log.some((l) => l.text.includes('获得奇技')), '日志记录奇技授予')

console.log('[奇技：斗地主确认选将]')
const ddz = createLandlordMatch('landlord', 4323, false, true)
const dp = ddz.landlordPick!
assert(ddz.oddityMode === true, '斗地主同样标记奇技模式')
assert(dp.oddities?.[0].length === ODDITY_CHOICES, '地主席位抽到 3 个奇技候选')
assert(dp.oddities?.[1].length === 0 && dp.oddities?.[2].length === 0, '农民席位等 AI 后选')
const landlordSkill = dp.oddities![0][0].skillId
const ddzDone = landlordConfirmPick(ddz, 0, dp.pools[0][0].id, landlordSkill)
assert(!('error' in ddzDone) && ddz.phase === GamePhase.GENERAL_PICK, '地主选完后等 AI 农民')
aiLandlordDraft(ddz, () => setupLandlordPlay(ddz))
assert(ddz.phase === GamePhase.PLAYING, 'AI 农民补齐后进入对局')
assert(ddz.generals[0].acquiredSkills.includes(landlordSkill), '地主获得选中奇技')
assert(ddz.generals[0].acquiredSkills.includes('doudizhu_feiyang'), '地主专技未被奇技覆盖')
const ddzSkills = dp.oddityPicked!.filter((id): id is string => !!id)
assert(new Set(ddzSkills).size === 3, '斗地主三方奇技互不重复')

console.log('[奇技：开局钩子识别奇技]')
const mk = createPairMatch(Faction.COOL, 9011, false, true)
const mp = mk.pairPick!
// 人为把开局类技能塞进人类两席候选，验证落座后的钩子按 acquiredSkills 发标记
const fill = (seat: number, skillId: string, skillName: string): void => {
    mp.oddities![seat] = [{
        skillId, skillName, description: '', type: SkillType.LOCKED,
        sourceGeneralId: '', sourceGeneralName: '',
    }, ...mp.oddities![seat]]
}
fill(0, 'mizhu_jujia', '巨贾')
fill(3, 'luji_huaiyu', '怀橘')
const ownerJujia = mp.pools[0].find((g) => g.id !== 'mizhu')!
const ownerHuaiyu = mp.pools[3].find((g) => g.id !== 'luji')!
const mkA = pairConfirmPick(mk, 0, ownerJujia.id, 'mizhu_jujia')
const mkB = pairConfirmPick(mk, 3, ownerHuaiyu.id, 'luji_huaiyu')
assert(!('error' in mkA) && !('error' in mkB), '人为置入的开局类奇技可提交')
aiPairDraft(mk, () => setupPairPlay(mk))
assert(mk.phase === GamePhase.PLAYING, 'AI 补齐后进入对局')
// 1 号位落座后即进入摸牌阶段，手牌数含常规摸牌，故按日志里的多摸张数断言
const jujiaLog = mk.log.find((l) => l.text.includes('巨贾') && l.text.includes('多摸'))?.text ?? ''
assert(jujiaLog.includes(`多摸${mk.generals[0].maxHp}张牌`),
    `奇技巨贾按体力上限多摸牌（${jujiaLog}）`)
assert(mk.generals[3].orangeMarks === 3, '奇技怀橘在开局补 3 个“橘”')

finishChecks('奇技检查')
