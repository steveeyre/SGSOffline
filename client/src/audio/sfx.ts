/**
 * 音效：界面反馈优先用 public/audio/system 的素材（按钮、摸牌、判定、受伤、回复、胜负），
 * 素材缺失或单文件构建时退回 Web Audio 合成。合成音音量刻意压低，只做操作反馈。
 */
import { getSettings } from '../engine/settings'
import { audioManifest, audioUrl } from './audio-source'

export type SfxKind = 'click' | 'tick' | 'draw' | 'play' | 'damage' | 'heal' | 'judge' | 'skill'

/** 与合成音一一对应的界面音效；play/skill 保留合成音，避免和今后的出牌语音抢声道。
    id 一律相对 `audio/` 目录，实际路径由 audioUrl() 按页面所在目录拼接。 */
const SYSTEM_SOUND: Partial<Record<SfxKind, readonly string[]>> = {
    click: ['system/button-down.ogg'],
    tick: ['system/button-hover.ogg'],
    draw: ['system/draw1.ogg', 'system/draw2.ogg'],
    damage: ['system/injure1.ogg', 'system/injure2.ogg', 'system/injure3.ogg'],
    heal: ['system/recover.ogg'],
    judge: ['system/judge.ogg'],
}

const SYSTEM_VOLUME: Record<string, number> = {
    click: 0.32, tick: 0.36, draw: 0.45, damage: 0.55, heal: 0.5, judge: 0.45,
}

/** 胜负音只在结算页触发，单独一套路径 */
const RESULT_SOUND: Record<'win' | 'lose', string> = {
    win: 'system/win.ogg',
    lose: 'system/lose.ogg',
}

/** HEAD 探测：素材存在才用真实音频；缺失时永远走合成音。
    Vite 对不存在的静态文件会回退 index.html（200 text/html），因此必须看 content-type，
    否则会把 HTML 当音频塞进 <audio>。 */
const available = new Map<string, boolean>()
const pendingProbes = new Map<string, Promise<boolean>>()
const audioCache = new Map<string, HTMLAudioElement>()

/** 单文件版把素材清单内嵌进 html：file:// 下没有 HEAD，直接看清单 */
function listed(rel: string): boolean | undefined {
    const manifest = audioManifest()
    if (!manifest) return undefined
    return manifest.has(rel)
}

export function probeAudio(rel: string): Promise<boolean> {
    const embedded = listed(rel)
    if (embedded !== undefined) {
        available.set(rel, embedded)
        return Promise.resolve(embedded)
    }
    const known = available.get(rel)
    if (known !== undefined) return Promise.resolve(known)
    const pending = pendingProbes.get(rel)
    if (pending) return pending
    if (typeof fetch !== 'function') return Promise.resolve(false)
    const task = fetch(audioUrl(rel), { method: 'HEAD' })
        .then((res) => {
            const type = res.headers.get('content-type') ?? ''
            const audio = /^(audio\/|application\/ogg|application\/octet-stream|binary\/octet-stream)/i.test(type)
            const ok = res.ok && audio
            available.set(rel, ok)
            return ok
        })
        .catch(() => {
            available.set(rel, false)
            return false
        })
        .finally(() => pendingProbes.delete(rel))
    pendingProbes.set(rel, task)
    return task
}

if (typeof window !== 'undefined' && !audioManifest()) {
    for (const paths of Object.values(SYSTEM_SOUND)) paths?.forEach((path) => void probeAudio(path))
    Object.values(RESULT_SOUND).forEach((path) => void probeAudio(path))
}

function playFile(rel: string, volume: number): boolean {
    const embedded = listed(rel)
    const ok = embedded !== undefined ? embedded : available.get(rel) === true
    if (!ok) {
        void probeAudio(rel)
        return false
    }
    let el = audioCache.get(rel)
    if (!el) {
        el = new Audio(audioUrl(rel))
        el.preload = 'auto'
        el.volume = volume
        // 清单里有、磁盘上缺（复制漏了）时退回合成音，不要静默到底
        el.addEventListener('error', () => available.set(rel, false), { once: true })
        audioCache.set(rel, el)
    }
    try {
        el.currentTime = 0
        void el.play().catch(() => {})
        return true
    } catch {
        return false
    }
}

