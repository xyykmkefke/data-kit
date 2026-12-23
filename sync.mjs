// 把 data-kit.mjs 从真源同步到使用它的三仓 scripts/lib/，并写 data-kit.sha256 供 CI 门禁核对。
// 用法：node sync.mjs [--check] [--repo <name>]
//   --check      只核对是否一致，不写盘（CI 门禁可用）
//   --repo <name> 只处理指定仓（单仓 CI 场景）
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPOS = path.dirname(HERE);
const SOURCE = path.join(HERE, 'data-kit.mjs');
// 仅列出真正 import 共享内核的仓；cs2 / cyber-egg 无同类重复，不再同步。
const TARGETS = ['bangumi-anime-library', 'galgame-library', 'light-novel-library'];

const argv = process.argv.slice(2);
const checkOnly = argv.includes('--check');
const repoIdx = argv.indexOf('--repo');
const only = repoIdx >= 0 ? argv[repoIdx + 1] : null;
if (repoIdx >= 0 && !TARGETS.includes(only)) {
  console.error(`未知 --repo ${only}；可选：${TARGETS.join(', ')}`);
  process.exit(2);
}
const repos = only ? [only] : TARGETS;

const content = await readFile(SOURCE, 'utf8');
const sha = createHash('sha256').update(content).digest('hex');
let drift = 0;
for (const repo of repos) {
  const libDir = path.join(REPOS, repo, 'scripts', 'lib');
  const target = path.join(libDir, 'data-kit.mjs');
  const hashFile = path.join(libDir, 'data-kit.sha256');
  let current = null;
  let currentHash = null;
  try { current = await readFile(target, 'utf8'); } catch { /* 尚未同步 */ }
  try { currentHash = (await readFile(hashFile, 'utf8')).trim(); } catch { /* 尚未同步 */ }
  if (current === content && currentHash === sha) {
    console.log(`${repo}: 已同步`);
    continue;
  }
  drift += 1;
  if (checkOnly) {
    console.log(`${repo}: 未同步（--check，不写盘）`);
    continue;
  }
  await mkdir(libDir, { recursive: true });
  await writeFile(target, content, 'utf8');
  await writeFile(hashFile, sha + '\n', 'utf8');
  console.log(`${repo}: 已同步 → scripts/lib/data-kit.mjs + data-kit.sha256`);
}
if (checkOnly && drift) {
  console.error(`检测到 ${drift} 个仓副本与真源不一致，请运行 node sync.mjs`);
  process.exit(1);
}
