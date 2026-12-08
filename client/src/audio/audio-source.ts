/**
 * 音频路径解析：所有音频都相对当前页面所在的目录取，而不是写死 `/audio/...`。
 * 单文件版（SGSOffline.html，file:// 打开）里 `/audio/...` 会被解析到盘符根目录，
 * 任何真实音效/语音都加载不到——这是「音效和语音都不响」的根因。
 *
 * 可用性有两套来源：
 * 1. 构建时内嵌的清单 `window.__SGS_AUDIO_MANIFEST__`（单文件版，file:// 下 fetch 不可用）；
 * 2. 开发服务器下按 HEAD 探测。
 */
const EMBEDDED = (globalThis as unknown as { __SGS_AUDIO_MANIFEST__?: string[] }).__SGS_AUDIO_MANIFEST__
let manifest: Set<string> | null = null

/** 页面所在目录；file:// 下同样适用 */
function baseDir(): string {
    if (typeof document === 'undefined') return '/'
    const href = document.baseURI || (typeof location !== 'undefined' ? location.href : '')
    if (!href) return '/'
    try {
        return new URL('.', href).href
    } catch {
        return '/'
    }
}

/** 相对 id（如 `system/button-down.ogg`）→ 可播放地址 */
export function audioUrl(rel: string): string {
    return `${baseDir()}audio/${rel}`
}

/** 构建内嵌的素材清单；开发服务器下为 null（退回 HEAD 探测） */
export function audioManifest(): Set<string> | null {
    if (!Array.isArray(EMBEDDED)) return null
    if (!manifest) manifest = new Set(EMBEDDED)
    return manifest
}
