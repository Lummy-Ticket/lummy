# Lummy's receipt registry on NEAR

One small contract, built at NEAR HACKATHON. It was live on NEAR mainnet as `lummy-receipts.near`
from 13 November to 2 December 2026, after a first try on testnet as `lummy-receipts.testnet`.
[It is closed now](#closed-on-2-december-2026).

When a ticket is read by a model inside NEAR AI Cloud's TEE, the reply comes with a receipt: the text
`model:request_hash:response_hash`, signed by the key inside that TEE. Lummy's server checks that
signature, and NEAR's Verification Center checks it in your browser. This contract is a third checker
that runs on a public chain and that any reader can ask: it recovers the signer with its own arithmetic (`ecrecover` over the EIP-191 form of
the text) and keeps the receipts recorded in it.

| Method | Kind | What it does |
|---|---|---|
| `signer_of(signed_text, signature)` | view | The address that signed this text. Change one character and it is another address. |
| `record(signed_text, signature)` | call, 0.01 NEAR | Verifies, then stores the receipt with who recorded it and when. Refuses text that is not a receipt, an unreadable signature, and a receipt already recorded. |
| `get(signed_text, signer)` | view | The record of this text signed by this address, or null. |
| `count()`, `recent(limit)` | view | How many are recorded, and the newest of them. |

Anyone may record. The deposit pays for the record's storage (0.01 NEAR covers 1,000 bytes and the longest possible record takes about 1,041; the contract's spare balance covers the difference. A comment in `src/lib.rs` still says 1,000: we left the deployed code unchanged so its hash stays reproducible), so the registry cannot be filled for free,
and records are keyed by text and signer, so a stranger's signature over the same text cannot take the
place of the TEE's.

**What it does not prove.** That a key lives inside a TEE. That is what the model's attestation report
says, and NEAR's Verification Center checks it. A record here proves that `signer` signed `signed_text`,
and that the record has existed since `recorded_at_ms`.

**Who could change it.** We could. The contract's account kept its full-access key, as most NEAR contracts do
while they are young, so we could deploy new code to it; that is how the text limit was tightened on 13 November.
A record is evidence you can re-check yourself with `signer_of`, not something to take on our word.

**On mainnet from 13 November 2026.** It ran on testnet first, where the refusals were tried on the network itself
and a record measured at 837 bytes and 2.6 Tgas. The NEAR for mainnet came from 8.5 USDC on Arbitrum, swapped through
NEAR Intents straight to the deploying account. [The deploy](https://nearblocks.io/txns/4dvSANR6nZtBASM4ffUA9Fnn8DAPRm2i2dahYQwi5cxz) has code hash
`60535f355ac1f7ef08aaba2a0187635029b124dd51c0572176ae72def21de31b`: build it yourself and compare with
`sha256sum target/near/lummy_receipts.wasm` (same toolchain, `rust-toolchain.toml`). It is unaudited, and the escrow
that holds money is on Arbitrum One and does not depend on it.

## Closed on 2 December 2026

After the hackathon we took the account's NEAR back. NEAR does not delete an account that stores more than
10 KB, and the code alone was 144 KB, so the code was first replaced with an empty 8-byte module
([transaction](https://nearblocks.io/txns/Up559MxCt4PdGa6FNSJ8ijmdR4nzukuRt7FZECFEtAp)), then the account was deleted ([transaction](https://nearblocks.io/txns/9LAAtCi8CBQco4ww7rcMuMdgczhwas8ZYEsNY5evbT7S)). Its 2.198 NEAR went to the
account that deployed it, and from there through NEAR Intents to USDC for the team.

The name `lummy-receipts.near` is free now and anyone can register it: a contract under that name today is
not ours. lummy.id no longer asks it (`FEATURES.nearRegistry` in `web/src/lib/features.ts` is off, and
`/api/near/registry` answers 410). The deploy, the records and the deletion stay in NEAR's history. The code
here still builds and its tests still pass; to use it again, deploy it under an account you hold and point
`web/src/lib/near/registry.ts` and `record.sh` at that account.

## Run it

```bash
cargo test                                   # 8 tests: a real signature, one changed character, the refusals
cargo near build non-reproducible-wasm       # target/near/lummy_receipts.wasm, about 144 KB
NEAR_REGISTRY=you.testnet NEAR_NETWORK=testnet bash record.sh   # a live TEE receipt from lummy.id, put to a registry you deployed
```

The first record on mainnet was made on 13 November 2026, in transaction
[`8CdwyCwV…te9v`](https://nearblocks.io/txns/8CdwyCwVPpdPM875SBWbBWKUp9eVe4uLy534B3vFte9v), from a
receipt signed by `0x835ab53d20294ef795906dff21ae4c045336aa26`, the key named in the attestation report
of `Qwen/Qwen3.8-27B` that day.
