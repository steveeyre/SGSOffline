import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react'
import { DUR, EASE } from './ease'
import { fxEnabled, play, wait } from './track'
import { createCanvasFx, type CanvasFx } from './canvas-fx'
import { resetFxTimeline, runFx } from './timeline'
import type { Pt } from './measure'

export type LineTone = 'slash' | 'trick' | 'skill' | 'equip' | 'negate'
export type TextTone = 'damage' | 'heal' | 'armor' | 'buff'

/** 引导线配色 → 飞行牌的牌框贴图。
    写成静态字面量：单文件构建要把 `/cards/*.svg` 逐个替换成 data URI。 */
const FLY_SKIN: Record<LineTone, string> = {
    slash: "url('/cards/frame-basic.svg')",
    trick: "url('/cards/frame-trick.svg')",
    skill: "url('/cards/frame-delayed.svg')",
    equip: "url('/cards/frame-equip.svg')",
    negate: "url('/cards/frame-trick.svg')",
}

export type FxHandle = {
    /** 动效层的根节点，用作坐标原点 */
    root: () => HTMLDivElement | null
    /** 出牌/技能一整组：引导线 + 飞牌 + 名字标签，走调度队列 */
    cast: (opts: { from: Pt; to: Pt; tone: LineTone; label: string }) => void
    flyCard: (opts: { from: Pt; to: Pt; label: string; sub?: string; delay?: number; tone?: LineTone; card?: HTMLElement | null }) => Promise<void>
    drawLine: (opts: { from: Pt; to: Pt; tone: LineTone; label?: string }) => Promise<void>
    floatText: (at: Pt, text: string, tone: TextTone) => void
    /** 单次命中：冲击波 + 火星，用于普通伤害 */
    hit: (at: Pt, tone?: 'damage' | 'heal') => void
    /** 击杀/连斩/无双：向目标劈出刀光并震出命中特效 */
    killStrike: (opts: { from?: Pt | null; at: Pt; label?: string; tone?: 'kill' | 'wushuang' }) => Promise<void>
    /** 【无懈可击】：冷青贯穿光带 + 飞牌；反制无懈（counter）再加全屏闪白、震屏与「反制」大字 */
    negateCast: (opts: { from: Pt; to: Pt; counter: boolean }) => Promise<void>
}

