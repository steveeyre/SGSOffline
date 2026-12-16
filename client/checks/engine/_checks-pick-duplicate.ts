/**
 * 选牌询问的「张数必须付得出」守卫（负载被拒的一类）。
 *
 * 现象（自对弈日志里抓到的）：悲歌梅花要伤害来源弃两张，AI 交出的负载是
 * `{ cardIds: ['card_154', 'card_154'] }`，引擎回「需要选择2张牌」整条拒绝，
 * 接着「放弃也被拒绝，强制跳过」——技能白扔一次。
 *
 * 根因不是 AI 挑错了牌，而是**询问本身付不出**：
 * `ownPickableIds` 直接把区域内每张牌的 id 拼成数组，`pushPickOwnCardAsk`
 * 又用这个数组的长度去校验「凑不够 count 就别问」。一旦同一个 id 在区域里
 * 出现两次（一张牌同时留在两个位置，换牌/回归/重放路径都可能留下），
 * 长度是 2、可选牌只有 1 张，于是「弃两张」的询问照发不误，而它无解。
 *
 * 这几条断言锁的是三层：
 *   1. 可付 id 必须去重（询问张数的来源）；
 *   2. 去重后可付张数不足时不许发询问；
 *   3. AI 侧的选牌池同样去重——重复 id 绝不能出现在负载里。
 */
import { check, finishChecks, buildMatch, card } from '../harness'
import { BasicCardName, CardSuit, ResponseType } from 'sgsoffline-shared'
import { ownPickableIds, pushPickOwnCardAsk } from '../../src/engine/game-actions/pick-card-ask'
import { handleRespond } from '../../src/engine/game-actions'
import { respondSkillPickCard } from '../../src/engine/ai-respond-targets'

// 冷方（AI）的第 0 位当「被要求弃牌的人」
const state = buildMatch(['liubei'], ['caocao'], 3301)
const self = state.generals[0]

// 一张牌被塞进手牌两次：同一个 id、两个对象（模拟区域里重复的脏数据）
const dupCard = card('dup1', BasicCardName.ATTACK, CardSuit.SPADE, 7)
self.hand = [dupCard, { ...dupCard }]

// 1. 可付 id 去重
const pickable = ownPickableIds(self, false)
check('同一张牌出现两次时可付 id 只算一张', pickable.length === 1 && pickable[0] === 'dup1', pickable)

// 2. 付不出的询问不发（修复前这里会返回 true，发出一条无解的询问）
const asked = pushPickOwnCardAsk(state, self, {
    skillId: 'caiwenji_jie_beige_discard',
    skillName: '悲歌',
    description: '【悲歌】：选择 2 张手牌弃置',
    count: 2,
    allowEquip: false,
    mandatory: true,
})
check('去重后只有一张牌时，「弃两张」的询问不发', asked === false, { asked, queue: state.pendingResponseQueue.length })

// 3. AI 侧选牌池去重：绝不出重复 id 的负载
{
    const payload: any = {}
    respondSkillPickCard(state, self.playerId ?? 'p-cool', {
        skillId: 'caiwenji_jie_beige_discard',
        count: 2,
        allowEquip: false,
        mandatory: true,
    } as any, 0, payload)
    const ids = (payload.cardIds as string[] | undefined) ?? []
    check('AI 交出的弃牌负载里没有重复 id', new Set(ids).size === ids.length, payload)
}

// 4. 端到端：按修复后的张数（1 张）发询问，AI 交牌能被引擎接受并真的弃掉
{
    state.pendingResponseQueue = []
    self.hand = [dupCard, { ...dupCard }]
    const ask = pushPickOwnCardAsk(state, self, {
        skillId: 'caiwenji_jie_beige_discard',
        skillName: '悲歌',
        description: '【悲歌】：选择 1 张手牌弃置',
        count: 1,
        allowEquip: false,
        mandatory: true,
    })
    check('一张可付牌时「弃一张」的询问正常发出', ask === true, state.pendingResponseQueue.length)
    check('询问张数与可付张数一致',
        state.pendingResponseQueue[0]?.type === ResponseType.SKILL_PICK_CARD
        && (state.pendingResponseQueue[0]?.context as any)?.count === 1,
        state.pendingResponseQueue[0]?.context)
    const payload: any = {}
    respondSkillPickCard(state, self.playerId ?? 'p-cool', (state.pendingResponseQueue[0]?.context ?? {}) as any, 0, payload)
    const before = self.hand.length
    const discardBefore = state.discard.length
    const result = handleRespond(state, self.playerId ?? 'p-cool', payload as any)
    const rejected = !!result && typeof result === 'object' && 'error' in (result as any)
    check('AI 的弃牌负载被引擎接受（不再出现「需要选择2张牌」）', !rejected, {
        rejected, payload, error: rejected ? (result as any).error : undefined,
    })
    check('弃牌真的结算了：手牌少一张、弃牌堆多一张',
        self.hand.length === before - 1 && state.discard.length === discardBefore + 1,
        { hand: self.hand.length, discard: state.discard.length - discardBefore })
}

finishChecks('选牌询问张数守卫')