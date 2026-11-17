#!/usr/bin/env node
/**
 * 破坏性迁移守卫：
 * 本轮新增的迁移文件若包含删表/删列/删类型、TRUNCATE 或列类型变更，
 * 必须同时在文件里写明：
 *   -- destructive-change: 为什么必须删（数据如何处理）
 *   -- backup: 上线前备份方式（如 pnpm db:backup）
 *
 * 只检查相对基线新增或修改的迁移，历史迁移不追溯。
 * 基线优先级：BASE_SHA（CI 传入 PR base / push before）> origin/main > HEAD^。
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const MIGRATION_DIR = 'apps/api/prisma/migrations';

const DESTRUCTIVE = [
  [/\bDROP\s+(TABLE|COLUMN|TYPE|SCHEMA)\b/i, '删除表/列/类型'],
  [/\bTRUNCATE\b/i, '清空表'],
  [/\bALTER\s+COLUMN\s+\S+\s+(SET\s+DATA\s+)?TYPE\b/i, '列类型变更'],
  [/\bRENAME\s+(TABLE|COLUMN)\b/i, '重命名表/列'],
];

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

/** 相对基线的已跟踪改动 + 尚未提交的新迁移目录 */
function changedMigrations(base) {
  const tracked = git(['diff', '--name-only', '--diff-filter=AM', base, '--', MIGRATION_DIR]);
  const untracked = git(['ls-files', '--others', '--exclude-standard', '--', MIGRATION_DIR]);
  return [...new Set(`${tracked}\n${untracked}`.split('\n'))].filter((file) =>
    file.endsWith('migration.sql'),
  );
}

function resolveBase() {
  const candidates = [process.env.BASE_SHA, 'origin/main', 'HEAD^'];
  for (const ref of candidates) {
    if (!ref || /^0+$/.test(ref)) continue;
    try {
      git(['rev-parse', '--verify', `${ref}^{commit}`]);
      return ref;
    } catch {
      /* 尝试下一个基线 */
    }
  }
  return null;
}

const base = resolveBase();
if (!base) {
  console.error('无法确定迁移检查基线（缺少 git 历史），已跳过');
  process.exit(0);
}

const changed = changedMigrations(base);

const problems = [];
for (const file of changed) {
  let sql;
  try {
    sql = readFileSync(file, 'utf8');
  } catch {
    continue; // 文件在本次变更中被删除
  }
  const hits = DESTRUCTIVE.filter(([pattern]) => pattern.test(sql)).map(([, label]) => label);
  if (!hits.length) continue;
  if (!/^--\s*destructive-change:/m.test(sql)) {
    problems.push(`${file}：含破坏性变更（${hits.join('、')}），缺少 "-- destructive-change: 原因" 注释`);
  }
  if (!/^--\s*backup:/m.test(sql)) {
    problems.push(`${file}：含破坏性变更（${hits.join('、')}），缺少 "-- backup: 备份方式" 注释`);
  }
}

if (problems.length) {
  console.error(`破坏性迁移检查失败（基线 ${base}），共 ${problems.length} 处：`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}

console.log(`破坏性迁移检查通过（基线 ${base}，新增/修改迁移 ${changed.length} 个）`);
