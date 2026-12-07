/**
 * What the nightly deep check (scripts/deep-check.sh) leaves behind, measured. `save`, before the
 * checks, writes a snapshot: every table's row count, every stored file's name, every account's id
 * (no addresses), and the demo accounts' profiles. `finish`, after them, puts the demo profiles back
 * as they were, clears the attempt counts and staff file reads the demo and check accounts left
 * during the run (what was cleaned by hand on 5 Dec 2026), then compares with the snapshot.
 *
 * Tables are compared row by row, by id (the snapshot keeps ids, never rows). It fails on what a
 * check made and left: an example.com account, a show ev-zz-..., a row naming a check account or
 * show, a row that appeared dated before the run, a file whose listing or order is gone. It also
 * fails when an account, or a row of a core table, that was there before is gone. The demo reset's
 * rows (dated in the past, how many depends on the date) and a real person's doing during the run
 * are printed as a NOTE and pass.
 *
 *   npx tsx scripts/deep-state.ts save /tmp/deep/state.json
 *   npx tsx scripts/deep-state.ts finish /tmp/deep/state.json
 */
import { readFile, writeFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { isTestAddress } from "../src/lib/email/test-accounts";
import { isDemoEmail } from "../src/lib/supabase/demo";
import { loadTarget } from "./lib/target-env.mjs";

loadTarget();
const [mode, file] = process.argv.slice(2);
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const KEY = process.env.SUPABASE_SECRET_KEY ?? "";
// Untyped on purpose: every table and view the Data API serves is counted, by name.
const admin = createClient(URL_, KEY, { auth: { persistSession: false } });

/** Rows here never go away in normal use, so fewer of them after a run means a check deleted one. */
const CORE = ["events", "tiers", "listings", "orders", "payments", "disputes", "dispute_replies", "profiles", "beta_feedback", "event_requests"];
/** What a check's rows carry: its shows' and listings' ids, and its accounts' domains. */
const MARKERS = ["ev-zz-", "ls-zz-", "@example.com", "@example.org", "@example.net", "@demo.lummy.id"];

/** Each table's primary key, where it is not `id`. */
const PRIMARY: Record<string, string[]> = { beta_feedback: ["account_id"], disputes: ["order_id"], listing_barcodes: ["listing_id", "barcode_hmac"] };
/** Ids of a check's demo data (lib/mock/seed-orders, api/demo/reset), which the reset dates in the past. */
const DEMO_ID = /"(?:or|ls)-demo-/;

type Rows = { key: string; ids: string[]; demo: string[] };
type State = {
  at: string;
  counts: Record<string, number | null>;
  /** Each table's row ids (never the rows), and which of them are the demo accounts'. */
  rows?: Record<string, Rows | null>;
  objects: string[];
  users: { id: string; test: boolean; demo: boolean }[];
  demoProfiles: Record<string, unknown>[];
};

/** Every row of a table, ordered by its key; null when the key cannot be read (a view without it). */
async function rowsOf(name: string): Promise<{ key: string; rows: Record<string, unknown>[] } | null> {
  const cols = PRIMARY[name] ?? ["id"];
  const all: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 1000) {
    let q = admin.from(name).select("*");
    for (const c of cols) q = q.order(c);
    const { data, error } = await q.range(from, from + 999);
    if (error) return null;
    all.push(...(data as Record<string, unknown>[]));
    if (data.length < 1000) break;
  }
  return { key: cols.join("+"), rows: all };
}
const idOf = (key: string, row: Record<string, unknown>) => key.split("+").map((c) => String(row[c])).join("+");
/** A row of the demo accounts: theirs by id, or the demo reset's own (or-demo-..., ls-demo-...). */
const isDemoRow = (row: Record<string, unknown>, demoIds: string[]) => {
  const text = JSON.stringify(row);
  return DEMO_ID.test(text) || demoIds.some((id) => text.includes(id));
};

