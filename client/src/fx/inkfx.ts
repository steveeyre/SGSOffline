/**
 * 素材评审保留的 InkFX 动效：图集（sheet.png）+ 帧表（sheet.json）。
 *
 * 评审表里明确指定了用途的保留项都登记在这里；其余保留但未指定用途的剑式也一并登记，
 * 便于后续按场面补充。播放由 FxLayer.inkClip 负责，不依赖评审模式的 manifest.json，
 * 这样生产构建只加载真正用到的那几张图集。
 */

export type InkFxKey =
    | 'crescentCut'
    | 'crossSlash'
    | 'lotusBlades'
    | 'swordRain'
    | 'twinDragons'
    | 'whirlwindCut'
    | 'baguaArray'
    | 'heavenNet'
    | 'fiveElements'
    | 'inkChains'
    | 'mirrorWard'
    | 'starChart'
    | 'fiveElementWheel'
    | 'sakuraFall'
    | 'scrollOpen'

export type InkFxDef = {
    /** public/fx-review/inkfx 下的目录名 */
    clip: string
    /** 播放时最长边的 CSS 像素 */
    size: number
    fps: number
    blend?: 'lighter'
    /** 大范围/氛围类动效：精简档跳过 */
    screen?: boolean
}

export const INK_FX: Record<InkFxKey, InkFxDef> = {
    // 半月斬：技能伤害
    crescentCut: { clip: 'crescent-cut', size: 300, fps: 30 },
    // 十字劍氣：技能封锁
    crossSlash: { clip: 'cross-slash', size: 300, fps: 30 },
    lotusBlades: { clip: 'lotus-blades', size: 300, fps: 30 },
    // 萬劍雨：万箭齐发
    swordRain: { clip: 'sword-rain', size: 660, fps: 30, screen: true },
    twinDragons: { clip: 'twin-dragons', size: 360, fps: 30 },
    whirlwindCut: { clip: 'whirlwind-cut', size: 320, fps: 30 },
    // 八卦陣：八卦阵发动
    baguaArray: { clip: 'bagua-array', size: 320, fps: 30 },
    // 天羅地網：设伏的无效效果
    heavenNet: { clip: 'heaven-net', size: 380, fps: 30 },
    // 五行輪：设伏发动
    fiveElements: { clip: 'five-elements', size: 320, fps: 30 },
    // 墨鎖：铁索连环横置
    inkChains: { clip: 'ink-chains', size: 320, fps: 30 },
    // 鏡壁：仁王盾
    mirrorWard: { clip: 'mirror-ward', size: 320, fps: 30 },
    // 星斗：观星类技能（技能描述含“观看”）
    starChart: { clip: 'star-chart', size: 420, fps: 30 },
    // 五行輪轉：八卦阵生效
    fiveElementWheel: { clip: 'five-element-wheel', size: 320, fps: 30 },
    // 殘櫻飄落：桃园结义
    sakuraFall: { clip: 'sakura-fall', size: 640, fps: 34, screen: true },
    // 卷軸展開：新的回合开始
    scrollOpen: { clip: 'scroll-open', size: 560, fps: 30, screen: true },
}

export type InkAtlasFrame = { x: number; y: number; w: number; h: number }

export type LoadedInkFx = {
    def: InkFxDef
    sheet: HTMLImageElement
    frames: InkAtlasFrame[]
    /** 每帧的基准 CSS 尺寸（按帧表最长边归一到 def.size） */
    width: number
    height: number
}

const cache = new Map<InkFxKey, Promise<LoadedInkFx>>()

type AtlasJson = {
    frames?: Record<string, { frame?: { x: number; y: number; w: number; h: number } }>
}

function loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image()
        img.onload = () => resolve(img)
        img.onerror = () => reject(new Error(`加载动效图集失败：${src}`))
        img.decoding = 'async'
        img.src = src
    })
}

/** 读取并缓存一条 InkFX 图集；失败返回 rejected promise，调用方负责吞掉 */
export function loadInkFx(key: InkFxKey): Promise<LoadedInkFx> {
    const hit = cache.get(key)
    if (hit) return hit
    const def = INK_FX[key]
    const base = `/fx-review/inkfx/${def.clip}`
    const task = (async () => {
        const res = await fetch(`${base}/sheet.json`)
        if (!res.ok) throw new Error(`读取动效帧表失败：${base}/sheet.json (${res.status})`)
        const json = (await res.json()) as AtlasJson
        const entries = Object.keys(json.frames ?? {}).sort()
        const frames: InkAtlasFrame[] = []
        for (const name of entries) {
            const f = json.frames?.[name]?.frame
            if (f && f.w > 0 && f.h > 0) frames.push({ x: f.x, y: f.y, w: f.w, h: f.h })
        }
        if (frames.length === 0) throw new Error(`动效帧表为空：${base}/sheet.json`)
        const sheet = await loadImage(`${base}/sheet.png`)
        const first = frames[0]
        const scale = def.size / Math.max(first.w, first.h)
        return {
            def,
            sheet,
            frames,
            width: Math.round(first.w * scale),
            height: Math.round(first.h * scale),
        }
    })()
    // 失败不留在缓存里，下次事件还能重试（例如网络抖动）
    task.catch(() => { cache.delete(key) })
    cache.set(key, task)
    return task
}