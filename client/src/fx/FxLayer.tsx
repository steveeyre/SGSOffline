import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react'
import { DUR, EASE, T } from './ease'
import { FX_LEVEL_EVENT, fxEnabled, fxLite, play, wait } from './track'
import { createCanvasFx, type CanvasFx } from './canvas-fx'
import { resetFxTimeline, runFx } from './timeline'
import type { Pt } from './measure'
import { HIT_TEXTURE, type HitTexture } from './hit-textures'
import type { ClipDef } from './effect-clips'
import { INK_FX, loadInkFx, type InkFxKey } from './inkfx'
import {
    FIRST_BLOOD, KILL_FLASH, KILL_INK, KILL_PLATE, KILL_WORD, framesOf, preloadCommonClips,
} from './effect-clips'

export type LineTone = 'slash' | 'trick' | 'skill' | 'equip' | 'negate'
export type TextTone = 'damage' | 'heal' | 'armor' | 'buff'

/** 群体锦囊 → 全桌特效（用显示名匹配，和 cardNameOf 的输出对齐） */
const AOE_KIND: Record<string, 'arrow' | 'shock' | 'petal' | 'grain'> = {
    万箭齐发: 'arrow',
    南蛮入侵: 'shock',
    桃园结义: 'petal',
    五谷丰登: 'grain',
}

/** 引导线配色 → 飞行牌的牌框贴图。
    写成静态字面量：单文件构建要把 `/cards/*.svg` 逐个替换成 data URI。 */
const FLY_SKIN: Record<LineTone, string> = {
    slash: "url('/cards/frame-basic.svg')",
    trick: "url('/cards/frame-trick.svg')",
    skill: "url('/cards/frame-delayed.svg')",
    equip: "url('/cards/frame-equip.svg')",
    negate: "url('/cards/frame-trick.svg')",
}

/**
 * InkFX 图集动效的统一节拍。素材本身首尾帧的墨量并不一致：
 * - 半数图集末帧仍带着 2.6%–3.8% 的墨（半月斩 / 卷轴 / 镜壁 / 剑雨…），直接删画布就是硬切；
 * - 卷轴这类首帧就已有墨，不补淡入会「啪」地出现。
 * 因此起手淡入、结尾淡出、入场时略微洇开都由这一层统一补齐，素材原帧只管画。
 */
const INK_ALPHA = 0.94      // 留一线透光，宣纸纹理能透出来
const INK_IN_MS = 90        // 入场淡入
const INK_BLOOM_MS = 280    // 墨迹洇开（0.90 → 1.0 倍）
const INK_OUT_MS = 200      // 退场淡出下限
const INK_OUT_RATIO = 0.16  // 退场占整段时长的比例
const INK_MAX_LIVE = 6      // 同时在场封顶；同图集重播与全桌级动画会提前收掉旧的