let ctx: AudioContext | null = null
let noise: AudioBuffer | null = null
/** 分种类记上次播报时间：同一秒里「按压声」与「出牌声」可以叠，同类回声仍然去重 */
const lastAtByKind = new Map<SfxKind, number>()

function ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (!ctx) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!Ctor) return null
        ctx = new Ctor()
    }
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
}

function noiseBuffer(ac: AudioContext): AudioBuffer {
    if (noise) return noise
    const len = Math.floor(ac.sampleRate * 0.4)
    const buf = ac.createBuffer(1, len, ac.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1
    noise = buf
    return buf
}

function burst(ac: AudioContext, at: number, dur: number, freq: number, gain: number, type: BiquadFilterType): void {
    const src = ac.createBufferSource()
    src.buffer = noiseBuffer(ac)
    const filter = ac.createBiquadFilter()
    filter.type = type
    filter.frequency.value = freq
    const amp = ac.createGain()
    amp.gain.setValueAtTime(0.0001, at)
    amp.gain.exponentialRampToValueAtTime(gain, at + 0.012)
    amp.gain.exponentialRampToValueAtTime(0.0001, at + dur)
    src.connect(filter).connect(amp).connect(ac.destination)
    src.start(at)
    src.stop(at + dur + 0.02)
}

function tone(
    ac: AudioContext,
    at: number,
    dur: number,
    from: number,
    to: number,
    gain: number,
    type: OscillatorType,
): void {
    const osc = ac.createOscillator()
    const amp = ac.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(from, at)
    osc.frequency.exponentialRampToValueAtTime(to, at + dur)
    amp.gain.setValueAtTime(0.0001, at)
    amp.gain.exponentialRampToValueAtTime(gain, at + 0.015)
    amp.gain.exponentialRampToValueAtTime(0.0001, at + dur)
    osc.connect(amp).connect(ac.destination)
    osc.start(at)
    osc.stop(at + dur + 0.02)
}

export function playSfx(kind: SfxKind): void {
    if (getSettings().muted) return
    // 去重与音频上下文解耦：素材可用时不必创建 AudioContext
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    const last = lastAtByKind.get(kind) ?? -Infinity
    if (now - last < 60) return
    lastAtByKind.set(kind, now)

    const paths = SYSTEM_SOUND[kind]
    if (paths && paths.length > 0) {
        const path = paths[Math.floor(Math.random() * paths.length)]
        if (playFile(path, SYSTEM_VOLUME[kind] ?? 0.4)) return
    }

    const ac = ensure()
    if (!ac) return
    const t = ac.currentTime + 0.005

    switch (kind) {
        case 'click':
            // 纸面轻叩：极短高频噪，音量压到只够听见
            burst(ac, t, 0.035, 3600, 0.022, 'bandpass')
            break
        case 'tick':
            // 拖拽扫到目标："咔"一声定位，比按压声更低更长一点
            burst(ac, t, 0.05, 2400, 0.028, 'bandpass')
            break
        case 'draw':
            burst(ac, t, 0.09, 2200, 0.05, 'bandpass')
            break
        case 'play':
            burst(ac, t, 0.12, 1400, 0.06, 'lowpass')
            break
        case 'skill':
            tone(ac, t, 0.18, 620, 880, 0.05, 'triangle')
            break
        case 'damage':
            tone(ac, t, 0.2, 150, 68, 0.11, 'sine')
            burst(ac, t, 0.1, 700, 0.05, 'lowpass')
            break
        case 'heal':
            tone(ac, t, 0.24, 520, 760, 0.045, 'triangle')
            break
        case 'judge':
            tone(ac, t, 0.14, 900, 880, 0.04, 'square')
            break
        default:
            break
    }
}

/** 结算音：素材缺失时不合成，避免用不搭的提示音冒充胜负 */
export function playResultSfx(result: 'win' | 'lose'): void {
    if (getSettings().muted) return
    playFile(RESULT_SOUND[result], 0.55)
}
