# _data-kit — 数据层共享纯函数

单一真源，消除各仓数据层重复实现的口径漂移。

## 为什么不直接跨仓 import

各仓 CI 均为**单仓 checkout**，`../_data-kit/` 在 CI 里不存在；直接跨仓相对导入会让所有仓的 CI 失败。因此采用「真源 + 仓内副本」：

- `data-kit.mjs` — canonical source（本文件）
- `sync.mjs` — 把真源同步到使用它的三仓 `scripts/lib/data-kit.mjs`，并写 `data-kit.sha256`
- 各业务脚本只 import **仓内副本**，CI 无需任何额外 checkout；CI 用 `data-kit.sha256` 做一致性门禁

## 同步范围

`bangumi-anime-library`、`galgame-library`、`light-novel-library`（真正 import 共享内核的仓）。
cs2-schedule / cyber-egg-memo 无同类重复，不再同步。

## 使用

```bash
# 修改 data-kit.mjs 后
node sync.mjs                    # 同步到三仓（含 sha256）
node sync.mjs --check            # 只核对一致性
node sync.mjs --check --repo bangumi-anime-library  # 单仓 CI 用

# 业务脚本中
import { isRealDate, writeFileAtomic, parseWindow } from './lib/data-kit.mjs';
```

## 收录函数

| 函数 | 用途 | 替换的重复实现 |
|---|---|---|
| `isRealDate(s)` | 校验 YYYY-MM-DD 真实日历日 | bangumi `fetch-bangumi` / `check-data`、galgame `check-data` |
| `isRealDateParts(y,mo,day)` | 分段参数版本 | galgame `fetch-recent-index` |
| `writeFileAtomic` | 原子写（pid+UUID，失败清理） | bangumi / galgame / LN 三套变体 |
| `writeFileAtomicStable` | 内容未变沿用旧 generatedAt | LN `fs-atomic.mjs` |
| `parseWindow(raw,name)` | window 赋值括号配平解析 | galgame `window-data.mjs` |
| `readWindowVar(file,name)` | 读 window 文件，坏则抛错 | galgame `window-data.mjs` |

## 口径约定

见 `frontend-opt/DOC-CONVENTIONS.md §数据层口径约定`。
