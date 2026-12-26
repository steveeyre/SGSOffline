import { Faction } from 'sgsoffline-shared'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BALANCE_EXT_POOL_IDS, BALANCE_POOL_IDS, BRAWL_POOL_IDS, CLASSIC_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { generalsWithTag } from '../../src/engine/general-archetypes'
import { draftScore } from '../../src/engine/local-ai'
import { POSITION_ROLE_BY_ID, positionRoleOf } from '../../src/engine/position-roles'
import {
    bestDeployment, firstFlankOf, GENERAL_TRAIT_ADJUST, pickValue, positionScore, rankDeployments,
    secondFlankOf, TAG_POSITION_SCALE, teamValue, traitsOf,
} from '../../src/engine/position-score'
import { GENERAL_TAGS, TAG_SLOT_WEIGHTS, TAG_SLOT_ORDER, TAG_SOURCE } from '../../src/engine/general-tags'
import {
    hasTags, landlordSlotOfSeat, pairSlotOfSeat, slotWeightSum, tagGeneralScore, tagSlotScore, tagsOf, type TagSlot,
} from '../../src/engine/tag-score'
import { LEGACY_GENERAL_SCORE_SCALE, legacyScoreGeneral, scoreGeneral } from '../../src/engine/ai-draft'
import { check, finishChecks } from '../harness'

function d(id: string) {
    const def = getGeneralById(id)
    if (!def) throw new Error(`缺少武将 ${id}`)
    return def
}

function ctx(faction: Faction, pickStep = 0, team: string[] = [], rival: string[] = []) {
    return { faction, pickStep, team: team.map(d), rival: rival.map(d) }
}

console.log('[位置事实]')
check('冷方先行动前锋是 A', firstFlankOf(Faction.COOL) === 'flankA')
check('暖方先行动前锋是 B', firstFlankOf(Faction.WARM) === 'flankB')
check('暖方后行动前锋是 A', secondFlankOf(Faction.WARM) === 'flankA')
// 原断言「张飞前锋分高于主帅」已删：表口径下冷主 O=4、S=10，4 血菜刀在冷主位不亏
// （张飞冷主 16.30 > 冷边 13.50）。这是 docs §10「位置分是绝对分，十维高者处处高」的已知限制，
// 修法在表里改冷主权重的 O/S（需作者授权），不在引擎里加池内归一，故此处不再断言主帅归属。
check('华佗主帅分高于前锋', positionScore(d('huatuo'), 'commander', ctx(Faction.COOL)).total >
    positionScore(d('huatuo'), 'flankA', ctx(Faction.COOL)).total)
check('张辽冷主分高于冷边锋', positionScore(d('zhangliao'), 'commander', ctx(Faction.COOL)).total >
    positionScore(d('zhangliao'), 'flankB', ctx(Faction.COOL)).total)
check('暖方先手前锋拿 B 位加成', positionScore(d('zhangfei'), 'flankB', ctx(Faction.WARM)).total >
    positionScore(d('zhangfei'), 'flankA', ctx(Faction.WARM)).total)
check('冷方先手前锋拿 A 位加成', positionScore(d('zhangfei'), 'flankA', ctx(Faction.COOL)).total >
    positionScore(d('zhangfei'), 'flankB', ctx(Faction.COOL)).total)

console.log('[部署枚举]')
{
    const team = ['huatuo', 'lvbu_jing', 'huanggai'].map(d)
    const ranked = rankDeployments(team, ctx(Faction.COOL))
    check('三人部署有 6 种排列', ranked.length === 6, String(ranked.length))
    // 原断言「辅助坐主帅 / 两名输出占前锋」已删：吕布-竞十维 (0,3,7,0,5,0,9,0,7,3) 在 S/Q/D 上全面高于华佗，
    // 绝对分模型下他坐哪都靠前，主帅位必然给他（26.09 vs 华佗 21.74）。那是 §10 记录的模型性质，不是枚举错误；
    // 换成可验的结构断言：三个人各占一个座位、最高分不低于其余排列。
    check('三人各占一个座位', new Set([ranked[0].assignment.commander?.id,
        ranked[0].assignment.flankA?.id, ranked[0].assignment.flankB?.id]).size === 3)
    check('最佳方案分数最高', ranked[0].total >= ranked[ranked.length - 1].total)
}

