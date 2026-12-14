import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import App from './App'
import ErrorBoundary from './components/ErrorBoundary'
import { playSfx } from './audio/sfx'
import { syncFxLevel } from './fx/track'
import { startPerfWatch } from './perf/longtask'
import { PerfHud } from './perf/PerfHud'
import './styles/tokens.css'
import './index.css'

// 单文件版以 file:// 打开，BrowserRouter 无法解析本地路径，改用 hash 路由
const Router = window.location.protocol === 'file:' ? HashRouter : BrowserRouter

// 特效档位写到 <html data-fx>，纯 CSS 动效据此自停
syncFxLevel()

// 流畅度观测：长任务 / 帧间隔 / 引擎占用；F3 打开浮层
startPerfWatch()

// 按钮按压的纸质轻叩：卡牌选择另有视觉反馈，这里只管真正的按钮
document.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return
    const target = ev.target as Element | null
    const btn = target?.closest?.('button, [role="button"]')
    if (!btn || btn.hasAttribute('disabled')) return
    playSfx('click')
}, true)

ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
        <ErrorBoundary>
            <Router>
                <App />
            </Router>
            <PerfHud />
        </ErrorBoundary>
    </React.StrictMode>
)
