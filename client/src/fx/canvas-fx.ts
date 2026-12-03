import type { Pt } from './measure'

/* ================================================================
   牌桌特效的 Canvas 2D 层（阶段 D）
   刀光 / 冲击波 / 粒子 / 光晕。零依赖，只在有特效时跑 rAF，
   空闲时停帧，不参与布局也不接收指针事件。
   坐标与 FxLayer 一致：以 .fx-layer（即 .game-main）左上角为原点。
   ================================================================ */

type Rgb = [number, number, number]

/** 与 fx.css / 设计 token 同源的配色：杀朱砂、锦囊墨紫、技能赭金、装备花青 */
const TONE: Record<string, Rgb> = {
    slash: [206, 62, 44],
    trick: [122, 86, 152],
    skill: [206, 156, 62],
    equip: [76, 126, 154],
    kill: [214, 58, 40],
    wushuang: [255, 208, 112],
    /** 无懈可击：冷青白，和紫色锦囊线拉开距离 */
    negate: [122, 214, 255],
}

function toneOf(name: string): Rgb {
    return TONE[name] ?? TONE.slash
}

function rgba(tone: string, a: number): string {
    const [r, g, b] = toneOf(tone)
    return `rgba(${r}, ${g}, ${b}, ${a})`
}

type Particle = {
    x: number; y: number; vx: number; vy: number
    age: number; life: number; size: number
    tone: string; drag: number; gravity: number
}

type Streak = {
    from: Pt; to: Pt; bow: number
    tone: string; width: number
    age: number; grow: number; hold: number; fade: number
}

type Ring = {
    x: number; y: number; tone: string
    age: number; life: number
    from: number; to: number; width: number
}

type Glow = {
    x: number; y: number; tone: string
    age: number; life: number
    r: number
}

function quadAt(a: Pt, c: Pt, b: Pt, t: number): Pt {
    const u = 1 - t
    return {
        x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
        y: u * u * a.y + 2 * u * t * c.y + t * t * b.y,
    }
}

/** 从 a → b 的二次贝塞尔控制点，bow 为垂直方向的弓高（相对长度的比例） */
function controlOf(a: Pt, b: Pt, bow: number): Pt {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len = Math.hypot(dx, dy) || 1
    return {
        x: (a.x + b.x) / 2 - (dy / len) * len * bow,
        y: (a.y + b.y) / 2 + (dx / len) * len * bow,
    }
}

export type CanvasFx = {
    /** 从 from 向 at 劈出刀光，并在落点炸开：击杀/无双特写 */
    slash: (opts: { from?: Pt | null; at: Pt; tone?: 'kill' | 'wushuang' }) => void
    /** 单条引导线，揭示后停留一段时间再淡出（出牌 / 技能指向） */
    guide: (opts: { from: Pt; to: Pt; tone: string }) => void
    /** 落点冲击波，可单用（受伤、判定） */
    impact: (at: Pt, tone?: string) => void
    /** 【无懈可击】的贯穿光带：比引导线更粗更亮，命中点炸开；反制时再加一档 */
    surge: (opts: { from: Pt; to: Pt; tone?: string; strong?: boolean }) => void
    dispose: () => void
}

