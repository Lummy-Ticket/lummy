# Security

**Reporting.** Write to [team@lummy.id](mailto:team@lummy.id) with what you found and how to reproduce it.
We answer within three working days. Please do not open a public issue for something that could move
money or expose a ticket file.

**What is at stake today.** The beta takes no real money: QRIS runs in the payment provider's test mode,
and payouts to sellers are off. The contracts and the NEAR code of the hackathon are archived at the tag
[`archive/web3-2026-12`](https://github.com/Lummy-Ticket/lummy/tree/archive/web3-2026-12); they are unaudited, the app no longer uses them, and the
wallets that operated them were emptied in December 2026.

**What we already knew about the contracts.** [`contracts/SECURITY-ANALYSIS.md`](https://github.com/Lummy-Ticket/lummy/blob/archive/web3-2026-12/contracts/SECURITY-ANALYSIS.md)
at the tag lists the static analysis findings with their triage and the known limits of the receiver
contract.

**Please do not** test against orders or accounts that are not yours, or send funds to any address in
this repository or its history.