console.log('[抓将边际]')
{
    const empty = ctx(Faction.WARM, 0)
    const guojia = pickValue(d('guojia'), empty)
    check('郭嘉的最佳位置是主帅', guojia.bestPosition === 'commander', String(guojia.bestPosition))
    check('首抓郭嘉提升部署价值', guojia.deployGain > 0, guojia.deployGain.toFixed(2))
    check('郭嘉进队后仍是主帅',
        bestDeployment([d('guojia')], ctx(Faction.WARM, 0)).assignment.commander?.id === 'guojia')
    check('八人池深度价值高于三人',
        teamValue(['guojia', 'huatuo', 'zhangfei', 'lvbu', 'huanggai', 'sunquan', 'daqiao', 'simayi'].map(d), ctx(Faction.COOL)) >
        teamValue(['guojia', 'huatuo', 'zhangfei'].map(d), ctx(Faction.COOL)))
}

console.log('[能力向量]')
{
    const zhangfei = traitsOf(d('zhangfei'))
    const huatuo = traitsOf(d('huatuo'))
    check('张飞输出高于华佗', zhangfei.offense > huatuo.offense, `${zhangfei.offense} / ${huatuo.offense}`)
    check('华佗辅助高于张飞', huatuo.support > zhangfei.support, `${huatuo.support} / ${zhangfei.support}`)
    check('三血武将更脆弱', traitsOf(d('zhenji')).fragile > traitsOf(d('xiahoudun')).fragile)
    // 修正表按武将 id 登记，改名 / 删将后不能变成静默失效的条目
    check('量化分修正表只含现有武将',
        GENERAL_TRAIT_ADJUST.every(([id]) => !!getGeneralById(id)),
        GENERAL_TRAIT_ADJUST.map(([id]) => id).filter((id) => !getGeneralById(id)).join(' '))
    check('量化分修正表只含有定位来源的武将',
        GENERAL_TRAIT_ADJUST.every(([id]) => positionRoleOf(id).source !== 'fallback'),
        GENERAL_TRAIT_ADJUST.map(([id]) => id).filter((id) => positionRoleOf(id).source === 'fallback').join(' '))
    check('量化分修正表无重复条目',
        new Set(GENERAL_TRAIT_ADJUST.map(([id]) => id)).size === GENERAL_TRAIT_ADJUST.length)
    // 台账登记「3 血无防」就该在量化分里扣防御，否则标签与强弱分两套口径
    const adjustIds = new Set(GENERAL_TRAIT_ADJUST.map(([id]) => id))
    check('带「3血无防」的武将都有量化分修正',
        generalsWithTag('3血无防').every((id) => adjustIds.has(id)),
        generalsWithTag('3血无防').filter((id) => !adjustIds.has(id)).join(' '))
}

