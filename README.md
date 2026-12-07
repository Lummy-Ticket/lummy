<div align="center">

<img src="web/public/assets/brand/logo-horizontal.svg" alt="Lummy" width="260">

### Buyer protection for resale tickets, starting with concerts in Indonesia.

The buyer pays by QRIS in rupiah, the money is held until 48 hours after the show,<br>and every ticket is checked before it goes on sale. Sign in with email.

[<kbd> <br> Live site &nbsp;→ <br> </kbd>](https://lummy.id)
&nbsp;
[<kbd> <br> Try a demo account &nbsp;→ <br> </kbd>](https://lummy.id/login#demo)
&nbsp;
[<kbd> <br> How it works &nbsp;→ <br> </kbd>](https://lummy.id/how-it-works)

<br>

[![checks, run on this repository](https://github.com/Lummy-Ticket/lummy/actions/workflows/checks.yml/badge.svg)](https://github.com/Lummy-Ticket/lummy/actions/workflows/checks.yml)

<br>

<a href="https://lummy.id"><img src="assets/home.png" alt="lummy.id: buy resale tickets without the fear" width="860"></a>

</div>

> [!IMPORTANT]
> **Status (December 2026):** a beta, not launched. Testers buy and sell on lummy.id with test
> payments: QRIS runs in Xendit's test mode until the provider has verified our company, so no real
> money moves, and the service fee is free during the beta. No users or revenue yet.

## The problem

Buyers pay first, then get ghosted, handed a fake ticket, or one that has already been scanned. Deals happen in WhatsApp groups and X replies with nobody in the middle. After Coldplay's 2023 show in Jakarta, ticket-fraud victims reported losses of up to Rp1.3 billion to the police ([Kompas TV](https://www.kompas.tv/nasional/461179/korban-penipuan-tiket-konser-coldplay-lapor-polisi-kerugian-hingga-rp1-3-miliar)).

Many Indonesian tickets are also **name-locked**: at the gate the QR is exchanged for a wristband against a government ID. Where the organiser allows a transfer, it takes a letter of authorisation signed over a stamp duty seal (meterai), which people put together by hand in a group chat today.

## How it works

```mermaid
flowchart LR
    S["Seller uploads<br/>the ticket PDF"] --> C["Checked<br/>barcodes, PDF structure,<br/>printed details"]
    C --> P["Buyer pays<br/>QRIS, email login"]
    P --> E["Money held until<br/>48 h after the show"]
    E --> Q{"Claim<br/>with proof?"}
    Q -->|"no"| R["Seller<br/>paid"]
    Q -->|"yes"| D["A person<br/>decides"]
    D --> F["Refund or<br/>payout"]
```

- **The money waits for the show.** The buyer pays rupiah by QRIS, from any banking or e-wallet app, through Xendit, a licensed payment provider. The seller is paid only if no claim stands within 48 hours of the show ending, so there is nothing to take and disappear with. Resale is capped at 150% of face value, lower where the organiser's terms say so.
- **Every ticket is checked before it is listed.** Every barcode in the PDF is read, normalised and hashed with a secret key, then matched against every listing, so a barcode already sold on Lummy is refused. Forensics look for signs of editing in the file. Claude, Anthropic's model, reads the ticket's text after names, numbers and codes are taken out, and fills in the show and category. A flagged ticket waits for a person: the score is a signal, not a verdict.
- **A person rules on claims.** A buyer turned away at the gate files a claim with a photo; the server reads when and where it was taken and whether it shows this order's ticket. The seller answers, and staff decide. A seller whose ticket fails loses the sale, and the ruling records a 40% penalty (recorded, not collected, until real money moves).
- **The paperwork is drafted.** For shows that check names, both sides download a letter of authorisation filled in from the order.
- **Shows change.** A cancelled show refunds its buyers automatically. A moved show moves the payout with it, and a buyer for whom the new date does not work can take a refund instead.

> [!NOTE]
> What we do not claim: the checks catch duplicates and edits, not every cleanly made fake. Without the organiser's own data, our promise is that **your money comes back**, not that you are guaranteed entry.

## Screens

<table>
<tr>
<td width="50%"><img src="assets/sell-check.png" alt="The checks a seller's ticket meets"><br><b>Every ticket is checked first.</b> An edited PDF is flagged for a person; a barcode already on sale is refused.</td>
<td width="50%"><img src="assets/ticket.png" alt="An order page"><br><b>The money waits for the show.</b> The order page shows where the money is, when it pays out, and the handover papers.</td>
</tr>
<tr>
<td><img src="assets/admin.png" alt="The claims queue"><br><b>A person rules on claims.</b> The evidence checks are signals for staff, not verdicts.</td>
<td><img src="assets/letter.png" alt="A draft letter of authorisation"><br><b>The handover letter, drafted.</b> Filled in from the order; the seller signs it over a paper stamp.</td>
</tr>
</table>

## What is in this repository

| Folder | What |
|---|---|
| [`web/`](web) | The app: Next.js and TypeScript. Pages, API routes, the ticket checks (`web/src/lib/tickets`), payments (`web/src/lib/payments`), claims and their evidence, emails, and the checks in `web/scripts` |
| [`supabase/`](supabase) | The Postgres schema as migrations, with row-level security on every table |
| [`.github/`](.github) | The checks that run on every push: lint, type-check, the offline checks, and a build |

This is a public mirror of our working repository, with its full commit history. Internal notes, plans and partner documents stay private. [AGENTS.md](AGENTS.md) says the same in a few lines for a coding agent.

## Run it, with no keys

Node 22. From the repository root:

```bash
cd web && npm ci
npm test                 # the nine offline checks; every line PASS
npm run lint && npm run type-check && npm run build
npm run dev              # localhost:3000 on a sample catalogue
```

With no environment the app runs on sample data, and the Sell page uses sample tickets. The checks that sign in or write (payments, orders, listings, the gate and others) need our database and keys.

In our working repository, end-to-end tests also run against lummy.id after every deploy and every morning, on a phone, an iPhone and a desktop browser. A nightly check walks the whole beta on the live site with throwaway accounts (a seller lists a ticket, staff clear it, a buyer pays by QRIS in test mode, files a claim and is refunded) and then proves the run left nothing behind in the database.

## Stack

| Layer | What we build with |
|---|---|
| **App** | Next.js and TypeScript on Vercel. Supabase for Postgres, auth, storage, and row-level security |
| **Ticket checks** | Barcode decoding with keyed-hash dedup, PDF structure forensics, and Claude reading the printed details after personal data is taken out |
| **Money** | QRIS through Xendit, a licensed payment provider |
| **Identity** | Planned: e-KYC, e-signature and e-stamp through a licensed Indonesian provider (PSrE), so raw ID images never sit with us |

## History

- **2025.** Our first ticketing build was fully on-chain, in the Lisk ecosystem. It taught us what an ordinary fan will not do for a ticket: install a wallet, buy gas, approve pop-ups.
- **Early 2026.** We moved to rupiah by QRIS and an email sign-in, and narrowed to resale, the sale where a buyer and a stranger have nobody in the middle.
- **July 2026.** The first commit of Lummy as it is today.
- **October and November 2026.** Two hackathons with an on-chain payment rail next to QRIS: Arbitrum Founder House in Singapore, and NEAR HACKATHON. Neither placed.
- **December 2026.** We took the chain out of the product: fans in Indonesia pay in rupiah and never saw the contracts, so the beta runs on QRIS alone. That version, contracts and tests included, is archived at the tag [`archive/web3-2026-12`](https://github.com/Lummy-Ticket/lummy/tree/archive/web3-2026-12), and the hackathon entry as submitted at [`hackathon-submission`](https://github.com/Lummy-Ticket/lummy/tree/hackathon-submission).

## Team and contact

- Zahra Sasongko, CEO
- Luthfi Hadi, CTO ([@luthfidi](https://github.com/luthfidi))
- Joanita Timbin Panggalo, COO

Contact: [team@lummy.id](mailto:team@lummy.id). More at [github.com/Lummy-Ticket](https://github.com/Lummy-Ticket).

## License

All rights reserved: see [LICENSE](LICENSE). You may read the code and run its checks. For anything else, write to [team@lummy.id](mailto:team@lummy.id).
