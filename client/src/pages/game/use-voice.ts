import { useEffect, useRef } from 'react'
import type { GameStateClientView, GeneralClientView, LogEntry } from 'sgsoffline-shared'
import { getGeneralById } from '../../engine/generals'
import { playAwakenVoice, playCardVoice, playDeathVoice, playRecastVoice, playSkillVoice } from '../../audio/voice'

/**
 * 把引擎事件翻译成武将语音。
 *
 * 主动用牌/主动技有结构化 fx 事件（带座位与牌名/技能 id）；
 * 阵亡有 death 事件（targets 是阵亡者，actor 是击杀者，所以阵亡台词要取 targets）；
 * 响应牌有 respond 事件（闪 / 决斗·南蛮里的杀 / 救人的桃）；
 * 被动技与早期日志仍只留下文本，因此保留两条文本规则：
 *  - 「发动【X】」且不是结算明细 → 技能台词
 *  - 「出了/打出【闪|杀】」→ 响应语音（与 respond 事件重复触发，由 voice.ts 900ms 去重）
 */
export function useVoice({
    gameState,
    generals,
    log,
}: {
    gameState: GameStateClientView
    generals: GeneralClientView[]
    log: LogEntry[]
}): void {
    const lastFxSeq = useRef<number | null>(null)
    const lastLogKey = useRef<string | null>(null)

    useEffect(() => {
        const list = gameState.fx ?? []
        const newest = list.length > 0 ? list[list.length - 1].seq : 0
        if (lastFxSeq.current === null) {
            lastFxSeq.current = newest
            return
        }
        if (newest <= lastFxSeq.current) return
        for (const event of list) {
            if (event.seq <= lastFxSeq.current) continue
            // 阵亡：台词归 targets（阵亡者），actor 是击杀者，不能拿 actor 播
            if (event.kind === 'death') {
                for (const t of event.targets ?? []) {
                    const victim = t >= 0 ? generals[t] : undefined
                    if (victim) playDeathVoice(victim.generalId)
                }
                continue
            }
            const general = event.actor !== undefined && event.actor >= 0 ? generals[event.actor] : undefined
            if (!general) continue
            if (event.kind === 'use' && event.recast) {
                // 重铸不做牌面结算：播「重铸」语音，不播被重铸牌的牌名台词
                playRecastVoice(general.generalId)
            } else if (event.kind === 'use' && event.cardName) {
                playCardVoice(general.generalId, event.cardName)
            } else if (event.kind === 'respond' && event.cardName) {
                // 响应牌：闪 / 决斗·南蛮里的杀 / 救人的桃
                playCardVoice(general.generalId, event.cardName)
            } else if (event.kind === 'skill' && event.skillName) {
                playSkillVoice(general.generalId, event.skillName)
            } else if (event.kind === 'awaken') {
                playAwakenVoice(general.generalId, event.skillName)
            }
        }
        lastFxSeq.current = newest
    }, [gameState.fx, generals])

    useEffect(() => {
        const latest = log[log.length - 1]
        const key = latest ? `${latest.timestamp}|${latest.text}` : ''
        // 页面上可能有历史日志（中途挂载/热座切换），首轮只记位置，不补播语音
        if (lastLogKey.current === null) {
            lastLogKey.current = key
            return
        }
        if (!latest || key === lastLogKey.current) return
        lastLogKey.current = key

        const meta = latest.meta
        if (meta?.actorSeat !== undefined && meta.skillName && !meta.skillDetail) {
            const general = generals[meta.actorSeat]
            if (general) playSkillVoice(general.generalId, meta.skillName)
        }

        const response = /^【([^】]+)】.*?(?:出了|打出)【(闪|杀)】/.exec(latest.text)
            ?? /^【([^】]+)】.*?当【(闪|杀)】打出/.exec(latest.text)
        if (!response) return
        const seat = generals.findIndex((g) =>
            (getGeneralById(g.generalId)?.name ?? g.generalId) === response[1])
        if (seat >= 0) {
            playCardVoice(generals[seat].generalId, response[2] === '闪' ? 'dodge' : 'attack')
        }
    }, [log, generals])
}
