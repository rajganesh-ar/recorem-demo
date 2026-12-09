"use client";
import type { CodingTask } from "./types";

/** Run the candidate's code against the task's tests in a throwaway Web Worker (2 s limit). */
export function runTests(task: CodingTask, code: string): Promise<{ name: string; ok: boolean; got: string }[]> {
  const src = `
    self.onmessage = (e) => {
      const { tests } = e.data;
      let fn;
      try { fn = new Function(${JSON.stringify(code + "\nreturn " + task.fnName + ";")})(); }
      catch (err) { self.postMessage(tests.map(t => ({ name: t.name, ok: false, got: "SyntaxError: " + err.message }))); return; }
      const out = tests.map(t => {
        try {
          const got = fn(...JSON.parse(JSON.stringify(t.args)));
          const g = JSON.stringify(got);
          return { name: t.name, ok: g === JSON.stringify(t.expect), got: g };
        } catch (err) { return { name: t.name, ok: false, got: String(err && err.message || err) }; }
      });
      self.postMessage(out);
    };`;
  const url = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
  const w = new Worker(url);
  return new Promise((resolve) => {
    const t = setTimeout(() => {
      w.terminate();
      resolve(task.tests.map((x) => ({ name: x.name, ok: false, got: "Timed out (infinite loop?)" })));
    }, 2000);
    w.onmessage = (e) => {
      clearTimeout(t);
      w.terminate();
      URL.revokeObjectURL(url);
      resolve(e.data);
    };
    w.postMessage({ tests: task.tests });
  });
}
