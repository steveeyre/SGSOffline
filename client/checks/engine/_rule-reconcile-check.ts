/**
 * 规则对账器自检（rule-reconciler.ts）。
 *
 * 两段：
 *   1. parseSkillUseLimit 的文本判据：该认的认（每回合/每轮/每阶段/出牌阶段限 N 次、限定技），
 *      该跳的跳（按牌名/目标计数的、①②多段技能的、动态上限的）。
 *   2. checkRuleReconcile 的计数与作用域隔离：真正的发动走 `noteSkillUsed`（统一钩子），
 *      用真实技能定义（望族/营说/卫境/博图/乱武）配运行时状态，确认超发能报、
 *      换回合/换阶段/换轮不误报、同 id 双份定义不重复计数、撤销（undo）能回滚、
 *      限定技被显式复原（noteSkillUsesReset）后重新计数。
 */
import { SkillType, TurnPhase, type GameState } from 'sgsoffline-shared'
import { GENERALS, getSkillDefById } from '../../src/engine/generals'
import { noteSkillUsed } from '../../src/engine/combat-stats'
import { checkRuleReconcile, noteSkillUsesReset, parseSkillPhaseOpening, parseSkillStaticDrawCount, parseSkillUseLimit } from '../../src/engine/rule-reconciler'
import { buildMatch as build, check, finishChecks } from '../harness'

console.log('[规则对账器：限次条款]')

const P = (description: string, type?: string) => parseSkillUseLimit(description, type)

// ── 1. 文本判据 ─────────────────────────────────────────────
check('对账文本：每回合限一次 → turn/1',
    P('每回合限一次，当你受到伤害后，你可以摸一张牌。')?.scope === 'turn'
    && P('每回合限一次，当你受到伤害后，你可以摸一张牌。')?.max === 1)
check('对账文本：锁定技前缀 + 每回合限两次 → turn/2',
    P('锁定技，每回合限两次，当你使用牌时，你可以摸一张牌。')?.scope === 'turn'
    && P('锁定技，每回合限两次，当你使用牌时，你可以摸一张牌。')?.max === 2)
check('对账文本：每轮限一次 → round/1',
    P('每轮限一次，当你需要使用【杀】或【闪】时，你可以视为使用一张【杀】或【闪】。')?.scope === 'round')
check('对账文本：每阶段限一次 → phase/1',
    P('每阶段限一次，你可以弃置一张牌。')?.scope === 'phase')
check('对账文本：出牌阶段限两次 → phase/2',
    P('出牌阶段限两次，你可以摸一张牌。')?.scope === 'phase'
    && P('出牌阶段限两次，你可以摸一张牌。')?.max === 2)
check('对账文本：限定技（SkillType.LIMITED）→ game/1',
    P('限定技，出牌阶段，你可令所有其他角色依次选择一项。', SkillType.LIMITED)?.scope === 'game'
    && P('限定技，出牌阶段，你可令所有其他角色依次选择一项。', SkillType.LIMITED)?.max === 1)
check('对账文本：每种牌名每回合限一次 → 跳过（按牌名计数）',
    P('每种牌名每回合限一次，当你使用牌结算结束后，你可以弃置一张牌。') === null)
check('对账文本：每名角色每阶段限一次 → 跳过（按目标计数）',
    P('出牌阶段每名角色每阶段限一次，你可以令其摸一张牌。') === null)
check('对账文本：每个选项每轮限一次 → 跳过（按选项计数，湖班【晖云】同型）',
    P('你可以将一张牌当【火攻】使用，然后于此牌结算结束后选择一项（每个选项每轮限一次）：1.令目标摸一张牌。') === null)
check('对账文本：①②多段技能只看第一句 → 跳过（界沮授【渐营】同型）',
    P('①当你于你的出牌阶段内使用牌时，若此牌与你本阶段使用的上一张牌点数或花色相同，你可以摸一张牌；②出牌阶段限一次，你可以将一张牌当任意一张基本牌使用。') === null)
