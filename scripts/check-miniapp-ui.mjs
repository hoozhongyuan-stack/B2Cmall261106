#!/usr/bin/env node
/**
 * 前端 UI 规范检查：
 * 1. 小程序 font-size 只能取 app.css 定义的 8 级刻度（750 设计稿）；
 * 2. 小程序与后台样式禁止裸色值（微页面渲染器自带区块调色板，单独豁免）；
 * 违规逐条输出文件与行号，供逐页改造时对账。
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const TARGETS = [
  {
    label: '小程序',
    dir: join(ROOT, 'apps/miniapp/src'),
    checkFontSize: true,
    /** 微页面区块调色板：与装修模板一一对应，不走品牌 token */
    hexExempt: new Set(['components/MicroRenderer.css']),
  },
  {
    label: '后台',
    dir: join(ROOT, 'apps/admin/src'),
    // 后台是桌面端布局，字号不套用小程序 750 刻度
    checkFontSize: false,
    hexExempt: new Set(),
  },
];
const ALLOWED_FONT_SIZES = new Set([20, 22, 24, 28, 30, 34, 40, 48, 64]);

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const problems = [];

for (const target of TARGETS) {
  for (const file of walk(target.dir)) {
    if (!file.endsWith('.css')) continue;
    const rel = relative(target.dir, file).split('\\').join('/');
    const lines = readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, index) => {
      const where = `${target.label}/${rel}:${index + 1}`;
      const fontSize = line.match(/font-size:\s*(-?\d+(?:\.\d+)?)px/);
      if (target.checkFontSize && fontSize) {
        const value = Number(fontSize[1]);
        if (!ALLOWED_FONT_SIZES.has(value)) {
          problems.push(`${where} 字号 ${value}px 不在刻度内（20/22/24/28/30/34/40/48/64）`);
        }
      }
      if (!target.hexExempt.has(rel) && /#[0-9a-fA-F]{3,8}\b/.test(line)) {
        problems.push(`${where} 使用了裸色值，请改用 var(--token)`);
      }
    });
  }
}

if (problems.length) {
  console.error(`前端 UI 规范检查失败，共 ${problems.length} 处：`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}

console.log('前端 UI 规范检查通过');
