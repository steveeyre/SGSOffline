/**
 * 统率三军「选择行动单元」面板：这一大回合由主帅先动，还是哪名边锋先动。
 *
 * 从 `GamePage` 的中央区搬来（56 行内联 IIFE）。三条规则集中在这里：
 * 1. 第 1 大回合的先手方只能选主帅；
 * 2. 边锋顺序只在 step 4/5 才由玩家指定，其它时候「边锋先动」由引擎按座次排；
 * 3. 一个可点的单元都没有时也要给个「继续」——缺人的那一侧交给引擎改选，否则界面卡住。
 */
import { ActionUnitType, SeatRole, type Faction, type GeneralClientView, type RoundState } from 'sgsoffline-shared'
import { GENERAL_NAMES } from '../display-parts'

export type ActionUnitChoice =
    | { unit: ActionUnitType.COMMANDER }
    | { unit: ActionUnitType.FLANKS; flankOrder?: number[] }

export type ActionUnitPanelProps = {
    roundState: RoundState | undefined
    generals: GeneralClientView[]
    myFaction: Faction | null
    onChoose: (choice: ActionUnitChoice) => void
}

export function ActionUnitPanel({ roundState, generals, myFaction, onChoose }: ActionUnitPanelProps) {
    const step = roundState?.currentActionStep ?? 0
    const isFlankOrderOnly = step === 4 || step === 5
    const isFirstMover = roundState?.firstMover === myFaction
    const isRound1 = roundState?.roundNumber === 1
    const canChooseFlanks = !(isRound1 && isFirstMover) || isFlankOrderOnly
    // 只有存活且本大回合尚未行动的单元才会真正开始回合；
    // 按此过滤，避免点到已阵亡/已行动的武将后没有任何反应
    const commanderReady = generals.some(
        (g) => g.faction === myFaction && g.seatRole === SeatRole.COMMANDER && g.alive && !g.hasActed)
    const myFlanks = generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.faction === myFaction && g.seatRole !== SeatRole.COMMANDER && g.alive && !g.hasActed)
    const canPickCommander = !isFlankOrderOnly && commanderReady
    const canPickFlanks = canChooseFlanks && myFlanks.length > 0

    return (
        <div className="action-unit-choice">
            <div className="action-choice-label">
                第 {roundState?.roundNumber} 大回合 · {isFlankOrderOnly ? '选择边锋行动顺序' : '选择行动单元'}
                {isRound1 && isFirstMover && !isFlankOrderOnly
                    && <span style={{ color: '#ff6b6b', fontSize: '12px', marginLeft: '8px' }}>（先手方第1回合只能选主帅）</span>}
            </div>
            {canPickCommander && (
                <button className="btn btn-primary" onClick={() => onChoose({ unit: ActionUnitType.COMMANDER })}>主帅先动</button>
            )}
            {canPickFlanks && (
                myFlanks.length === 1 ? (
                    <button className="btn btn-secondary" onClick={() => onChoose({ unit: ActionUnitType.FLANKS })}>边锋先动</button>
                ) : (
                    <>
                        {!isFlankOrderOnly && <div className="action-choice-sub">边锋先动（选先手）：</div>}
                        {myFlanks.map(({ g, i }) => (
                            <button key={i} className="btn btn-secondary"
                                onClick={() => {
                                    const order = [i, ...myFlanks.filter((f) => f.i !== i).map((f) => f.i)]
                                    onChoose({ unit: ActionUnitType.FLANKS, flankOrder: order })
                                }}>
                                {GENERAL_NAMES[g.generalId] ?? g.generalId} 先动
                            </button>
                        ))}
                    </>
                )
            )}
            {!canPickCommander && !canPickFlanks && (
                // 没有可选单元时也必须给一个能推进的按钮：缺人的那一侧交给引擎改选另一单元
                <button className="btn btn-secondary"
                    onClick={() => onChoose({ unit: commanderReady ? ActionUnitType.COMMANDER : ActionUnitType.FLANKS })}>
                    继续
                </button>
            )}
        </div>
    )
}
