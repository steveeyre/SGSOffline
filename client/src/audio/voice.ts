/**
 * 武将语音：技能台词、出牌/响应语音、装备音。
 *
 * 素材按 QSanguosha 的 id 命名（见 public/audio/README.md），仓库不收录音频本体，
 * 因此这里不写死「谁有语音」，而是按候选路径逐个 HEAD 探测，命中第一句就播。
 * 单文件构建/素材未拷时全部探测失败，静音降级，不影响对局。
 */
import { EquipmentCardName } from 'sgsoffline-shared'
import { GRANTED_SKILL_DEFS, GENERALS, getGeneralById } from '../engine/generals'
import { getSettings } from '../engine/settings'
import { cardMediaIdOf } from '../data/cardImages'
import { probeAudio } from './sfx'
import { audioUrl } from './audio-source'

const SKILL_DIR = 'skill'
const CARD_DIR = 'card'
const EQUIP_DIR = 'equip'

const SKILL_VOLUME = 0.55
const CARD_VOLUME = 0.45
/** 阵亡 / 胜利台词与技能台词同档 */
const VOICE_VOLUME = 0.55

const EQUIP_NAMES = new Set<string>(Object.values(EquipmentCardName))

/** 技能显示名 → 技能 id（日志里的 skillName 是显示名，动效事件里才是 id） */
const SKILL_ID_BY_NAME = new Map<string, string>()
for (const general of GENERALS) {
    for (const skill of general.skills) {
        if (!SKILL_ID_BY_NAME.has(skill.name)) SKILL_ID_BY_NAME.set(skill.name, skill.id)
    }
}
for (const skill of GRANTED_SKILL_DEFS) {
    if (!SKILL_ID_BY_NAME.has(skill.name)) SKILL_ID_BY_NAME.set(skill.name, skill.id)
}

/** 技能引用可能是 id、可能是显示名；优先取该武将自己的同名技能，保证变体形态正确 */
export function resolveSkillId(generalId: string, skillRef: string): string {
    const own = getGeneralById(generalId)?.skills.find((s) => s.id === skillRef || s.name === skillRef)
    if (own) return own.id
    if (skillRef.includes('_')) return skillRef
    return SKILL_ID_BY_NAME.get(skillRef) ?? skillRef
}

/**
 * `<武将>[_jie|_jing|_mou|...]_<技能基名>` → 变体形态 + 基名。
 * 以实际 generalId 前缀为准；技能来自他人（评鉴/觉醒授予）时退到最后一个下划线段。
 */
function splitSkillId(generalId: string, skillId: string): { form?: string; base: string } {
    let rest = skillId
    if (rest.startsWith(`${generalId}_`)) rest = rest.slice(generalId.length + 1)
    else {
        const cut = rest.lastIndexOf('_')
        if (cut > 0) rest = rest.slice(cut + 1)
    }
    let form = /_(jie|jing|mou|sp|shen|zu|shi|xing|zhi)$/.exec(generalId)?.[1]
    const infix = /^(jie|jing|mou)_(.+)$/.exec(rest)
    if (infix) {
        form = infix[1]
        rest = infix[2]
    }
    return { form, base: rest }
}

/** 同名技能在不同扩展包的语音前缀；顺序即优先级 */
function prefixesOf(form: string | undefined): string[] {
    const first: string[] = []
    if (form === 'jie') first.push('tenyear', 'nos')
    else if (form === 'mou') first.push('mobilemou', 'mou')
    else if (form === 'sp') first.push('sp')
    return [...new Set([
        ...first,
        '',
        'nos',
        'tenyear',
        'mou',
        'mobilemou',
        'ol',
        'mobile',
        'sp',
    ])]
}

/** QS 语音：多句时 `<id>1.ogg`、`<id>2.ogg`；单句可能直接 `<id>.ogg` */
function withNumberVariants(id: string): string[] {
    return [`${id}1`, id, `${id}2`, `${id}3`]
}

/** 技能 id 与 QS 素材拼音不一致时的手工别名（技能文本与素材台词一致才登记） */
const SKILL_VOICE_ALIASES: Record<string, Array<{ base: string; prefixes?: string[] }>> = {
    zengling: [{ base: 'zenhui' }],
    wenkan: [{ base: 'wencan', prefixes: ['ny_tenth_'] }],
    tuyi: [{ base: 'tushe' }], // 图射（刘焉，射读 yì）：QS 素材名按常见读音写作 tushe
}