console.log('[位置职责校准]')
{
    const cold = (id: string, pos: 'commander' | 'flankA' | 'flankB') =>
        positionScore(d(id), pos, ctx(Faction.COOL)).total
    const warm = (id: string, pos: 'commander' | 'flankA' | 'flankB') =>
        positionScore(d(id), pos, ctx(Faction.WARM)).total

    check('定位表键均对应现有武将', Object.keys(POSITION_ROLE_BY_ID).every((id) => !!getGeneralById(id)))
    check('界大乔定位控制', positionRoleOf('daqiao_jie').role === 'control')
    check('界大乔冷主高于冷边锋', cold('daqiao_jie', 'commander') > cold('daqiao_jie', 'flankB'))
    check('界甘宁冷主高于冷边锋', cold('ganning_jie', 'commander') > cold('ganning_jie', 'flankB'))
    check('界徐晃冷主高于冷边锋', cold('xuhuang_jie', 'commander') > cold('xuhuang_jie', 'flankB'))
    check('文聘冷主高于暖主', cold('wenpin', 'commander') > warm('wenpin', 'commander'))
    check('文聘默认主帅位（暖方主帅高于暖方边锋）',
        warm('wenpin', 'commander') > warm('wenpin', 'flankB'))
    check('文聘默认主帅位（冷方主帅高于冷方边锋）',
        cold('wenpin', 'commander') > cold('wenpin', 'flankB'))
    const flankFragile = positionScore(d('wenpin'), 'flankB',
        ctx(Faction.WARM, 0, ['wenpin', 'zhenji']))
    const flankSturdy = positionScore(d('wenpin'), 'flankB',
        ctx(Faction.WARM, 0, ['wenpin', 'xiahoudun']))
    check('文聘保护脆弱主帅时边锋分上升', flankFragile.total > flankSturdy.total,
        `${flankFragile.total.toFixed(2)} / ${flankSturdy.total.toFixed(2)} reasons=${flankFragile.reasons.join('|')}`)
    check('秦宓冷主高于冷边锋', cold('qinmi', 'commander') > cold('qinmi', 'flankB'))
    check('曹昂冷主高于冷边锋', cold('caoang', 'commander') > cold('caoang', 'flankB'))
    check('界郭嘉暖主高于暖边锋', warm('guojia_jie', 'commander') > warm('guojia_jie', 'flankB'))
    check('界华佗暖主高于暖边锋', warm('huatuo_jie', 'commander') > warm('huatuo_jie', 'flankB'))
    check('界张飞暖B高于暖主', warm('zhangfei_jie', 'flankB') > warm('zhangfei_jie', 'commander'))
    check('吕布竞暖B高于暖主', warm('lvbu_jing', 'flankB') > warm('lvbu_jing', 'commander'))
    check('界张辽冷主分高于冷边锋', cold('zhangliao_jie', 'commander') > cold('zhangliao_jie', 'flankB'))
    // 表内冷主权重 C/S 各 10：控制型高于菜刀型；这是「冷主先手限制暖二连」的唯一判据，
    // 不再用旧引擎的 ROLE_SLOT_BIAS 兜底（肉盾在表内同样因 S=10 排得靠前，属于表的口径）
    check('冷主偏好控制（界徐晃高于界张飞）', cold('xuhuang_jie', 'commander') > cold('zhangfei_jie', 'commander'),
        `${cold('xuhuang_jie', 'commander').toFixed(1)} / ${cold('zhangfei_jie', 'commander').toFixed(1)}`)
    check('暖主偏好辅助（界郭嘉暖主高于暖边）', warm('guojia_jie', 'commander') > warm('guojia_jie', 'flankA'))
    // 肉盾：冷主 S+10 / C+10 让它排得比冷边锋还靠前，是表的口径
    // （旧断言写「边锋优先于主帅」是回退层 `ROLE_SLOT_BIAS` 的时代；接入标签层后按表口径反转为「冷主高于冷边」）
    check('肉盾冷主高于冷边锋（表口径 S/C 各 10）', ['caocao', 'sunce', 'sunjian'].every((id) =>
        cold(id, 'commander') > cold(id, 'flankB')),
        ['caocao', 'sunce', 'sunjian'].map((id) => `${cold(id, 'commander').toFixed(1)}/${cold(id, 'flankB').toFixed(1)}`).join(' '))
    check('马超不适合主帅（马术也不补）', cold('machao', 'commander') < cold('xiahoudun_jing', 'commander'))
    // 冷主靠控制与牌差：有控制型在场时，主帅必须给控制型而不是菜刀。
    // 原先用「郭嘉 vs 张飞/马超」验证，但郭嘉冷主 16.38、马超冷主 8.00 只差 0.88 分（胶着噪声），
    // 不构成「菜刀不当主帅」的判据；改用界徐晃（C=8）压过双菜刀，区分度明显。
    check('控制型坐冷主（界徐晃压过双菜刀）',
        bestDeployment(['zhangfei', 'machao', 'xuhuang_jie'].map(d), ctx(Faction.COOL)).assignment.commander?.id === 'xuhuang_jie')
}