check('对账文本：动态上限（视为未发动过）→ 跳过',
    P('出牌阶段限一次，若如此做，视为未发动过此技能。') === null)
check('对账文本：无次数描述 → 跳过',
    P('你的判定牌生效后，你可获得此牌。') === null)

// ── 2. 计数与作用域隔离（真实技能定义 + noteSkillUsed 真实钩子） ──
function ownerOf(skillId: string): string {
    const gen = GENERALS.find((g) => [...(g.skills ?? []), ...(g.grantedSkills ?? [])].some((s) => s.id === skillId))
    if (!gen) throw new Error(`找不到技能 ${skillId} 的所属武将`)
    return gen.id
}

function makeState(skillId: string): { st: GameState; seat: number; skillName: string } {
    const owner = ownerOf(skillId)
    const mates = ['liubei', 'zhangfei', 'sunquan', 'guojia', 'huatuo', 'machao', 'zhenji', 'xiahoudun'].filter((x) => x !== owner)
    // buildMatch 里前 3 个是冷方、后 3 个是暖方；让目标武将在暖方 0 号（座位 3）
    const st = build([owner, mates[0], mates[1]], mates.slice(2, 5))
    const seat = st.generals.findIndex((g) => g.generalId === owner)
    return { st, seat, skillName: getSkillDefById(skillId)!.name }
}

/** 模拟一次真正发动（noteSkillUsed 同步通知对账器），返回撤销函数 */
function use(st: GameState, seat: number, skillName: string, origin: 'active' | 'confirm' = 'active'): (() => void) | undefined {
    return noteSkillUsed(st, st.generals[seat], skillName, origin)
}

{
    const { st, seat, skillName } = makeState('chendeng_sp_wangzu') // 望族：每回合限一次
    st.turnSerial = 10
    st.roundSerial = 2
    st.turnPhase = TurnPhase.ACTION
    use(st, seat, skillName)
    check('对账：每回合限一次技能同回合第 1 次发动不报', checkRuleReconcile(st).length === 0)
    use(st, seat, skillName)
    const second = checkRuleReconcile(st)
    check('对账：每回合限一次技能同回合第 2 次发动 → skill-turn-limit',
        second.length === 1 && second[0].name === 'skill-turn-limit' && second[0].message.includes(skillName),
        JSON.stringify(second))
    use(st, seat, skillName)
    check('对账：同一作用域超发只报一条', checkRuleReconcile(st).length === 0)
    st.turnSerial = 11
    use(st, seat, skillName)
    check('对账：换回合后重新计数（不误报）', checkRuleReconcile(st).length === 0)
}

{
    // 同 id 双份定义（原生 + 觉醒/授予）不重复计数：acquiredSkills 再挂一份同一 id，1 次发动仍只算 1 次
    const { st, seat, skillName } = makeState('chendeng_sp_wangzu')
    st.turnSerial = 21
    st.generals[seat].acquiredSkills = ['chendeng_sp_wangzu']
    use(st, seat, skillName)
    check('对账：同 id 双份定义（原生 + acquiredSkills）不重复计数', checkRuleReconcile(st).length === 0)
}

{
    // 主动技先打点后校验：实现报错撤销（undo）时，计数与已记录的违例一起回滚，不误报
    const { st, seat, skillName } = makeState('chendeng_sp_wangzu')
    st.turnSerial = 31
    st.roundSerial = 3
    st.turnPhase = TurnPhase.ACTION
    use(st, seat, skillName)
    const undo = use(st, seat, skillName)
    undo?.()
    check('对账：被撤销（undo）的发动不计数、不报违例', checkRuleReconcile(st).length === 0)
    use(st, seat, skillName)
    check('对账：撤销后同回合第 2 次有效发动 → 报 1 条',
        checkRuleReconcile(st).length === 1)
}

