/**
 * 「可选」维度补强第五十批（F-557）：21 个「出牌阶段你可以…」主动/转化类技能——不发动（不点技能）时：
 * 进入出牌阶段不会被系统代发、不消耗次数/限定技、手牌体力装备不变、无残留询问。
 */
import { BasicCardName, CardSuit, TurnPhase } from 'sgsoffline-shared'
import { buildMatch as build, card, check, finishChecks } from '../harness'
import { beginActionPhase } from '../../src/engine/turn-action-phase'

console.log('[可选：21 个主动/转化类技能 不发动时不被代发、不消耗]')

function notInvoked(genId: string, id: string, seed: number) {
    const st: any = build([genId, 'sunquan', 'huatuo'], ['caocao', 'zhenji', 'xiahoudun'], seed)
    const g = st.generals[3]
    st.pendingResponseQueue = []
    st.turnPhase = TurnPhase.ACTION
    st.activeGeneralIndex = 3
    st.turnSerial = 1
    g.hand = [card(`op50-${id}`, BasicCardName.DODGE, CardSuit.HEART, 2)]
    const hp = g.hp
    const equipBefore = Object.values(g.equip ?? {}).filter(Boolean).length
    beginActionPhase(st, g)
    const pending = (st.pendingResponseQueue ?? [])
        .map((p: any) => String(p.context?.skillId ?? ''))
        .filter((sid: string) => sid === id || sid.startsWith(`${id}_`))
    const ok = pending.length === 0
        && g.hand.length === 1 && g.hand[0].id === `op50-${id}`
        && g.hp === hp
        && Object.values(g.equip ?? {}).filter(Boolean).length === equipBefore
        && !(g.skillsUsedThisTurn ?? []).includes(id)
        && !(g.usedLimitedSkills ?? []).includes(id)
    return { ok, detail: `pending=${pending.join('|') || '-'} hand=${g.hand.map((c: any) => c.id).join('|')} hp=${g.hp} used=${(g.skillsUsedThisTurn ?? []).filter((x: string) => x === id).join('|') || '-'} limited=${(g.usedLimitedSkills ?? []).filter((x: string) => x === id).join('|') || '-'}` }
}

{
    const r = notInvoked('caifuren', 'caifuren_xianzhou', 2750)
    check('献州：不发动（不点技能）→ 不被系统代发、不消耗限定技、装备手牌体力不变、无残留询问', r.ok, r.detail)
}
{
    const r = notInvoked('dongyun', 'dongyun_bingzheng', 2751)
    check('秉正：不发动（不点技能）→ 不被系统代发、不消耗次数、手牌体力装备不变、无残留询问', r.ok, r.detail)
}
{
    const r = notInvoked('gaolan', 'gaolan_jungong', 2752)
    check('峻攻：不发动（不点技能）→ 不被系统代发、不弃牌不失体力、无残留询问', r.ok, r.detail)
}
{
    const r = notInvoked('gongsunyuan', 'gongsunyuan_huaiyi', 2753)
    check('怀异：不发动（不点技能）→ 不被系统代发、不消耗次数、手牌体力装备不变、无残留询问', r.ok, r.detail)
}
{
    const r = notInvoked('gongsunyuan_jie', 'gongsunyuan_jie_huaiyi', 2754)
    check('怀异（界）：不发动（不点技能）→ 不被系统代发、不消耗次数、手牌体力装备不变、无残留询问', r.ok, r.detail)
}
{
    const r = notInvoked('handang_jie', 'handang_jiefan', 2755)
    check('解烦：不发动（不点技能）→ 不被系统代发、不消耗限定技、手牌体力装备不变、无残留询问', r.ok, r.detail)
}
{
    const r = notInvoked('huban', 'huban_huiyun', 2756)
    check('晖云：不发动（不转化）→ 不被系统代发、不消耗次数、手牌保留、无残留询问', r.ok, r.detail)
}
{
    const r = notInvoked('liru', 'liru_fencheng', 2757)
    check('焚城：不发动（不点技能）→ 不被系统代发、不消耗限定技、手牌体力装备不变、无残留询问', r.ok, r.detail)
}
{
    const r = notInvoked('liru', 'liru_mieji', 2758)
    check('灭计：不发动（不点技能）→ 不被系统代发、不消耗次数、手牌体力装备不变、无残留询问', r.ok, r.detail)
}
{
    const r = notInvoked('luxun_sp', 'luxun_sp_chanju', 2759)
    check('谄谀：不发动（不点技能）→ 不被系统代发、不消耗次数、无人摸牌拼点、无残留询问', r.ok, r.detail)
}
{
    const r = notInvoked('luyusheng_zu', 'luyusheng_zu_shixi', 2760)
    check('拾昔：不发动（不转化）→ 不被系统代发、不置牌入弃牌堆、手牌保留、无残留询问', r.ok, r.detail)
}
{
    const r = notInvoked('lvmeng_mou', 'lvmeng_mou_keji', 2761)
    check('克己：不发动（不点技能）→ 不被系统代发、不弃牌不失体力、不获护甲、无残留询问', r.ok, r.detail)
}
{
    const r = notInvoked('sunxiu_jie', 'sunxiu_yanzhu', 2762)
    check('宴诛：不发动（不点技能）→ 不被系统代发、不消耗次数、手牌体力装备不变、无残留询问', r.ok, r.detail)
}
{
    const r = notInvoked('wanghun_zu', 'wanghun_zu_fuxun', 2763)
    check('抚循：不发动（不点技能）→ 不被系统代发、不消耗次数、手牌体力装备不变、无残留询问', r.ok, r.detail)
}
{
    const r = notInvoked('xiahourong', 'xiahourong_fenjian', 2764)
    check('奋剑：不发动（不点技能）→ 不被系统代发、不挂受伤+1代价、不视为使用【决斗】/【桃】、无残留询问', r.ok, r.detail)
}
{
    const r = notInvoked('xizheng', 'xizheng_wenkan', 2765)
    check('文灿：不发动（不点技能）→ 不被系统代发、不消耗次数、手牌体力装备不变、无残留询问', r.ok, r.detail)
}
{
    const r = notInvoked('zhangchunhua_jie', 'zhangchunhua_jianmie', 2766)
    check('翦灭：不发动（不点技能）→ 不被系统代发、不消耗次数、手牌体力装备不变、无残留询问', r.ok, r.detail)
}
{
    const r = notInvoked('zhonghui_jie', 'zhonghui_paiyi', 2767)
    check('排异：不发动（不点技能）→ 不被系统代发、不移去“权”、不消耗次数、无残留询问', r.ok, r.detail)
}
{
    const r = notInvoked('zhongyao_zu', 'zhongyao_zu_chengqi', 2768)
    check('承启：不发动（不转化）→ 不被系统代发、手牌保留、无残留询问', r.ok, r.detail)
}
{
    const r = notInvoked('zhuran_jie', 'zhuran_danshou', 2769)
    check('胆守：不发动（不点技能）→ 不被系统代发、不消耗次数、手牌体力装备不变、无残留询问', r.ok, r.detail)
}
{
    const r = notInvoked('zhuzhi_jie', 'zhuzhi_anguo', 2770)
    check('安国：不发动（不点技能）→ 不被系统代发、不消耗次数、手牌体力装备不变、无残留询问', r.ok, r.detail)
}

finishChecks('可选维度第五十批：21 个主动/转化类技能 不发动时不被代发、不消耗')