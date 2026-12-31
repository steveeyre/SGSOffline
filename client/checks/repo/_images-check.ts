/**
 * 原画资源检查：public/generals 统一 webp，且映射不得指向不存在的文件。
 *
 * 目录里混着 png/jpg 时浏览器不会报错，单文件构建也能按文件头猜 MIME，所以格式不统一
 * 长期没人发现；映射写错文件名则更隐蔽——`liushan_jie.webp` 在 jpg→webp 那次改名后
 * 就不存在了，界刘禅一直没图，直到逐条核对才暴露。
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { BasicCardName, CardSuit, EquipmentCardName, TrickCardName } from 'sgsoffline-shared'
import { GENERAL_IMAGE } from '../../src/data/generalImages'
import { GENERAL_ART_FALLBACK } from '../../src/data/generalArtFallbacks'
import { CARD_IMAGE, HORSE_IMAGE, cardImageOf, horseKey } from '../../src/data/cardImages'
import { check, finishChecks } from '../harness'

const dir = join(process.cwd(), 'public', 'generals')
const files = new Set(readdirSync(dir).filter((f) => statSync(join(dir, f)).isFile()))
const entries = Object.entries(GENERAL_IMAGE)

const nonWebpRef = entries.filter(([, p]) => !p.endsWith('.webp'))
check('原画映射统一指向 webp', nonWebpRef.length === 0, nonWebpRef.map(([k, p]) => `${k} -> ${p}`))

const missing = entries.filter(([, p]) => !files.has(p.split('/').pop()!))
check('原画映射指向的文件都存在', missing.length === 0, missing.map(([k, p]) => `${k} -> ${p}`))

const stray = [...files].filter((f) => !f.endsWith('.webp'))
check('原画目录只保留 webp', stray.length === 0, stray)

// ── 共用原画登记 ──
// 「映射指向的文件存在」只保证不裂图，不能保证这名武将有自己的一张图：
// 变体/SP 直接指回本体图时它同样通过。所以在 generalArtFallbacks 里显式登记，
// 新增武将若既没配图也没登记，这里会红。
// 文件名必须严格等于武将 id：历史遗留的 jiangwan-jing.webp / zhangyi-jing.webp 已改名成
// 下划线形式，这里不再做 -/ 归一化，今后再出现连字符命名会直接红。
const artKey = (p: string) => p.split('/').pop()!.replace(/\.webp$/, '')
const hyphenNamed = [...files].filter((f) => artKey(f).includes('-'))
check('原画文件名不使用连字符（统一 <id>.webp）', hyphenNamed.length === 0, hyphenNamed)
const fallbacks = entries.filter(([id, p]) => artKey(p) !== id)
const unregistered = fallbacks
    .filter(([id, p]) => GENERAL_ART_FALLBACK[id] !== artKey(p))
    .map(([id, p]) => `${id} -> ${p}`)
check('非专属原画都登记在共用表（新增武将忘配图会红）', unregistered.length === 0, unregistered)

const fallbackKeys = Object.keys(GENERAL_ART_FALLBACK)
const staleRegistry = fallbackKeys.filter((id) => {
    const path = GENERAL_IMAGE[id]
    if (!path) return true
    return artKey(path) !== GENERAL_ART_FALLBACK[id] || GENERAL_ART_FALLBACK[id] === id
})
check('共用表没有失效条目（已在图里配自己的或已被删）', staleRegistry.length === 0, staleRegistry)

const fallbackTargetsMissing = fallbackKeys
    .filter((id) => !files.has(`${GENERAL_ART_FALLBACK[id]}.webp`))
    .map((id) => `${id} -> ${GENERAL_ART_FALLBACK[id]}`)
check('共用表的目标文件都存在', fallbackTargetsMissing.length === 0, fallbackTargetsMissing)

// 既不是任何武将的专属图、也不是共用表目标的 webp：多半是名字下错（把「界丁奉」存成 dingfeng_xing）
// 或补图时存重了。它不会被任何地方引用，但会让人误以为这名武将有图，也让目录里长期堆残骸。
// 例外只放「武将还没实装、原画先落位」的图：实装那天从这张表删掉、再补 `GENERAL_IMAGE` 条目，
// 否则这张表就会退化成残骸收容所。
/** 有图但武将尚未实装时的白名单；谋周瑜 / SP诸葛亮已实装接线，现留谋黄权（原画先落位） */
const PENDING_GENERAL_ART: ReadonlySet<string> = new Set<string>(['guanyu_shan', 'lvmeng_shan', 'niufu'])
const knownArt = new Set<string>([...entries.map(([id]) => id), ...Object.values(GENERAL_ART_FALLBACK)])
const orphanArt = [...files]
    .filter((f) => f.endsWith('.webp') && !knownArt.has(artKey(f)) && !PENDING_GENERAL_ART.has(artKey(f)))
check('原画目录没有对不上武将的孤立文件', orphanArt.length === 0, orphanArt)

// ── 牌面插画映射 ──
// 素材本体不入库（.gitignore），所以文件存在性只在本地有 image/card 时检查；
// 牌名与路径形状任何环境都校验，防止改名后静默无图。
const allCardNames = [
    ...Object.values(BasicCardName),
    ...Object.values(TrickCardName),
    ...Object.values(EquipmentCardName),
]
const validNames = new Set<string>(allCardNames)
const artEntries = Object.entries(CARD_IMAGE)