export const FxLayer = forwardRef<FxHandle, Record<string, unknown>>(function FxLayer(_props, ref) {
    const rootRef = useRef<HTMLDivElement | null>(null)
    const nodesRef = useRef<HTMLDivElement | null>(null)
    const engineRef = useRef<CanvasFx | null>(null)

    // canvas 层只在挂载期创建一次；卸载时一并断掉 rAF 与 ResizeObserver
    useEffect(() => {
        const host = rootRef.current
        if (!host) return
        const engine = createCanvasFx(host)
        engineRef.current = engine
        return () => {
            resetFxTimeline()
            engine.dispose()
            engineRef.current = null
        }
    }, [])

    /** 震屏：只推阵营行与手牌区，避让 .game-main 下的固定定位元素 */
    const shakeScene = useCallback((amp: number, ms: number) => {
        if (amp <= 0) return
        const scene = rootRef.current?.closest('.game-main')
        if (!scene) return
        const targets = scene.querySelectorAll<HTMLElement>('.generals-row, .hand-area')
        for (const el of targets) {
            el.animate([
                { transform: 'translate(0, 0)' },
                { transform: `translate(${-amp}px, ${amp * 0.45}px)` },
                { transform: `translate(${amp * 0.85}px, ${-amp * 0.35}px)` },
                { transform: `translate(${-amp * 0.45}px, ${amp * 0.2}px)` },
                { transform: 'translate(0, 0)' },
            ], { duration: ms, easing: 'ease-out' })
        }
    }, [])

    /** 飞牌本体：不排队，摸牌时多张牌要能同时错峰飞出 */
    const flyCard = useCallback(async ({ from, to, label, sub, delay, tone, card }: {
        from: Pt; to: Pt; label: string; sub?: string; delay?: number; tone?: LineTone; card?: HTMLElement | null
    }) => {
        const host = nodesRef.current
        if (!host || !fxEnabled()) return

        const wrap = document.createElement('div')
        wrap.className = 'fx-fly'
        wrap.style.left = `${from.x}px`
        wrap.style.top = `${from.y}px`

        if (card) {
            // 手牌抽出：克隆真实牌面，飞行过程中视觉不中断
            const rect = card.getBoundingClientRect()
            const clone = card.cloneNode(true) as HTMLElement
            clone.removeAttribute('data-card-id')
            clone.classList.add('is-flying')
            clone.style.width = `${rect.width}px`
            clone.style.height = `${rect.height}px`
            // 牌面内部尺寸靠 --card-h 换算 em，离开手牌容器后要显式补上
            clone.style.setProperty('--card-h', `${rect.height}px`)
            clone.style.margin = '0'
            clone.style.flex = 'none'
            wrap.appendChild(clone)
        } else {
            const body = document.createElement('div')
            body.className = 'fx-fly-card'
            body.style.backgroundImage = FLY_SKIN[tone ?? 'slash']
            if (sub) {
                const head = document.createElement('span')
                head.className = 'fx-fly-sub'
                head.textContent = sub
                body.appendChild(head)
            }
            const name = document.createElement('span')
            name.className = 'fx-fly-label'
            name.textContent = label
            body.appendChild(name)
            wrap.appendChild(body)
        }
        host.appendChild(wrap)

        const dx = to.x - from.x
        const dy = to.y - from.y
        // 中段抬高一截，走一道弧线而不是直线
        const lift = Math.min(52, 16 + Math.hypot(dx, dy) * 0.12)
        await play(wrap, [
            { transform: 'translate(-50%, -50%) scale(0.62) rotate(-8deg)', opacity: 0 },
            {
                transform: `translate(calc(-50% + ${dx * 0.55}px), calc(-50% + ${dy * 0.55 - lift}px)) scale(1.1) rotate(2deg)`,
                opacity: 1,
                offset: 0.55,
            },
            { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.94) rotate(0deg)`, opacity: 0.92 },
        ], { ms: DUR.card, delay, ease: EASE.deal, fill: 'forwards' })
        wrap.remove()
    }, [])

    /** 出牌/技能整组动画：引导线 + 飞牌同时起，标签跟线一起收 */
    const cast = useCallback(({ from, to, tone, label }: {
        from: Pt; to: Pt; tone: LineTone; label: string
    }) => {
        const host = nodesRef.current
        if (!host || !fxEnabled()) return
        void runFx('normal', async () => {
            if (!fxEnabled()) return
            engineRef.current?.guide({ from, to, tone })
            const tag = document.createElement('div')
            tag.className = 'fx-line-tag'
            tag.textContent = label
            tag.style.left = `${from.x + (to.x - from.x) * 0.52}px`
            tag.style.top = `${from.y + (to.y - from.y) * 0.52}px`
            host.appendChild(tag)
            await Promise.all([
                flyCard({ from, to, label, tone }),
                wait(DUR.lineGrow + DUR.lineHold),
            ])
            tag.remove()
        })
    }, [flyCard])

    const drawLine = useCallback(async ({ from, to, tone, label }: {
        from: Pt; to: Pt; tone: LineTone; label?: string
    }) => {
        const host = nodesRef.current
        if (!host || !fxEnabled()) return

        engineRef.current?.guide({ from, to, tone })

        let tag: HTMLDivElement | null = null
        if (label) {
            tag = document.createElement('div')
            tag.className = 'fx-line-tag'
            tag.textContent = label
            tag.style.left = `${(from.x + to.x) / 2}px`
            tag.style.top = `${(from.y + to.y) / 2}px`
            host.appendChild(tag)
        }

        await wait(DUR.lineGrow + DUR.lineHold)
        tag?.remove()
        await wait(DUR.lineRetract)
    }, [])

    const floatText = useCallback((at: Pt, text: string, tone: TextTone) => {
        const host = nodesRef.current
        if (!host || !fxEnabled()) return
        const el = document.createElement('div')
        el.className = `fx-float fx-float-${tone}`
        el.textContent = text
        el.style.left = `${at.x}px`
        el.style.top = `${at.y}px`
        host.appendChild(el)
        void play(el, [
            { transform: 'translate(-50%, -50%) scale(0.7)', opacity: 0 },
            { transform: 'translate(-50%, calc(-50% - 10px)) scale(1.16)', opacity: 1, offset: 0.28 },
            { transform: 'translate(-50%, calc(-50% - 40px)) scale(1)', opacity: 0 },
        ], { ms: DUR.float, ease: EASE.out, fill: 'forwards' }).then(() => el.remove())
    }, [])

    /** 伤害命中不进队列：只画在 canvas 上，代价低也不遮挡文字 */
    const hit = useCallback((at: Pt, tone: 'damage' | 'heal' = 'damage') => {
        if (!fxEnabled()) return
        engineRef.current?.impact(at, tone === 'heal' ? 'equip' : 'kill')
        shakeScene(tone === 'heal' ? 0 : 2.5, 150)
    }, [shakeScene])

    const killStrike = useCallback(({ from, at, label, tone = 'kill' }: {
        from?: Pt | null; at: Pt; label?: string; tone?: 'kill' | 'wushuang'
    }) => {
        const host = nodesRef.current
        if (!host || !fxEnabled()) return Promise.resolve()
        const wushuang = tone === 'wushuang'

        // 击杀特写优先级最高：忙碌时也要排进去，并且不会因等待过久被丢弃
        return runFx('high', async () => {
            if (!fxEnabled()) return
            engineRef.current?.slash({ from: from ?? null, at, tone })
            shakeScene(wushuang ? 5 : 3.5, wushuang ? 240 : 180)

            if (label) {
                const tag = document.createElement('div')
                tag.className = wushuang ? 'fx-combo-tag wushuang' : 'fx-combo-tag'
                tag.textContent = label
                tag.style.left = `${at.x}px`
                tag.style.top = `${at.y - 58}px`
                host.appendChild(tag)
                void play(tag, [
                    { transform: 'translate(-50%, -50%) scale(0.55)', opacity: 0 },
                    { transform: 'translate(-50%, -50%) scale(1.18)', opacity: 1, offset: 0.28 },
                    { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.72 },
                    { transform: 'translate(-50%, -62%) scale(1.08)', opacity: 0 },
                ], { ms: wushuang ? 1150 : 850, delay: 80, ease: EASE.out, fill: 'forwards' }).then(() => tag.remove())
            }

            await wait(wushuang ? 320 : 260)
        })
    }, [shakeScene])

    /** 【无懈可击】：反制无懈是全桌最该被看见的一手，给全屏闪白 + 震屏 + 「反制」大字；
        普通无懈只走粗光带与飞牌，两者靠颜色（冷青）与普通锦囊区分 */
    const negateCast = useCallback(({ from, to, counter }: { from: Pt; to: Pt; counter: boolean }) => {
        const host = nodesRef.current
        if (!host || !fxEnabled()) return Promise.resolve()

        return runFx(counter ? 'high' : 'normal', async () => {
            if (!fxEnabled()) return
            engineRef.current?.surge({ from, to, tone: 'negate', strong: counter })

            if (counter) {
                shakeScene(3.6, 220)
                const flash = document.createElement('div')
                flash.className = 'fx-screen-flash'
                host.appendChild(flash)
                void play(flash, [
                    { opacity: 0 },
                    { opacity: 0.9, offset: 0.14 },
                    { opacity: 0 },
                ], { ms: 560, ease: EASE.out, fill: 'forwards' }).then(() => flash.remove())

                const tag = document.createElement('div')
                tag.className = 'fx-combo-tag negate'
                tag.textContent = '反制'
                tag.style.left = `${to.x}px`
                tag.style.top = `${to.y - 62}px`
                host.appendChild(tag)
                void play(tag, [
                    { transform: 'translate(-50%, -50%) scale(0.5)', opacity: 0 },
                    { transform: 'translate(-50%, -50%) scale(1.22)', opacity: 1, offset: 0.3 },
                    { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.74 },
                    { transform: 'translate(-50%, -64%) scale(1.1)', opacity: 0 },
                ], { ms: 900, delay: 60, ease: EASE.out, fill: 'forwards' }).then(() => tag.remove())
            } else {
                const tag = document.createElement('div')
                tag.className = 'fx-line-tag'
                tag.textContent = '无懈可击'
                tag.style.left = `${(from.x + to.x) / 2}px`
                tag.style.top = `${(from.y + to.y) / 2}px`
                host.appendChild(tag)
                setTimeout(() => tag.remove(), DUR.lineGrow + DUR.lineHold)
            }

            await flyCard({ from, to, label: '无懈可击', tone: 'negate' })
        })
    }, [flyCard, shakeScene])

    useImperativeHandle(ref, () => ({
        root: () => rootRef.current,
        cast,
        flyCard,
        drawLine,
        floatText,
        hit,
        killStrike,
        negateCast,
    }), [cast, flyCard, drawLine, floatText, hit, killStrike, negateCast])

    return (
        <div className="fx-layer" ref={rootRef} aria-hidden="true">
            <div className="fx-nodes" ref={nodesRef} />
        </div>
    )
})
