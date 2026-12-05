# Notes for coding agents

For any agent opened in this repository (Claude Code, Codex and others): what is here, what runs with
no keys, and what does not.

## What this is

Lummy is a resale marketplace for concert tickets in Indonesia. The buyer pays by QRIS in rupiah, the
money is held until 48 hours after the show, and every ticket PDF is checked before it is listed: its
barcodes, its file structure, and an AI read of its text after names and codes are taken out. `main` is
the beta at lummy.id, where payments run in the payment provider's test mode and no real money moves.

The NEAR HACKATHON entry and the rest of the on-chain version (USDC escrow and LummyLedger on Arbitrum,
NEAR Intents, NEAR AI, the receipt contract on NEAR) left `main` in December 2026. They are at the tag
`archive/web3-2026-12`; the entry as submitted is at `hackathon-submission`, and the work of the hackathon week
is `pre-hackathon...hackathon-submission`.

## Run it, with no keys

Node 22. From the repository root:

```bash
cd web && npm ci
npm test                 # the nine offline checks; every line PASS
npm run lint && npm run type-check && npm run build
npm run dev              # localhost:3000 on sample data
```

For the archived version, `git checkout archive/web3-2026-12` and follow the AGENTS.md there.

## What you cannot run, and why

- The `*:check` scripts that sign in or write (payments, orders, listings, gate and others) need our
  database and keys.
- Reading a real ticket PDF needs a ticket pepper on the server; without it the Sell page uses sample
  tickets.

## Notes on things a reader may notice

- Comments cite `tasks/`, `docs/` and `submission/`. Those are our internal notes; they are not published.
- Error strings and some comments are in Indonesian. Every error a route sends also carries English
  (`error_en`), and `npm run errors:check` enforces it.
- With no environment the app runs on a sample catalogue.

## Please do not

- Commit keys. `web/.env.example` names every variable a deploy sets.