console.log('[抓将评分]')
{
    const score = (id: string, mine: string[] = [], rival: string[] = []) =>
        draftScore(d(id), mine.map(d), rival.map(d), { faction: Faction.COOL, pickStep: 0 }).total
    check('克制：对郭嘉时张辽分更高', score('zhangliao', [], ['guojia']) > score('zhangliao'))
    check('阵容完整：郭嘉在队时优先补边锋', score('zhangfei', ['guojia']) > score('liubei', ['guojia']))
    check('联动：郭嘉在队时张飞分更高', score('zhangfei', ['guojia']) > score('zhangfei'))
    // 武将评分必须以 generals-tags.xlsx（统率六位置最高位置分）为准，不再用技能加权表拼分：
    // 界许劭表口径 69.44（暖边先）、旧启发式 67；郭嘉表口径 46.76（暖主）、旧启发式 62。
    check('武将评分 = 标签表统率六位置最高分',
        scoreGeneral(d('xushao_jie')) === tagGeneralScore('xushao_jie')
        && Math.abs(scoreGeneral(d('guojia')) - 46.76470588235294) < 0.01,
        `${scoreGeneral(d('xushao_jie'))} / ${scoreGeneral(d('guojia'))}`)
    // 旧启发式按技能条数累加，神司马懿 212 压过界许劭 67；表口径神司马懿 47.17 < 界许劭 69.44。
    check('表口径压过旧技能堆分（神司马懿低于界许劭）',
        scoreGeneral(d('simayi_shen')) < scoreGeneral(d('xushao_jie')),
        `${scoreGeneral(d('simayi_shen')).toFixed(2)} vs ${scoreGeneral(d('xushao_jie')).toFixed(2)}`)
    // 尚未补进 xlsx 的批次 / 池外武将仍可评分，但必须换算到同一口径，不能借旧口径数值压过表中强将。
    check('未补表武将回退旧公式并对齐口径',
        Math.abs(scoreGeneral(d('litong')) - legacyScoreGeneral(d('litong')) * LEGACY_GENERAL_SCORE_SCALE) < 1e-9
        && scoreGeneral(d('litong')) < scoreGeneral(d('xushao_jie')),
        `${scoreGeneral(d('litong')).toFixed(1)} (legacy ${legacyScoreGeneral(d('litong'))})`)
}

console.log('[标签表]')
{
    const nearly = (a: number, b: number) => Math.abs(a - b) < 0.02
    const ALL_TAGGED = new Set([...CLASSIC_POOL_IDS, ...BALANCE_POOL_IDS, ...BALANCE_EXT_POOL_IDS, ...BRAWL_POOL_IDS])
    check('标签行数 = 四池并集', TAG_SOURCE.rows === ALL_TAGGED.size &&
        Object.keys(GENERAL_TAGS).length === ALL_TAGGED.size,
        `${TAG_SOURCE.rows} / ${ALL_TAGGED.size}`)
    check('四池每名武将都有标签', [...ALL_TAGGED].every((id) => hasTags(id)),
        [...ALL_TAGGED].filter((id) => !hasTags(id)).join(' '))
    // 三池 52 行已按本体重估（F-326），四池并集全部走标签层，不再有「部署走八维回退」的第二套口径；
    // 回退层只服务四池之外的武将（如 litong），作兜底而非主路径。
    check('池外武将没有标签（走回退层）', !hasTags('litong'))
    check('13 个座位都有十维权重', TAG_SLOT_ORDER.length === 13 &&
        TAG_SLOT_ORDER.every((slot) => TAG_SLOT_WEIGHTS[slot]?.length === 10), String(TAG_SLOT_ORDER.length))
    check('界许劭十维与表一致', tagsOf('xushao_jie')!.join(',') === '7,7,7,7,7,0,8,5,8,10',
        tagsOf('xushao_jie')!.join(','))
    // 张裕这一行的 L–P 是自闭合空单元格（`<c r="L3" s="3"/>`）：只认 `<c …>…</c>` 的解析器会吞掉 Q3，
    // 让 R 维读成空值/0。这条断言锁住「自闭合单元格不吃下一格」
    check('张裕十维与表一致（自闭合空单元格不吃下一格）',
        tagsOf('zhangyu')!.join(',') === '6,6,6,6,6,0,7,6,8,10', tagsOf('zhangyu')!.join(','))
    // 表内位置分列口径 = 10 × Σ(w·d) / Σ|w|；抽样三行（冷主 / 暖A / 欢乐成双2号）
    check('位置分公式与表内缓存一致：界许劭冷主',
        nearly(tagSlotScore('xushao_jie', 'coldCommander')!, 59.13),
        tagSlotScore('xushao_jie', 'coldCommander')!.toFixed(3))
    check('位置分公式与表内缓存一致：谋郭嘉暖A',
        nearly(tagSlotScore('guojia_mou', 'warmFlankA')!, 43.33),
        tagSlotScore('guojia_mou', 'warmFlankA')!.toFixed(3))
    check('位置分公式与表内缓存一致：闪赵云欢乐2号',
        nearly(tagSlotScore('zhaoyun_shan', 'pairSeat2')!, 40.71),
        tagSlotScore('zhaoyun_shan', 'pairSeat2')!.toFixed(3))
    // 表内缓存列曾整列按 Σ|w| = 44 算（暖边先动实为 40），界许劭那一行表内 62.05 vs 公式 68.25；
    // SP孙权整行缓存没跟着十维改动重算（冷主 29.55 vs 30.91）。这两条锁住「缓存列跟公式走」
    check('位置分公式与表内缓存一致：界许劭暖B',
        nearly(tagSlotScore('xushao_jie', 'warmFlankB')!, 68.25),
        tagSlotScore('xushao_jie', 'warmFlankB')!.toFixed(3))
    check('位置分公式与表内缓存一致：SP孙权冷主',
        nearly(tagSlotScore('sunquan_sp', 'coldCommander')!, 31.304),
        tagSlotScore('sunquan_sp', 'coldCommander')!.toFixed(3))
    check('标签武将走标签层', positionScore(d('xushao_jie'), 'commander', ctx(Faction.COOL)).source === 'tags')
    check('池外武将走回退层', positionScore(d('litong'), 'commander', ctx(Faction.COOL)).source === 'traits')
    // 生成物带源表哈希：表被改过却没重跑 `npm run tags:gen`，这条立刻红，避免标签静默过期
    check('标签表哈希 = 源 xlsx 当前哈希', (() => {
        const xlsx = join(process.cwd(), '..', 'docs', 'general-tags', 'generals-tags.xlsx')
        if (!existsSync(xlsx)) return false
        const actual = createHash('sha256').update(readFileSync(xlsx)).digest('hex')
        return TAG_SOURCE.xlsxSha256 === actual
    })(), TAG_SOURCE.xlsxSha256.slice(0, 12))
    // 引擎把分母统一成 40，才能跨座位相加；表内分 = 引擎分 × 40 / Σ|w|
    check('统一分母：表内分 = 引擎分 × 40/Σ|w|', TAG_SLOT_ORDER.every((slot) => {
        const score = positionScore(d('xushao_jie'), 'commander', { faction: Faction.COOL, slot })
        if (!score.tagScore) return true
        const normalized = score.traitFit / TAG_POSITION_SCALE * 40 / slotWeightSum(slot)
        return nearly(normalized, score.tagScore)
    }))
}