{
    // 营说：出牌阶段限一次 → phase 作用域（按 actionPhaseSerial 分桶，第二个出牌阶段可再用）
    const { st, seat, skillName } = makeState('chendeng_sp_yingshuo')
    st.turnSerial = 7
    st.roundSerial = 2
    st.turnPhase = TurnPhase.ACTION
    st.actionPhaseSerial = 5
    use(st, seat, skillName)
    use(st, seat, skillName)
    const v1 = checkRuleReconcile(st)
    check('对账：出牌阶段限一次同阶段第 2 次发动 → skill-phase-limit',
        v1.length === 1 && v1[0].name === 'skill-phase-limit', JSON.stringify(v1))
    st.actionPhaseSerial = 6
    use(st, seat, skillName)
    check('对账：同回合第二个出牌阶段重新计数（不误报）', checkRuleReconcile(st).length === 0)
}

{
    // 卫境：每轮限一次 → round 作用域（看 roundSerial，不是行动单元大回合 roundNumber）
    const { st, seat, skillName } = makeState('luzhi_weijing')
    st.roundSerial = 9
    st.turnPhase = TurnPhase.ACTION
    st.turnSerial = 40
    use(st, seat, skillName)
    st.turnSerial = 41
    use(st, seat, skillName)
    const v = checkRuleReconcile(st)
    check('对账：每轮限一次技能同轮第 2 次发动（跨回合但 roundSerial 未变）→ skill-round-limit',
        v.length === 1 && v[0].name === 'skill-round-limit', JSON.stringify(v))
    st.roundSerial = 10
    st.turnSerial = 42
    use(st, seat, skillName)
    check('对账：换轮（roundSerial +1）后重新计数（不误报）', checkRuleReconcile(st).length === 0)
}

{
    // 博图：每轮限一次，且 skill 自己的每轮计数键也是 roundSerial → 同轮第 2 次必超发
    const { st, seat, skillName } = makeState('lvmeng_sp_botu')
    st.roundSerial = 1
    st.turnSerial = 50
    use(st, seat, skillName)
    st.turnSerial = 51
    use(st, seat, skillName)
    const v = checkRuleReconcile(st)
    check('对账：博图同 roundSerial 第 2 次发动 → skill-round-limit',
        v.length === 1 && v[0].name === 'skill-round-limit', JSON.stringify(v))
    st.roundSerial = 2
    st.turnSerial = 52
    use(st, seat, skillName)
    check('对账：博图下一轮重新计数（不误报）', checkRuleReconcile(st).length === 0)
}

{
    // 乱武：限定技 → 整局一次；被显式复原（noteSkillUsesReset）后重新计数
    const { st, seat, skillName } = makeState('jiaxu_luanwu')
    st.turnSerial = 60
    st.roundSerial = 5
    use(st, seat, skillName)
    check('对账：限定技首次发动不报', checkRuleReconcile(st).length === 0)
    st.turnSerial = 80
    st.roundSerial = 9
    use(st, seat, skillName)
    const v = checkRuleReconcile(st)
    check('对账：限定技整局第 2 次发动 → skill-game-limit',
        v.length === 1 && v[0].name === 'skill-game-limit', JSON.stringify(v))
    // 复原后重新计数：同轮内复原再发动不报（惶汗复原保族 / 献馘重置摧锋 / 解烦回合结束复原 走这里）
    noteSkillUsesReset(st, st.generals[seat], 'jiaxu_luanwu')
    use(st, seat, skillName)
    check('对账：限定技被显式复原后再次发动不报', checkRuleReconcile(st).length === 0)
}

{
    // 每回合限一次的技能被别的技能复原（再砺→击虚）：按 id 或 '*' 复位后同回合可再次发动
    const { st, seat, skillName } = makeState('menghuo_mou_jixu')
    st.turnSerial = 70
    st.roundSerial = 7
    use(st, seat, skillName)
    use(st, seat, skillName)
    check('对账：击虚同回合第 2 次发动（未复原）→ skill-turn-limit',
        checkRuleReconcile(st).length === 1)
    noteSkillUsesReset(st, st.generals[seat], 'menghuo_mou_jixu')
    use(st, seat, skillName)
    check('对账：击虚被再砺重置（按 id 复位）后再次发动不报', checkRuleReconcile(st).length === 0)
    noteSkillUsesReset(st, st.generals[seat], '*')
    use(st, seat, skillName)
    use(st, seat, skillName)
    const v = checkRuleReconcile(st)
    check('对账：通配复位（武将牌上的技能视为未发动过）后重新计数，再超发仍报',
        v.length === 1 && v[0].name === 'skill-turn-limit', JSON.stringify(v))
}

