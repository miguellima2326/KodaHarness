import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// md.js é script comum da página (sem módulos): carrega como o navegador faria.
const mdBlocos = new Function(`${readFileSync("src-tauri/src/celular/md.js", "utf8")}; return mdBlocos;`)() as (t: string) => any[];
const tags = (t: string) => mdBlocos(t).map((b) => b[0]);

test("blocos comuns", () => {
  assert.deepEqual(tags("# T\n\ntexto\n- a\n- b\n\n1. c\n```\n**x**\n```\n| a | b |\n|---|---|\n| 1 | 2 |"), ["h3", "p", "ul", "ol", "pre", "table"]);
});

test("negrito, código e link só http", () => {
  const [p] = mdBlocos("**oi** `a*b` [s](https://x.dev) [m](javascript:alert(1))");
  assert.deepEqual(p[1].filter((x: unknown) => Array.isArray(x)).map((x: any) => x[0]), ["strong", "code", "a"]);
});

test("HTML continua texto e nada trava", () => {
  assert.deepEqual(mdBlocos("<img src=x>")[0], ["p", ["<img src=x>"]]);
  assert.deepEqual(tags("| sem tabela\n```\naberto"), ["p", "pre"]);
});