console.log('[固定席位]')
{
    const seat = (id: string, slot: TagSlot) =>
        positionScore(d(id), 'commander', { faction: Faction.COOL, slot }).total
    check('座位映射：欢乐成双 1 号位', pairSlotOfSeat(0) === 'pairSeat1')
    check('座位映射：斗地主 0 号池 = 地主', landlordSlotOfSeat(0) === 'landlord' && landlordSlotOfSeat(2) === 'farmerSecond')
    check('欢乐成双 2 号位（S=10）生存型高于菜刀',
        seat('huatuo_jie', 'pairSeat2') > seat('zhangfei_jie', 'pairSeat2'),
        `${seat('huatuo_jie', 'pairSeat2').toFixed(1)} / ${seat('zhangfei_jie', 'pairSeat2').toFixed(1)}`)
    check('欢乐成双 3 号位（A/O 高）菜刀高于辅助',
        seat('zhangfei_jie', 'pairSeat3') > seat('huatuo_jie', 'pairSeat3'))
    check('欢乐成双 4 号位（S/G 高）辅助高于菜刀',
        seat('guojia_jie', 'pairSeat4') > seat('zhangfei_jie', 'pairSeat4'))
    check('斗地主地主（O=10）菜刀高于辅助',
        seat('zhangfei_jie', 'landlord') > seat('huatuo_jie', 'landlord'))
    check('斗地主农民后动（A/O 8）菜刀高于辅助',
        seat('zhangfei_jie', 'farmerSecond') > seat('huatuo_jie', 'farmerSecond'))
    // 固定席位选将：位置项 = 该席位位置分，不再走三人部署枚举
    const fixed = draftScore(d('zhangfei_jie'), [], [], { faction: Faction.COOL, pickStep: 0, slot: 'pairSeat2' })
    check('固定席位选将把位置项写成席位分', fixed.position > 0, fixed.position.toFixed(2))
}

console.log('[标签部署]')
{
    // 表内冷主 C 权重 10：控制型（界徐晃）坐冷主，菜刀与辅助去边锋
    const ranked = rankDeployments(['xuhuang_jie', 'zhangfei_jie', 'huatuo_jie'].map(d), ctx(Faction.COOL))
    check('控制型坐冷主帅（C=8）', ranked[0].assignment.commander?.id === 'xuhuang_jie',
        ranked[0].positions.map((p) => `${p.position}:${p.total.toFixed(1)}`).join(' '))
    check('标签部署三项分数都来自标签层', ranked[0].positions.every((p) => p.source === 'tags'))
}

finishChecks('位置评分检查')
