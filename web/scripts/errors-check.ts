/**
 * Every error a route can send reads in English on an English page (UX review 5 Nov 2026,
 * decision 6), checked offline in CI. Each literal message a route or a server helper passes to
 * fail(), and the shared ones they hand on (RATE_REFUSED, TICKET_ERRORS), has its English in
 * lib/route-errors.ts; a placeholder in a template message stands for any number or reason. The
 * other way round too: an entry in that table that no code sends any more is dead weight, and
 * the check names it.
 *
 *   npm run errors:check
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { englishFor, errorBody } from "../src/lib/route-errors";

const ROOT = path.join(__dirname, "..");
const results: { name: string; ok: boolean; note?: string }[] = [];
const check = (name: string, ok: boolean, note?: string) => results.push({ name, ok, note: ok ? undefined : note });

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(name) ? [p] : [];
  });
}

const TABLE = path.join(ROOT, "src/lib/route-errors.ts");
const files = walk(path.join(ROOT, "src")).filter((f) => f !== TABLE);
const src = new Map(files.map((f) => [f, readFileSync(f, "utf8")]));
const literal = (s: string) => s.replace(/\$\{[^}]*\}/g, "8");

// What the routes send.
const messages = new Set<string>();
for (const [f, text] of src) {
  if (!f.includes(`${path.sep}app${path.sep}api${path.sep}`) && !f.includes(`${path.sep}lib${path.sep}`)) continue;
  for (const m of text.matchAll(/\bfail\(\s*\d+\s*,\s*(?:"([^"]+)"|`([^`]+)`)/g)) messages.add(literal(m[1] ?? m[2]));
}
const block = (f: string, name: string) => readFileSync(path.join(ROOT, f), "utf8").match(new RegExp(`${name}[^=]*=\\s*\\{([\\s\\S]*?)\\n\\};`))?.[1] ?? "";
for (const [f, name] of [["src/lib/rate.ts", "RATE_REFUSED"], ["src/lib/tickets/server.ts", "TICKET_ERRORS"]] as const) {
  for (const m of block(f, name).matchAll(/:\s*(?:"([^"]+)"|`([^`]+)`)/g)) messages.add(literal(m[1] ?? m[2]));
}
const duplicate = readFileSync(path.join(ROOT, "src/app/api/listings/route.ts"), "utf8").match(/const DUPLICATE = "([^"]+)"/)?.[1];
if (duplicate) messages.add(duplicate);

const untranslated = [...messages].filter((m) => !englishFor(m));
check(`every one of the ${messages.size} errors the routes send has its English`, messages.size > 120 && untranslated.length === 0, untranslated.join(" | ") || `only ${messages.size} found`);

// What the table holds that nothing sends: its exact entries, looked for in the code and in the
// database's own messages (supabase/migrations).
const table = readFileSync(TABLE, "utf8");
const exact = [...(table.match(/const EXACT[^=]*=\s*\{([\s\S]*?)\n\};/)?.[1] ?? "").matchAll(/^\s*"((?:[^"\\]|\\.)+)":/gm)].map((m) => m[1]);
const migrations = path.join(ROOT, "..", "supabase", "migrations");
const sql = readdirSync(migrations).map((f) => readFileSync(path.join(migrations, f), "utf8")).join("\n");
const everywhere = [...src.values()].join("\n") + sql;
const dead = exact.filter((e) => !everywhere.includes(e));
check(`every one of the ${exact.length} exact entries in the table is still sent somewhere`, exact.length > 100 && dead.length === 0, dead.join(" | "));

check("an error body carries both languages, and a message without English still goes out", errorBody("masuk dulu").error_en === "sign in first" && errorBody("permission denied for table x").error_en === undefined);
check("a message with a number keeps it", englishFor("satu akun paling banyak punya 3 listing yang tayang atau direview") === "one account can have at most 3 listings live or in review");

for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.note ? `  (${r.note})` : ""}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks pass`);
process.exit(failed ? 1 : 0);
