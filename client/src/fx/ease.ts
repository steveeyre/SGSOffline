/**
 * 动效节奏表：与 `styles/tokens.css` 的 `--t0..--t9` / `--ease-*` 一一对应。
 *
 * 为什么要有两份：CSS 里的 var() 拿不到 JS，WAAPI 也不接受 var()，
 * 所以 JS 侧只能复制一份数值；正确性由 `checks/repo/_design-token-check.ts`
 * 的「ease.ts 与 tokens.css 同源」断言守护——改一边不改另一边会直接失败。
 */

/** 时长（毫秒）：交互 6 档 + 长时 4 档 */
export const T = {
    t0: 90,
    t1: 140,
    t2: 220,
    t3: 320,
    t4: 480,
    t5: 650,
    t6: 900,
    t7: 1300,
    t8: 1800,
    t9: 2600,
} as const

/** 界面级动效里常用的几个名字，免得满屏写 T.t3 */
export const DUR = {
    card: T.t3,
    gather: T.t2,
    lineGrow: T.t3,
    lineHold: T.t6,
    lineRetract: T.t2,
    float: T.t5,
    gem: T.t2,
} as const

/** 曲线：与 tokens.css 的 --ease-out / --ease-spring / --ease-inout 同值 */
export const EASE = {
    /** 发牌/入场：快出慢收 */
    deal: 'cubic-bezier(0.22, 1, 0.36, 1)',
    /** 位移：接近匀减速 */
    move: 'cubic-bezier(0.4, 0, 0.2, 1)',
    /** 收尾 */
    out: 'ease-out',
} as const
