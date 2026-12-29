/**
 * 建局收尾：游戏开始时抛出的那些一次性询问（述志 / 巧计 / 势力选择），
 * 以及盈门访客的补足（开局补至四张，回合开始时续补）。
 *
 * 这些函数只往待响应队列里压询问，不参与出牌结算主流程，因此单独成文件：
 * 建局流程（local-match 与两个玩法模式）直接引用本文件，不必依赖 index.ts。
 */
import { GameState, GeneralInstance, ResponseType, SkillType } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralById, getGeneralName, getMatchGeneralPool } from '../generals'
import { randomInt } from '../rng'
import { KINGDOM_NAMES, hasSkill } from './base'
import { maybeFanxinGameStart, maybeYihunChoose } from './zhugeliang-sp-skills'
import { applyKuangbaoGameStart } from './lvbu-shen-skills'
import { maybeZuozhanSetup } from './zhugedan-shan-skills'

/**
 * 乱斗池开局询问：狂暴（神吕布）的 2 枚“暴怒”、燔心（SP诸葛亮）指定获得
 * 【狂暴】【无谋】的角色、役魂（界左慈）选择花色。
 * 狂暴先于燔心：两者都发标记，先发的是武将牌上的固有部分。
 */
export function triggerZhugeliangSpGameStart(state: GameState): void {
    maybeZuozhanSetup(state)
    applyKuangbaoGameStart(state)
    maybeFanxinGameStart(state)
    maybeYihunChoose(state)
}

/** 述志（界曹操）：游戏开始时，将【清正】或【奸雄】之一修改为限定技 */
export function triggerShuzhiChoose(state: GameState): void {
    for (let i = 0; i < state.generals.length; i++) {
        const general = state.generals[i]
        if (!general.alive || !hasSkill(general, 'caocao_jie_shuzhi') || general.shuzhiLimited) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: i,
            context: {
                skillId: 'caocao_jie_shuzhi',
                skillName: '述志',
                description: '选择【清正】或【奸雄】之一修改为限定技',
                options: [
                    { action: 'qingzheng', label: '修改【清正】为限定技' },
                    { action: 'jianxiong', label: '修改【奸雄】为限定技' },
                ],
                mandatory: true,
                caocao_jie_shuzhi_start: true,
            },
        })
        addLog(state, `【${getGeneralName(general)}】发动【述志】，选择修改为限定技的技能`)
    }
}

/**
 * 巧计（界貂蝉）：锁定技，游戏开始时从【离间】【离魂】中选择一个获得。
 * 只由建局钩子调用（单机 standard 流程在 local-match 里，与其他开局技能并列）。
 */
export function triggerQiaojiChoose(state: GameState): void {
    for (let i = 0; i < state.generals.length; i++) {
        const general = state.generals[i]
        if (!general.alive || !hasSkill(general, 'diaochan_jie_qiaoji') || general.qiaojiSkill) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: i,
            context: {
                skillId: 'diaochan_jie_qiaoji',
                skillName: '巧计',
                description: '选择获得【离间】或【离魂】',
                options: [
                    { action: 'lijian', label: '获得【离间】' },
                    { action: 'lihun', label: '获得【离魂】' },
                ],
                mandatory: true,
            },
        })
        addLog(state, `【${getGeneralName(general)}】发动【巧计】，选择获得【离间】或【离魂】`)
    }
}

/**
 * 将计（标黄盖）：锁定技，游戏开始时从【苦肉】【诈降】中选择一个获得。
 * 只由建局钩子调用（单机 standard 流程在 local-match 里，与其他开局技能并列）。
 */
export function triggerJiangjiChoose(state: GameState): void {
    for (let i = 0; i < state.generals.length; i++) {
        const general = state.generals[i]
        if (!general.alive || !hasSkill(general, 'huanggai_jiangji')) continue
        if (general.acquiredSkills.includes('huanggai_kurou')
            || general.acquiredSkills.includes('huanggai_jiangji_zhaxiang')) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: i,
            context: {
                skillId: 'huanggai_jiangji',
                skillName: '将计',
                description: '选择获得【苦肉】或【诈降】',
                options: [
                    { action: 'kurou', label: '获得【苦肉】' },
                    { action: 'zhaxiang', label: '获得【诈降】' },
                ],
                mandatory: true,
            },
        })
        addLog(state, `【${getGeneralName(general)}】发动【将计】，选择获得【苦肉】或【诈降】`)
    }
}

/**
 * 拥有势力技（`kingdomOnly`）的武将：开局选择本局势力，不用武将牌上的固有势力。
 *
 * 选项由武将定义反推，不维护武将名单——新增一个势力技武将自动获得询问。
 * 只落在一种势力时不必询问，直接定为该势力：否则固有势力不符时，势力技整局都用不出来。
 */
export function triggerKingdomChoose(state: GameState): void {
    for (let i = 0; i < state.generals.length; i++) {
        const general = state.generals[i]
        if (!general.alive || general.kingdomOverride) continue
        const def = getGeneralById(general.generalId)
        if (!def) continue
        const skillsByKingdom = new Map<NonNullable<GeneralInstance['kingdomOverride']>, string[]>()
        for (const skill of def.skills) {
            if (!skill.kingdomOnly) continue
            const names = skillsByKingdom.get(skill.kingdomOnly) ?? []
            names.push(skill.name)
            skillsByKingdom.set(skill.kingdomOnly, names)
        }
        if (skillsByKingdom.size === 0) continue
        const options = [...skillsByKingdom].map(([kingdom, names]) => ({
            action: kingdom,
            label: `${KINGDOM_NAMES[kingdom] ?? kingdom}势力（${names.join('/')}）`,
        }))
        if (options.length === 1) {
            general.kingdomOverride = options[0].action
            addLog(state, `【${getGeneralName(general)}】势力技仅${options[0].label}可用，本局势力定为${options[0].label}`)
            continue
        }
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: i,
            context: {
                skillId: 'setup_kingdom',
                skillName: '势力',
                description: `游戏开始时选择本局势力：${options.map((o) => o.label).join(' / ')}`,
                options,
                mandatory: true,
            },
        })
        addLog(state, `【${getGeneralName(general)}】选择本局势力：${options.map((o) => o.label).join(' / ')}`)
    }
}

