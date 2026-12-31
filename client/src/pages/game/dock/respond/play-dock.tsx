import type { DockCtx } from '../context'
import { Card, CardCategory, CardSuit, TrickCardName } from 'sgsoffline-shared'
import { getGeneralById } from '../../../../engine/generals'
import { play } from '../../../../fx/track'
import { generalIdHasSkill } from '../../../../engine/skill-state'
import {
    ACTIVE_SKILL_SELECTION_PROMPTS, PRESELECT_USE_CARD_SKILL_IDS, PRESELECT_USE_TARGET_SKILL_IDS,
} from '../../../../engine/activation-preselect'
import { hintProps } from '../hint-props'
import { KeyHint } from '../../key-hint'
/** 从 GamePage 的 action-dock 搬出。  */
export function PlayDockBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.isActionPhase && dock.isMyTurn && dock.isViewingActive && !dock.gameState.pendingResponse && !dock.gameState.negateWindow)) return null
    // toggle 类技能（武圣 / 疠火）：激活后仍用「出牌」按钮，不出现确认按钮
    const TOGGLE_SKILLS = ['guanyu_wusheng', 'guanping_sp_yiji', 'chengpu_lihuo']
    const isToggleSkillActive = dock.activeSkillId && TOGGLE_SKILLS.includes(dock.activeSkillId)
    const isNonToggleSkillActive = dock.activeSkillId && !isToggleSkillActive
    // 空格只有一颗：有牌且可出时归「出牌」，否则归「结束出牌」；键帽跟着真正会触发的那颗走
    const spaceOnPlay = dock.selectedCardIds.length > 0
        && !isNonToggleSkillActive && dock.ironChainTargetReady && !isToggleSkillActive
    return (
    <>
    <button className="btn btn-primary btn-play-cta btn-dock-primary"
        disabled={dock.selectedCardIds.length === 0 || !!isNonToggleSkillActive || !dock.ironChainTargetReady}
        {...hintProps(dock, isNonToggleSkillActive ? '技能已激活：请点「确定」'
            : !dock.ironChainTargetReady
                ? (dock.selectedCard?.name === TrickCardName.DIAOHU_LISHAN
                    ? '调虎离山需先指定 1-2 名其他角色'
                    : '铁索连环需先指定 1-2 名角色')
                : dock.selectedCardIds.length === 0 ? '先点选一张手牌' : undefined)}
        onClick={dock.handleUseCard}>出牌{spaceOnPlay && <KeyHint keys="空格" />}</button>
    {/* 铁索连环 / 调虎离山的选目标数量是基础操作，以按钮禁用与目标卡高亮表达即可，不再额外铺文字提示 */}
    {/* AOE方向选择：显示相邻武将名表示方向 */}
    {!dock.isPair && !dock.isDdz && !dock.isFour && !dock.rogueMode && dock.isAoeCard && dock.aoeDirectionLabels && (
        <>
            <button className={`btn ${dock.aoeDirection === 'clockwise' ? 'btn-skill aoe-dir-active' : 'btn-secondary aoe-dir-idle'}`}
                onClick={() => dock.setAoeDirection('clockwise')}>
                {dock.aoeDirection === 'clockwise' ? '✔ ' : ''}→ {dock.aoeDirectionLabels.clockwise}方向
            </button>
            <button className={`btn ${dock.aoeDirection === 'counterclockwise' ? 'btn-skill aoe-dir-active' : 'btn-secondary aoe-dir-idle'}`}
                onClick={() => dock.setAoeDirection('counterclockwise')}>
                {dock.aoeDirection === 'counterclockwise' ? '✔ ' : ''}→ {dock.aoeDirectionLabels.counterclockwise}方向
            </button>
        </>
    )}
    {!isNonToggleSkillActive && (
        <button className={`btn btn-dock-end${!dock.activeSkillId && dock.selectedCardIds.length === 0 && dock.selectedTargets.length === 0 && dock.ironChainTargetReady ? ' dock-end-ready' : ''}`}
            {...hintProps(dock, '结束出牌：还有可出的牌时会先确认一次')}
            onClick={dock.handleEndTurn}>
            结束出牌{!dock.activeSkillId && dock.selectedCardIds.length === 0 && <KeyHint keys="空格" />}
        </button>
    )}
    {dock.selectedCard?.name === TrickCardName.IRON_CHAIN && !isNonToggleSkillActive && (
        <button className="btn btn-skill" onClick={dock.handleRecast}>重铸</button>
    )}
    {/* 活墨（钟繇）：黑色非基本牌当基本牌使用 */}
    {dock.selectedCard && dock.activeGeneral && !isNonToggleSkillActive && (() => {
        if (!generalIdHasSkill(dock.activeGeneral.generalId, 'zhongyao_huomo')) return null
        const isBlack = dock.selectedCard.suit === CardSuit.SPADE || dock.selectedCard.suit === CardSuit.CLUB
        if (!isBlack || dock.selectedCard.category === CardCategory.BASIC) return null
        const slashTarget = dock.selectedTargets.find(i => i !== dock.activeGeneralIndex && dock.generals[i]?.alive)
        return (
            <>
                <button className="btn btn-skill" disabled={slashTarget === undefined}
                    onClick={() => dock.handleHuomoUse('attack')}>活墨·杀</button>
                <button className="btn btn-skill" disabled={dock.activeGeneral.hp >= dock.activeGeneral.maxHp}
                    onClick={() => dock.handleHuomoUse('peach')}>活墨·桃</button>
                <button className="btn btn-skill" disabled={dock.activeGeneral.wineDrunk}
                    onClick={() => dock.handleHuomoUse('wine')}>活墨·酒</button>
            </>
        )
    })()}
    {/* 帷幕（SP贾诩）：黑色非锦囊牌当【借刀杀人】使用 */}
    {dock.selectedCard && dock.activeGeneral && !isNonToggleSkillActive && (() => {
        if (!generalIdHasSkill(dock.activeGeneral.generalId, 'jiaxu_sp_weimu')) return null
        const isBlack = dock.selectedCard.suit === CardSuit.SPADE || dock.selectedCard.suit === CardSuit.CLUB
        if (!isBlack || dock.selectedCard.category === CardCategory.TRICK) return null
        const wmTargets = dock.selectedTargets.filter(i => i !== dock.activeGeneralIndex && dock.generals[i]?.alive)
        return (
            <button className="btn btn-skill" disabled={wmTargets.length !== 2}
                {...hintProps(dock, '先点持武器者，再点其攻击范围内的另一名角色')}
                onClick={() => dock.handleWeimuUse()}>帷幕·借刀杀人</button>
        )
    })()}
    {/* 竭勇（界关平）：手牌中最后一张红色牌当【杀】使用 */}
    {dock.selectedCard && dock.activeGeneral && !isNonToggleSkillActive && (() => {
        if (!generalIdHasSkill(dock.activeGeneral.generalId, 'guanping_jie_jieyong')) return null
        const isRed = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
        if (!isRed(dock.selectedCard)) return null
        const reds = (dock.activeGeneral.hand ?? []).filter(isRed)
        if (reds.length !== 1 || reds[0].id !== dock.selectedCard.id) return null
        const jyTarget = dock.selectedTargets.find(i => i !== dock.activeGeneralIndex && dock.generals[i]?.alive)
        return (
            <button className="btn btn-skill" disabled={jyTarget === undefined}
                {...hintProps(dock, '手牌里只剩这一张红色牌，可当【杀】使用')}
                onClick={dock.handleJieyongUse}>竭勇·杀</button>
        )
    })()}
    {/* toggle 类技能激活后只是个开关：标出当前模式 + 一颗「取消」 */}
    {isToggleSkillActive && (() => {
        const skillDef = dock.activeSkillDefs.find(s => s.id === dock.activeSkillId) ?? null
        return (
            <>
                <span className="action-guide">
                    {skillDef?.name ?? dock.activeSkillId} 模式
                </span>
                <button className="btn btn-secondary btn-dock-cancel" onClick={dock.handleCancelSkill}>取消<KeyHint keys="Esc" /></button>
            </>
        )
    })()}
    {/* 首问即选目标的技能（驳龙等）：没有「是否发动」这一问，激活后直接提示选目标，
        点「确定发动」时把目标一起交给引擎，不再由引擎追问一次 */}
    {isNonToggleSkillActive && PRESELECT_USE_TARGET_SKILL_IDS.has(dock.activeSkillId!) && (() => {
        const skillDef = dock.activeSkillDefs.find(s => s.id === dock.activeSkillId) ?? null
        const displayName = skillDef?.name ?? dock.activeSkillId
        const picked = dock.selectedTargets.length
        const cards = dock.selectedCardIds.length
        return (
            <>
                <span className="action-guide">
                    {ACTIVE_SKILL_SELECTION_PROMPTS[dock.activeSkillId!] ?? '选择一名角色'}
                </span>
                <button className="btn btn-primary btn-dock-primary" disabled={picked === 0}
                    {...hintProps(dock, picked === 0
                        ? `先点选目标角色，再点这里发动【${displayName}】`
                        : `发动【${displayName}】：目标 ${picked} 名${cards > 0 ? `、手牌 ${cards} 张` : ''}（技能需要弃牌或交牌时，可先点选手牌一并提交）`)}
                    onClick={dock.handleConfirmSkill}>确定发动</button>
                <button className="btn btn-secondary btn-dock-cancel" onClick={dock.handleCancelSkill}>取消<KeyHint keys="Esc" /></button>
            </>
        )
    })()}
    {/* 非 toggle 技能激活：一句「是否发动【X】」+ 确定 / 取消 */}
    {isNonToggleSkillActive && !PRESELECT_USE_TARGET_SKILL_IDS.has(dock.activeSkillId!) && (() => {
        const skillDef = dock.activeSkillDefs.find(s => s.id === dock.activeSkillId) ?? null
        const equipSkillNames: Record<string, string> = { equip_zhangba_spear: '丈八蛇矛', equip_muniu_liuma: '木牛流马' }
        const displayName = skillDef?.name ?? equipSkillNames[dock.activeSkillId!] ?? dock.activeSkillId
        const skillHint = dock.activeSkillId === 'equip_zhangba_spear'
            ? '（选2张手牌+1个目标）'
            : dock.activeSkillId === 'equip_muniu_liuma'
                ? '（选1张手牌扣置，可选一名没有宝物的角色一并移交；不选牌直接确定 = 取回扣置的牌）'
            : dock.activeSkillId === 'bulianshi_anxu'
                ? '（依次点选两名其他角色）'
            : dock.activeSkillId === 'huanggai_jie_kurou'
                ? '（选1张手牌或装备牌弃置）'
            : dock.activeSkillId === 'chengong_mingce' || dock.activeSkillId === 'chengong_jie_mingce'
                ? '（选1张装备牌/杀 → 选受牌者 → 可选1名其攻击范围内的杀目标，按此顺序点选，共2个目标）'
                : dock.activeSkillId === 'tianchou_shandao'
                    ? '（点选任意名有牌的角色，可多选；确认后各取一张牌置顶）'
                : dock.activeSkillId === 'gaolan_jungong'
                    ? '（确认后选择弃牌或失去体力，并选【杀】的目标）'
                : dock.activeSkillId === 'cuiyan_zundi'
                    ? '（选1张手牌 → 可选1名角色，不选则为自己）'
                : dock.activeSkillId === 'lukai_xuanzhu'
                    ? '（选1张手牌/装备牌置于武将牌上 → 再选视为使用的牌；【杀】或锦囊还需再选目标）'
                : dock.activeSkillId === 'xizheng_wenkan'
                    ? '（点选至多两名体力值不同的其他角色，可多选）'
                : dock.activeSkillId === 'wuguotai_jie_ganlu'
                    ? '（点选两名角色交换装备区；差值大于已损体力时弃两张手牌）'
                : dock.activeSkillId === 'zhuran_mou_jielu'
                    ? '（点选一名已横置且有牌的角色：重置并弃其一张牌）'
                : dock.activeSkillId === 'liufeng_qinling'
                    ? '（选1张牌 → 选1名目标）'
                : dock.activeSkillId === 'diaochan_jie_lihun'
                    ? '（选1张牌 → 选1名男性角色；出牌阶段结束时交还其体力值张牌）'
                : dock.activeSkillId === 'jushou_jie_jianying'
                    ? '（选1张牌 → 选基本牌 → 若为【杀】再选目标）'
                : dock.activeSkillId === 'zhouchu_yilie'
                    ? '（选2张同色手牌；当【杀】需先点选目标）'
                : dock.activeSkillId === 'yanghu_chongxin'
                    ? '（先选1张自己的手牌，再点选一名有手牌的其他角色）'
                : dock.activeSkillId === 'tianfeng_shi_ganggeng'
                    ? '（选至少2张手牌，再点选一名其他角色）'
                : dock.activeSkillId === 'duyu_sanchen'
                    ? '（点选一名角色；弃牌类别均不同时可再用一次）'
                : dock.activeSkillId === 'duyu_pozhou'
                    ? '（选1张手牌，再点选一名有手牌的其他角色）'
                : dock.activeSkillId === 'xuhuang_xing_zhiyan'
                    ? '（点选要交出的手牌与一名其他角色；不点角色则补牌至体力上限）'
                : dock.activeSkillId === 'xushu_jianyan'
                    ? '（确认后选择类别或颜色，再选一名男性角色）'
                : dock.activeSkillId === 'huoyi_jifeng'
                    ? '（选1张手牌：将【杀】当唯一需要使用的牌，或将该牌当【无中生有】）'
                : dock.activeSkillId === 'huojun_jieyu'
                    ? '（选1张手牌，目标选其他角色则当【杀】，不选目标或选自己则当【无中生有】）'
                : dock.activeSkillId === 'wolong_jie_huoji' || dock.activeSkillId === 'wolong_huoji'
                    ? '（选1张红色手牌，再点选一名【火攻】目标）'
                : dock.activeSkillId === 'pangtong_lianhuan'
                    ? '（选1张手牌：点选1至2名目标当【铁索连环】使用，或不选目标直接确定重铸）'
                : dock.activeSkillId === 'pangyu_fujian'
                    ? '（将最后一张手牌当【无中生有】使用）'
                : ''
        // 新武将的确认条件：牌数与目标数由技能自己校验
        const skillNeeds = (() => {
            const hand = dock.displayGeneral?.hand ?? []
            const sel = dock.selectedCardIds
                .map(id => hand.find(c => c.id === id))
                .filter((c): c is Card => !!c)
            const isRed = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
            switch (dock.activeSkillId) {
                case 'zhouchu_yilie':
                    return sel.length === 2 && isRed(sel[0]) === isRed(sel[1])
                        ? '' : '义烈需选2张颜色相同的手牌'
                case 'yanghu_chongxin':
                    return sel.length === 1 && dock.selectedTargets.length === 1
                        ? '' : '先选1张自己的手牌，再点选一名有手牌的其他角色'
                case 'tianfeng_shi_ganggeng':
                    return sel.length >= 2 && dock.selectedTargets.length === 1
                        ? '' : '刚鲠需选至少2张手牌并点选一名其他角色'
                case 'duyu_sanchen':
                    return dock.selectedTargets.length === 1 ? '' : '三陈需点选一名角色'
                case 'duyu_pozhou':
                    return sel.length === 1 && dock.selectedTargets.length === 1
                        ? '' : '破竹需选1张手牌并点选一名有手牌的其他角色'
                case 'lukai_xuanzhu':
                    return dock.selectedCardIds.length === 1 ? '' : '玄注需先选1张手牌'
                case 'xizheng_wenkan':
                    return dock.selectedTargets.length >= 1 && dock.selectedTargets.length <= 2
                        ? '' : '文灿需点选1至2名其他角色'
                case 'wuguotai_jie_ganlu':
                    return dock.selectedTargets.length === 2
                        ? '' : '甘露需点选两名角色（可含自己）'
                case 'zhuran_mou_jielu':
                    return dock.selectedTargets.length === 1
                        ? '' : '截路需点选一名已横置且有牌的角色'
                case 'huoyi_jifeng':
                    return sel.length === 1
                        ? '' : '继锋需先选1张手牌'
                case 'huojun_jieyu':
                    return sel.length === 1
                        ? '' : '竭御需先选1张手牌'
                case 'wolong_jie_huoji':
                case 'wolong_huoji': {
                    const okRed = sel.length === 1 && isRed(sel[0])
                    return okRed && dock.selectedTargets.length === 1
                        ? '' : '火计需选1张红色手牌并点选1名目标'
                }
                case 'pangtong_lianhuan':
                    return sel.length === 1 && dock.selectedTargets.length <= 2
                        ? '' : '连环需选1张手牌，并点选0至2名目标'
                default:
                    return ''
            }
        })()
        return (
            <>
                {/* 一句话 + 两颗按钮。技能该怎么点（选几张牌、几个目标）挂在「确定」的 tooltip 上，
                    不再把「激活中：选牌/选目标后点…」写成一整行说明书 */}
                <span className="action-guide">
                    {ACTIVE_SKILL_SELECTION_PROMPTS[dock.activeSkillId!]
                        ?? (skillHint
                            ? skillHint.replace(/^（|）$/g, '')
                            : PRESELECT_USE_CARD_SKILL_IDS.has(dock.activeSkillId!)
                                ? '选择一张牌'
                                : '选择牌或目标')}
                </span>
                <button className="btn btn-primary btn-dock-primary"
                    disabled={!!skillNeeds
                        || (PRESELECT_USE_CARD_SKILL_IDS.has(dock.activeSkillId!)
                            && dock.selectedCardIds.length === 0)
                        || (dock.activeSkillId === 'huanggai_jie_kurou'
                            && dock.selectedCardIds.length !== 1)
                        || (dock.activeSkillId === 'jushou_jie_jianying'
                            && dock.selectedCardIds.length !== 1)}
                    {...hintProps(dock, skillNeeds
                        ? skillNeeds
                        : dock.activeSkillId === 'huanggai_jie_kurou'
                            && dock.selectedCardIds.length !== 1
                            ? '界苦肉需先选 1 张手牌或装备牌'
                            : dock.activeSkillId === 'jushou_jie_jianying'
                                && dock.selectedCardIds.length !== 1
                                ? '渐营需先选 1 张手牌或装备牌'
                                : `确定发动【${displayName}】${skillHint}`)}
                    onClick={dock.handleConfirmSkill}>确定</button>
                <button className="btn btn-secondary btn-dock-cancel" onClick={dock.handleCancelSkill}>取消<KeyHint keys="Esc" /></button>
            </>
        )
    })()}
    </>
    )
}
