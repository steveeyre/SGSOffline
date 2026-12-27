/**
 * 语音与特效素材检查：素材本体不入库（.gitignore），映射与候选路径任何环境都校验；
 * 文件存在性只在本地有对应目录时检查，避免干净克隆误报。
 *
 * 这里守的是两类「改名后静默失声/无图」：
 *  - 出牌语音按 QS 牌 id 命名，牌面插画映射改名后语音会跟着断；
 *  - 技能语音按变体前缀探测，基 id 或前缀顺序写错会永远命中不到。
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { EquipmentCardName } from 'sgsoffline-shared'
import { CARD_IMAGE, SILENT_CARD_NAMES } from '../../src/data/cardImages'
import {
    cardVoiceId,
    cardVoicePaths,
    deathVoicePaths,
    equipVoicePaths,
    isEquipCard,
    recastVoicePaths,
    skillVoiceCandidates,
    winVoicePaths,
} from '../../src/audio/voice'
import { HIT_TEXTURE } from '../../src/fx/hit-textures'
import {
    CARD_CLIPS, DELAYED_EFFECT, DAMAGE_CLIP, DEATH_CLIP, EQUIP_LAND, FIRE_BOOM, FIRE_BURST, FIRST_BLOOD,
    JUDGE_BAD, JUDGE_GOOD, JUDGE_LOSE, JUDGE_WIN, KILL_FLASH, KILL_INK, KILL_PLATE, KILL_WORD,
    NULLIFY_CLIP, REVIVE_CLIP, WEAPON_CLIPS, cardIdOfDisplayName, isEquipmentId,
} from '../../src/fx/effect-clips'
import { check, finishChecks } from '../harness'

const audioDir = join(process.cwd(), 'public', 'audio')
const imageDir = join(process.cwd(), 'public', 'image', 'system')

// ── 技能语音候选 ──
const samples: Array<{ generalId: string; skillId: string; expect: string }> = [
    { generalId: 'caocao', skillId: 'caocao_jianxiong', expect: 'skill/jianxiong1.ogg' },
    { generalId: 'caocao_jie', skillId: 'caocao_jie_jianxiong', expect: 'skill/tenyearjianxiong1.ogg' },
    { generalId: 'xiahoudun_mou', skillId: 'xiahoudun_mou_ganglie', expect: 'skill/mobilemouganglie1.ogg' },
]
const badFirst = samples
    .filter(({ generalId, skillId, expect }) => skillVoiceCandidates(generalId, skillId)[0] !== expect)
    .map(({ generalId, skillId }) => `${generalId} ${skillId} -> ${skillVoiceCandidates(generalId, skillId)[0]}`)
check('技能语音候选优先命中对应变体包', badFirst.length === 0, badFirst)
check('技能 id 与素材拼音不一致时走手工别名',
    skillVoiceCandidates('sunluban_jie', 'sunluban_jie_zengling').includes('skill/tenyearzenhui1.ogg')
    && skillVoiceCandidates('xizheng', 'xizheng_wenkan').includes('skill/ny_tenth_wencan1.ogg'),
    [skillVoiceCandidates('sunluban_jie', 'sunluban_jie_zengling').slice(0, 4),
        skillVoiceCandidates('xizheng', 'xizheng_wenkan').slice(0, 4)])
check('图射（射读 yì）技能 id 走语音素材别名',
    skillVoiceCandidates('liuyan', 'liuyan_tuyi').includes('skill/tushe1.ogg'),
    skillVoiceCandidates('liuyan', 'liuyan_tuyi').slice(0, 8))
check('官方补全技能语音可按完整 skillId 精确命中',
    skillVoiceCandidates('lukang_zu', 'lukang_zu_xiubei').includes('skill/lukang_zu_xiubei1.mp3'),
    skillVoiceCandidates('lukang_zu', 'lukang_zu_xiubei').slice(-8))

const badShape = samples
    .flatMap(({ generalId, skillId }) => skillVoiceCandidates(generalId, skillId))
    .filter((path) => !path.startsWith('skill/') || !/\.(ogg|mp3)$/.test(path))
check('技能语音候选是相对 audio/skill/*.ogg|*.mp3 的 id（拼路径由 audioUrl 负责）', badShape.length === 0, [...new Set(badShape)])

if (existsSync(audioDir)) {
    const skillFiles = new Set(readdirSync(join(audioDir, 'skill')))
    const sampleMissing = samples
        .map(({ expect }) => expect.split('/').pop()!)
        .filter((file) => !skillFiles.has(file))
    check('示例技能语音文件存在', sampleMissing.length === 0, sampleMissing)

    // ── 出牌语音：所有基本牌/锦囊按 QS 牌 id 命名，男女声各一份 ──
    const maleFiles = new Set(readdirSync(join(audioDir, 'card', 'male')))
    const femaleFiles = new Set(readdirSync(join(audioDir, 'card', 'female')))
    const cardMissing: string[] = []
    for (const name of Object.keys(CARD_IMAGE)) {
        if (isEquipCard(name) || SILENT_CARD_NAMES.has(name)) continue
        for (const [gender, files] of [['male', maleFiles], ['female', femaleFiles]] as const) {
            const path = cardVoicePaths(gender, name)[0]
            if (!path || !files.has(path.split('/').pop()!)) cardMissing.push(`${gender}:${name}`)
        }
    }
    check('出牌语音男女声覆盖所有基本牌/锦囊', cardMissing.length === 0, cardMissing)

    // ── 装备音：含 QS 装备 id 与 ±1 马共用的 horse ──
    const equipMissing = Object.values(EquipmentCardName).filter((name) => {
        const path = equipVoicePaths(name)[0]
        return !path || !existsSync(join(audioDir, path.replace(/^\/audio\//, '')))
    })
    check('装备音覆盖所有装备（±1 马回退 horse）', equipMissing.length === 0, equipMissing)

    const cardIdMissing = Object.keys(CARD_IMAGE).filter((name) => !isEquipCard(name) && !SILENT_CARD_NAMES.has(name) && !cardVoiceId(name))
    check('出牌语音牌 id 可从牌面插画映射取得', cardIdMissing.length === 0, cardIdMissing)

    // ── 重铸语音：走 @recast.ogg，不能复用被重铸牌（如铁索连环）的牌名台词 ──
    for (const gender of ['male', 'female'] as const) {
        const path = recastVoicePaths(gender)[0]
        const file = path?.split('/').pop()
        check(`重铸语音指向 ${gender} 版 @recast.ogg`, path === `card/${gender}/@recast.ogg`
            && !!file && (gender === 'male' ? maleFiles : femaleFiles).has(file), [path])
    }
    check('重铸语音与铁索连环牌名语音不是同一句',
        recastVoicePaths('male')[0] !== cardVoicePaths('male', '铁索连环')[0],
        [recastVoicePaths('male')[0], cardVoicePaths('male', '铁索连环')[0]])
}

// ── 阵亡 / 胜利台词：优先取同名文件；缺失时按同角色变体前缀 / 本体回退，
//    变体素材常按扩展包前缀命名（tenyear_、xing_、mobilemou_、spsunquan），
//    但不同角色（神郭嘉 ≠ 郭嘉）不能互相借用 ──
check('阵亡台词优先取 death/<generalId>.ogg',
    deathVoicePaths('caocao')[0] === 'death/caocao.ogg', deathVoicePaths('caocao'))
check('胜利台词优先取 win/<generalId>.ogg',
    winVoicePaths('caocao')[0] === 'win/caocao.ogg', winVoicePaths('caocao'))
check('阵亡台词支持同角色变体前缀回退',
    deathVoicePaths('xuhuang_xing').includes('death/xing_xuhuang.ogg')
    && deathVoicePaths('guyong_jie').includes('death/tenyear_guyong.ogg')
    && deathVoicePaths('zhaoyun_jing').includes('death/zhaoyun.ogg'),
    [deathVoicePaths('xuhuang_xing'), deathVoicePaths('guyong_jie'), deathVoicePaths('zhaoyun_jing')])
check('胜利台词支持同角色变体前缀回退且不跨角色借用',
    winVoicePaths('caomao_sp').includes('win/mobile_caomao.ogg')
    && !winVoicePaths('guojia').includes('win/shenguojia.ogg'),
    [winVoicePaths('caomao_sp'), winVoicePaths('guojia')])
check('阵亡/胜利台词拒绝非法武将 id',
    deathVoicePaths('../../etc/passwd').length === 0 && winVoicePaths('ZhugeJin').length === 0
    && deathVoicePaths('').length === 0,
    [deathVoicePaths('../../etc/passwd'), winVoicePaths('ZhugeJin'), deathVoicePaths('')])

if (existsSync(join(audioDir, 'death'))) {
    check('阵亡台词文件存在（样例 caocao）',
        existsSync(join(audioDir, deathVoicePaths('caocao')[0])))
}
if (existsSync(join(audioDir, 'win'))) {
    check('胜利台词文件存在（样例 caocao）',
        existsSync(join(audioDir, winVoicePaths('caocao')[0])))
}

// 素材在库不等于接线：阵亡台词很早就躺在 death/ 里，代码里却一次都没引用过。
// 这里守「事件 → 语音」这条边，防止再接一次又漏掉（阵亡取 targets，不是 actor）。
const useVoiceSrc = readFileSync(join(process.cwd(), 'src', 'pages', 'game', 'use-voice.ts'), 'utf8')
const gameOverSrc = readFileSync(join(process.cwd(), 'src', 'pages', 'GameOverPage.tsx'), 'utf8')
check('阵亡事件驱动阵亡台词（取 targets 里的阵亡者）',
    useVoiceSrc.includes('playDeathVoice') && useVoiceSrc.includes("kind === 'death'")
    && useVoiceSrc.includes('event.targets'), 'use-voice 未接 playDeathVoice')
check('结算页胜利时播胜方台词',
    gameOverSrc.includes('playWinVoice'), 'GameOverPage 未接 playWinVoice')

    // ── 装备落桌：装备没有正中帧，卡槽高亮要贴在用牌者自己的装备条上 ──
    check('装备 id 判定与装备牌枚举一致',
        isEquipmentId('crossbow') && isEquipmentId('nioh_shield') && isEquipmentId('plus_horse')
        && !isEquipmentId('attack') && !isEquipmentId(undefined))
    check('装备落桌帧用 equipborder（12 帧）',
        EQUIP_LAND.dir === 'equipborder' && EQUIP_LAND.frames === 12)
    const playFxSrc = readFileSync(join(process.cwd(), 'src', 'pages', 'game', 'use-play-fx.ts'), 'utf8')
    check('装备落桌接到装备条上（use-play-fx 用 EQUIP_LAND + general-equip-zone）',
        playFxSrc.includes('EQUIP_LAND') && playFxSrc.includes('general-equip-zone'),
        'use-play-fx 未把卡槽高亮贴到装备区')

    // ── 爬塔扩展锦囊：素材库没有逐帧，但中文名反查必须先齐，
    //    否则补帧那天日志兜底路径仍然认不出这几张 ──
    const rogueTricks: Array<[string, string]> = [
        ['洞烛先机', 'candle'], ['逐近弃远', 'near_far'], ['兵临城下', 'binglin'], ['出其不意', 'chuyi'],
        ['树上开花', 'shushang'], ['趁火打劫', 'chenhuo'], ['推心置腹', 'tuixin'],
    ]
    const badTrick = rogueTricks.filter(([name, id]) => cardIdOfDisplayName(name) !== id)
    check('爬塔 7 张扩展锦囊可从中文名反查到牌 id', badTrick.length === 0, badTrick)

    // ── 防具「无效」：素材是 skill_nullify（书法「无效」15 帧），
    //    挂在被打的目标身上；引擎发 nullify 事件、界面消费，两边都要在 ──
    check('「无效」帧用 skill_nullify（15 帧）',
        NULLIFY_CLIP.dir === 'skill_nullify' && NULLIFY_CLIP.frames === 15,
        `${NULLIFY_CLIP.dir}/${NULLIFY_CLIP.frames}`)
    check('「无效」接到被打的目标身上（use-play-fx 消费 nullify 事件）',
        playFxSrc.includes('NULLIFY_CLIP') && playFxSrc.includes("kind === 'nullify'"),
        'use-play-fx 未接 nullify 事件')
    const respondSrc = readFileSync(join(process.cwd(), 'src', 'engine', 'game-actions', 'card-play.ts'), 'utf8')
    check('防具判定点发 nullify 事件（藤甲 / 仁王盾）',
        (respondSrc.match(/noteArmorNullify\(/g) ?? []).length >= 2,
        '藤甲/仁王盾的「无效」判定没有发事件')

    // ── 命中贴图与弹窗边框 ──
const texturePaths = Object.values(HIT_TEXTURE)
const borderPath = '/image/system/border.png'
const badMediaShape = [...texturePaths, borderPath]
    .filter((path) => !path.startsWith('/image/system/') || !path.endsWith('.png'))
check('命中贴图/边框路径形如 /image/system/*.png', badMediaShape.length === 0, badMediaShape)

if (existsSync(imageDir)) {
    const imageMissing = [...texturePaths, borderPath]
        .map((path) => path.replace('/image/system/', ''))
        .filter((file) => !existsSync(join(imageDir, file)))
    check('命中贴图与弹窗边框文件存在', imageMissing.length === 0, imageMissing)
}

// ── 出牌特效帧：每组 `0.png` … `N-1.png` 必须齐全，帧数与目录名写错会静默不出动画 ──
type ClipShape = { dir: string; frames?: number; size: number; prefix?: string; files?: string[] }
const clipDefs = new Map<string, ClipShape>()
for (const def of [
    ...Object.values(CARD_CLIPS), ...Object.values(DELAYED_EFFECT), ...Object.values(WEAPON_CLIPS),
    ...Object.values(KILL_WORD),
    DAMAGE_CLIP, DEATH_CLIP, REVIVE_CLIP, KILL_PLATE, KILL_INK, KILL_FLASH, FIRST_BLOOD,
    JUDGE_GOOD, JUDGE_BAD, JUDGE_WIN, JUDGE_LOSE, FIRE_BOOM, FIRE_BURST, EQUIP_LAND, NULLIFY_CLIP,
]) {
    clipDefs.set(`${def.dir}#${def.prefix ?? ''}#${def.files?.join('|') ?? def.frames ?? 0}`, def)
}
const clipList = [...clipDefs.values()]
const clipFileNames = (def: ClipShape): string[] => def.files
    ?? Array.from({ length: def.frames ?? 0 }, (_, i) => `${def.prefix ?? ''}${i}.png`)
const badClipShape = clipList
    .filter((def) => !def.dir || (def.files ? def.files.length === 0 : !Number.isInteger(def.frames) || (def.frames ?? 0) <= 0) || def.size <= 0)
    .map((def) => def.dir)
check('出牌特效目录与帧数声明合法', badClipShape.length === 0, badClipShape)

// 武器帧的键必须是真的装备牌 id：写错一个字母，那把武器的攻杀就永远不出（而且不会报错）
const equipIds = new Set<string>(Object.values(EquipmentCardName))
const badWeaponKey = Object.keys(WEAPON_CLIPS).filter((id) => !equipIds.has(id))
check('武器攻杀帧的键是真实装备牌 id', badWeaponKey.length === 0, badWeaponKey)

const emotionDir = join(imageDir, 'emotion')
if (existsSync(emotionDir)) {
    const publicDir = join(process.cwd(), 'public')
    const missingFrames: string[] = []
    for (const def of clipList) {
        // 以 / 开头的 dir 是 public 下的绝对资源路径（combo 那类），其余都在 system/emotion
        const dir = def.dir.startsWith('/')
            ? join(publicDir, def.dir.replace(/^\//, ''))
            : join(emotionDir, def.dir)
        if (!existsSync(dir)) {
            missingFrames.push(`${def.dir}/（目录缺失）`)
            continue
        }
        for (const file of clipFileNames(def)) {
            if (!existsSync(join(dir, file))) missingFrames.push(`${def.dir}/${file}`)
        }
    }
    check('出牌特效帧文件齐全（0.png…N-1.png 或 files 列表）', missingFrames.length === 0, missingFrames.slice(0, 12))
}

// ── 单文件版素材路径：/image 不内联，必须复制到 html 旁并改写成相对路径，
//    否则双击 SGSOffline.html 时所有逐帧特效与牌面插画都会 404（且不报错）
const standaloneScript = readFileSync(join(process.cwd(), 'scripts', 'build-standalone.mjs'), 'utf8')
check('单文件版复制 image 素材并改写成相对路径',
    standaloneScript.includes('copyTree(distImage') && standaloneScript.includes('image/'))

// ── 背景音乐：界面不再播放 BGM（对局只保留音效与语音）。
//    曾经踩过 bgm.flac 缺失 + file:// 等不到 error 回退导致整局静音，现按需求直接去掉 BGM 入口。
const gamePageSrc = readFileSync(join(process.cwd(), 'src', 'pages', 'GamePage.tsx'), 'utf8')
check('界面不播放背景音乐（GamePage 无 BGM 入口）',
    !gamePageSrc.includes('system/BGM') && !gamePageSrc.includes('bgmRef') && !gamePageSrc.includes('new URL(\'bgm.flac\''),
    'GamePage 不应再创建背景音乐 Audio')

finishChecks('语音与特效素材检查')
