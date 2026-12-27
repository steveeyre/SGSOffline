import type { ComponentProps, Dispatch, SetStateAction } from 'react'
import type { GameStateClientView, GeneralClientView } from 'sgsoffline-shared'
import { emit } from '../../actions'
import { ViewCard } from './view-card'
import { ViewSkillRow, ZhenshanRow } from './view-skill-row'

type GameViewCardPanelProps = {
    displayGeneral: GeneralClientView | null | undefined
    displayGeneralIdx: number
    activeGeneral: GeneralClientView | null | undefined
    isDdz: boolean
    isPair: boolean
    isFour: boolean
    rogueMode: boolean
    viewHandLimit: number
    viewSkillDefs: ComponentProps<typeof ViewSkillRow>['skills']
    viewSkillTags: ComponentProps<typeof ViewSkillRow>['tags']
    isActionPhase: boolean
    isMyTurn: boolean
    isViewingActive: boolean
    gameState: GameStateClientView
    activeSkillId: string | null
    myPendingResponse: boolean
    isViewingResponding: boolean
    pendingResponse: ComponentProps<typeof ZhenshanRow>['pendingResponse']
    selectedTargets: number[]
    clearSelection: () => void
    setActiveSkillId: Dispatch<SetStateAction<string | null>>
    handleRespond: (cardId?: string, extra?: Record<string, unknown>) => void
}

/** 右侧栏底部主视角：武将卡 + 技能行（主动技按钮 / 类型角标）+ 响应期技能 */
export function GameViewCardPanel({
    displayGeneral,
    displayGeneralIdx,
    activeGeneral,
    isDdz,
    isPair,
    isFour,
    rogueMode,
    viewHandLimit,
    viewSkillDefs,
    viewSkillTags,
    isActionPhase,
    isMyTurn,
    isViewingActive,
    gameState,
    activeSkillId,
    myPendingResponse,
    isViewingResponding,
    pendingResponse,
    selectedTargets,
    clearSelection,
    setActiveSkillId,
    handleRespond,
}: GameViewCardPanelProps) {
    return (
        <div className="view-card">
            <ViewCard
                general={displayGeneral ?? null}
                activeGeneral={activeGeneral ?? null}
                isDdz={isDdz}
                isPair={isPair}
                isFour={isFour}
                rogueMode={rogueMode}
                handLimit={viewHandLimit}
            >
                {/* 技能行：主动技是按钮（不能点就灰），其余技能是带类型角标的标签 */}
                {displayGeneral && (
                    <ViewSkillRow
                        skills={viewSkillDefs}
                        tags={viewSkillTags}
                        interactive={isActionPhase && isMyTurn && isViewingActive
                            && !gameState.pendingResponse && !gameState.negateWindow && !activeSkillId
                            && !!activeGeneral}
                        general={displayGeneral}
                        generalIndex={displayGeneralIdx}
                        gameState={gameState}
                        rogueMode={rogueMode}
                        activatingSkillId={activeSkillId}
                        onSkillClick={(skill) => {
                            clearSelection()
                            // 经典黄盖【苦肉】不选牌不选目标，点了直接结算，不进「激活中」确认模式
                            // 酒诗同样是点了直接结算（翻面并视为使用【酒】）
                            if (skill.id === 'huanggai_kurou' || skill.id === 'caozhi_jie_jiushi') {
                                emit.useSkill({ skillId: skill.id })
                                return
                            }
                            setActiveSkillId(skill.id)
                        }}
                        onZhangbaClick={() => {
                            clearSelection()
                            setActiveSkillId('equip_zhangba_spear')
                        }}
                        onMuniuClick={() => {
                            clearSelection()
                            setActiveSkillId('equip_muniu_liuma')
                        }}
                    />
                )}

                {/* 响应期技能（主视角下方）：赈赡这类只在“需要使用基本牌”时可发的技能 */}
                {myPendingResponse && isViewingResponding && !gameState.negateWindow && displayGeneral && (
                    <ZhenshanRow
                        general={displayGeneral}
                        pendingResponse={pendingResponse}
                        targetIndex={selectedTargets[0]}
                        onUse={(targetIndex) => handleRespond(undefined, { action: 'zhenshan', targetIndex })}
                    />
                )}
            </ViewCard>
        </div>
    )
}