/** Every table and view the Data API serves, from its own description. */
async function tables(): Promise<string[]> {
  const r = await fetch(`${URL_}/rest/v1/`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, Accept: "application/openapi+json" } });
  if (!r.ok) throw new Error(`table list: HTTP ${r.status}`);
  const spec = (await r.json()) as { definitions?: Record<string, unknown> };
  return Object.keys(spec.definitions ?? {}).sort();
}

async function counts(names: string[]) {
  const out: Record<string, number | null> = {};
  for (const name of names) {
    const { count, error } = await admin.from(name).select("*", { count: "exact", head: true });
    out[name] = error ? null : (count ?? 0);
  }
  return out;
}

/** Every stored file, as bucket/path; a bucket's folders one level down (evidence/<order>/...). */
async function objects() {
  const names: string[] = [];
  const { data: buckets, error } = await admin.storage.listBuckets();
  if (error) throw new Error(`buckets: ${error.message}`);
  for (const b of buckets ?? []) {
    const list = async (prefix: string) => {
      const all: { name: string; id: string | null }[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error: e } = await admin.storage.from(b.name).list(prefix, { limit: 1000, offset });
        if (e) throw new Error(`${b.name}/${prefix}: ${e.message}`);
        all.push(...(data ?? []));
        if ((data ?? []).length < 1000) break;
      }
      return all;
    };
    for (const item of await list("")) {
      // A folder has no id; what is inside it counts.
      if (item.id) names.push(`${b.name}/${item.name}`);
      else for (const inner of await list(item.name)) names.push(`${b.name}/${item.name}/${inner.name}`);
    }
  }
  return names.sort();
}

async function users() {
  const out: { id: string; email: string }[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`accounts: ${error.message}`);
    out.push(...data.users.map((u) => ({ id: u.id, email: u.email ?? "" })));
    if (data.users.length < 1000) break;
  }
  return out;
}

async function save() {
  const at = new Date().toISOString();
  const all = await users();
  const demoIds = all.filter((u) => isDemoEmail(u.email)).map((u) => u.id);
  const demoProfiles = demoIds.length ? ((await admin.from("profiles").select("*").in("id", demoIds)).data ?? []) : [];
  const names = await tables();
  const rows: Record<string, Rows | null> = {};
  for (const name of names) {
    const r = await rowsOf(name);
    rows[name] = r && { key: r.key, ids: r.rows.map((x) => idOf(r.key, x)), demo: r.rows.filter((x) => isDemoRow(x, demoIds)).map((x) => idOf(r.key, x)) };
  }
  const state: State = {
    at,
    counts: await counts(names),
    rows,
    objects: await objects(),
    users: all.map((u) => ({ id: u.id, test: isTestAddress(u.email), demo: isDemoEmail(u.email) })),
    demoProfiles,
  };
  await writeFile(file, JSON.stringify(state), { mode: 0o600 });
  const tableCount = Object.keys(state.counts).length;
  console.log(`snapshot at ${at}: ${tableCount} tables, ${state.objects.length} files, ${all.length} accounts (${demoIds.length} demo)`);
}