{
    // 缺 turnSerial / roundSerial 的夹局不猜（跳过，不误报）
    const { st, seat, skillName } = makeState('chendeng_sp_wangzu')
    st.turnSerial = undefined
    use(st, seat, skillName)
    use(st, seat, skillName)
    check('对账：缺 turnSerial 时不计数、不报', checkRuleReconcile(st).length === 0)
}

{
    // 主动技 + 同 id 确认询问（谄谀：处理器把 skillId 就是真技能 id 的确认推进队列）是同一次发动的两步，只计一次
    const { st, seat, skillName } = makeState('luxun_sp_chanju') // 出牌阶段限一次
    st.turnSerial = 90
    st.roundSerial = 9
    st.turnPhase = TurnPhase.ACTION
    st.actionPhaseSerial = 1
    use(st, seat, skillName, 'active')
    use(st, seat, skillName, 'confirm')
    check('对账：主动技入口 + 同 id 确认合账，只计一次（不误报）', checkRuleReconcile(st).length === 0)
    use(st, seat, skillName, 'active')
    use(st, seat, skillName, 'confirm')
    const v = checkRuleReconcile(st)
    check('对账：同阶段第二组 active+confirm → skill-phase-limit 且计数为 2',
        v.length === 1 && v[0].name === 'skill-phase-limit' && v[0].message.includes('已发动 2 次'), JSON.stringify(v))
}

// ── 3. 阶段时机（语义解析：文本写明阶段约束 ⇒ 实际发动阶段在允许集合内） ──
const Ph = (description: string) => parseSkillPhaseOpening(description)
const allows = (description: string, phase: TurnPhase): boolean => !!Ph(description)?.phases.includes(phase)

check('阶段时机文本：出牌阶段限一次，你可以… → action',
    allows('出牌阶段限一次，你可以摸两张牌。', TurnPhase.ACTION))
check('阶段时机文本：结束阶段，你可以… → turn_end',
    allows('结束阶段，你可以摸一张牌。', TurnPhase.TURN_END))
check('阶段时机文本：准备阶段，你可… → turn_start',
    allows('准备阶段，你可令一名角色摸一张牌。', TurnPhase.TURN_START))
check('阶段时机文本：出牌阶段限一次，指定一名…（无「你可以」）→ action',
    allows('出牌阶段限一次，指定一名你在其攻击范围内的角色，该角色须对你使用一张【杀】，否则你弃其一张牌。', TurnPhase.ACTION))
check('阶段时机文本：出牌阶段开始时，你可以… → action（开始边界允许紧邻的摸牌阶段）',
    allows('出牌阶段开始时，你可以令一名角色摸一张牌。', TurnPhase.ACTION)
    && allows('出牌阶段开始时，你可以令一名角色摸一张牌。', TurnPhase.DRAW))
check('阶段时机文本：准备阶段和结束阶段，你可以… → 两阶段均允许',
    allows('准备阶段和结束阶段，你可以翻面并摸三张牌。', TurnPhase.TURN_START)
    && allows('准备阶段和结束阶段，你可以翻面并摸三张牌。', TurnPhase.TURN_END))
check('阶段时机文本：摸牌阶段，若…你可以…（条件句）→ draw',
    allows('摸牌阶段，若你没有手牌或体力值为1，你可以改为获得每名其他角色区域内的一张牌。', TurnPhase.DRAW))