/**
 * 先辅（戏志才）：锁定技，游戏开始时选择一名其他角色。
 * 必须真正从开局就询问：挂在自己的回合开始会让非先手戏志才整局都没有对象。
 */
export function triggerXianfuChooseAll(state: GameState): void {
    for (let i = 0; i < state.generals.length; i++) {
        const general = state.generals[i]
        if (!general.alive || !hasSkill(general, 'xizhicai_xianfu') || general.xianfuIndex !== undefined) continue
        const candidates = state.generals
            .map((g, j) => (g.alive && j !== i ? j : -1))
            .filter((j) => j >= 0)
        if (candidates.length === 0) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: i,
            context: {
                skillId: 'xizhicai_xianfu',
                skillName: '先辅',
                description: '选择一名其他角色：其受到伤害或回复体力后，你受到等量伤害或回复等量体力',
                candidateIndices: candidates,
            },
        })
        addLog(state, `【${getGeneralName(general)}】【先辅】选择一名其他角色`)
    }
}

/**
 * 红颜（界小乔）：锁定技的前半段（♠视为♥）由 `isHongyanHeart` 等取牌逻辑统一处理；
 * 这里的开局询问负责后半段——选择获得其他男性角色的一个「含颜色或花色」的技能。
 *
 * 「含颜色或花色」用描述文本判定：出现 ♥♦♣♠ 或 红桃/方块/梅花/黑桃/红色/黑色/颜色/花色 即视为涉及颜色或花色。
 * 跳过主公技、觉醒技与限定技：前者依赖身份、后两者有各自的次数与觉醒前置，被白捡会直接破规则。
 */
const HONGYAN_SUIT_TEXT = /[♥♦♣♠]|红桃|方块|梅花|黑桃|红色|黑色|颜色|花色/

export function triggerHongyanChoose(state: GameState): void {
    for (let i = 0; i < state.generals.length; i++) {
        const general = state.generals[i]
        if (!general.alive || !hasSkill(general, 'xiaoqiao_jie_hongyan') || general.hongyanSkillPicked) continue
        const own = new Set<string>([
            ...(getGeneralById(general.generalId)?.skills ?? []).map((s) => s.id),
            ...(general.acquiredSkills ?? []),
        ])
        const seen = new Set<string>()
        const options: Array<{ action: string; label: string; desc: string }> = []
        for (const other of state.generals) {
            if (!other.alive || other === general) continue
            const def = getGeneralById(other.generalId)
            if (!def || def.gender !== 'male') continue
            for (const skill of def.skills) {
                if (own.has(skill.id) || seen.has(skill.id)) continue
                if (skill.type === SkillType.AWAKENED || skill.type === SkillType.LIMITED) continue
                if (skill.description.trimStart().startsWith('主公技')) continue
                if (!HONGYAN_SUIT_TEXT.test(skill.description)) continue
                seen.add(skill.id)
                options.push({
                    action: `gain:${skill.id}`,
                    label: `获得【${skill.name}】（${def.name}）`,
                    desc: skill.description,
                })
            }
        }
        if (options.length === 0) {
            general.hongyanSkillPicked = true
            continue
        }
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: i,
            context: {
                skillId: 'xiaoqiao_jie_hongyan',
                skillName: '红颜',
                description: '游戏开始时，选择获得其他男性角色的一个含颜色或花色的技能',
                options,
                mandatory: true,
            },
        })
        addLog(state, `【${getGeneralName(general)}】【红颜】选择获得其他男性角色的一个含颜色或花色的技能`)
    }
}

/** 盈门（界许劭）：“剩余武将牌堆” = 本局武将池中排除已上场、且尚未成为“访客”的武将 */function yingmenPool(state: GameState, owner: GeneralInstance): string[] {
    const pool = getMatchGeneralPool(state)
    const inPlay = new Set(state.generals.map(g => g.generalId))
    const taken = new Set(owner.yingmenVisitors ?? [])
    return pool.map(g => g.id).filter(id => !inPlay.has(id) && !taken.has(id))
}

/** 盈门（界许劭）：将“访客”补至四张（游戏开始时与回合开始时各一次） */
export function refillYingmenVisitors(state: GameState, owner: GeneralInstance): void {
    if (!hasSkill(owner, 'xushao_jie_yingmen')) return
    const visitors = [...(owner.yingmenVisitors ?? [])]
    if (visitors.length >= 4) return
    const bag = yingmenPool(state, owner)
    while (visitors.length < 4 && bag.length > 0) {
        visitors.push(bag.splice(randomInt(bag.length), 1)[0])
    }
    if (visitors.length === (owner.yingmenVisitors ?? []).length) return
    owner.yingmenVisitors = visitors
    const names = visitors.map(id => getGeneralById(id)?.name ?? id).join('、')
    addLog(state, `【${getGeneralName(owner)}】【盈门】将${visitors.length}张武将牌置于武将牌上，称为“访客”：${names}`)
}
