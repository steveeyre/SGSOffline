import type { Pt } from './measure'
import { framesOf as clipFrames } from './effect-clips'
import type { ClipDef } from './effect-clips'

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
    /** 火杀：橙红余烬 */
    fire: [255, 122, 42],
    /** 雷杀：蓝白电弧 */
    thunder: [158, 210, 255],
    /** 万箭：木杆 + 金羽 */
    arrow: [206, 176, 120],
    /** 桃园：淡粉花瓣 */
    petal: [242, 154, 176],
    /** 五谷：金色谷粒 */
    grain: [232, 194, 96],
    /** 墨点 */
    ink: [24, 20, 16],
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
    /** 墨点：用正片叠底式的深色实心圆，不画白色亮芯与拖尾 */
    ink?: boolean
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
    /** 横向放大倍数：南蛮入侵用横向冲击波扫过整桌 */
    sx?: number
    sy?: number
}

/** 雷电折线：从上方随机起点劈到落点，每帧抖动一下，160ms 内消失 */
type Bolt = {
    from: Pt; at: Pt
    age: number; life: number
    width: number; jitter: number
}

/** 桌面氛围：极淡的墨尘，慢慢向上飘 */
type Mote = {
    x: number; y: number; vx: number; vy: number
    age: number; life: number; size: number
}

type Glow = {
    x: number; y: number; tone: string
    age: number; life: number
    r: number
}

