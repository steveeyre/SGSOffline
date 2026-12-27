import {
    Faction,
    IntentChooseActionUnit,
    IntentDeployGenerals,
    IntentDiscard,
    IntentNegateRespond,
    IntentPickGeneral,
    IntentReorderHand,
    IntentRespond,
    IntentUseCard,
    IntentUseSkill,
    IntentYieldChoice,
} from 'sgsoffline-shared'
import {
    dispatchLocalChooseActionUnit,
    dispatchLocalBloodyBan,
    dispatchLocalBloodyChooseActor,
    dispatchLocalBloodyDeploy,
    dispatchLocalBloodyPick,
    dispatchLocalDeployGenerals,
    dispatchLocalDiscard,
    dispatchLocalEndTurn,
    dispatchLocalFourBan,
    dispatchLocalFourDeploy,
    dispatchLocalFourPick,
    dispatchLocalLandlordConfirmPick,
    dispatchLocalLandlordPick,
    dispatchLocalLandlordPointPick,
    dispatchLocalNegateRespond,
    dispatchLocalPairConfirmPick,
    dispatchLocalPairPick,
    dispatchLocalPairPointPick,
    dispatchLocalPickGeneral,
    dispatchLocalReorderHand,
    dispatchLocalRespond,
    dispatchLocalSurrender,
    dispatchLocalUseCard,
    dispatchLocalUseSkill,
    dispatchLocalYieldChoice,
} from './engine/local-dispatch'

/** 页面把玩家操作直接交给浏览器内的引擎；无进行中的单机对局时各 dispatch 自身是空操作 */
export const emit = {
    pickGeneral: (data: IntentPickGeneral) => dispatchLocalPickGeneral(data.generalId),

    landlordPick: (data: { poolIndex: number; generalId: string }) =>
        dispatchLocalLandlordPick(data.poolIndex, data.generalId),

    pairPick: (data: { seat: number; generalId: string }) =>
        dispatchLocalPairPick(data.seat, data.generalId),

    landlordConfirmPick: (data: { poolIndex: number; generalId: string; oddityId: string }) =>
        dispatchLocalLandlordConfirmPick(data.poolIndex, data.generalId, data.oddityId),

    pairConfirmPick: (data: { seat: number; generalId: string; oddityId: string }) =>
        dispatchLocalPairConfirmPick(data.seat, data.generalId, data.oddityId),

    landlordPointPick: (data: { poolIndex: number; generalId: string; oddityId?: string }) =>
        dispatchLocalLandlordPointPick(data.poolIndex, data.generalId, data.oddityId),

    pairPointPick: (data: { seat: number; generalId: string; oddityId?: string }) =>
        dispatchLocalPairPointPick(data.seat, data.generalId, data.oddityId),

    fourBan: (generalId: string) => dispatchLocalFourBan(generalId),

    fourPick: (generalId: string) => dispatchLocalFourPick(generalId),

    fourDeploy: (generalId: string) => dispatchLocalFourDeploy(generalId),

    bloodyBan: (generalId: string) => dispatchLocalBloodyBan(generalId),

    bloodyPick: (generalId: string) => dispatchLocalBloodyPick(generalId),

    bloodyDeploy: (side: Faction, lineup: string[]) => dispatchLocalBloodyDeploy(side, lineup),

    bloodyChooseActor: (seat: number) => dispatchLocalBloodyChooseActor(seat),

    deployGenerals: (data: IntentDeployGenerals) =>
        dispatchLocalDeployGenerals(data.commander, data.flankA, data.flankB),

    chooseActionUnit: (data: IntentChooseActionUnit) => dispatchLocalChooseActionUnit(data),

    useCard: (data: IntentUseCard) => dispatchLocalUseCard(data),

    useSkill: (data: IntentUseSkill) => dispatchLocalUseSkill(data),

    respond: (data: IntentRespond) => dispatchLocalRespond(data),

    endTurn: () => dispatchLocalEndTurn(),

    discard: (data: IntentDiscard) => dispatchLocalDiscard(data),

    reorderHand: (data: IntentReorderHand) => dispatchLocalReorderHand(data),

    yieldChoice: (data: IntentYieldChoice) => dispatchLocalYieldChoice(data),

    negateRespond: (data: IntentNegateRespond) => dispatchLocalNegateRespond(data),

    surrender: () => dispatchLocalSurrender(),
}