export function skillVoiceCandidates(generalId: string, skillRef: string): string[] {
    const skillId = resolveSkillId(generalId, skillRef)
    const { form, base } = splitSkillId(generalId, skillId)
    if (!/^[a-zA-Z0-9_]+$/.test(base)) return []
    const out: string[] = []
    // 只试前 4 个前缀：覆盖了 66% 的技能，ol/mobile 等冷门前缀的边际收益
    // 抵不上每条缺语音技能多发的十几个 HEAD 请求。
    const prefixes = prefixesOf(form).slice(0, 4)
    const variants: Array<{ base: string; prefixes: string[] }> = [
        { base, prefixes },
        ...(SKILL_VOICE_ALIASES[base] ?? []).map((alias) => ({
            base: alias.base,
            prefixes: alias.prefixes ?? prefixes,
        })),
    ]
    // 精确到 `skill/<技能 id><n>.mp3` 的官方补全文件（放在通用前缀之后，不改变已有首选命中）
    if (/^[a-zA-Z0-9_]+$/.test(skillId) && skillId !== base) {
        variants.push({ base: skillId, prefixes: [''] })
    }
    for (const variant of variants) {
        for (const prefix of variant.prefixes) {
            for (const name of withNumberVariants(`${prefix}${variant.base}`)) {
                // 同名 ogg 优先，缺失时回退到官方 OL 补全的 mp3
                out.push(`${SKILL_DIR}/${name}.ogg`, `${SKILL_DIR}/${name}.mp3`)
            }
        }
    }
    return [...new Set(out)]
}

/** 牌名 → QS 牌 id；语音按 QS id 命名，与全彩版插画的拼音文件名无关，取对照表 */
export function cardVoiceId(cardName: string): string | undefined {
    return cardMediaIdOf(cardName)
}

export function isEquipCard(cardName: string): boolean {
    return EQUIP_NAMES.has(cardName)
}

export function cardVoicePaths(gender: 'male' | 'female', cardName: string): string[] {
    const id = cardVoiceId(cardName)
    return id ? [`${CARD_DIR}/${gender}/${id}.ogg`] : []
}

/** 重铸（弃牌摸牌）用 QS 的 `@recast.ogg`，不播被重铸牌的牌名台词 */
export function recastVoicePaths(gender: 'male' | 'female'): string[] {
    return [`${CARD_DIR}/${gender}/@recast.ogg`]
}

/** 宝物牌没有专属装备音，统一回退到通用的装备音（与 ±1 马回退 horse 同一条口径） */
const TREASURE_NAMES: ReadonlySet<string> = new Set<string>([
    EquipmentCardName.MUNIU_LIUMA,
    EquipmentCardName.YUXI,
    EquipmentCardName.DINGLAN_PEARL,
    EquipmentCardName.LIULONG_CANJIA,
    EquipmentCardName.ZHAOGU_MIRROR,
])

export function equipVoicePaths(cardName: string): string[] {
    if (cardName === EquipmentCardName.PLUS_HORSE || cardName === EquipmentCardName.MINUS_HORSE) {
        return [`${CARD_DIR}/common/horse.ogg`]
    }
    if (TREASURE_NAMES.has(cardName)) return [`${CARD_DIR}/common/weapon.ogg`]
    const id = cardVoiceId(cardName)
    return id ? [`${EQUIP_DIR}/${id}.ogg`] : []
}

/**
 * 阵亡 / 胜利台词：QS 素材按武将 id 一将一句（`death/<generalId>.ogg`、`win/<generalId>.ogg`），
 * death 目录里另有 `bgm_*` 背景曲，这里只取武将 id 的那一份。
 * id 非法（路径分隔符、大写、空串）直接返回空候选，交给 playFirst 静默降级。
 */
const DEATH_DIR = 'death'
const WIN_DIR = 'win'
const GENERAL_ID_RE = /^[a-z0-9_]+$/

/**
 * QS / OL 素材里有不少语音按扩展包前缀命名（`tenyear_guyong`、`xing_xuhuang`、
 * `mobilemou_guojia`、`spsunquan`），而本地 generalId 把形态写在后缀。
 * 除了精确同名文件，再按「同角色」补一组变体前缀与本体回退；只用于阵亡/胜利，
 * 技能语音仍严格按技能 id 判定，避免拿别的技能凑。
 */
const VARIANT_SUFFIXES = new Set(['sp', 'xing', 'shen', 'mou', 'jie', 'zu', 'shi', 'jing', 'shu', 'shan'])
const VARIANT_PREFIXES: Record<string, string[]> = {
    sp: ['mobilesp_', 'sp_', 'sp', 'mobile_', 'mobile'],
    xing: ['xing_', 'xing'],
    shen: ['mobile_shen', 'mobile_shen_', 'shen_', 'shen'],
    mou: ['mobilemou_', 'thmou_', 'olmou_', 'mou_'],
    jie: ['tenyear_', 'oljie_', 'nos_', 'jie_'],
    zu: ['kezu_', 'zu_'],
    shi: ['bsshi_', 'mobilebs_', 'ol_', 'shi_', 'wis_'],
    shu: ['shu_'],
    shan: ['shan_'],
    jing: [],
}
const COMMON_VOICE_PREFIXES = ['ol_', 'mobile_', 'tenyear_', 'nos_', 'ny_10th_', 'th_']

function generalVoiceIds(generalId: string): string[] {
    if (!GENERAL_ID_RE.test(generalId)) return []
    const ids: string[] = []
    const add = (id: string) => {
        if (id !== generalId && GENERAL_ID_RE.test(id) && !ids.includes(id)) ids.push(id)
    }
    const cut = generalId.lastIndexOf('_')
    if (cut > 0) {
        const root = generalId.slice(0, cut)
        const suffix = generalId.slice(cut + 1)
        if (VARIANT_SUFFIXES.has(suffix)) {
            for (const prefix of VARIANT_PREFIXES[suffix] ?? []) add(`${prefix}${root}`)
            add(root)
        }
    }
    for (const prefix of COMMON_VOICE_PREFIXES) add(`${prefix}${generalId}`)
    return ids
}