/** 逐帧贴图特效（QS 素材）：一组 PNG 按时间顺序画在同一落点 */
type Clip = {
    images: HTMLImageElement[]
    at: Pt
    size: number
    age: number
    ms: number
    blend: GlobalCompositeOperation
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
    /** 属性伤害：火杀余烬 / 雷杀电弧，与普通伤害的墨色刀光区分 */
    element: (at: Pt, kind: 'fire' | 'thunder') => void
    /** 群体锦囊全桌特效：箭雨 / 横扫冲击波 / 花瓣 / 金谷 */
    aoe: (kind: 'arrow' | 'shock' | 'petal' | 'grain') => void
    /** 墨点飞溅：击杀特写落地时甩出几团墨 */
    ink: (at: Pt, count?: number) => void
    /** 逐帧贴图：牌的动画全部从这里放，落点一般就是牌桌正中 */
    clip: (at: Pt, def: ClipDef, delay?: number, tone?: string) => void
    /** 桌面氛围墨尘：开关一次即可，内部自己维持 ≤12 粒 */
    ambient: (on: boolean) => void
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
    const bolts: Bolt[] = []
    const motes: Mote[] = []
    const clips: Clip[] = []
    let ambientOn = false
    /** 氛围粒子的生成节奏：每 900ms 补一粒，总数封顶 12 */
    let moteClock = 0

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
        return particles.length > 0 || streaks.length > 0 || rings.length > 0
            || glows.length > 0 || bolts.length > 0 || clips.length > 0
            // 氛围模式要持续跑：粒子是慢慢生成的，不能因为「暂时没粒子」就停帧再也不回来
            || ambientOn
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
        // 标签页在后台时浏览器自己会停 rAF；这里再兜一层，避免切回来一口气补帧
        if (document.hidden) {
            raf = requestAnimationFrame(frame)
            return
        }
        // 只剩氛围墨尘时降到 ~30fps：静态桌面没必要 60 帧重绘整块画布
        const idle = particles.length === 0 && streaks.length === 0 && rings.length === 0
            && glows.length === 0 && bolts.length === 0 && clips.length === 0
        if (idle && now - last < 30) {
            raf = requestAnimationFrame(frame)
            return
        }
        ctx.clearRect(0, 0, width, height)
        drawClips(dt)
        drawGlows(dt)
        drawRings(dt)
        drawStreaks(dt)
        drawBolts(dt)
        drawParticles(dt)
        drawMotes(dt)
        if (busy()) {
            raf = requestAnimationFrame(frame)
        } else {
            running = false
            raf = 0
            ctx.clearRect(0, 0, width, height)
        }
    }

    // ── 逐帧贴图特效 ──
    function drawClips(dt: number) {
        if (!ctx) return
        for (let i = clips.length - 1; i >= 0; i--) {
            const c = clips[i]
            c.age += dt
            if (c.age < 0) continue
            const total = c.ms
            if (c.age >= total) { clips.splice(i, 1); continue }
            const frame = Math.min(c.images.length - 1, Math.floor((c.age / total) * c.images.length))
            const img = c.images[frame]
            // 还没解码完的帧跳过，避免画出一块空白
            if (!img || !img.complete || img.naturalWidth === 0) continue
            const longest = Math.max(img.naturalWidth, img.naturalHeight) || 1
            const scale = c.size / longest
            const w = img.naturalWidth * scale
            const h = img.naturalHeight * scale
            // 最后一帧略淡出，避免硬切
            const tail = 1 - Math.max(0, (c.age / total - 0.86) / 0.14)
            ctx.globalCompositeOperation = c.blend
            ctx.globalAlpha = Math.max(0, tail)
            ctx.drawImage(img, c.at.x - w / 2, c.at.y - h / 2, w, h)
        }
        ctx.globalAlpha = 1
        ctx.globalCompositeOperation = 'source-over'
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
            ctx.save()
            ctx.translate(r.x, r.y)
            ctx.scale(r.sx ?? 1, r.sy ?? 1)
            ctx.beginPath()
            ctx.arc(0, 0, radius, 0, Math.PI * 2)
            ctx.strokeStyle = rgba(r.tone, alpha)
            ctx.lineWidth = r.width * (1 - t * 0.7)
            ctx.stroke()
            // 内圈细环，增强层次
            ctx.beginPath()
            ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2)
            ctx.strokeStyle = rgba(r.tone, alpha * 0.45)
            ctx.lineWidth = Math.max(0.6, r.width * 0.28)
            ctx.stroke()
            ctx.restore()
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
            if (p.ink) {
                // 墨点：不叠亮、不拖尾，边缘随扩散变虚，像甩在宣纸上的墨
                const alpha = (1 - t) * (1 - t) * 0.85
                ctx.globalCompositeOperation = 'source-over'
                const r = p.size * (1 + t * 2.2)
                const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r)
                grad.addColorStop(0, rgba('ink', alpha))
                grad.addColorStop(0.62, rgba('ink', alpha * 0.7))
                grad.addColorStop(1, rgba('ink', 0))
                ctx.fillStyle = grad
                ctx.beginPath()
                ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
                ctx.fill()
                ctx.globalCompositeOperation = 'lighter'
                continue
            }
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

    // ── 雷电折线 ──
    function drawBolts(dt: number) {
        if (!ctx) return
        ctx.globalCompositeOperation = 'lighter'
        ctx.lineCap = 'round'
        for (let i = bolts.length - 1; i >= 0; i--) {
            const b = bolts[i]
            b.age += dt
            if (b.age >= b.life) { bolts.splice(i, 1); continue }
            // 每帧重新抖动：折线看起来在闪，而不是一张静态贴图
            const pts: Pt[] = [b.from]
            const segs = 4
            for (let s = 1; s <= segs; s++) {
                const t = s / segs
                const base = { x: b.from.x + (b.at.x - b.from.x) * t, y: b.from.y + (b.at.y - b.from.y) * t }
                pts.push(s === segs
                    ? b.at
                    : { x: base.x + (Math.random() - 0.5) * b.jitter, y: base.y + (Math.random() - 0.5) * b.jitter * 0.5 })
            }
            const alpha = 1 - b.age / b.life
            drawPolyline(pts, rgba('thunder', 0.35 * alpha), b.width * 3.4)
            drawPolyline(pts, rgba('thunder', 0.75 * alpha), b.width * 1.5)
            drawPolyline(pts, `rgba(240, 250, 255, ${0.95 * alpha})`, b.width * 0.5)
        }
        ctx.globalCompositeOperation = 'source-over'
    }

    // ── 氛围墨尘 ──
    function drawMotes(dt: number) {
        if (!ctx || !ambientOn) return
        moteClock += dt
        while (moteClock > 900 && motes.length < 12) {
            moteClock -= 900
            motes.push({
                x: Math.random() * width,
                y: height * (0.55 + Math.random() * 0.5),
                vx: (Math.random() - 0.5) * 8,
                vy: -(6 + Math.random() * 10),
                age: 0,
                life: 5200 + Math.random() * 3600,
                size: 0.8 + Math.random() * 1.5,
            })
        }
        for (let i = motes.length - 1; i >= 0; i--) {
            const m = motes[i]
            m.age += dt
            if (m.age >= m.life) { motes.splice(i, 1); continue }
            const step = dt / 16
            m.x += m.vx * step * 0.2
            m.y += m.vy * step * 0.2
            const t = m.age / m.life
            // 进出生淡、中间最淡，整体叠不上去
            const alpha = Math.sin(Math.PI * t) * 0.16
            ctx.beginPath()
            ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2)
            ctx.fillStyle = `rgba(46, 34, 18, ${alpha})`
            ctx.fill()
        }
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

    /** 属性伤害：【火杀】甩一蓬上飘的余烬，【雷杀】从上方劈一道蓝白电弧 */
    function element(at: Pt, kind: 'fire' | 'thunder') {
        if (kind === 'fire') {
            glows.push({ x: at.x, y: at.y, tone: 'fire', age: 0, life: 520, r: 62 })
            rings.push({ x: at.x, y: at.y, tone: 'fire', age: 0, life: 440, from: 8, to: 92, width: 4 })
            for (let i = 0; i < 18; i++) {
                const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * Math.PI * 0.9
                const v = 2.4 + Math.random() * 4.2
                particles.push({
                    x: at.x + (Math.random() - 0.5) * 16,
                    y: at.y + (Math.random() - 0.5) * 10,
                    vx: Math.cos(angle) * v,
                    // 火焰往上烧：重力取负
                    vy: Math.sin(angle) * v - 1.2,
                    age: 0,
                    life: 460 + Math.random() * 380,
                    size: 1.6 + Math.random() * 2.4,
                    tone: 'fire',
                    drag: 0.94,
                    gravity: -0.55,
                })
            }
        } else {
            glows.push({ x: at.x, y: at.y, tone: 'thunder', age: 0, life: 360, r: 84 })
            rings.push({ x: at.x, y: at.y, tone: 'thunder', age: 0, life: 360, from: 10, to: 118, width: 4.5 })
            bolts.push({
                from: { x: at.x + (Math.random() - 0.5) * 70, y: at.y - 190 },
                at,
                age: 0, life: 170, width: 3.2, jitter: 26,
            })
            spawnSparks(at, 'thunder', 12, 4.6)
        }
        ensure()
    }

    /** 群体锦囊：整桌一起受影响的四张牌各有一套 */
    function aoe(kind: 'arrow' | 'shock' | 'petal' | 'grain') {
        if (kind === 'arrow') {
            // 箭雨：从画面顶端斜插下来，横向铺满整桌
            for (let i = 0; i < 20; i++) {
                const x = (width / 20) * (i + 0.5) + (Math.random() - 0.5) * 30
                streaks.push({
                    from: { x: x + 26, y: -24 },
                    to: { x: x - 26, y: height * (0.5 + Math.random() * 0.34) },
                    bow: 0.02, tone: 'arrow', width: 2.6,
                    age: -i * 22, grow: 190, hold: 40, fade: 110,
                })
            }
        } else if (kind === 'shock') {
            // 南蛮：一条横向冲击波从上往下扫，再补一圈椭圆
            rings.push({ x: width / 2, y: height * 0.42, tone: 'slash', age: 0, life: 620, from: 30, to: width * 0.62, width: 9, sx: 1, sy: 0.22 })
            rings.push({ x: width / 2, y: height * 0.42, tone: 'kill', age: -120, life: 760, from: 20, to: width * 0.8, width: 4, sx: 1, sy: 0.18 })
            glows.push({ x: width / 2, y: height * 0.42, tone: 'slash', age: 0, life: 640, r: width * 0.32 })
        } else if (kind === 'petal') {
            // 桃园：淡粉花瓣自上飘落，速度慢、几乎不加速
            for (let i = 0; i < 26; i++) {
                particles.push({
                    x: Math.random() * width,
                    y: -10 - Math.random() * 40,
                    vx: (Math.random() - 0.5) * 1.4,
                    vy: 0.9 + Math.random() * 1.6,
                    age: 0,
                    life: 1400 + Math.random() * 900,
                    size: 2.4 + Math.random() * 2.2,
                    tone: 'petal',
                    drag: 0.99,
                    gravity: 0.06,
                })
            }
            glows.push({ x: width / 2, y: height * 0.5, tone: 'petal', age: 0, life: 900, r: width * 0.3 })
        } else {
            // 五谷：金色光点从桌面各处升起
            for (let i = 0; i < 20; i++) {
                particles.push({
                    x: Math.random() * width,
                    y: height * (0.5 + Math.random() * 0.45),
                    vx: (Math.random() - 0.5) * 1.2,
                    vy: -(1.2 + Math.random() * 2.4),
                    age: -Math.random() * 260,
                    life: 1200 + Math.random() * 700,
                    size: 1.6 + Math.random() * 1.8,
                    tone: 'grain',
                    drag: 0.97,
                    gravity: -0.12,
                })
            }
        }
        ensure()
    }

    /** 击杀落点的墨点飞溅：深色实心，和朱砂火花形成对比 */
    function ink(at: Pt, count = 7) {
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2
            const v = 2.6 + Math.random() * 4
            particles.push({
                x: at.x + (Math.random() - 0.5) * 10,
                y: at.y + (Math.random() - 0.5) * 10,
                vx: Math.cos(angle) * v,
                vy: Math.sin(angle) * v - 1.4,
                age: 0,
                life: 520 + Math.random() * 420,
                size: 2.2 + Math.random() * 3.4,
                tone: 'ink',
                drag: 0.9,
                gravity: 0.55,
                ink: true,
            })
        }
        ensure()
    }

    /** 逐帧贴图：整组的帧数决定时长，delay 用于让特效落在牌飞到位之后 */
    function clip(at: Pt, def: ClipDef, delay = 0, tone?: string) {
        const ms = def.ms ?? (def.files?.length ?? def.frames ?? 0) * 38
        // 垫一层同色光晕：素材本身大半是半透明笔触，直接铺在浅色桌面上几乎看不见
        if (tone) {
            glows.push({ x: at.x, y: at.y, tone, age: -delay, life: ms * 0.8, r: def.size * 0.44 })
        }
        clips.push({
            images: clipFrames(def),
            at,
            size: def.size ?? 280,
            age: -delay,
            ms,
            blend: def.blend ?? 'source-over',
        })
        ensure()
    }

    /** 桌面氛围：开关即可，粒子上限与节奏都在内部管 */
    function ambient(on: boolean) {
        ambientOn = on
        if (!on) {
            motes.length = 0
            return
        }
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
        bolts.length = 0
        motes.length = 0
        clips.length = 0
        canvas.remove()
    }

    return { slash, guide, impact, surge, element, aoe, ink, clip, ambient, dispose }
}