check('阶段时机文本：出牌阶段，当你使用牌时…（阶段内触发）→ action',
    allows('出牌阶段，当你使用牌指定目标后，你可以令此牌效果额外执行X次。', TurnPhase.ACTION))
check('阶段时机文本：出牌阶段开始和结束时，你可以… → 开始/结束边界都允许',
    allows('出牌阶段开始和结束时，你可以交给一名其他角色一张手牌。', TurnPhase.ACTION)
    && allows('出牌阶段开始和结束时，你可以交给一名其他角色一张手牌。', TurnPhase.DRAW)
    && allows('出牌阶段开始和结束时，你可以交给一名其他角色一张手牌。', TurnPhase.DISCARD))
check('阶段时机文本：每回合限一次… → 跳过（不是阶段约束）',
    Ph('每回合限一次，当你受到伤害后，你可以摸一张牌。') === null)
check('阶段时机文本：限定技，出牌阶段，你可… → 剥掉「限定技，」前缀后按 action 约束',
    allows('限定技，出牌阶段，你可令所有其他角色依次选择一项。', TurnPhase.ACTION))
check('阶段时机文本：出牌阶段或当你受到伤害后… → 跳过（任意阶段均可触发）',
    Ph('出牌阶段或当你受到伤害后，你可以重铸任意张基本牌。') === null)
check('阶段时机文本：出牌阶段限一次，或结束阶段，或当你受到伤害后… → 跳过',
    Ph('出牌阶段限一次，或结束阶段，或当你受到伤害后，你可以从对应时机的技能池中随机抽取三个技能。') === null)
check('阶段时机文本：后半段「然后当你…」另起触发 → 整条跳过',
    Ph('当其他角色于其出牌阶段内第一次使用【杀】指定目标后，你可以弃置一张牌。若如此做，其可以视为对你使用一张【决斗】，然后当你以此法造成伤害后，其本阶段使用的下一张牌只能指定自己为目标。') === null)
check('阶段时机文本：①② 多段都在出牌阶段（渐营）→ action',
    allows('①当你于你的出牌阶段内使用牌时，若此牌与你本阶段使用的上一张牌点数或花色相同，你可以摸一张牌；②出牌阶段限一次，你可以将一张牌当任意一张基本牌使用。', TurnPhase.ACTION)
    && Ph('①当你于你的出牌阶段内使用牌时，若此牌与你本阶段使用的上一张牌点数或花色相同，你可以摸一张牌；②出牌阶段限一次，你可以将一张牌当任意一张基本牌使用。')?.phases.length === 1)
check('阶段时机文本：①② 多段各在不同阶段（雅俊：①摸牌阶段 ②出牌阶段开始时）→ draw/action 并集',
    allows('①摸牌阶段，你多摸一张牌；②出牌阶段开始时，你可以与一名其他角色拼点。', TurnPhase.DRAW)
    && allows('①摸牌阶段，你多摸一张牌；②出牌阶段开始时，你可以与一名其他角色拼点。', TurnPhase.ACTION))
check('阶段时机文本：①② 多段有一段无阶段约束（利熏 ①受伤触发）→ 跳过',
    Ph('锁定技，①当你受到伤害时，防止此伤害；②出牌阶段开始时，你进行一次判定。') === null)
check('阶段时机文本：①② 多段有一段任意时机（据守 ②无懈可击）→ 跳过',
    Ph('①出牌阶段限一次，若你的武将牌正面朝上，你可以翻面；②你可以将装备区里的一张牌当【无懈可击】使用。') === null)
check('阶段时机文本：①② 是同一阶段技能的选项（整备）→ 仍约束到结束阶段',
    allows('结束阶段开始时，你可以选择一项：①失去一点体力，然后摸两张牌；②弃置两张牌，若你已受伤，则恢复一点体力。', TurnPhase.TURN_END))
check('阶段时机文本：前缀「每轮各限一次，」不挡 ①② 分段（雄进）→ action',
    allows('每轮各限一次，①出牌阶段开始时，你可以摸X张牌；②其他角色的出牌阶段开始时，你可以令其摸X张牌。', TurnPhase.ACTION))