export type FxHandle = {
    /** 动效层的根节点，用作坐标原点 */
    root: () => HTMLDivElement | null
    /** 出牌/技能一整组：引导线 + 飞牌 + 名字标签，走调度队列 */
    cast: (opts: {
        from: Pt; to: Pt; tone: LineTone; label: string
        /** 从手牌飞出的真牌面（已脱手的克隆），给了就替代通用牌框 */
        card?: HTMLElement | null
        /** 克隆件原尺寸：离手后 DOM 已卸载，量不到尺寸时用这个 */
        cardRect?: { width: number; height: number }
        /** 这张牌自带的逐帧动画；没有就不放落地冲击波 */
        clip?: ClipDef
    }) => void
    /** 直接在某个落点放一组帧动画（延时锦囊落位、判定好/坏这类没有飞牌的场景） */
    clipAt: (at: Pt, clip: ClipDef, delay?: number) => void
    /** 素材评审保留的 InkFX 图集动效；at 缺省落在牌桌正中，size 缺省取登记值 */
    inkClip: (opts: { key: InkFxKey; at?: Pt | null; delay?: number; size?: number }) => void
    /** 全屏级帧特效：火焰横扫、大爆点这类要盖住整张桌子的动画 */
    screenClip: (clip: ClipDef, delay?: number, tone?: string) => void
    flyCard: (opts: {
        from: Pt; to: Pt; label: string; sub?: string; delay?: number; tone?: LineTone
        card?: HTMLElement | null
        cardRect?: { width: number; height: number }
    }) => Promise<void>
    drawLine: (opts: { from: Pt; to: Pt; tone: LineTone; label?: string }) => Promise<void>
    floatText: (at: Pt, text: string, tone: TextTone) => void
    /** 单次命中：冲击波 + 火星，用于普通伤害；flavor 指定火/雷时换成对应属性特效，tex 叠一张 QS 命中贴图 */
    hit: (at: Pt, tone?: 'damage' | 'heal', flavor?: 'fire' | 'thunder', tex?: HitTexture) => void
    /** 击杀/连斩/无双：向目标劈出刀光并震出命中特效；streak 给出连杀数时叠一整套 combo 图层 */
    killStrike: (opts: {
        from?: Pt | null; at: Pt; label?: string; tone?: 'kill' | 'wushuang'
        /** 连杀数（1..4，超出按 4 算）；给了就放「墨盘 + 金印 + 刀光 + 连杀字」的成套演出 */
        streak?: number
        /** 全局首杀：字换成「首杀」 */
        firstBlood?: boolean
        /** 击杀者原画：红纹斜切 + 快速滑入淡出，和觉醒的金光淡入区分开 */
        art?: string
    }) => Promise<void>
    /** 群体锦囊的全桌特效：万箭齐发 / 南蛮入侵 / 桃园结义 / 五谷丰登，其余牌回落为空操作 */
    aoeCast: (cardLabel: string) => void
    /** 技能发动的书法横额：伤害朱砂、回复绿、控制紫、摸牌金 */
    skillCalligraphy: (label: string, category: 'damage' | 'heal' | 'draw' | 'control' | 'skill') => void
    /** 觉醒技发动：全屏金光 + 扩散光环 + 「觉醒」与技能名大字；art 为武将原画（淡入淡出） */
    awakenCast: (opts: { at?: Pt; label?: string; art?: string }) => void
    /** 被动触发的技能只在武将面板旁挂一枚小纸签，不抢主画面 */
    skillTag: (at: Pt, label: string) => void
    /** 判定翻牌：牌面由日志还原，翻出来的是这一局真实判定的那张牌 */
    judgeReveal: (at: Pt, info: {
        suit: '♠' | '♥' | '♣' | '♦'
        value: string
        cardName?: string
        judgeName?: string
    }) => void
    /** 桌面氛围墨尘：只在「绚丽」档打开 */
    ambient: (on: boolean) => void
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
        // 桌面墨尘常开（档位开关已去掉），系统关闭动效或精简档时自然不出
        const applyAmbient = () => engine.ambient(fxEnabled() && !fxLite())
        applyAmbient()
        // 预热最常见的出牌帧，避免第一张牌的特效还在解码
        preloadCommonClips()
        window.addEventListener(FX_LEVEL_EVENT, applyAmbient)
        return () => {
            window.removeEventListener(FX_LEVEL_EVENT, applyAmbient)
            resetFxTimeline()
            engine.dispose()
            engineRef.current = null
        }
    }, [])

    /** 震屏：只推阵营行与手牌区，避让 .game-main 下的固定定位元素 */
    const shakeScene = useCallback((amp: number, ms: number) => {
        if (amp <= 0 || fxLite()) return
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
    const flyCard = useCallback(async ({ from, to, label, sub, delay, tone, card, cardRect }: {
        from: Pt; to: Pt; label: string; sub?: string; delay?: number; tone?: LineTone
        card?: HTMLElement | null
        cardRect?: { width: number; height: number }
    }) => {
        const host = nodesRef.current
        if (!host || !fxEnabled()) return

        const wrap = document.createElement('div')
        wrap.className = 'fx-fly'
        wrap.style.left = `${from.x}px`
        wrap.style.top = `${from.y}px`

        if (card) {
            // 手牌抽出：克隆真实牌面，飞行过程中视觉不中断
            const rect = cardRect ?? card.getBoundingClientRect()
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

    /** 出牌整组动画：牌飞向牌桌正中 → 落地后放这张牌自己的逐帧特效；技能仍走书法横额 */
    const cast = useCallback(({ from, to, tone, label, card, cardRect, clip }: {
        from: Pt; to: Pt; tone: LineTone; label: string
        card?: HTMLElement | null
        cardRect?: { width: number; height: number }
        /** 牌自带的动画帧（`effect-clips`）；没有就用落点冲击波兜底 */
        clip?: ClipDef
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
            // 特效不等引导线收完：牌一落地（约 300ms）就把这张牌自己的动画放出来，
            // 引线还在淡出，两者叠在一起更像一次「牌砸在桌上」而不是排队演出
            const landing = flyCard({ from, to, label, tone, card, cardRect }).then(() => {
                if (clip) engineRef.current?.clip(to, clip, 40, tone)
                else engineRef.current?.impact(to, tone)
            })
            await Promise.all([landing, wait(DUR.lineGrow + DUR.lineHold)])
            tag.remove()
        })
    }, [flyCard])

    /** 单独在某个落点放一组帧动画：延时锦囊贴到目标面板这类，没有飞牌 */
    const clipAt = useCallback((at: Pt, clip: ClipDef, delay = 0) => {
        if (!nodesRef.current || !fxEnabled()) return
        engineRef.current?.clip(at, clip, delay)
    }, [])

    /** InkFX 图集动效：按帧表裁 sheet.png 逐帧画到一张临时 canvas 上 */
    const inkClip = useCallback(({ key, at, delay = 0, size }: {
        key: InkFxKey; at?: Pt | null; delay?: number; size?: number
    }) => {
        const host = nodesRef.current
        if (!host || !fxEnabled()) return
        const def = INK_FX[key]
        if (def.screen && fxLite()) return

        // 旧墨不瞬删：只打退场标记，由各自的 rAF 循环淡出后再移除。
        // 同一图集重播（如连续两次判定）或全桌级动画接管场面时，让旧的先退；
        // 不同图集的局部墨效可以并存——铁索连环多名目标、八卦阵接五行轮转都靠这一点，
        // 以前每调一次就清空全部，前一名的墨锁与八卦环会被后一条直接掐断。
        const retire = (el: HTMLCanvasElement, ms: number) => {
            if (el.dataset.leaving === '1') return
            el.dataset.leaving = '1'
            el.dataset.leaveAt = String(performance.now())
            el.dataset.leaveMs = String(ms)
            el.dataset.leaveFrom = el.style.opacity || '0'
        }
        const live = Array.from(host.querySelectorAll<HTMLCanvasElement>('.fx-ink-clip'))
        for (const el of live) {
            if (el.dataset.inkKey === key || def.screen) retire(el, T.t1)
        }
        const staying = live.filter((el) => el.dataset.leaving !== '1')
        if (staying.length >= INK_MAX_LIVE) {
            for (const el of staying.slice(0, staying.length - INK_MAX_LIVE + 1)) retire(el, T.t1)
        }

        const origin = at ?? { x: host.clientWidth / 2, y: host.clientHeight / 2 }
        void loadInkFx(key).then((loaded) => {
            if (!host.isConnected || !fxEnabled()) return
            const canvas = document.createElement('canvas')
            canvas.className = 'fx-ink-clip'
            canvas.setAttribute('aria-hidden', 'true')
            canvas.dataset.inkKey = key
            const first = loaded.frames[0]
            canvas.width = first.w
            canvas.height = first.h
            const scale = (size ?? def.size) / Math.max(first.w, first.h)
            canvas.style.left = `${origin.x}px`
            canvas.style.top = `${origin.y}px`
            canvas.style.width = `${Math.round(first.w * scale)}px`
            canvas.style.height = `${Math.round(first.h * scale)}px`
            canvas.style.opacity = '0'
            if (def.blend === 'lighter') canvas.style.mixBlendMode = 'screen'
            host.appendChild(canvas)
            const ctx = canvas.getContext('2d')
            if (!ctx) { canvas.remove(); return }

            const frameMs = 1000 / def.fps
            const total = loaded.frames.length * frameMs
            const start = performance.now() + Math.max(0, delay)
            // 洇开与淡出都不超过整段时长的一定比例：帧数少的图集（如卷轴）不会刚露面就淡走
            const bloomMs = Math.min(INK_BLOOM_MS, total * 0.3)
            const outMs = Math.max(INK_OUT_MS, total * INK_OUT_RATIO)
            let lastIdx = -1

            const drawFrame = (idx: number) => {
                if (idx === lastIdx) return
                lastIdx = idx
                const f = loaded.frames[idx]
                ctx.clearRect(0, 0, canvas.width, canvas.height)
                ctx.drawImage(loaded.sheet, f.x, f.y, f.w, f.h, 0, 0, canvas.width, canvas.height)
            }

            const step = (now: number) => {
                if (!canvas.isConnected) return
                if (canvas.dataset.leaving === '1') {
                    // 被新墨效接管：停在当前帧淡出，等待中的（还没露面）保持透明直接移除
                    const left = 1 - (now - Number(canvas.dataset.leaveAt)) / Math.max(1, Number(canvas.dataset.leaveMs))
                    if (left <= 0) { canvas.remove(); return }
                    canvas.style.opacity = String((Number(canvas.dataset.leaveFrom) || 0) * left * left)
                    requestAnimationFrame(step)
                    return
                }
                if (now < start) {
                    requestAnimationFrame(step)
                    return
                }
                const elapsed = now - start
                if (elapsed >= total) { canvas.remove(); return }
                const fadeIn = Math.min(1, elapsed / INK_IN_MS)
                const fadeOut = Math.min(1, (total - elapsed) / outMs)
                const bloomT = Math.min(1, elapsed / bloomMs)
                const bloom = 0.9 + 0.1 * (1 - (1 - bloomT) * (1 - bloomT))
                canvas.style.opacity = String(INK_ALPHA * fadeIn * fadeOut)
                canvas.style.transform = `translate(-50%, -50%) scale(${bloom.toFixed(4)})`
                drawFrame(Math.min(loaded.frames.length - 1, Math.floor(elapsed / frameMs)))
                requestAnimationFrame(step)
            }
            requestAnimationFrame(step)
        }).catch(() => { /* 动效素材加载失败不影响牌局 */ })
    }, [])

    /** 全屏级帧特效：把素材拉到盖住整张桌子的大小，居中播（火焰横扫用这个） */
    const screenClip = useCallback((clip: ClipDef, delay = 0, tone?: string) => {
        const host = nodesRef.current
        if (!host || !fxEnabled() || fxLite()) return
        const size = Math.max(host.clientWidth, host.clientHeight) * 1.25
        engineRef.current?.clip(
            { x: host.clientWidth / 2, y: host.clientHeight / 2 },
            { ...clip, size },
            delay,
            tone,
        )
    }, [])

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

    /** QS 命中贴图：只做一层短促的缩放淡出，canvas 冲击波继续负责力度 */
    const addHitTexture = useCallback((at: Pt, kind: HitTexture, scale = 1) => {
        const host = nodesRef.current
        if (!host || !fxEnabled() || fxLite()) return
        const img = document.createElement('img')
        img.className = 'fx-hit-tex'
        img.src = HIT_TEXTURE[kind]
        img.alt = ''
        img.draggable = false
        img.style.left = `${at.x}px`
        img.style.top = `${at.y}px`
        img.style.height = `${Math.round(150 * scale)}px`
        img.addEventListener('error', () => img.remove(), { once: true })
        host.appendChild(img)
        void play(img, [
            { opacity: 0, transform: 'translate(-50%, -50%) scale(0.55) rotate(-6deg)' },
            { opacity: 1, transform: 'translate(-50%, -50%) scale(1.02) rotate(0deg)', offset: 0.22 },
            { opacity: 0, transform: 'translate(-50%, -50%) scale(1.16) rotate(3deg)' },
        ], { ms: T.t4, ease: EASE.out, fill: 'forwards' }).then(() => img.remove())
    }, [])

    /** 伤害命中不进队列：只画在 canvas 上，代价低也不遮挡文字 */
    const hit = useCallback((at: Pt, tone: 'damage' | 'heal' = 'damage', flavor?: 'fire' | 'thunder', tex?: HitTexture) => {
        if (!fxEnabled()) return
        if (tone === 'damage' && tex) addHitTexture(at, tex, 1.08)
        if (tone === 'heal') {
            engineRef.current?.impact(at, 'equip')
            shakeScene(0, T.t1)
            return
        }
        if (flavor) {
            // 火/雷杀的落点先炸一记属性特效，再叠普通冲击波，保证「杀」的力度不丢
            engineRef.current?.element(at, flavor)
            engineRef.current?.impact(at, flavor === 'fire' ? 'fire' : 'thunder')
            shakeScene(flavor === 'thunder' ? 3.4 : 3, T.t1)
            return
        }
        engineRef.current?.impact(at, 'kill')
        shakeScene(2.5, T.t1)
    }, [shakeScene, addHitTexture])

    /** canvas 的 clip 一次只能画一组帧、也没法各自做缩放旋转；
        连杀那套是「墨盘 → 金印 → 连杀字 → 刀光」四层叠出来的，所以在 DOM 上另开一层 */
    const clipLayer = useCallback((opts: {
        clip: ClipDef
        at: Pt
        cls: string
        /** 进场延迟：四层靠这个错峰，先泼墨再盖章 */
        delay?: number
        /** 这一层活多久（毫秒），缺省按帧数×38 */
        ms?: number
        keyframes: Keyframe[]
        z?: number
        blend?: 'lighter'
    }) => {
        const host = nodesRef.current
        if (!host || !fxEnabled()) return Promise.resolve()
        const frames = framesOf(opts.clip)
        if (frames.length === 0) return Promise.resolve()

        const wrap = document.createElement('div')
        wrap.className = `fx-combo-layer ${opts.cls}`
        wrap.style.left = `${opts.at.x}px`
        wrap.style.top = `${opts.at.y}px`
        if (opts.z !== undefined) wrap.style.zIndex = String(opts.z)
        if (opts.blend === 'lighter') wrap.style.mixBlendMode = 'screen'

        const img = document.createElement('img')
        img.alt = ''
        img.draggable = false
        // 按素材原比例把最长边拉到 clip.size，避免不同层的画面大小不齐
        const fit = () => {
            const nw = img.naturalWidth || 1
            const nh = img.naturalHeight || 1
            const k = opts.clip.size / Math.max(nw, nh)
            img.style.width = `${Math.round(nw * k)}px`
            img.style.height = `${Math.round(nh * k)}px`
        }
        img.addEventListener('load', fit)
        img.src = frames[0].src
        fit()
        wrap.appendChild(img)
        host.appendChild(wrap)

        const total = opts.ms ?? opts.clip.ms ?? frames.length * 38
        const delay = opts.delay ?? 0
        const start = performance.now()
        let raf = 0
        let done = false
        if (frames.length > 1) {
            const tick = (now: number) => {
                if (done) return
                const t = (now - start - delay) / total
                if (t >= 1) return
                if (t >= 0) {
                    const idx = Math.min(frames.length - 1, Math.floor(t * frames.length))
                    const frame = frames[idx]
                    // 未解码的帧跳过，别把画面切成空白
                    if (frame?.complete && frame.naturalWidth > 0 && frame.src !== img.src) img.src = frame.src
                }
                raf = requestAnimationFrame(tick)
            }
            raf = requestAnimationFrame(tick)
        }

        return play(wrap, opts.keyframes, { ms: total + T.t2, delay, ease: EASE.out, fill: 'forwards' })
            .then(() => {
                done = true
                if (raf) cancelAnimationFrame(raf)
                wrap.remove()
            })
    }, [])

    const killStrike = useCallback(({ from, at, label, tone = 'kill', streak, firstBlood, art }: {
        from?: Pt | null; at: Pt; label?: string; tone?: 'kill' | 'wushuang'
        streak?: number; firstBlood?: boolean
        art?: string
    }) => {
        const host = nodesRef.current
        if (!host || !fxEnabled()) return Promise.resolve()
        const wushuang = tone === 'wushuang'

        // 击杀特写优先级最高：忙碌时也要排进去，并且不会因等待过久被丢弃
        return runFx('high', async () => {
            if (!fxEnabled()) return
            // 击杀者原画：从右侧带斜角快速切入，红边落定后向左滑出淡走；
            // 与觉醒的居中缓淡入 + 金光不是同一套节奏（这里的入场更短、更硬）
            if (art) {
                const portrait = document.createElement('div')
                portrait.className = 'fx-kill-art'
                const img = document.createElement('img')
                img.src = art
                img.alt = ''
                img.draggable = false
                img.addEventListener('error', () => portrait.remove(), { once: true })
                portrait.appendChild(img)
                host.appendChild(portrait)
                void play(portrait, [
                    { opacity: 0, transform: 'translate(-50%, -50%) translateX(64px) scale(1.18) skewX(-6deg)' },
                    { opacity: 1, transform: 'translate(-50%, -50%) translateX(0) scale(1.02) skewX(-2deg)', offset: 0.16 },
                    { opacity: 1, transform: 'translate(-50%, -50%) translateX(-6px) scale(1) skewX(0deg)', offset: 0.58 },
                    { opacity: 0, transform: 'translate(-50%, -50%) translateX(-56px) scale(1.06) skewX(3deg)' },
                ], { ms: 1150, ease: EASE.out, fill: 'forwards' }).then(() => portrait.remove())
            }
            engineRef.current?.slash({ from: from ?? null, at, tone })
            // 墨点飞溅：朱砂火花之外再甩几团深墨，落点才「砸」得住
            engineRef.current?.ink(at, wushuang ? 11 : 7)
            addHitTexture(at, 'slash', wushuang ? 1.3 : 1.12)
            // 落点 80ms 定格高亮：一刀下去先定住，再让后面的动画继续走
            const freeze = document.createElement('div')
            freeze.className = 'fx-strike-freeze'
            freeze.style.left = `${at.x}px`
            freeze.style.top = `${at.y}px`
            host.appendChild(freeze)
            void play(freeze, [
                { opacity: 0.92, transform: 'translate(-50%, -50%) scale(0.9)' },
                { opacity: 0, transform: 'translate(-50%, -50%) scale(1.34)' },
            ], { ms: T.t0, ease: EASE.out, fill: 'forwards' }).then(() => freeze.remove())
            shakeScene(wushuang ? 5 : 3.5, wushuang ? T.t2 : T.t1)

            /** 书法字牌：没有连杀图层（无双、非击杀阵亡）时压一枚文字 */
            const stampLabel = (delay: number) => {
                const tag = document.createElement('div')
                tag.className = wushuang ? 'fx-combo-tag wushuang' : 'fx-combo-tag'
                tag.textContent = label ?? ''
                tag.style.left = `${at.x}px`
                tag.style.top = `${at.y - 58}px`
                host.appendChild(tag)
                void play(tag, [
                    { transform: 'translate(-50%, -50%) scale(0.55)', opacity: 0 },
                    { transform: 'translate(-50%, -50%) scale(1.18)', opacity: 1, offset: 0.28 },
                    { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.72 },
                    { transform: 'translate(-50%, -62%) scale(1.08)', opacity: 0 },
                ], { ms: wushuang ? T.t7 : T.t6, delay, ease: EASE.out, fill: 'forwards' }).then(() => tag.remove())
            }

            if (streak !== undefined) {
                // 连杀成套：墨盘垫底 → 金印盖章 → 连杀字压上去 → 刀光斜切；精简动效只保留刀光与字牌
                if (fxLite()) {
                    if (label) stampLabel(T.t0)
                } else {
                const k = wushuang ? 1.08 : 1
                const word = firstBlood ? FIRST_BLOOD : KILL_WORD[Math.min(4, Math.max(1, streak))]
                void clipLayer({
                    clip: KILL_INK, at, cls: 'ink', delay: 0, ms: T.t5, z: 0,
                    keyframes: [
                        { opacity: 0, transform: `translate(-50%, -50%) scale(${1.3 * k}) rotate(-10deg)` },
                        { opacity: 0.86, transform: `translate(-50%, -50%) scale(${1.02 * k}) rotate(0deg)`, offset: 0.34 },
                        { opacity: 0, transform: `translate(-50%, -50%) scale(${1.1 * k}) rotate(3deg)` },
                    ],
                })
                void clipLayer({
                    clip: KILL_PLATE, at, cls: 'plate', delay: T.t0, z: 1,
                    keyframes: [
                        { opacity: 0, transform: `translate(-50%, -50%) scale(${1.62 * k}) rotate(-14deg)` },
                        { opacity: 1, transform: `translate(-50%, -50%) scale(${0.94 * k}) rotate(2deg)`, offset: 0.46 },
                        { opacity: 1, transform: `translate(-50%, -50%) scale(${1 * k})`, offset: 0.78 },
                        { opacity: 0, transform: `translate(-50%, -50%) scale(${1.08 * k})` },
                    ],
                })
                if (word) {
                    void clipLayer({
                        clip: word, at: { x: at.x, y: at.y - 8 }, cls: 'word', delay: T.t1, ms: T.t6, z: 2,
                        keyframes: [
                            { opacity: 0, transform: `translate(-50%, -50%) scale(${2.2 * k})` },
                            { opacity: 1, transform: `translate(-50%, -50%) scale(${0.9 * k})`, offset: 0.16 },
                            { opacity: 1, transform: `translate(-50%, -50%) scale(${1.05 * k})`, offset: 0.3 },
                            { opacity: 1, transform: `translate(-50%, -50%) scale(${1 * k})`, offset: 0.72 },
                            { opacity: 0, transform: `translate(-50%, -50%) scale(${1.04 * k}) translateY(-10px)` },
                        ],
                    })
                }
                void clipLayer({
                    clip: KILL_FLASH, at, cls: 'flash', delay: T.t2, z: 3, blend: 'lighter',
                    keyframes: [
                        { opacity: 0, transform: 'translate(-50%, -50%) scale(0.7) rotate(-18deg)' },
                        { opacity: 0.95, transform: 'translate(-50%, -50%) scale(1.1) rotate(-4deg)', offset: 0.25 },
                        { opacity: 0, transform: 'translate(-50%, -50%) scale(1.35) rotate(6deg)' },
                    ],
                })
                // 无双叠在连杀图层之上：伤害量级仍要说清楚
                if (wushuang && label) stampLabel(T.t2)
                }
            } else if (label) {
                // 没有连杀素材层的（无双、非击杀阵亡）继续用书法字牌
                stampLabel(T.t0)
            }

            await wait(wushuang ? T.t3 : T.t2)
        })
    }, [shakeScene, addHitTexture, clipLayer])

    /** 【无懈可击】：反制无懈是全桌最该被看见的一手，给全屏闪白 + 震屏 + 「反制」大字；
        普通无懈只走粗光带与飞牌，两者靠颜色（冷青）与普通锦囊区分 */
    const negateCast = useCallback(({ from, to, counter }: { from: Pt; to: Pt; counter: boolean }) => {
        const host = nodesRef.current
        if (!host || !fxEnabled()) return Promise.resolve()

        return runFx(counter ? 'high' : 'normal', async () => {
            if (!fxEnabled()) return
            engineRef.current?.surge({ from, to, tone: 'negate', strong: counter })

            if (counter) {
                shakeScene(3.6, T.t2)
                addHitTexture(to, 'nullification', 1.15)
                const flash = document.createElement('div')
                flash.className = 'fx-screen-flash'
                host.appendChild(flash)
                void play(flash, [
                    { opacity: 0 },
                    { opacity: 0.9, offset: 0.14 },
                    { opacity: 0 },
                ], { ms: T.t4, ease: EASE.out, fill: 'forwards' }).then(() => flash.remove())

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
                ], { ms: T.t6, delay: T.t0, ease: EASE.out, fill: 'forwards' }).then(() => tag.remove())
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
    }, [flyCard, shakeScene, addHitTexture])

    /** 群体锦囊的全桌特效。四种牌各一套；其余牌名直接回落，不额外画东西 */
    const aoeCast = useCallback((cardLabel: string) => {
        if (!fxEnabled()) return
        const kind = AOE_KIND[cardLabel]
        if (!kind) return
        void runFx('normal', async () => {
            if (!fxEnabled()) return
            engineRef.current?.aoe(kind)
            await wait(kind === 'petal' || kind === 'grain' ? T.t4 : T.t3)
        })
    }, [])

    /** 技能发动：书法横额压过牌名小标签，一眼看出「是技能，不是牌」 */
    const skillCalligraphy = useCallback((label: string, category: 'damage' | 'heal' | 'draw' | 'control' | 'skill') => {
        const host = nodesRef.current
        if (!host || !fxEnabled()) return
        void runFx('normal', async () => {
            if (!fxEnabled()) return
            const el = document.createElement('div')
            el.className = `fx-skill-call ${category}`
            el.textContent = label
            host.appendChild(el)
            await play(el, [
                { opacity: 0, transform: 'translate(-50%, -50%) scale(1.42)', letterSpacing: '20px' },
                { opacity: 1, transform: 'translate(-50%, -50%) scale(1)', letterSpacing: '8px', offset: 0.34 },
                { opacity: 1, transform: 'translate(-50%, -62%) scale(1.02)', letterSpacing: '8px', offset: 0.78 },
                { opacity: 0, transform: 'translate(-50%, -74%) scale(1.04)', letterSpacing: '10px' },
            ], { ms: T.t5, ease: EASE.out, fill: 'forwards' })
            el.remove()
        })
    }, [])

    /** 觉醒技发动：全屏金光扫过 + 落点扩散光环 + 「觉醒 · 技能名」书法大字；
        有原画时在画面中央先淡入、停留、再淡出（金光最盛时原画最清楚） */
    const awakenCast = useCallback(({ at, label, art }: { at?: Pt; label?: string; art?: string }) => {
        const host = nodesRef.current
        if (!host || !fxEnabled()) return
        void runFx('normal', async () => {
            if (!fxEnabled()) return
            const center = at ?? { x: host.clientWidth / 2, y: host.clientHeight / 2 }
            if (art) {
                const portrait = document.createElement('div')
                portrait.className = 'fx-awaken-art'
                const img = document.createElement('img')
                img.src = art
                img.alt = ''
                img.draggable = false
                img.addEventListener('error', () => portrait.remove(), { once: true })
                portrait.appendChild(img)
                host.appendChild(portrait)
                void play(portrait, [
                    { opacity: 0, transform: 'translate(-50%, -50%) scale(1.07)' },
                    { opacity: 1, transform: 'translate(-50%, -50%) scale(1)', offset: 0.3 },
                    { opacity: 1, transform: 'translate(-50%, -51%) scale(1.012)', offset: 0.7 },
                    { opacity: 0, transform: 'translate(-50%, -54%) scale(1.04)' },
                ], { ms: 1650, ease: EASE.out, fill: 'forwards' }).then(() => portrait.remove())
            }
            const veil = document.createElement('div')
            veil.className = 'fx-awaken-veil'
            host.appendChild(veil)
            void play(veil, [
                { opacity: 0 },
                { opacity: 1, offset: 0.18 },
                { opacity: 0.72, offset: 0.55 },
                { opacity: 0 },
            ], { ms: 1200, ease: EASE.out, fill: 'forwards' }).then(() => veil.remove())

            const ring = document.createElement('div')
            ring.className = 'fx-awaken-ring'
            ring.style.left = `${center.x}px`
            ring.style.top = `${center.y}px`
            host.appendChild(ring)
            void play(ring, [
                { opacity: 0.95, transform: 'translate(-50%, -50%) scale(0.28)' },
                { opacity: 0.85, transform: 'translate(-50%, -50%) scale(1.18)', offset: 0.55 },
                { opacity: 0, transform: 'translate(-50%, -50%) scale(1.7)' },
            ], { ms: 760, ease: EASE.out, fill: 'forwards' }).then(() => ring.remove())

            const title = document.createElement('div')
            title.className = 'fx-awaken-title'
            title.textContent = '觉醒'
            host.appendChild(title)
            void play(title, [
                { opacity: 0, transform: 'translate(-50%, -50%) scale(1.55)', letterSpacing: '30px' },
                { opacity: 1, transform: 'translate(-50%, -50%) scale(1)', letterSpacing: '16px', offset: 0.26 },
                { opacity: 1, transform: 'translate(-50%, -58%) scale(1.02)', letterSpacing: '16px', offset: 0.76 },
                { opacity: 0, transform: 'translate(-50%, -70%) scale(1.05)', letterSpacing: '20px' },
            ], { ms: 1450, ease: EASE.out, fill: 'forwards' }).then(() => title.remove())

            if (label) {
                const sub = document.createElement('div')
                sub.className = 'fx-awaken-sub'
                sub.textContent = `【${label}】`
                host.appendChild(sub)
                void play(sub, [
                    { opacity: 0, transform: 'translate(-50%, -50%) scale(1.2)' },
                    { opacity: 1, transform: 'translate(-50%, -50%) scale(1)', offset: 0.28 },
                    { opacity: 1, transform: 'translate(-50%, -56%) scale(1)', offset: 0.78 },
                    { opacity: 0, transform: 'translate(-50%, -66%) scale(1)' },
                ], { ms: 1400, ease: EASE.out, fill: 'forwards' }).then(() => sub.remove())
            }
            shakeScene(10, 520)
        })
    }, [shakeScene])

    const ambient = useCallback((on: boolean) => {
        engineRef.current?.ambient(on)
    }, [])

    /** 判定翻牌：牌背立起翻到正面，停一下再抬走 */
    const judgeReveal = useCallback((at: Pt, info: {
        suit: '♠' | '♥' | '♣' | '♦'
        value: string
        cardName?: string
        judgeName?: string
    }) => {
        const host = nodesRef.current
        if (!host || !fxEnabled()) return
        const wrap = document.createElement('div')
        wrap.className = 'fx-judge'
        // 上排武将的头顶几乎没有余量，翻牌位置要夹在可视区内，否则会被裁掉半张
        const x = Math.min(Math.max(at.x, 48), Math.max(48, host.clientWidth - 48))
        const y = Math.min(Math.max(at.y, 74), Math.max(74, host.clientHeight - 74))
        wrap.style.left = `${x}px`
        wrap.style.top = `${y}px`

        const card = document.createElement('div')
        card.className = `fx-judge-card ${info.suit === '♥' || info.suit === '♦' ? 'red' : 'black'}`
        const corner = document.createElement('span')
        corner.className = 'fx-judge-corner'
        corner.textContent = info.suit
        const value = document.createElement('span')
        value.className = 'fx-judge-value'
        value.textContent = info.value
        card.append(corner, value)
        if (info.cardName) {
            const name = document.createElement('span')
            name.className = 'fx-judge-name'
            name.textContent = info.cardName
            card.appendChild(name)
        }
        wrap.appendChild(card)

        if (info.judgeName) {
            const tag = document.createElement('span')
            tag.className = 'fx-judge-tag'
            tag.textContent = `【${info.judgeName}】`
            wrap.appendChild(tag)
        }
        host.appendChild(wrap)

        void play(card, [
            { transform: 'perspective(560px) rotateY(94deg) scale(0.84)', opacity: 0 },
            { transform: 'perspective(560px) rotateY(0deg) scale(1)', opacity: 1, offset: 0.32 },
            { transform: 'perspective(560px) rotateY(0deg) scale(1)', opacity: 1, offset: 0.74 },
            { transform: 'perspective(560px) translateY(-18px) scale(0.94)', opacity: 0 },
        ], { ms: T.t5, ease: EASE.out, fill: 'forwards' }).then(() => wrap.remove())
    }, [])

    /** 被动技能触发：面板旁一枚纸签。500ms 内只挂一枚，连续结算不会刷屏 */
    const lastTagAt = useRef(0)
    const skillTag = useCallback((at: Pt, label: string) => {
        const host = nodesRef.current
        if (!host || !fxEnabled()) return
        const now = performance.now()
        if (now - lastTagAt.current < T.t4) return
        lastTagAt.current = now
        const el = document.createElement('div')
        el.className = 'fx-skill-tag'
        el.textContent = `【${label}】`
        el.style.left = `${at.x}px`
        el.style.top = `${at.y}px`
        host.appendChild(el)
        void play(el, [
            { opacity: 0, transform: 'translate(-50%, -50%) scale(0.86)' },
            { opacity: 1, transform: 'translate(-50%, -62%) scale(1)', offset: 0.26 },
            { opacity: 1, transform: 'translate(-50%, -66%) scale(1)', offset: 0.72 },
            { opacity: 0, transform: 'translate(-50%, -82%) scale(1)' },
        ], { ms: T.t5, ease: EASE.out, fill: 'forwards' }).then(() => el.remove())
    }, [])

    useImperativeHandle(ref, () => ({
        root: () => rootRef.current,
        cast,
        clipAt,
        inkClip,
        screenClip,
        flyCard,
        drawLine,
        floatText,
        hit,
        killStrike,
        negateCast,
        aoeCast,
        skillCalligraphy,
        awakenCast,
        skillTag,
        judgeReveal,
        ambient,
    }), [cast, clipAt, inkClip, screenClip, flyCard, drawLine, floatText, hit, killStrike, negateCast, aoeCast, skillCalligraphy, awakenCast, skillTag, judgeReveal, ambient])

    return (
        <div className="fx-layer" ref={rootRef} aria-hidden="true">
            <div className="fx-nodes" ref={nodesRef} />
        </div>
    )
})