async function finish() {
  const before = JSON.parse(await readFile(file, "utf8")) as State;
  const lines: string[] = [];
  let failed = 0;
  const fail = (s: string) => {
    failed++;
    lines.push(`FAIL  ${s}`);
  };
  const note = (s: string) => lines.push(`NOTE  ${s}`);
  const pass = (s: string) => lines.push(`PASS  ${s}`);

  // --- Put the demo accounts back: profiles as they were, no attempt counts or file reads of the run.
  const demoIds = before.users.filter((u) => u.demo).map((u) => u.id);
  let restored = 0;
  for (const row of before.demoProfiles) {
    const { id, ...rest } = row as { id: string } & Record<string, unknown>;
    const { error } = await admin.from("profiles").update(rest).eq("id", id);
    if (error) fail(`demo profile ${id} not restored: ${error.message}`);
    else restored++;
  }
  const attempts = demoIds.length ? await admin.from("rate_attempts").delete().in("account_id", demoIds).gte("at", before.at).select("id") : { data: [], error: null };
  const reads = await admin.from("file_access").delete().gte("at", before.at).or(`staff_id.is.null${demoIds.length ? `,staff_id.in.(${demoIds.join(",")})` : ""}`).select("id");
  if (attempts.error || reads.error) fail(`demo residue: ${(attempts.error ?? reads.error)?.message}`);
  else pass(`demo accounts as before: ${restored} profiles restored, ${attempts.data?.length ?? 0} attempt counts and ${reads.data?.length ?? 0} staff file reads of the run cleared`);

  // --- Accounts: none of a check's left, none that was there gone.
  const now = await users();
  const known = new Set(before.users.map((u) => u.id));
  const nowIds = new Set(now.map((u) => u.id));
  const strayTest = now.filter((u) => !known.has(u.id) && isTestAddress(u.email));
  const gone = before.users.filter((u) => !nowIds.has(u.id));
  if (strayTest.length) fail(`check accounts left: ${strayTest.map((u) => u.email).join(", ")}`);
  if (gone.length) fail(`${gone.length} account(s) that were there before are gone (${gone.map((u) => u.id).join(", ")})`);
  const newPeople = now.filter((u) => !known.has(u.id) && !isTestAddress(u.email)).length;
  if (newPeople) note(`${newPeople} new account(s) during the run, not a check's`);
  if (!strayTest.length && !gone.length) pass(`accounts: ${now.length}, no check account left, none gone`);

  // --- The checks' own shows.
  const zz = (await admin.from("events").select("id").like("id", "ev-zz-%")).data ?? [];
  if (zz.length) fail(`check shows left: ${zz.map((e) => e.id).join(", ")}`);
  else pass("no check show (ev-zz-) left");

  // --- Every table, row by row: the same ids, or each difference explained. A row that appeared
  // dated before the run can only be a check's (people's rows are dated when they are made), unless
  // it is the demo reset's: its seed is dated in the past and depends on the calendar (or-demo-2
  // exists only while a show ended in the last 48 hours).
  const strayIds = strayTest.map((u) => u.id);
  const testIds = new Set([...demoIds, ...strayIds]);
  const after = await counts(Object.keys(before.counts));
  const since = Date.parse(before.at) - 60_000; // the runner's clock against the database's
  let same = 0;
  for (const [name, was] of Object.entries(before.counts)) {
    const is = after[name];
    const had = before.rows?.[name];
    const now = had ? await rowsOf(name) : null;
    if (had && now) {
      const known = new Set(had.ids);
      const nowIds = new Set(now.rows.map((r) => idOf(had.key, r)));
      const added = now.rows.filter((r) => !known.has(idOf(had.key, r)));
      const removed = had.ids.filter((id) => !nowIds.has(id));
      if (!added.length && !removed.length) {
        same++;
        continue;
      }
      const sorted = { demo: [] as string[], check: [] as string[], backdated: [] as string[], people: [] as string[] };
      for (const r of added) {
        const id = idOf(had.key, r);
        const text = JSON.stringify(r);
        const made = Date.parse(String(r.created_at ?? r.at ?? ""));
        if (isDemoRow(r, demoIds)) sorted.demo.push(id);
        else if (MARKERS.some((m) => text.includes(m)) || strayIds.some((s) => text.includes(s))) sorted.check.push(id);
        else if (!Number.isNaN(made) && made < since) sorted.backdated.push(id);
        else sorted.people.push(id);
      }
      const demoBefore = new Set(had.demo);
      const goneDemo = removed.filter((id) => demoBefore.has(id));
      const goneOther = removed.filter((id) => !demoBefore.has(id));
      const few = (ids: string[]) => ids.slice(0, 3).join(", ") + (ids.length > 3 ? ` and ${ids.length - 3} more` : "");
      if (sorted.check.length) fail(`${name}: ${sorted.check.length} row(s) of a check left: ${few(sorted.check)}`);
      if (sorted.backdated.length) fail(`${name}: ${sorted.backdated.length} row(s) appeared during the run dated before it, so a check made them: ${few(sorted.backdated)}`);
      if (goneOther.length && CORE.includes(name)) fail(`${name}: ${goneOther.length} row(s) that were there before are gone: ${few(goneOther)}`);
      const parts: string[] = [];
      if (sorted.demo.length || goneDemo.length) parts.push(`demo reset, +${sorted.demo.length} -${goneDemo.length} (${few([...sorted.demo, ...goneDemo.map((id) => `-${id}`)])})`);
      if (sorted.people.length) parts.push(`${sorted.people.length} made during the run, not by a check (${few(sorted.people)})`);
      if (goneOther.length && !CORE.includes(name)) parts.push(`${goneOther.length} gone (${few(goneOther)})`);
      if (parts.length) note(`${name}: ${was} -> ${is}, ${parts.join("; ")}`);
      continue;
    }
    // A table without a readable key: by count, as before.
    if (was === null || is === null) {
      note(`${name}: could not be counted`);
      continue;
    }
    if (is === was) {
      same++;
      continue;
    }
    // The rows made during the run, where the table says when a row was made.
    let fresh: unknown[] | null = null;
    for (const column of ["created_at", "at"]) {
      const r = await admin.from(name).select("*").gte(column, before.at).limit(200);
      if (!r.error) {
        fresh = r.data ?? [];
        break;
      }
    }
    const ours = (fresh ?? []).filter((row) => {
      const text = JSON.stringify(row);
      return MARKERS.some((m) => text.includes(m)) || [...testIds].some((id) => text.includes(id));
    });
    if (ours.length) fail(`${name}: ${was} -> ${is}, ${ours.length} row(s) of a check left: ${JSON.stringify(ours[0]).slice(0, 200)}`);
    else if (is < was && CORE.includes(name)) fail(`${name}: ${was} -> ${is}, fewer rows than before the run`);
    else note(`${name}: ${was} -> ${is} (${fresh ? `${fresh.length} made during the run, none a check's` : "no time column to tell"})`);
  }
  pass(`${same} of ${Object.keys(before.counts).length} tables and views have exactly the rows they had`);

  // --- Files: a new one must belong to a listing or order that is still there.
  const nowFiles = await objects();
  const had = new Set(before.objects);
  const added = nowFiles.filter((n) => !had.has(n));
  const removed = before.objects.filter((n) => !new Set(nowFiles).has(n));
  const orphans: string[] = [];
  for (const name of added) {
    const [bucket, first] = name.split("/");
    const owner = first.replace(/\.pdf$/, "");
    const table = bucket === "tickets" ? "listings" : bucket === "evidence" ? "orders" : null;
    if (!table) {
      note(`new file ${name}`);
      continue;
    }
    const { data } = await admin.from(table).select("id").eq("id", owner).maybeSingle();
    if (!data) orphans.push(name);
  }
  if (orphans.length) fail(`files left with no listing or order: ${orphans.slice(0, 5).join(", ")}${orphans.length > 5 ? ` and ${orphans.length - 5} more` : ""}`);
  if (removed.length) note(`${removed.length} file(s) gone during the run: ${removed.slice(0, 5).join(", ")}`);
  if (!orphans.length) pass(`files: ${nowFiles.length}, no file of a check left`);

  for (const l of lines) console.log(l);
  console.log(`\n${failed ? `${failed} problem(s) left by the run` : "nothing left by the run"}`);
  process.exit(failed ? 1 : 0);
}

async function main() {
  if (!URL_ || !KEY) throw new Error("needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY");
  if (!file || (mode !== "save" && mode !== "finish")) throw new Error("usage: deep-state.ts save|finish <file>");
  if (mode === "save") await save();
  else await finish();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