{
    // 闭月：结束阶段，你可以摸一张牌 → 结束阶段发动不报；出牌阶段发动报 skill-phase-mismatch
    const { st, seat, skillName } = makeState('diaochan_biyue')
    st.turnSerial = 100
    st.roundSerial = 11
    st.turnPhase = TurnPhase.TURN_END
    use(st, seat, skillName)
    check('阶段时机：文本指定阶段的技能在该阶段发动不报', checkRuleReconcile(st).length === 0)
    st.turnSerial = 101
    st.turnPhase = TurnPhase.ACTION
    use(st, seat, skillName)
    const v = checkRuleReconcile(st)
    check('阶段时机：文本指定结束阶段的技能在出牌阶段发动 → skill-phase-mismatch',
        v.length === 1 && v[0].name === 'skill-phase-mismatch' && v[0].message.includes('结束阶段') && v[0].message.includes('出牌阶段'),
        JSON.stringify(v))
    // 同一 turnSerial+阶段内重复发动只报一条
    use(st, seat, skillName)
    check('阶段时机：同回合同阶段重复发动只报一条', checkRuleReconcile(st).length === 0)
    // 缺 turnPhase 的夹局不猜
    const s2 = makeState('diaochan_biyue')
    s2.st.turnSerial = 102
    delete (s2.st as Partial<GameState>).turnPhase
    use(s2.st, s2.seat, s2.skillName)
    check('阶段时机：缺 turnPhase 时不报', checkRuleReconcile(s2.st).length === 0)
}

// ── 4. 数值（摸牌数：文本静态值 vs 日志） ────────────────────────
const Dc = (description: string) => parseSkillStaticDrawCount(description)

check('摸牌数值文本：结束阶段，你可以摸一张牌 → 1', Dc('结束阶段，你可以摸一张牌。') === 1)
check('摸牌数值文本：你可以摸两张牌 → 2', Dc('出牌阶段限一次，你可以摸两张牌。') === 2)
check('摸牌数值文本：摸至多两张牌 → 跳过（动态上限）', Dc('出牌阶段限一次，你可以摸至多两张牌。') === null)
check('摸牌数值文本：摸X张牌 → 跳过（公式）', Dc('你可以摸X张牌。') === null)
check('摸牌数值文本：一句里1张又2张 → 跳过（读不准）', Dc('若你有手牌，则你可以摸一张牌，否则你可以摸两张牌。') === null)
check('摸牌数值文本：各摸一张牌 → 跳过（多人分母）', Dc('你可以令所有角色各摸一张牌。') === null)

{
    // 闭月：文本写摸 1 张；日志写摸了 2 张 → skill-value-mismatch；写 1 张不报
    const { st, seat, skillName } = makeState('diaochan_biyue')
    const generalName = GENERALS.find((g) => g.id === st.generals[seat].generalId)!.name
    const pushLog = (body: string) => st.log.push({ timestamp: 1, text: `【${generalName}】【${skillName}】${body}` })
    st.turnSerial = 110
    st.turnPhase = TurnPhase.TURN_END
    use(st, seat, skillName)
    check('摸牌数值：无日志时不报', checkRuleReconcile(st).length === 0)
    pushLog('结束时，摸了 1 张牌')
    check('摸牌数值：日志张数与文本一致（1=1）不报', checkRuleReconcile(st).length === 0)
    pushLog('结束时，摸了 2 张牌')
    const v = checkRuleReconcile(st)
    check('摸牌数值：日志写摸了 2 张、文本写 1 张 → skill-value-mismatch',
        v.length === 1 && v[0].name === 'skill-value-mismatch' && v[0].message.includes(skillName) && v[0].message.includes('摸了 2 张牌'),
        JSON.stringify(v))
    pushLog('补至 3 张牌后，摸了 2 张牌')
    check('摸牌数值：「补至」类日志跳过不误报', checkRuleReconcile(st).length === 0)
}

finishChecks('规则对账器：限次条款')