function voicePaths(dir: string, generalId: string): string[] {
    if (!GENERAL_ID_RE.test(generalId)) return []
    return [generalId, ...generalVoiceIds(generalId)]
        .flatMap((id) => [`${dir}/${id}.ogg`, `${dir}/${id}.mp3`])
}

export function deathVoicePaths(generalId: string): string[] {
    return voicePaths(DEATH_DIR, generalId)
}

export function winVoicePaths(generalId: string): string[] {
    return voicePaths(WIN_DIR, generalId)
}

// ── 播放 ──────────────────────────────────────────────────────
// 单声道：新语音顶掉上一句，避免 AI 连续发动技能时叠成一片。

const audioCache = new Map<string, HTMLAudioElement>()
let active: HTMLAudioElement | null = null
let lastPath = ''
let lastAt = 0
let token = 0
/** 连续台词排队（最多 2 句）：普通语音不互相腰斩，关键台词插队时清空 */
const voiceQueue: { path: string; volume: number }[] = []
/** 重要台词（阵亡 / 胜利）播完前的保护窗：期间普通技能 / 出牌语音让路，不抢话 */
let highPriorityUntil = 0

function voiceOff(): boolean {
    const s = getSettings()
    return s.muted || s.voiceMuted
}

function startVoice(path: string, volume: number): void {
    if (voiceOff()) return
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    const vol = volume * (getSettings().voiceVolume ?? 1)
    // 当前有台词在播：普通拼接不抢断，排进队列等它说完
    if (active && !active.paused && !active.ended
        && Number.isFinite(active.duration) && active.duration > 0
        && active.currentTime < active.duration - 0.25) {
        if (voiceQueue.length < 2 && !voiceQueue.some((q) => q.path === path)) {
            voiceQueue.push({ path, volume })
        }
        return
    }
    if (path === lastPath && now - lastAt < 900) return
    lastPath = path
    lastAt = now

    if (active) {
        try { active.pause() } catch { /* 忽略：元素可能已被浏览器回收 */ }
        active = null
    }
    let el = audioCache.get(path)
    if (!el) {
        el = new Audio(audioUrl(path))
        el.preload = 'auto'
        audioCache.set(path, el)
    }
    el.volume = Math.max(0, Math.min(1, vol))
    el.onended = () => {
        if (active === el) active = null
        const next = voiceQueue.shift()
        if (next) startVoice(next.path, next.volume)
    }
    try {
        el.currentTime = 0
        void el.play().catch(() => {})
    } catch {
        return
    }
    active = el
}

async function playFirst(paths: string[], volume: number, priority: 'normal' | 'high' = 'normal'): Promise<void> {
    if (paths.length === 0 || voiceOff()) return
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (priority === 'normal' && now < highPriorityUntil) return
    const mine = ++token
    for (const path of paths) {
        const ok = await probeAudio(path)
        if (mine !== token) return
        if (!ok) continue
        if (priority === 'high') {
            highPriorityUntil = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + 2200
            voiceQueue.length = 0
        }
        startVoice(path, volume)
        return
    }
}

export function playSkillVoice(generalId: string, skillRef: string): void {
    void playFirst(skillVoiceCandidates(generalId, skillRef), SKILL_VOLUME)
}

export function playCardVoice(generalId: string, cardName: string): void {
    if (isEquipCard(cardName)) {
        playEquipVoice(cardName)
        return
    }
    const gender = getGeneralById(generalId)?.gender === 'female' ? 'female' : 'male'
    void playFirst(cardVoicePaths(gender, cardName), CARD_VOLUME)
}

/** 重铸语音：与牌名语音同音量、同去重规则 */
export function playRecastVoice(generalId: string): void {
    const gender = getGeneralById(generalId)?.gender === 'female' ? 'female' : 'male'
    void playFirst(recastVoicePaths(gender), CARD_VOLUME)
}

export function playEquipVoice(cardName: string): void {
    void playFirst(equipVoicePaths(cardName), CARD_VOLUME)
}

/** 觉醒台词：优先按觉醒后获得的技能取语音；没有对应素材时静默降级 */
export function playAwakenVoice(generalId: string, skillRef?: string): void {
    if (skillRef) {
        void playFirst(skillVoiceCandidates(generalId, skillRef), SKILL_VOLUME, 'high')
        return
    }
    void playFirst(skillVoiceCandidates(generalId, 'awaken'), SKILL_VOLUME, 'high')
}

export function playDeathVoice(generalId: string): void {
    void playFirst(deathVoicePaths(generalId), VOICE_VOLUME, 'high')
}

export function playWinVoice(generalId: string): void {
    void playFirst(winVoicePaths(generalId), VOICE_VOLUME, 'high')
}
