/**
 * 判定牌的日志解析。
 *
 * 引擎的 FxEvent 没有判定事件，判定结果只写在日志里（格式由 `cardFullName` 给出，
 * 如「【荀彧】的【闪电】判定：♠7【杀】」）。这里只做还原，不猜：日志里出现花色+点数才翻牌，
 * 只说「判定红色 / 判定非♥」而没有牌面的（刚烈、洛神的部分分支）就不翻，
 * 免得凭空造一张牌出来。
 */

export type JudgeInfo = {
    /** 判定者的武将名（日志开头的【A】） */
    seatName?: string
    /** 发起判定的牌或技能名，用作小标签 */
    judgeName?: string
    suit: '♠' | '♥' | '♣' | '♦'
    /** 已排版好的点数：2–10 / J / Q / K / A */
    value: string
    /** 牌名（【杀】这类），没有就省略 */
    cardName?: string
}

export type JudgeCardFace = Pick<JudgeInfo, 'suit' | 'value' | 'cardName'>

/** 从「♠7【杀】」这种牌面标签取出花色点数；取不到返回 undefined */
export function parseJudgeCardFace(face: string | undefined): JudgeCardFace | undefined {
    if (!face) return undefined
    const card = /([♠♥♣♦])\s*(10|[AKQJ]|[2-9])(?:【([^】]+)】)?/.exec(face.trim())
    if (!card) return undefined
    return {
        suit: card[1] as JudgeInfo['suit'],
        value: card[2],
        cardName: card[3],
    }
}

/** 从一条日志里取出判定牌；取不到返回 undefined */
export function parseJudge(text: string): JudgeInfo | undefined {
    // 「判定区」是延时锦囊的放置区，不是判定，别把移牌/置牌日志当成翻牌
    const at = text.search(/判定(?!区)/)
    if (at < 0) return undefined
    // 牌面要紧跟在“判定”这半句里（判定：♠7 / 判定（♠7） / 判定♠5），
    // 隔着别的句子出现花色就会被误判
    const segment = text.slice(at, at + 16)
    const card = parseJudgeCardFace(segment)
    if (!card) return undefined
    const seatName = /^【([^】]+)】/.exec(text)?.[1]
    // 判定来源：'】的【X】判定'（延时锦囊/闪电）优先，其次 '】【X】判定'（技能）
    const judgeName = /】的【([^】]+)】判定/.exec(text)?.[1]
        ?? /】的(?:[♠♥♣♦]\s*(?:10|[AKQJ]|[2-9]))【([^】]+)】判定/.exec(text)?.[1]
        ?? /】【([^】]+)】判定/.exec(text)?.[1]
    return {
        seatName,
        judgeName,
        ...card,
    }
}