export function createCanvasFx(host: HTMLElement): CanvasFx {
    const canvas = document.createElement('canvas')
    canvas.className = 'fx-canvas'
    host.appendChild(canvas)
    const ctx = canvas.getContext('2d')

    let width = 0
    let height = 0
    let raf = 0
    let last = 0
    let running = false

    const particles: Particle[] = []
    const streaks: Streak[] = []
    const rings: Ring[] = []
    const glows: Glow[] = []

    function resize() {
        if (!ctx) return
        const dpr = Math.min(2, window.devicePixelRatio || 1)
        width = host.clientWidth
        height = host.clientHeight
        canvas.width = Math.max(1, Math.round(width * dpr))
        canvas.height = Math.max(1, Math.round(height * dpr))
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const ro = new ResizeObserver(resize)
    ro.observe(host)
    resize()

    function busy(): boolean {
        return particles.length > 0 || streaks.length > 0 || rings.length > 0 || glows.length > 0
    }

    function ensure() {
        if (running) return
        running = true
        last = performance.now()
        raf = requestAnimationFrame(frame)
    }

    function frame(now: number) {
        if (!ctx) return
        const dt = Math.min(48, Math.max(0, now - last))
        last = now
        ctx.clearRect(0, 0, width, height)
        drawGlows(dt)
        drawRings(dt)
        drawStreaks(dt)
        drawParticles(dt)
        if (busy()) {
            raf = requestAnimationFrame(frame)
        } else {
            running = false
            raf = 0
            ctx.clearRect(0, 0, width, height)
        }
    }

    // ── 光晕 ──
    function drawGlows(dt: number) {
        if (!ctx) return
        ctx.globalCompositeOperation = 'lighter'
        for (let i = glows.length - 1; i >= 0; i--) {
            const g = glows[i]
            g.age += dt
            // 负年龄 = 延迟启动，时间到了才开始
            if (g.age < 0) continue
            const t = g.age / g.life
            if (t >= 1) { glows.splice(i, 1); continue }
            const radius = g.r * (0.6 + t * 1.5)
            const alpha = (1 - t) * (1 - t) * 0.85
            const grad = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, radius)
            grad.addColorStop(0, rgba(g.tone, alpha))
            grad.addColorStop(0.45, rgba(g.tone, alpha * 0.35))
            grad.addColorStop(1, rgba(g.tone, 0))
            ctx.fillStyle = grad
            ctx.beginPath()
            ctx.arc(g.x, g.y, radius, 0, Math.PI * 2)
            ctx.fill()
        }
        ctx.globalCompositeOperation = 'source-over'
    }

    // ── 冲击波圆环 ──
    function drawRings(dt: number) {
        if (!ctx) return
        for (let i = rings.length - 1; i >= 0; i--) {
            const r = rings[i]
            r.age += dt
            if (r.age < 0) continue
            const t = r.age / r.life
            if (t >= 1) { rings.splice(i, 1); continue }
            const ease = 1 - (1 - t) * (1 - t) * (1 - t)
            const radius = r.from + (r.to - r.from) * ease
            const alpha = (1 - t) * 0.9
            ctx.beginPath()
            ctx.arc(r.x, r.y, radius, 0, Math.PI * 2)
            ctx.strokeStyle = rgba(r.tone, alpha)
            ctx.lineWidth = r.width * (1 - t * 0.7)
            ctx.stroke()
            // 内圈细环，增强层次
            ctx.beginPath()
            ctx.arc(r.x, r.y, radius * 0.72, 0, Math.PI * 2)
            ctx.strokeStyle = rgba(r.tone, alpha * 0.45)
            ctx.lineWidth = Math.max(0.6, r.width * 0.28)
            ctx.stroke()
        }
    }

    // ── 刀光 / 引导线 ──
    function drawStreaks(dt: number) {
        if (!ctx) return
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        for (let i = streaks.length - 1; i >= 0; i--) {
            const s = streaks[i]
            s.age += dt
            const total = s.grow + s.hold + s.fade
            if (s.age >= total) { streaks.splice(i, 1); continue }

            // 揭示 → 停留 → 淡出；淡出阶段尾部先消失（用负偏移模拟收线）
            let head = 1
            let tail = 0
            if (s.age < s.grow) {
                head = s.age / s.grow
            } else if (s.age > s.grow + s.hold) {
                tail = (s.age - s.grow - s.hold) / s.fade
                head = 1
            }
            if (head - tail < 0.01) continue

            const c = controlOf(s.from, s.to, s.bow)
            const steps = 26
            const pts: Pt[] = []
            for (let k = 0; k <= steps; k++) {
                const t = tail + (head - tail) * (k / steps)
                pts.push(quadAt(s.from, c, s.to, t))
            }

            const fadeAlpha = s.age > s.grow + s.hold ? 1 - tail : 1
            // 外发光
            ctx.globalCompositeOperation = 'lighter'
            drawPolyline(pts, rgba(s.tone, 0.3 * fadeAlpha), s.width * 3.4)
            drawPolyline(pts, rgba(s.tone, 0.55 * fadeAlpha), s.width * 1.6)
            // 亮芯
            drawPolyline(pts, `rgba(255, 250, 235, ${0.92 * fadeAlpha})`, s.width * 0.55)
            // 线头光点
            const headPt = pts[pts.length - 1]
            const grad = ctx.createRadialGradient(headPt.x, headPt.y, 0, headPt.x, headPt.y, s.width * 4)
            grad.addColorStop(0, `rgba(255, 255, 245, ${0.9 * fadeAlpha})`)
            grad.addColorStop(1, rgba(s.tone, 0))
            ctx.fillStyle = grad
            ctx.beginPath()
            ctx.arc(headPt.x, headPt.y, s.width * 4, 0, Math.PI * 2)
            ctx.fill()
            ctx.globalCompositeOperation = 'source-over'
        }
    }

    function drawPolyline(pts: Pt[], color: string, lineWidth: number) {
        if (!ctx || pts.length < 2) return
        ctx.beginPath()
        ctx.moveTo(pts[0].x, pts[0].y)
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y)
        ctx.strokeStyle = color
        ctx.lineWidth = lineWidth
        ctx.stroke()
    }

    // ── 粒子 ──
    function drawParticles(dt: number) {
        if (!ctx) return
        ctx.globalCompositeOperation = 'lighter'
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i]
            p.age += dt
            if (p.age >= p.life) { particles.splice(i, 1); continue }
            const step = dt / 16
            p.vy += p.gravity * step
            p.vx *= Math.pow(p.drag, step)
            p.vy *= Math.pow(p.drag, step)
            p.x += p.vx * step
            p.y += p.vy * step
            const t = p.age / p.life
            const alpha = (1 - t) * (1 - t)
            // 火星拖尾
            ctx.beginPath()
            ctx.moveTo(p.x, p.y)
            ctx.lineTo(p.x - p.vx * 1.8, p.y - p.vy * 1.8)
            ctx.strokeStyle = rgba(p.tone, alpha * 0.7)
            ctx.lineWidth = p.size * (1 - t * 0.5)
            ctx.stroke()
            ctx.beginPath()
            ctx.arc(p.x, p.y, p.size * (1 - t * 0.6), 0, Math.PI * 2)
            ctx.fillStyle = `rgba(255, 248, 225, ${alpha * 0.95})`
            ctx.fill()
        }
        ctx.globalCompositeOperation = 'source-over'
    }

    // ── 对外的特效入口 ──
    function spawnSparks(at: Pt, tone: string, count: number, speed: number) {
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2
            const v = speed * (0.35 + Math.random() * 0.85)
            particles.push({
                x: at.x, y: at.y,
                vx: Math.cos(angle) * v,
                vy: Math.sin(angle) * v - speed * 0.15,
                age: 0,
                life: 320 + Math.random() * 420,
                size: 1.1 + Math.random() * 1.9,
                tone,
                drag: 0.93,
                gravity: 0.42,
            })
        }
    }

    function impact(at: Pt, tone = 'kill') {
        glows.push({ x: at.x, y: at.y, tone, age: 0, life: 380, r: 46 })
        rings.push({ x: at.x, y: at.y, tone, age: 0, life: 420, from: 10, to: 86, width: 5 })
        rings.push({ x: at.x, y: at.y, tone, age: -70, life: 520, from: 6, to: 128, width: 2.6 })
        spawnSparks(at, tone, 14, 4.2)
        ensure()
    }

    function slash({ from, at, tone = 'kill' }: { from?: Pt | null; at: Pt; tone?: 'kill' | 'wushuang' }) {
        const strong = tone === 'wushuang'
        const width = strong ? 7 : 4.6
        if (from) {
            for (let s = 0; s < 3; s++) {
                const spread = 14 + s * 15
                const to = {
                    x: at.x + (s === 1 ? spread : -spread),
                    y: at.y + (s === 0 ? -spread * 0.6 : spread * 0.6),
                }
                streaks.push({
                    from,
                    to,
                    bow: (s === 1 ? 1 : -1) * (0.05 + s * 0.03),
                    tone,
                    width,
                    age: -s * 45,
                    grow: strong ? 150 : 165,
                    hold: 90,
                    fade: 220,
                })
            }
        }
        glows.push({ x: at.x, y: at.y, tone, age: 0, life: strong ? 520 : 420, r: strong ? 82 : 60 })
        rings.push({ x: at.x, y: at.y, tone, age: 0, life: strong ? 520 : 440, from: 12, to: strong ? 150 : 110, width: strong ? 7 : 5 })
        rings.push({ x: at.x, y: at.y, tone, age: -90, life: strong ? 620 : 520, from: 8, to: strong ? 200 : 150, width: strong ? 3.4 : 2.4 })
        spawnSparks(at, tone, strong ? 26 : 16, strong ? 6.2 : 4.8)
        ensure()
    }

    function guide({ from, to, tone }: { from: Pt; to: Pt; tone: string }) {
        streaks.push({
            from, to, bow: 0.16, tone, width: 3.2,
            age: 0, grow: 300, hold: 800, fade: 200,
        })
        // 终点轻轻一闪，提示落点
        glows.push({ x: to.x, y: to.y, tone, age: -280, life: 520, r: 34 })
        rings.push({ x: to.x, y: to.y, tone, age: -300, life: 420, from: 4, to: 34, width: 2 })
        ensure()
    }

    /** 无懈可击：粗光带 + 落点连续两圈冲击波 + 火星，反制（strong）再加一档 */
    function surge({ from, to, tone = 'negate', strong = false }: {
        from: Pt; to: Pt; tone?: string; strong?: boolean
    }) {
        streaks.push({
            from, to, bow: 0.1, tone,
            width: strong ? 6.4 : 4.4,
            age: 0, grow: strong ? 150 : 220, hold: strong ? 640 : 460, fade: 240,
        })
        glows.push({ x: to.x, y: to.y, tone, age: 0, life: strong ? 640 : 440, r: strong ? 96 : 64 })
        rings.push({ x: to.x, y: to.y, tone, age: 0, life: strong ? 560 : 440, from: 12, to: strong ? 168 : 110, width: strong ? 6 : 4 })
        rings.push({ x: to.x, y: to.y, tone, age: -90, life: strong ? 680 : 520, from: 8, to: strong ? 220 : 148, width: strong ? 3.2 : 2.4 })
        spawnSparks(to, tone, strong ? 24 : 12, strong ? 5.4 : 3.8)
        ensure()
    }

    function dispose() {
        ro.disconnect()
        if (raf) cancelAnimationFrame(raf)
        raf = 0
        running = false
        particles.length = 0
        streaks.length = 0
        rings.length = 0
        glows.length = 0
        canvas.remove()
    }

    return { slash, guide, impact, surge, dispose }
}
