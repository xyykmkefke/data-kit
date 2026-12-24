// data-kit 自测：纯函数口径 + 原子写行为。
// 只依赖 node 内置模块；sync.mjs 需要同级业务仓，故不在本仓 CI 里跑。
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  isRealDate,
  isRealDateParts,
  writeFileAtomic,
  writeFileAtomicStable,
  parseWindow,
  readWindowVar,
} from "../data-kit.mjs";

function sandbox() {
  const dir = mkdtempSync(path.join(tmpdir(), "data-kit-test-"));
  return {
    dir,
    file(name) {
      return path.join(dir, name);
    },
    clean() {
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

test("isRealDate：闰年 2/29 通过，平年 2/29 拒绝", () => {
  assert.equal(isRealDate("2024-02-29"), true);
  assert.equal(isRealDate("2023-02-29"), false);
  assert.equal(isRealDate("2000-02-29"), true, "2000 是闰年");
  assert.equal(isRealDate("1900-02-29"), false, "1900 不是闰年");
});

test("isRealDate：格式合法但不存在的日期必须拒绝", () => {
  assert.equal(isRealDate("2024-02-31"), false);
  assert.equal(isRealDate("2024-04-31"), false);
  assert.equal(isRealDate("2024-13-01"), false);
  assert.equal(isRealDate("2024-00-10"), false);
});

test("isRealDate：格式不符与空值一律 false，不抛错", () => {
  for (const v of ["2024-1-1", "24-01-01", "2024/01/01", "", null, undefined, 20240101]) {
    assert.equal(isRealDate(v), false, `应拒绝 ${JSON.stringify(v)}`);
  }
});

test("isRealDateParts：分段版本与字符串版本口径一致", () => {
  assert.equal(isRealDateParts(2024, 2, 29), true);
  assert.equal(isRealDateParts(2023, 2, 29), false);
  assert.equal(isRealDateParts(2024, 12, 31), true);
});

test("writeFileAtomic：写入成功且不残留临时文件", async () => {
  const s = sandbox();
  try {
    const p = s.file("out.json");
    await writeFileAtomic(p, '{"a":1}');
    assert.equal(readFileSync(p, "utf8"), '{"a":1}');
    const leftovers = readdirSync(s.dir).filter((f) => f.includes(".tmp-"));
    assert.deepEqual(leftovers, [], "临时文件应被 rename 掉，不该残留");
  } finally {
    s.clean();
  }
});

test("writeFileAtomicStable：内容未变时沿用旧 generatedAt", async () => {
  const s = sandbox();
  try {
    const p = s.file("data.json");
    const old = '{"generatedAt":"2026-01-01T00:00:00Z","items":[1]}';
    writeFileSync(p, old, "utf8");
    await writeFileAtomicStable(p, '{"generatedAt":"2026-12-24T12:00:00Z","items":[1]}');
    assert.equal(readFileSync(p, "utf8"), old, "除时间戳外无变化时不该刷新缓存版本");
  } finally {
    s.clean();
  }
});

test("writeFileAtomicStable：内容变化时写入新时间戳", async () => {
  const s = sandbox();
  try {
    const p = s.file("data.json");
    writeFileSync(p, '{"generatedAt":"2026-01-01T00:00:00Z","items":[1]}', "utf8");
    const next = '{"generatedAt":"2026-12-24T12:00:00Z","items":[1,2]}';
    await writeFileAtomicStable(p, next);
    assert.equal(readFileSync(p, "utf8"), next);
  } finally {
    s.clean();
  }
});

test("parseWindow：解析数组与对象", () => {
  assert.deepEqual(parseWindow("window.DATA = [1,2,3];", "DATA"), [1, 2, 3]);
  assert.deepEqual(parseWindow(`window.CFG={"a":1};`, "CFG"), { a: 1 });
});

test("parseWindow：变量名有边界，GL_VNDB 不命中 GL_VNDB_EXTRA", () => {
  const raw = "window.GL_VNDB_EXTRA = [9];\nwindow.GL_VNDB = [1];";
  assert.deepEqual(parseWindow(raw, "GL_VNDB"), [1]);
});

test("parseWindow：字符串内的括号不参与配平", () => {
  assert.deepEqual(parseWindow(`window.D = ["a]b", "c{d"];`, "D"), ["a]b", "c{d"]);
});

test("parseWindow：缺分号、括号不闭合、不是数组对象都抛错", () => {
  assert.throws(() => parseWindow("window.D = [1,2]", "D"), /结尾缺少分号/);
  assert.throws(() => parseWindow("window.D = [1,2;", "D"), /括号不闭合/);
  assert.throws(() => parseWindow("window.D = 42;", "D"), /不是数组或对象/);
  assert.throws(() => parseWindow("window.OTHER = [1];", "D"), /未找到 D/);
});

test("readWindowVar：文件不存在返回 null，坏文件抛错", async () => {
  const s = sandbox();
  try {
    assert.equal(await readWindowVar(s.file("missing.js"), "D"), null);
    const p = s.file("bad.js");
    writeFileSync(p, "window.D = [1;", "utf8");
    await assert.rejects(() => readWindowVar(p, "D"), /括号不闭合/);
  } finally {
    s.clean();
  }
});
