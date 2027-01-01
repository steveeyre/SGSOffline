import type { DockCtx } from '../context'
import { Card, CardSuit, BasicCardName, ResponseType } from 'sgsoffline-shared'
import { emit } from '../../../../actions'
import { getGeneralById } from '../../../../engine/generals'
import { getHandLimit } from '../../../../engine/game-state'
import { pendingCtx } from '../../../../engine/pending-context'
import { contextCanDecline } from '../../../../engine/ask-policy'
import { HANDLED_RESPONSE_TYPES } from './handled-types'
import { generalIdHasSkill } from '../../../../engine/skill-state'
import { isSlashCard } from '../../../../engine/card-utils'
import { hintProps } from '../hint-props'
import { KeyHint } from '../../key-hint'
/** 从 GamePage 的 action-dock 搬出。 通用响应：出牌/放弃（排除所有专属类型） */
export function RespondFallbackBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    // 兜底：只接管「还没有专属块」的询问类型（清单见 handled-types.ts，原来这里是 46 行 !== 判断）
    if (!(dock.myPendingResponse && dock.isViewingResponding
        && !(dock.pendingResponse && HANDLED_RESPONSE_TYPES.has(dock.pendingResponse.type)))) return null
    return (
    <>
    {/* 八卦阵按钮 + 倾国按钮：在 DODGE / AOE_DODGE 响应中 */}
    {(dock.pendingResponse?.type === ResponseType.DODGE || dock.pendingResponse?.type === ResponseType.AOE_DODGE) && (() => {
        const rGeneral = dock.gameState.generals[dock.pendingResponse.targetGeneralIndex]
        const baguaCtx = pendingCtx(dock.pendingResponse)
        // 一张【杀】要两张【闪】时，判红后（dodgesReceived+1）还能再判；判黑则本次需求不能再判
        const baguaUsed = !!baguaCtx.eightTrigramsUsed
            && (baguaCtx.eightTrigramsJudgedFor ?? -1) === (baguaCtx.dodgesReceived ?? 0)
        const hasBazhen = !!rGeneral && !rGeneral.equip?.armor
            && generalIdHasSkill(rGeneral.generalId, 'wolong_bazhen')
        const hasEightTrigrams = (rGeneral?.equip?.armor?.name === 'eight_trigrams' || hasBazhen) && !baguaUsed
        const hasQingguo = generalIdHasSkill(rGeneral?.generalId ?? '', 'zhenji_qingguo')
        const hasAocai = (rGeneral?.generalId === 'zhugeke'
            || rGeneral?.generalId === 'zhugeke_jie')
            && dock.gameState.activeGeneralIndex !== dock.pendingResponse.targetGeneralIndex
            && !pendingCtx(dock.pendingResponse).zhugeke_aocai_tried
        const hasHuomo = rGeneral?.generalId === 'zhongyao'
        const hasXuanzhu = generalIdHasSkill(rGeneral?.generalId ?? '', 'lukai_xuanzhu')
            && rGeneral?.xuanzhuYang !== false && !rGeneral?.xuanzhuUsed
            && !(dock.pendingResponse?.type === ResponseType.DODGE
                && !!pendingCtx(dock.pendingResponse).unavoidable)
        const hasShifei = rGeneral?.generalId === 'guotu_jie'
            && !pendingCtx(dock.pendingResponse).guotu_jie_shifei_tried
        const hasZhenyu = generalIdHasSkill(rGeneral?.generalId ?? '', 'zhuran_mou_zhenyu')
            && rGeneral?.zhenyuDisabled !== true
            && dock.gameState.generals.some(g => g.alive && !g.chained)
        const hasWeijing =generalIdHasSkill(rGeneral?.generalId ?? '', 'luzhi_weijing')
        const rStats = rGeneral as (typeof rGeneral & { yingyingDraw?: number; yingyingDiscard?: number }) | undefined
        const yyLimit = rGeneral
            ? getHandLimit(
                rGeneral as unknown as Parameters<typeof getHandLimit>[0],
                dock.gameState.generals as unknown as Parameters<typeof getHandLimit>[1],
            )
            : 0
        const yyHand = rGeneral?.hand?.length ?? 0
        const yySelected = rGeneral
            ? dock.selectedCardIds.filter(id => rGeneral.hand?.some(c => c.id === id))
            : []
        const hasYingying = generalIdHasSkill(rGeneral?.generalId ?? '', 'malun_yingying')
            && yyHand !== yyLimit
            && (yyHand > yyLimit
                ? yySelected.length === yyHand - yyLimit
                : (rStats?.yingyingDraw ?? 0) <= (rStats?.yingyingDiscard ?? 0))
        const hasDuanju = generalIdHasSkill(rGeneral?.generalId ?? '', 'furong_duanju')
            && (rGeneral?.hand?.length ?? 0) > 0
            && rGeneral?.futongDuanjuTurn !== dock.gameState.turnSerial
            && !(dock.pendingResponse?.type === ResponseType.DODGE
                && !!pendingCtx(dock.pendingResponse).unavoidable)
        const hasXiewan = generalIdHasSkill(rGeneral?.generalId ?? '', 'guanhai_xiewan')
            && (rGeneral?.hand?.length ?? 0) >= 2
        const hasXianwan =generalIdHasSkill(rGeneral?.generalId ?? '', 'yangyan_xianwan')
        const hasXiaofan = generalIdHasSkill(rGeneral?.generalId ?? '', 'pengyang_xiaofan')
            && rGeneral?.xiaofanDisabledTurn !== dock.gameState.turnSerial
        const xiaofanBlocked = dock.pendingResponse?.type === ResponseType.DODGE
            && !!pendingCtx(dock.pendingResponse).unavoidable
        const hasLonghun =generalIdHasSkill(rGeneral?.generalId ?? '', 'zhaoyun_shen_longhun')
        const hasJingju = generalIdHasSkill(rGeneral?.generalId ?? '', 'caofang_jingju')
            && !(dock.pendingResponse?.type === ResponseType.DODGE && !!pendingCtx(dock.pendingResponse).unavoidable)
            && dock.gameState.generals.some((g, i) => i !== dock.pendingResponse!.targetGeneralIndex && g.alive
                && ((g.judgeZone?.length ?? 0) > 0 || (((g as { xumouCards?: Card[] }).xumouCards?.length ?? 0) > 0)))
        // 龙胆（赵云 / SP赵云 / 界赵云）：手牌里的【杀】可以当【闪】打出。
        // 引擎早就认这张牌（isCardUsableAsDodge），但界面上没人会想到去点一张【杀】，
        // 所以这里给一个会呼吸的按钮：点它就用已选中的、或手里最靠前的一张【杀】应答。
        const hasLongdan =generalIdHasSkill(rGeneral?.generalId ?? '', 'zhaoyun_longdan')
            || (rGeneral?.acquiredSkills ?? []).includes('zhaoyun_longdan')
        const longdanSlashIds = (hasLongdan ? (rGeneral?.hand ?? []) : [])
            .filter(isSlashCard)
            .map(c => c.id)
        const longdanPick = dock.selectedCardIds.find(id => longdanSlashIds.includes(id))
            ?? longdanSlashIds[0]
        // 倾国（甄姬 / 界甄姬）：黑桃、梅花手牌可当【闪】；龙魂（神赵云）：梅花手牌可当【闪】。
        // 与龙胆同一条路：选中了可转化的牌就用它，否则用手牌里第一张可转化的。
        const qingguoIds = (hasQingguo ? (rGeneral?.hand ?? []) : [])
            .filter(c => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB)
            .map(c => c.id)
        const qingguoPick = dock.selectedCardIds.find(id => qingguoIds.includes(id)) ?? qingguoIds[0]
        const longhunIds = (hasLonghun ? (rGeneral?.hand ?? []) : [])
            .filter(c => c.suit === CardSuit.CLUB)
            .map(c => c.id)
        const longhunPick = dock.selectedCardIds.find(id => longhunIds.includes(id)) ?? longhunIds[0]
        const longhunPairSel = dock.selectedCardIds.filter(id => longhunIds.includes(id))
        const longhunPairReady = longhunPairSel.length === 2
        return (
            <>
                {hasJingju && (
                    <button className="btn btn-skill"
                        {...hintProps(dock, '移走其他角色判定区（含蓄谋区）的一张牌，视为使用【闪】')}
                        onClick={() => emit.respond({ action: 'caofang_jingju' })}>
                        惊惧（移判定区牌当闪）
                    </button>
                )}
                {longdanPick && (
                    <button className="btn btn-skill btn-convert-hint"
                        {...hintProps(dock, '手牌里的【杀】可以当【闪】打出（龙胆）')}
                        onClick={() => emit.respond({ cardId: longdanPick })}>
                        龙胆（【杀】当【闪】）
                    </button>
                )}
                {qingguoPick && (
                    <button className="btn btn-skill btn-convert-hint"
                        {...hintProps(dock, '手牌里的黑色牌可以当【闪】打出（倾国）')}
                        onClick={() => emit.respond({ cardId: qingguoPick })}>
                        倾国（黑牌当【闪】）
                    </button>
                )}
                {longhunPick && (
                    <button className="btn btn-skill btn-convert-hint"
                        {...hintProps(dock, '手牌里的♣牌可以当【闪】打出（龙魂）')}
                        onClick={() => emit.respond({ cardId: longhunPick })}>
                        龙魂（♣当【闪】）
                    </button>
                )}
                {hasLonghun && longhunIds.length >= 2 && (
                    <button className="btn btn-skill"
                        disabled={!longhunPairReady}
                        {...hintProps(dock, '先选2张♣手牌：当【闪】打出，并弃置当前回合角色一张牌')}
                        onClick={() => emit.respond({ cardIds: longhunPairSel })}>
                        龙魂（2张♣当【闪】）
                    </button>
                )}
                {hasHuomo && (
                    <button className="btn btn-skill"
                        disabled={dock.selectedCardIds.length === 0}
                        onClick={() => emit.respond({ action: 'huomo', cardId: dock.selectedCardIds[0] })}>
                        活墨（黑非基本牌当闪）
                    </button>
                )}
                {hasXuanzhu && (
                    <button className="btn btn-skill"
                        disabled={dock.selectedCardIds.length === 0}
                        {...hintProps(dock, '置一张牌于武将牌上，视为使用【闪】')}
                        onClick={() => emit.respond({ action: 'lukai_xuanzhu', cardId: dock.selectedCardIds[0] })}>
                        玄注（置牌当闪）
                    </button>
                )}
                {hasShifei && (
                    <button className="btn btn-skill"
                        onClick={() => emit.respond({ action: 'shifei' })}>
                        饰非（视为使用闪）
                    </button>
                )}
                {hasZhenyu && (
                    <button className="btn btn-skill"
                        onClick={() => emit.respond({ action: 'zhenyu_dodge' })}>
                        镇御（横置角色视为使用闪）
                    </button>
                )}
                {hasEightTrigrams && (
                    <button className="btn btn-skill"
                        onClick={() => emit.respond({ action: 'eight_trigrams' })}>
                        八卦阵判定
                    </button>
                )}
                {hasDuanju && (
                    <button className="btn btn-skill"
                        onClick={() => emit.respond({ action: 'duanju_dodge' })}>
                        断拒（所有手牌当闪）
                    </button>
                )}
                {generalIdHasSkill(rGeneral?.generalId ?? '', 'malun_yingying') && yyHand !== yyLimit
                    && (yyHand > yyLimit || (rStats?.yingyingDraw ?? 0) <= (rStats?.yingyingDiscard ?? 0)) && (
                    <button className="btn btn-skill"
                        disabled={!hasYingying}
                        {...hintProps(dock, yyHand > yyLimit
                            ? `先选${yyHand - yyLimit}张要弃置的手牌：调整为手牌上限，视为打出一张【闪】`
                            : '摸牌至手牌上限，视为打出一张【闪】')}
                        onClick={() => emit.respond({
                            action: 'yingying_dodge',
                            cardIds: yyHand > yyLimit ? yySelected : undefined,
                        })}>
                        营盈（调整手牌至上限视为出闪）
                    </button>
                )}
                {hasWeijing && (
                    <button className="btn btn-skill"
                        disabled={rGeneral.weijingRound !== undefined
                            && rGeneral.weijingRound === (dock.gameState.roundSerial ?? 0)}
                        onClick={() => emit.respond({ action: 'weijing_dodge' })}>
                        卫境（视为使用闪）
                    </button>
                )}
                {hasXiewan && (
                    <button className="btn btn-skill"
                        disabled={dock.selectedCardIds.length !== 2}
                        {...hintProps(dock, '先选两张手牌：置于武将牌上称为“饵”，视为使用一张【闪】')}
                        onClick={() => emit.respond({ action: 'xiewan_dodge', cardIds: dock.selectedCardIds })}>
                        卸尾（2张手牌当闪）
                    </button>
                )}
                {rGeneral?.generalId === 'chunyuqiong_mou' && (
                    <button className="btn btn-skill"
                        disabled={dock.selectedCardIds.length === 0}
                        {...hintProps(dock, '选择一张非基本手牌，当作【闪】打出')}
                        onClick={() => emit.respond({ action: 'lingshu_dodge', cardId: dock.selectedCardIds[0] })}>
                        领戍（非基本牌当闪）
                    </button>
                )}
                {rGeneral?.generalId === 'chentai_zu' && (() => {
                    const dxYang = rGeneral.dongxuYang !== false
                    const dxEquipIds = Object.values(rGeneral.equip ?? {})
                        .filter((c): c is Card => !!c).map((c) => c.id)
                    const dxCard = dock.selectedCardIds.find((id) => dxEquipIds.includes(id))
                    const ready = !dxYang || (!!dxCard && dock.selectedTargets.length > 0)
                    return (
                        <button className="btn btn-skill"
                            disabled={!ready}
                            {...hintProps(dock, dxYang
                                ? (dxEquipIds.length === 0
                                    ? '阳：装备区里没有牌'
                                    : '先点选装备区的一张牌与一名其他角色，再执行：移装备后视为使用【闪】')
                                : '将手牌摸至攻击范围，然后视为使用【闪】')}
                            onClick={() => emit.respond({
                                action: 'dongxu_dodge',
                                cardId: dxYang ? dxCard : undefined,
                                targetIndex: dxYang ? dock.selectedTargets[0] : undefined,
                            })}>
                            动虚（视为使用闪）
                        </button>
                    )
                })()}
                {hasXianwan && !rGeneral?.chained && (
                    <button className="btn btn-skill"
                        onClick={() => emit.respond({ action: 'xianwan_dodge' })}>
                        娴婉（横置武将牌视为使用闪）
                    </button>
                )}
                {(() => {
                    const yyIds = (rGeneral as { yingyingRecastIds?: string[] } | undefined)?.yingyingRecastIds ?? []
                    if (yyIds.length === 0) return null
                    if ((rGeneral as { yingyingRecastTurn?: number } | undefined)?.yingyingRecastTurn
                        !== (dock.gameState.turnSerial ?? 0)) return null
                    const yyCard = (dock.discardPile ?? []).find((c: Card) =>
                        yyIds.includes(c.id) && c.name === BasicCardName.DODGE)
                    if (!yyCard) return null
                    return (
                        <button className="btn btn-skill"
                            {...hintProps(dock, '使用本次【炴营】被重铸的【闪】响应')}
                            onClick={() => emit.respond({ action: 'yingying_recast', cardId: yyCard.id })}>
                            炴营（重铸的【闪】响应）
                        </button>
                    )
                })()}
                {hasXiaofan && (
                    <button className="btn btn-skill" disabled={xiaofanBlocked}
                        {...hintProps(dock, xiaofanBlocked ? '此【杀】不能被响应' : '观看牌堆底，取一张可用的【闪】')}
                        onClick={() => emit.respond({ action: 'xiaofan' })}>
                        嚣翻（观看牌堆底取闪）
                    </button>
                )}
                {hasAocai && (
                    <button className="btn btn-skill"
                        onClick={() => emit.respond({ action: 'aocai' })}>
                        傲才（看牌堆顶两张{rGeneral?.generalId === 'zhugeke_jie' ? '，无手牌四张' : ''}）
                    </button>
                )}
                {(() => {
                    const hasYilie =generalIdHasSkill(rGeneral?.generalId ?? '', 'zhouchu_yilie')
                    if (!hasYilie) return null
                    const hand = rGeneral?.hand ?? []
                    const sel = dock.selectedCardIds
                        .map(id => hand.find(c => c.id === id))
                        .filter((c): c is Card => !!c)
                    const red = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
                    const ready = sel.length === 2 && red(sel[0]) === red(sel[1])
                    return (
                        <button className="btn btn-skill" disabled={!ready}
                            {...hintProps(dock, '先选2张颜色相同的手牌')}
                            onClick={() => emit.respond({ action: 'yilie', cardIds: dock.selectedCardIds })}>
                            义烈（2张同色牌当闪）
                        </button>
                    )
                })()}
                {(() => {
                    const hasGuijie = generalIdHasSkill(rGeneral?.generalId ?? '', 'tianfeng_guijie')
                    if (!hasGuijie) return null
                    const hand = rGeneral?.hand ?? []
                    const sel = dock.selectedCardIds
                        .map(id => hand.find(c => c.id === id))
                        .filter((c): c is Card => !!c)
                    const red = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
                    const ready = sel.length === 2 && red(sel[0]) === red(sel[1])
                    return (
                        <button className="btn btn-skill" disabled={!ready}
                            {...hintProps(dock, '先选2张颜色相同的手牌：弃置后摸一张，视为打出【闪】')}
                            onClick={() => emit.respond({ action: 'guijie', cardIds: dock.selectedCardIds })}>
                            瑰杰（弃2张同色牌摸1张当闪）
                        </button>
                    )
                })()}
            </>
        )
    })()}
    {/* 赈赡（界全琮）：交换手牌视为使用所需基本牌 */}
    {(dock.pendingResponse?.type === ResponseType.DODGE || dock.pendingResponse?.type === ResponseType.AOE_DODGE
        || dock.pendingResponse?.type === ResponseType.ATTACK_DUEL || dock.pendingResponse?.type === ResponseType.AOE_ATTACK) && (() => {
        const zsGen = dock.generals[dock.pendingResponse.targetGeneralIndex]
        const zsSkill =generalIdHasSkill(zsGen?.generalId ?? '', 'quancong_zhenshan')
        if (!zsSkill) return null
        return (
            <button className="btn btn-skill" disabled={dock.selectedTargets.length === 0}
                onClick={() => dock.handleRespond(undefined, { action: 'zhenshan', targetIndex: dock.selectedTargets[0] })}>
                赈赡（先点选一名手牌少于你的角色）
            </button>
        )
    })()}
    {/* 诿解（郭图）：回合外需要基本牌时，弃距离 1 角色一张手牌，同名则视为使用/打出 */}
    {(dock.pendingResponse?.type === ResponseType.DODGE || dock.pendingResponse?.type === ResponseType.AOE_DODGE
        || dock.pendingResponse?.type === ResponseType.ATTACK_DUEL || dock.pendingResponse?.type === ResponseType.AOE_ATTACK) && (() => {
        const wjGen = dock.generals[dock.pendingResponse.targetGeneralIndex]
        if (!generalIdHasSkill(wjGen?.generalId ?? '', 'guotu_weijie')) return null
        return (
            <button className="btn btn-skill" disabled={dock.selectedTargets.length === 0}
                {...hintProps(dock, '先点选一名距离为1且手牌不为0的其他角色')}
                onClick={() => dock.handleRespond(undefined, { action: 'weijie', targetIndex: dock.selectedTargets[0] })}>
                诿解（弃其一张手牌，同名则视为使用或打出）
            </button>
        )
    })()}
    {/* 攒和（费诗）：依次与手牌数相差一、二、三的角色交换手牌，满三次视为使用/打出所需基本牌 */}
    {(dock.pendingResponse?.type === ResponseType.DODGE || dock.pendingResponse?.type === ResponseType.AOE_DODGE
        || dock.pendingResponse?.type === ResponseType.ATTACK_DUEL || dock.pendingResponse?.type === ResponseType.AOE_ATTACK) && (() => {
        const zhGen = dock.generals[dock.pendingResponse.targetGeneralIndex]
        if (!generalIdHasSkill(zhGen?.generalId ?? '', 'feishi_zanhe')) return null
        if ((zhGen?.hand ?? []).length === 0) return null
        return (
            <button className="btn btn-skill"
                {...hintProps(dock, '依次选择手牌数与你相差一、二、三的角色交换手牌，满三次视为使用/打出所需基本牌')}
                onClick={() => dock.handleRespond(undefined, { action: 'zanhe' })}>
                攒和（整手交换手牌，满三次视为使用/打出基本牌）
            </button>
        )
    })()}
    {/* 笔心（张芝·洗墨③）：需要使用基本牌时声明类别，摸 1 张并把该类别手牌当所需基本牌使用 */}
    {(dock.pendingResponse?.type === ResponseType.DODGE || dock.pendingResponse?.type === ResponseType.AOE_DODGE
        || dock.pendingResponse?.type === ResponseType.ATTACK_DUEL || dock.pendingResponse?.type === ResponseType.AOE_ATTACK) && (() => {
        const bxGen = dock.generals[dock.pendingResponse.targetGeneralIndex]
        if (!generalIdHasSkill(bxGen?.generalId ?? '', 'zhangzhi_bixin')) return null
        if ((bxGen?.bixinStage ?? 0) < 3) return null
        const bxCounts = bxGen?.bixinDeclaredCounts ?? {}
        const bxCats: Array<[string, string]> = [['basic', '基本牌'], ['trick', '锦囊牌'], ['equipment', '装备牌']]
        const bxOpen = bxCats.filter(([key]) => (bxCounts[key] ?? 0) < 3)
        if (bxOpen.length === 0) return null
        return (
            <>
                {bxOpen.map(([key, label]) => (
                    <button key={`bixin-${key}`} className="btn btn-skill"
                        {...hintProps(dock, `笔心：声明${label}并摸1张，把该类别手牌当所需基本牌使用`)}
                        onClick={() => dock.handleRespond(undefined, { action: 'bixin', bixinCategory: key } as never)}>
                        笔心（{label}）
                    </button>
                ))}
            </>
        )
    })()}
    {/* 乘变（SP刘备）：把一张手牌当【杀】打出（各有次数上限，超限由服务端拒绝） */}
    {dock.pendingResponse?.type === ResponseType.ATTACK_DUEL && (() => {
        const cbGen = dock.generals[dock.pendingResponse.targetGeneralIndex]
        const cbHas = (getGeneralById(cbGen?.generalId ?? '')?.skills ?? [])
            .some(s => s.id === 'liubei_sp_chengbian')
            || (cbGen?.acquiredSkills ?? []).includes('liubei_sp_chengbian')
        if (!cbHas) return null
        const cbReady = dock.selectedCardIds.length === 1
        return (
            <button className="btn btn-skill" disabled={!cbReady}
                {...hintProps(dock, '把选中的一张手牌当【杀】打出（乘变）')}
                onClick={() => dock.handleRespond(undefined, { action: 'liubei_sp_chengbian_active', cardId: dock.selectedCardIds[0] })}>
                乘变{cbReady ? '' : '（先点选一张手牌）'}
            </button>
        )
    })()}
    {/* 卫境（鲁芝）/ 娴婉（杨艳）：决斗 / 南蛮万箭入口，视为使用【杀】 */}
    {(dock.pendingResponse?.type === ResponseType.ATTACK_DUEL || dock.pendingResponse?.type === ResponseType.AOE_ATTACK) && (() => {
        const wjGen = dock.generals[dock.pendingResponse.targetGeneralIndex]
        const wjSkill =generalIdHasSkill(wjGen?.generalId ?? '', 'luzhi_weijing')
        const xwReady = generalIdHasSkill(wjGen?.generalId ?? '', 'yangyan_xianwan') && !!wjGen?.chained
        const xfReady = generalIdHasSkill(wjGen?.generalId ?? '', 'pengyang_xiaofan')
            && wjGen?.xiaofanDisabledTurn !== dock.gameState.turnSerial
        const xzReady = generalIdHasSkill(wjGen?.generalId ?? '', 'lukai_xuanzhu')
            && wjGen?.xuanzhuYang !== false && !wjGen?.xuanzhuUsed
        const lsReady = generalIdHasSkill(wjGen?.generalId ?? '', 'chunyuqiong_mou_lingshu')
            && (wjGen?.damageDealtThisTurn ?? 0) === 0
            && (wjGen?.damageTakenThisTurn ?? 0) === 0
        const zyReady = generalIdHasSkill(wjGen?.generalId ?? '', 'zhuran_mou_zhenyu')
            && wjGen?.zhenyuDisabled !== true
            && dock.gameState.generals.some(g => g.alive && !g.chained)
        if (!wjSkill && !xwReady && !xfReady && !xzReady && !lsReady && !zyReady) return null
        const wjUsed = wjGen?.weijingRound !== undefined
            && wjGen.weijingRound === (dock.gameState.roundSerial ?? 0)
        return (
            <>
                {wjSkill && (
                    <button className="btn btn-skill" disabled={wjUsed}
                        onClick={() => dock.handleRespond(undefined, { action: 'weijing_slash' })}>
                        卫境（视为使用【杀】）
                    </button>
                )}
                {xwReady && (
                    <button className="btn btn-skill"
                        onClick={() => dock.handleRespond(undefined, { action: 'xianwan_slash' })}>
                        娴婉（重置武将牌视为使用【杀】）
                    </button>
                )}
                {xfReady && (
                    <button className="btn btn-skill"
                        {...hintProps(dock, '观看牌堆底，取一张可用的【杀】')}
                        onClick={() => dock.handleRespond(undefined, { action: 'xiaofan' })}>
                        嚣翻（观看牌堆底取杀）
                    </button>
                )}
                {xzReady && (
                    <button className="btn btn-skill"
                        disabled={dock.selectedCardIds.length === 0}
                        {...hintProps(dock, '置一张牌于武将牌上，视为使用【杀】')}
                        onClick={() => dock.handleRespond(dock.selectedCardIds[0], { action: 'lukai_xuanzhu' })}>
                        玄注（置牌当杀）
                    </button>
                )}
                {lsReady && (
                    <button className="btn btn-skill"
                        disabled={dock.selectedCardIds.length === 0}
                        {...hintProps(dock, '本回合未造成或受到伤害：将一张非基本牌当【杀】打出')}
                        onClick={() => dock.handleRespond(dock.selectedCardIds[0], { action: 'lingshu_slash' })}>
                        领戍（非基本牌当杀）
                    </button>
                )}
                {zyReady && (
                    <button className="btn btn-skill"
                        onClick={() => dock.handleRespond(undefined, { action: 'zhenyu_slash' })}>
                        镇御（横置角色视为使用杀）
                    </button>
                )}
            </>
        )
    })()}
    {/* 龙胆（赵云 / SP赵云 / 界赵云）：决斗 / 南蛮里把【闪】当【杀】打出。
        与出【闪】那一侧的按钮对称——引擎同样早就认（isCardUsableAsAttack），缺的只是入口。 */}
    {(dock.pendingResponse?.type === ResponseType.ATTACK_DUEL || dock.pendingResponse?.type === ResponseType.AOE_ATTACK) && (() => {
        const ldGen = dock.generals[dock.pendingResponse.targetGeneralIndex]
        const ldHas =generalIdHasSkill(ldGen?.generalId ?? '', 'zhaoyun_longdan')
            || (ldGen?.acquiredSkills ?? []).includes('zhaoyun_longdan')
        if (!ldHas) return null
        const ldDodgeIds = (ldGen?.hand ?? [])
            .filter(c => c.name === BasicCardName.DODGE)
            .map(c => c.id)
        const ldPick = dock.selectedCardIds.find(id => ldDodgeIds.includes(id)) ?? ldDodgeIds[0]
        if (!ldPick) return null
        return (
            <button className="btn btn-skill btn-convert-hint"
                {...hintProps(dock, '手牌里的【闪】可以当【杀】打出（龙胆）')}
                onClick={() => dock.handleRespond(undefined, { cardId: ldPick })}>
                龙胆（【闪】当【杀】）
            </button>
        )
    })()}
    {/* 义烈（周处）：决斗 / 南蛮万箭入口，两张同色手牌当【杀】 */}
    {(dock.pendingResponse?.type === ResponseType.ATTACK_DUEL || dock.pendingResponse?.type === ResponseType.AOE_ATTACK) && (() => {
        const lhGen = dock.generals[dock.pendingResponse.targetGeneralIndex]
        if (!generalIdHasSkill(lhGen?.generalId ?? '', 'zhaoyun_shen_longhun')) return null
        const lhDiamondIds = (lhGen?.hand ?? [])
            .filter(c => c.suit === CardSuit.DIAMOND)
            .map(c => c.id)
        const lhSel = dock.selectedCardIds.filter(id => lhDiamondIds.includes(id))
        if (lhDiamondIds.length < 2) return null
        return (
            <button className="btn btn-skill"
                disabled={lhSel.length !== 2}
                {...hintProps(dock, '先选2张♦手牌：当火【杀】打出（龙魂）')}
                onClick={() => dock.handleRespond(undefined, { cardIds: lhSel })}>
                龙魂（2张♦当【杀】）
            </button>
        )
    })()}
    {(dock.pendingResponse?.type === ResponseType.ATTACK_DUEL || dock.pendingResponse?.type === ResponseType.AOE_ATTACK) && (() => {
        const ylGen = dock.generals[dock.pendingResponse.targetGeneralIndex]
        const hasYilie =generalIdHasSkill(ylGen?.generalId ?? '', 'zhouchu_yilie')
        if (!hasYilie) return null
        const hand = ylGen?.hand ?? []
        const sel = dock.selectedCardIds
            .map(id => hand.find(c => c.id === id))
            .filter((c): c is Card => !!c)
        const red = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
        const ready = sel.length === 2 && red(sel[0]) === red(sel[1])
        return (
            <button className="btn btn-skill" disabled={!ready}
                {...hintProps(dock, '先选2张颜色相同的手牌')}
                onClick={() => dock.handleRespond(undefined, { action: 'yilie', cardIds: dock.selectedCardIds })}>
                义烈（2张同色牌当杀）
            </button>
        )
    })()}
    {dock.respondTargetSelect && (
        <span className="skill-confirm-label">
            乱武：先点选一名距离最近的角色（已选{dock.selectedTargets.length}名），再选一张【杀】确认
        </span>
    )}
    {/* 确认出牌响应是这一步的主操作：与出牌 / 确认弃牌共用主按钮样式（金色实底），
        未选牌时靠 disabled 压灰；「放弃响应」保持深色描边做次操作，主次不 invert */}
    <button className="btn btn-primary btn-dock-primary"
        disabled={dock.selectedCardIds.length === 0
            || (dock.respondTargetSelect && dock.selectedTargets.length === 0)}
        onClick={() => dock.handleRespond(dock.selectedCardIds[0],
            dock.respondTargetSelect && dock.selectedTargets.length > 0
                ? { targetIndex: dock.selectedTargets[0] }
                : undefined)}>出牌响应</button>
    {contextCanDecline(pendingCtx(dock.pendingResponse)) && (
        <button className="btn" onClick={() => dock.handleRespond(undefined)}>放弃响应<KeyHint keys="Esc" /></button>
    )}
    </>
    )
}
