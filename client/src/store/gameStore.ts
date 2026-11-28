import { create } from 'zustand'
import {
    GameStateClientView,
    GamePhase,
    GameMode,
    Faction,
    GeneralClientView,
} from 'sgsoffline-shared'

interface AppState {
    // 连接状态
    playerId: string | null
    nickname: string
    roomCode: string | null
    myFaction: Faction | null
    isSpectator: boolean
    /** 对局模式 */
    mode: GameMode
    /** 斗地主：本地玩家执哪一方 */
    landlordSide: 'landlord' | 'farmers' | null

    // 游戏状态
    gameState: GameStateClientView | null
    winnerFaction: Faction | null
    /** 左右手对弈：同屏两方各自的视角 */
    hotseat: boolean
    hotseatViews: { warm: GameStateClientView | null; cool: GameStateClientView | null } | null

    // 选牌状态（客户端 UI 交互）
    selectedCardIds: string[]
    selectedTargets: number[]
    /** 选牌归属方：左右手对弈时两块分屏共用一份 store，靠它区分是谁选的 */
    selectionOwner: Faction | null

    // 错误信息
    error: string | null

    // Actions
    setPlayerId: (id: string | null) => void
    setNickname: (n: string) => void
    setRoomCode: (code: string | null) => void
    setMyFaction: (f: Faction | null) => void
    setIsSpectator: (v: boolean) => void
    setMode: (m: GameMode) => void
    setLandlordSide: (s: 'landlord' | 'farmers' | null) => void
    setGameState: (state: GameStateClientView | null) => void
    setWinnerFaction: (f: Faction | null) => void
    setHotseat: (v: boolean) => void
    setHotseatViews: (v: { warm: GameStateClientView | null; cool: GameStateClientView | null } | null) => void
    setError: (msg: string | null) => void
    toggleCardSelection: (cardId: string, owner?: Faction) => void
    toggleTargetSelection: (index: number, owner?: Faction) => void
    clearSelection: (owner?: Faction) => void
}

export const useGameStore = create<AppState>((set) => ({
    playerId: null,
    nickname: '',
    roomCode: null,
    myFaction: null,
    isSpectator: false,
    mode: GameMode.CLASSIC,
    landlordSide: null,
    gameState: null,
    winnerFaction: null,
    hotseat: false,
    hotseatViews: null,
    selectedCardIds: [],
    selectedTargets: [],
    selectionOwner: null,
    error: null,

    setPlayerId: (id) => set({ playerId: id }),
    setNickname: (n) => set({ nickname: n }),
    setRoomCode: (code) => set({ roomCode: code }),
    setMyFaction: (f) => set({ myFaction: f }),
    setIsSpectator: (v) => set({ isSpectator: v }),
    setMode: (m) => set({ mode: m }),
    setLandlordSide: (s) => set({ landlordSide: s }),
    setGameState: (state) => set({ gameState: state }),
    setWinnerFaction: (f) => set({ winnerFaction: f }),
    setHotseat: (v) => set({ hotseat: v }),
    setHotseatViews: (v) => set({ hotseatViews: v }),
    setError: (msg) => set({ error: msg }),

    toggleCardSelection: (cardId, owner) =>
        set((s) => {
            // 换了归属方就从头计，不能把对方分屏的选牌拼进来
            const cards = owner && s.selectionOwner !== owner ? [] : s.selectedCardIds
            return {
                selectionOwner: owner ?? null,
                selectedCardIds: cards.includes(cardId)
                    ? cards.filter((id) => id !== cardId)
                    : [...cards, cardId],
            }
        }),

    toggleTargetSelection: (index, owner) =>
        set((s) => {
            const targets = owner && s.selectionOwner !== owner ? [] : s.selectedTargets
            return {
                selectionOwner: owner ?? null,
                selectedTargets: targets.includes(index)
                    ? targets.filter((i) => i !== index)
                    : [...targets, index],
            }
        }),

    clearSelection: (owner) =>
        set((s) => {
            // 只清自己那一边：对方分屏切了询问提示，不该把这边手上的选牌一起清掉
            if (owner && s.selectionOwner && s.selectionOwner !== owner) return {}
            return { selectedCardIds: [], selectedTargets: [], selectionOwner: owner ?? null }
        }),
}))
