import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig(() => ({
    plugins: [react()],
    resolve: {
        alias: {
            'sgsoffline-shared': path.resolve(__dirname, '../shared/src/index.ts'),
        },
    },
    server: {
        port: 5174,
        watch: {
            // 只盯源码。.batch / dist / public / checks 动辄数万文件（批量产物、原画、检查缓存），
            // 全部交给 chokidar 监听会把 dev server 拖到 HTTP 请求几十秒不返回（白屏）。
            ignored: [
                '**/.batch/**',
                '**/.cache/**',
                '**/.tmp/**',
                '**/checks/**',
                '**/dist/**',
                '**/public/**',
                '**/node_modules/**',
                '**/.git/**',
            ],
        },
    },
    build: {
        // 单文件产物：build:standalone 把唯一的 chunk 整个内联进 SGSOffline.html，
        // 不做代码分割（拆出来的 chunk 是外部文件，单文件版加载不到），
        // 所以 rollup 的 500 kB chunk 上限对本项目没有意义。
        chunkSizeWarningLimit: 3000,
        // 常规构建允许按需加载（如素材评审浮层）；单文件构建用环境变量强制把动态 chunk 并回入口。
        rollupOptions: process.env.SGSOFFLINE_STANDALONE === '1'
            ? { output: { inlineDynamicImports: true } }
            : undefined,
    },
}))
