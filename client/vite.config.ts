import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
    plugins: [react()],
    resolve: {
        alias: {
            'sgsoffline-shared': path.resolve(__dirname, '../shared/src/index.ts'),
        },
    },
    server: {
        port: 5174,
    },
    build: {
        // 单文件产物：build:standalone 把唯一的 chunk 整个内联进 SGSOffline.html，
        // 不做代码分割（拆出来的 chunk 是外部文件，单文件版加载不到），
        // 所以 rollup 的 500 kB chunk 上限对本项目没有意义。
        chunkSizeWarningLimit: 3000,
    },
})