const badKeys = artEntries.filter(([name]) => !validNames.has(name)).map(([name]) => name)
check('牌面插画映射的牌名都存在', badKeys.length === 0, badKeys)

const artRequired = allCardNames.filter((name) => name !== EquipmentCardName.PLUS_HORSE && name !== EquipmentCardName.MINUS_HORSE)
const artMissing = artRequired.filter((name) => !CARD_IMAGE[name])
check('基本牌/锦囊/装备插画齐全（±1 马单列）', artMissing.length === 0, artMissing)

// ±1 马：同一个牌名对应多张不同坐骑，按「牌名|花色|点数」映射（与牌堆里的坐骑条目一一对应）
const expectedHorses = [
    horseKey(EquipmentCardName.MINUS_HORSE, CardSuit.HEART, 5),      // 赤兔
    horseKey(EquipmentCardName.MINUS_HORSE, CardSuit.SPADE, 13),     // 大宛
    horseKey(EquipmentCardName.MINUS_HORSE, CardSuit.DIAMOND, 13),   // 紫骍
    horseKey(EquipmentCardName.PLUS_HORSE, CardSuit.CLUB, 5),        // 的卢
    horseKey(EquipmentCardName.PLUS_HORSE, CardSuit.SPADE, 5),       // 绝影
    horseKey(EquipmentCardName.PLUS_HORSE, CardSuit.DIAMOND, 13),    // 骅骝
    horseKey(EquipmentCardName.PLUS_HORSE, CardSuit.HEART, 13),      // 爪黄飞电
]
const horseMissing = expectedHorses.filter((k) => !HORSE_IMAGE[k])
check('±1 马插画覆盖牌堆里的 7 张坐骑', horseMissing.length === 0, horseMissing)
check('±1 马插画按花色点数区分',
    cardImageOf(EquipmentCardName.MINUS_HORSE, CardSuit.HEART, 5) === '/image/card/colorful_version/chitu.jpg'
    && cardImageOf(EquipmentCardName.PLUS_HORSE, CardSuit.HEART, 13) === '/image/card/colorful_version/zhuahuangfeidian.jpg'
    && cardImageOf(EquipmentCardName.PLUS_HORSE) === undefined)

const horseEntries = Object.entries(HORSE_IMAGE)
const allArtEntries = [...artEntries, ...horseEntries]
// 全彩版放在 /image/card/colorful_version/ 子目录，其余仍是 /image/card/*.jpg
// 宝物牌用作者提供的手牌卡图，其中木牛流马是 png（其余仍是 jpg）
const badPaths = allArtEntries
    .filter(([, p]) => !/^\/image\/card\/(?:colorful_version\/)?[^/]+\.(?:jpg|png)$/.test(p))
    .map(([k, p]) => `${k} -> ${p}`)
check('牌面插画路径形如 /image/card[/colorful_version]/*.jpg|png', badPaths.length === 0, badPaths)

const cardDir = join(process.cwd(), 'public', 'image', 'card')
if (existsSync(cardDir)) {
    const artFilesMissing = allArtEntries
        .filter(([, p]) => !existsSync(join(cardDir, p.replace('/image/card/', ''))))
        .map(([k, p]) => `${k} -> ${p}`)
    check('牌面插画映射指向的文件都存在', artFilesMissing.length === 0, artFilesMissing)
    console.log(`\n牌面插画映射 ${allArtEntries.length} 条`)
}

console.log(`\n原画映射 ${entries.length} 条，目录文件 ${files.size} 个`)

// ── 对局/选将界面引用的 OL UI 素材 ──
// public/image/ui/sgsol 曾按“冗余参考素材”整目录清理，但源码仍在引用其中的装备类型图标、
// 判定图标、座位底板等，导致对局里成片破图。这里按源码里的实际引用逐条核对文件存在，
// 以后清理素材时再误删会直接红。
function collectFiles(root: string, re: RegExp): string[] {
    const out: string[] = []
    for (const ent of readdirSync(root, { withFileTypes: true })) {
        const p = join(root, ent.name)
        if (ent.isDirectory()) out.push(...collectFiles(p, re))
        else if (re.test(ent.name)) out.push(p)
    }
    return out
}
const uiRefs = new Set<string>()
for (const file of collectFiles(join(process.cwd(), 'src'), /\.(?:tsx?|css)$/)) {
    const text = readFileSync(file, 'utf8')
    for (const m of text.matchAll(/\/image\/ui\/sgsol\/[A-Za-z0-9_./-]+\.(?:png|jpe?g|webp|gif|svg)/g)) uiRefs.add(m[0])
}
const missingUiRefs = [...uiRefs].sort().filter((ref) => !existsSync(join(process.cwd(), 'public', ref)))
check('源码引用的 OL UI 素材（/image/ui/sgsol）都存在', missingUiRefs.length === 0, missingUiRefs)
console.log(`OL UI 引用 ${uiRefs.size} 条`)

finishChecks('原画资源检查')

