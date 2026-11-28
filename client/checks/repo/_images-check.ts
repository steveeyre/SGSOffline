/**
 * 原画资源检查：public/generals 统一 webp，且映射不得指向不存在的文件。
 *
 * 目录里混着 png/jpg 时浏览器不会报错，单文件构建也能按文件头猜 MIME，所以格式不统一
 * 长期没人发现；映射写错文件名则更隐蔽——`liushan_jie.webp` 在 jpg→webp 那次改名后
 * 就不存在了，界刘禅一直没图，直到逐条核对才暴露。
 */
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { GENERAL_IMAGE } from '../../src/data/generalImages'
import { check, finishChecks } from '../harness'

const dir = join(process.cwd(), 'public', 'generals')
const files = new Set(readdirSync(dir))
const entries = Object.entries(GENERAL_IMAGE)

const nonWebpRef = entries.filter(([, p]) => !p.endsWith('.webp'))
check('原画映射统一指向 webp', nonWebpRef.length === 0, nonWebpRef.map(([k, p]) => `${k} -> ${p}`))

const missing = entries.filter(([, p]) => !files.has(p.split('/').pop()!))
check('原画映射指向的文件都存在', missing.length === 0, missing.map(([k, p]) => `${k} -> ${p}`))

const stray = [...files].filter((f) => !f.endsWith('.webp'))
check('原画目录只保留 webp', stray.length === 0, stray)

console.log(`\n原画映射 ${entries.length} 条，目录文件 ${files.size} 个`)
finishChecks('原画资源检查')
