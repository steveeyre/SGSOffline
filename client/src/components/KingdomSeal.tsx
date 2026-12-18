import { useState } from 'react'
import type { GeneralDefinition } from 'sgsoffline-shared'
import './KingdomSeal.css'

type Kingdom = GeneralDefinition['kingdom']

const KINGDOM_LABEL: Record<Kingdom, string> = { wei: '魏', shu: '蜀', wu: '吴', qun: '群' }

/** 势力角标贴图：QSanguosha 的 `image/kingdom/corner/*.png`（49×44，左上角圆角牌） */
const KINGDOM_SEAL: Record<Kingdom, string> = {
    wei: '/image/kingdom/corner/wei.png',
    shu: '/image/kingdom/corner/shu.png',
    wu: '/image/kingdom/corner/wu.png',
    qun: '/image/kingdom/corner/qun.png',
}

/**
 * 武将卡左上角的势力角标（魏 / 蜀 / 吴 / 群）。
 * 贴图缺失时（单文件版不内联 `/image/*`，或本机没放素材）退回首字小方印，
 * 信息不丢。位置由宿主卡片给出（绝对定位），尺寸用宿主 CSS 的 `--ks-w` 覆盖。
 */
export function KingdomSeal({ kingdom, className = '' }: { kingdom?: Kingdom; className?: string }) {
    const [failed, setFailed] = useState(false)
    if (!kingdom || !KINGDOM_SEAL[kingdom]) return null
    const label = KINGDOM_LABEL[kingdom]
    if (failed) {
        return (
            <span className={`kingdom-seal kingdom-seal-fallback ks-${kingdom} ${className}`.trim()} aria-label={`势力：${label}`}>
                {label}
            </span>
        )
    }
    return (
        <img className={`kingdom-seal ${className}`.trim()} src={KINGDOM_SEAL[kingdom]} alt={`势力：${label}`}
            draggable={false} decoding="async" onError={() => setFailed(true)} />
    )
}
