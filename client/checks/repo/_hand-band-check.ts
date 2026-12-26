/**
 * 底边带检查：视角卡 / 手牌区 / 操作坞三处「布局契约」。
 *
 * 背景（20261210_111230 截图，斗地主种子 1798779873，许劭为地主）：
 *
 * 1. 询问条（操作坞）定位在 `bottom:190px`，压住了下排武将卡的装备栏——它本是浮层，
 *    而底边带只有 ~216px 高，任何浮在牌桌上方的东西都会盖到牌。
 *    现在它进 `.hand-tools` 与「整理手牌」并排，必须保持 `position: static`；
 *    谁把它改回 `absolute`，这条断言会先失败。
 * 2. 视角卡上的体力原来是 CSS 画的菱形（`.hp-gem` 带 `rotate(45deg)`）。换成勾玉素材后，
 *    只要那条 transform 还在，勾玉会被转 45° 斜着显示；素材编号也必须走 `magatamas`。
 * 3. 手牌区底部原本留 10px，牌悬在下边沿上方。牌桌底部是视觉基线，牌要压在上面。
 *
 * 这三条都是「删一行 CSS 就会退化、但构建与 tsc 都不报错」的类型，所以钉在这里。
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { check, finishChecks } from '../harness'
import { readGamePageCss } from './_page-css'

const root = process.cwd()
const read = (...parts: string[]) => readFileSync(join(root, 'src', ...parts), 'utf8')

const pageCss = readGamePageCss()
const displayParts = read('pages', 'game', 'display-parts.tsx')

/** 取某条规则块（首个匹配）的声明体 */
const ruleBody = (selector: string): string => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`).exec(pageCss)?.[1] ?? ''
}

// ① 操作坞必须在流内：`position: static`，且没有 bottom/left 那套浮层坐标
const dockBody = ruleBody('.hand-tools .action-btns.action-dock')
check(
    '询问条在工具行内（不再浮在牌桌上方压装备栏）',
    /position:\s*static/.test(dockBody) && !/bottom:\s*\d/.test(dockBody),
    '`.hand-tools .action-btns.action-dock` 必须是 position: static；浮层定位会重新盖住下排武将卡'
)

// ② 勾玉是素材，不是 CSS 菱形
const gemBody = ruleBody('.hp-gem')
check(
    '体力用勾玉素材（不是 CSS 菱形）',
    !/rotate\(45deg\)/.test(gemBody)
        && displayParts.includes('/image/system/magatamas')
        && !/border-radius:\s*50% 50% 50% 0/.test(gemBody),
    '`.hp-gem` 残留菱形画法或 HpGems 没走 magatamas 素材时，勾玉会被转 45° 或整块消失'
)

// ③ 手牌贴底
const cardsBody = ruleBody('.hand-cards')
const mainBody = ruleBody('.hand-main')
check(
    '手牌底沿贴住手牌区下边沿',
    /align-items:\s*flex-end/.test(cardsBody)
        && /padding:\s*8px 16px 0;/.test(mainBody),
    '`.hand-cards` 需要 align-items: flex-end，`.hand-main` 底部 padding 必须为 0'
)

// ④ 勾玉颜色按「当前体力 / 上限」的比例取档，不按绝对点数
check(
    '勾玉颜色按血量比例分档',
    /magatamaLevelOf/.test(displayParts)
        && /hp\s*\/\s*maxHp/.test(displayParts)
        && /0\.75/.test(displayParts) && /0\.6/.test(displayParts) && /0\.4/.test(displayParts)
        && /magatamaSrc\(magatamaLevelOf\(hp, maxHp\)\)/.test(displayParts),
    'HpGems 必须用 magatamaLevelOf(hp,maxHp) 按比例取色（满血绿 / ≥3/4 浅绿 / ≥3/5 黄 / ≥2/5 橙 / 更少朱）；' +
    '改回按绝对点数会让 3/5 与 4/5 在不同上限的武将身上读出矛盾的颜色'
)

// ⑤ 技能确认只问一句「是否发动【X】」+ 确定 / 取消
// 旧版两处都写「激活中」（action-guide 一整行说明书 + play-dock 的「{名字} 激活中」），
// 同一件事说两遍，还夹着「选牌/选目标后点确认发动，Esc 取消」的操作说明。
const playDock = read('pages', 'game', 'dock', 'respond', 'play-dock.tsx')
const actionGuide = read('pages', 'game', 'dock', 'respond', 'action-guide.tsx')
check(
    '技能确认：一句「是否发动【X】」+ 确定 / 取消',
    playDock.includes('是否发动【')
        && playDock.includes('>确定<')
        && !playDock.includes('>确认发动<')
        && !/\{displayName\}\s*激活中/.test(playDock)
        && !/激活中/.test(actionGuide)
        && /activeSkillId\) return null/.test(actionGuide),
    'play-dock 必须渲染「是否发动【X】」+「确定」「取消」，且不再出现「确认发动 / {名字} 激活中」；' +
    'action-guide 在同一状态下 return null，否则这句话会出现两遍'
)

// ⑥ 操作坞按钮是底边带上的主按钮：比「整理手牌」大一档，并且整组居中
const dockBtnBody = ruleBody('.hand-tools .action-btns.action-dock .btn')
const dockWrapBody = ruleBody('.hand-tools-dock')
check(
    '操作坞按钮放大且居中',
    /min-height:\s*38px/.test(dockBtnBody)
        && /font-size:\s*var\(--text-16\)/.test(dockBtnBody)
        && /margin-left:\s*auto/.test(dockWrapBody)
        && /margin-right:\s*auto/.test(dockWrapBody),
    '`.hand-tools .action-btns.action-dock .btn` 需要 min-height 38px 与 --text-16；' +
    '`.hand-tools-dock` 左右都要 auto，否则按钮组会贴右边缘'
)

finishChecks('底边带布局检查')
