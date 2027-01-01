import type { DockCtx } from '../context'
import { Card, CardSuit, ResponseType } from 'sgsoffline-shared'
import { getGeneralById } from '../../../../engine/generals'
import { pendingCtx } from '../../../../engine/pending-context'
import { generalIdHasSkill } from '../../../../engine/skill-state'
import { zhaoyunMouLongdanCan } from '../../../../engine/game-actions/zhaoyun-mou-skills'
import { GENERAL_NAMES } from '../../display-parts'
import { hintProps } from '../hint-props'
/** 从 GamePage 的 action-dock 搬出。  */
export function RespondPeachSaveAskBlock({ ctx: page }: { ctx: DockCtx }) {
    const dock = page
    if (!(dock.myPendingResponse && dock.isViewingResponding && dock.pendingResponse?.type === ResponseType.PEACH_SAVE_ASK)) return null
    const responder = dock.generals[dock.pendingResponse.targetGeneralIndex]
    const dyingIdx = pendingCtx(dock.pendingResponse).dyingGeneralIndex
    const dying = typeof dyingIdx === 'number' ? dock.generals[dyingIdx] : null
    const cardCount = (responder?.hand?.length ?? 0)
    + Object.values(responder?.equip ?? {}).filter(Boolean).length
    const canJiuzhu = !!responder && responder.generalId === 'zhaoyun_jing'
    && responder !== dying
    && responder.hp > 1
    && cardCount > 0
    && responder.faction === dying?.faction
    const canJijiu = !!responder
    && generalIdHasSkill(responder.generalId, 'huatuo_jijiu')
    const canJingju = !!responder
        && generalIdHasSkill(responder.generalId, 'caofang_jingju')
        && dock.gameState.generals.some((g, i) => i !== dock.pendingResponse!.targetGeneralIndex && g.alive
            && ((g.judgeZone?.length ?? 0) > 0 || (((g as { xumouCards?: Card[] }).xumouCards?.length ?? 0) > 0)))
    const canXuanzhu = !!responder
    && generalIdHasSkill(responder.generalId, 'lukai_xuanzhu')
    && responder.xuanzhuYang !== false && !responder.xuanzhuUsed
    const canLingshu = !!responder
    && generalIdHasSkill(responder.generalId, 'chunyuqiong_mou_lingshu')
    && (responder.damageDealtThisTurn ?? 0) === 0 && (responder.damageTakenThisTurn ?? 0) === 0
    && (responder.hand ?? []).some(c => c.category !== 'basic')
    const chunCount = responder?.generalPile?.length ?? 0
    // 界程普：移去 X 张（X 为本轮以此法使用【酒】的次数），原版固定 1 张
    const chunCost = Math.max(1, responder?.chunlaoCost ?? 0)
    const canChunlao = !!responder
    && (responder.generalId === 'chengpu' || responder.generalId === 'chengpu_jie')
    && chunCount > 0 && chunCount >= chunCost
    // 求桃的底栏文案：谁濒死、是自己自救还是别人救（原先只有「使用桃/酒」一颗按钮，看不出在救谁）
    const selfDying = !!responder && responder === dying
    const dyingName = dying ? (GENERAL_NAMES[dying.generalId] ?? dying.generalId) : '濒死角色'
    const mdCard = responder && dock.selectedCardIds.length > 0
        ? (responder.hand ?? []).find((c) => c.id === dock.selectedCardIds[0])
        : undefined
    const canLongdanPeach = !!responder && !!mdCard
        && generalIdHasSkill(responder.generalId, 'zhaoyun_mou_longdan')
        && zhaoyunMouLongdanCan(responder as any, mdCard as any, 'peach')
    return (
    <>
        <span className="skill-confirm-label">
            {selfDying ? '濒死求桃：你已濒死，使用【桃】或【酒】自救' : `濒死求桃：【${dyingName}】等待救援`}
        </span>
        <button className="btn btn-danger" disabled={dock.selectedCardIds.length === 0}
            onClick={() => dock.handleRespond(dock.selectedCardIds[0], { action: 'peach' })}>
            {selfDying ? '使用【桃】/【酒】' : '使用【桃】'}
        </button>
        {canLongdanPeach && (
            <button className="btn btn-skill" disabled={dock.selectedCardIds.length === 0}
                {...hintProps(dock, '发动【龙胆】，将所选【杀】/【闪】当【桃】使用并摸一张牌')}
                onClick={() => dock.handleRespond(dock.selectedCardIds[0], { action: 'peach' })}>
                龙胆（当桃）
            </button>
        )}
        {canJingju && (
            <button className="btn btn-skill"
                {...hintProps(dock, selfDying
                    ? '移走其他角色判定区（含蓄谋区）的一张牌，视为使用【桃】或【酒】自救'
                    : '移走其他角色判定区（含蓄谋区）的一张牌，视为使用【桃】')}
                onClick={() => dock.handleRespond(undefined, { action: 'caofang_jingju' })}>
                惊惧（移判定区牌当{selfDying ? '桃/酒' : '桃'}）
            </button>
        )}
        {canJiuzhu && (
            <button className="btn btn-skill"
                onClick={() => dock.handleRespond(dock.selectedCardIds[0] || undefined, { action: 'jiuzhu' })}>救主</button>
        )}
        {canJijiu && (
            <button className="btn btn-skill" disabled={dock.selectedCardIds.length === 0}
                onClick={() => dock.handleRespond(dock.selectedCardIds[0], { action: 'jijiu' })}>急救</button>
        )}
        {canJijiu && responder && Object.entries(responder.equip)
            .filter(([, c]) => !!c && (c.suit === 'heart' || c.suit === 'diamond'))
            .map(([slot, c]) => (
                <button key={slot} className="btn btn-skill"
                    onClick={() => dock.handleRespond((c).id, { action: 'jijiu' })}>
                    急救·装备
                </button>
            ))}
        {canXuanzhu && (
            <button className="btn btn-skill" disabled={dock.selectedCardIds.length === 0}
                {...hintProps(dock, '置一张牌于武将牌上，视为使用【桃】')}
                onClick={() => dock.handleRespond(dock.selectedCardIds[0], { action: 'lukai_xuanzhu' })}>
                玄注（置牌当桃）
            </button>
        )}
        {canLingshu && (
            <button className="btn btn-skill" disabled={dock.selectedCardIds.length === 0}
                {...hintProps(dock, '本回合未造成或受到伤害：将一张非基本牌当【桃】使用')}
                onClick={() => dock.handleRespond(dock.selectedCardIds[0], { action: 'lingshu' })}>
                领戍（非基本牌当桃）
            </button>
        )}
        {canChunlao && (
            <button className="btn btn-skill"
                onClick={() => dock.handleRespond(undefined, { action: 'chunlao' })}>
                醇醪（移去{chunCost}张“醇”）
            </button>
        )}
        {!!responder && generalIdHasSkill(responder.generalId, 'pengyang_xiaofan')
            && responder.xiaofanDisabledTurn !== dock.gameState.turnSerial && (
                <button className="btn btn-skill"
                    {...hintProps(dock, '观看牌堆底，取一张可用的【桃】/【酒】')}
                    onClick={() => dock.handleRespond(undefined, { action: 'xiaofan' })}>
                    嚣翻（观看牌堆底取桃）
                </button>
            )}
        {!!responder && generalIdHasSkill(responder.generalId, 'guotu_weijie') && (
            <button className="btn btn-skill" disabled={dock.selectedTargets.length === 0}
                {...hintProps(dock, '先点选一名距离为1且手牌不为0的其他角色')}
                onClick={() => dock.handleRespond(undefined, { action: 'weijie', targetIndex: dock.selectedTargets[0] })}>
                诿解（弃其一张手牌，同名则视为使用桃）
            </button>
        )}
        {!!responder && getGeneralById(responder.generalId)?.skills
            .some(s => s.id === 'quancong_zhenshan') && (
                <button className="btn btn-skill" disabled={dock.selectedTargets.length === 0}
                    onClick={() => dock.handleRespond(undefined, { action: 'zhenshan', targetIndex: dock.selectedTargets[0] })}>
                    赈赡（先点选一名手牌少于你的角色）
                </button>
            )}
        {!!responder && getGeneralById(responder.generalId)?.skills
            .some(s => s.id === 'zhouchu_yilie') && (() => {
                const hand = responder.hand ?? []
                const sel = dock.selectedCardIds
                    .map(id => hand.find(c => c.id === id))
                    .filter((c): c is Card => !!c)
                const red = (c: Card) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND
                const ready = sel.length === 2 && red(sel[0]) === red(sel[1])
                return (
                    <button className="btn btn-skill" disabled={!ready}
                        {...hintProps(dock, '先选2张颜色相同的手牌')}
                        onClick={() => dock.handleRespond(undefined, { action: 'yilie', cardIds: dock.selectedCardIds })}>
                        义烈（2张同色牌当桃）
                    </button>
                )
            })()}
        {!!responder && generalIdHasSkill(responder.generalId, 'feishi_zanhe') && (responder.hand ?? []).length > 0 && (
            <button className="btn btn-skill"
                {...hintProps(dock, '依次选择手牌数与你相差一、二、三的角色交换手牌，满三次视为使用/打出【桃】')}
                onClick={() => dock.handleRespond(undefined, { action: 'zanhe' })}>
                攒和（整手交换手牌，满三次视为使用桃）
            </button>
        )}
        {!!responder && generalIdHasSkill(responder.generalId, 'zhangzhi_bixin')
            && (responder.bixinStage ?? 0) >= 3 && (() => {
                const bxCounts = responder.bixinDeclaredCounts ?? {}
                const bxCats: Array<[string, string]> = [['basic', '基本牌'], ['trick', '锦囊牌'], ['equipment', '装备牌']]
                const bxOpen = bxCats.filter(([key]) => (bxCounts[key] ?? 0) < 3)
                if (bxOpen.length === 0) return null
                return (
                    <>
                        {bxOpen.map(([key, label]) => (
                            <button key={`bixin-${key}`} className="btn btn-skill"
                                {...hintProps(dock, `笔心：声明${label}并摸1张，把该类别手牌当【桃】使用`)}
                                onClick={() => dock.handleRespond(undefined, { action: 'bixin', bixinCategory: key } as never)}>
                                笔心（{label}当桃）
                            </button>
                        ))}
                    </>
                )
            })()}
        {!!responder && generalIdHasSkill(responder.generalId, 'zhaoyun_shen_longhun') && (() => {
                const hand = responder.hand ?? []
                const sel = dock.selectedCardIds
                    .map(id => hand.find(c => c.id === id))
                    .filter((c): c is Card => !!c && c.suit === CardSuit.HEART)
                const heartCount = hand.filter(c => c.suit === CardSuit.HEART).length
                if (heartCount < 2) return null
                const ready = sel.length === 2
                return (
                    <button className="btn btn-skill" disabled={!ready}
                        {...hintProps(dock, '先选2张♥手牌：当【桃】使用，回复值+1')}
                        onClick={() => dock.handleRespond(undefined, { action: 'peach', cardIds: sel.map(c => c.id) })}>
                        龙魂（2张♥当桃，回复+1）
                    </button>
                )
            })()}
        {!!responder && generalIdHasSkill(responder.generalId, 'zhuran_mou_zhenyu')
            && responder.zhenyuDisabled !== true
            && dock.gameState.generals.some(g => g.alive && !g.chained) && (
                <button className="btn btn-skill"
                    {...hintProps(dock, '横置一名未被横置的角色，视为使用一张【桃】')}
                    onClick={() => dock.handleRespond(undefined, { action: 'zhenyu_peach' })}>
                    镇御（横置角色视为使用桃）
                </button>
            )}
        <button className="btn" {...hintProps(dock, '这次不出【桃】，轮到下一名角色决定是否救援')} onClick={() => dock.handleRespond(undefined)}>跳过</button>
        <button className="btn" {...hintProps(dock, '后续角色都不再出【桃】/其他救援牌，直接结算濒死')} onClick={() => dock.handleRespond(undefined, { action: 'skip_all' })}>全部跳过</button>
    </>
    )
}