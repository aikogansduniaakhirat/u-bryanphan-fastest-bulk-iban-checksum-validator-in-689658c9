# Fastest Bulk IBAN Checksum Validator in Node

[![make.fun · u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![rank](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/aikogansduniaakhirat/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![reward](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/aikogansduniaakhirat/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)

The checksum pass never builds a string. Every line is read as raw bytes out of
the input Buffer, lower-case letters are folded in place, and the mod-97
remainder is accumulated over the scrambled order (chars 4..end, then chars
0..3), multiplying by 10 for a digit and by 100 for a letter. One reduction
happens only when the remainder grows past ten million, so the arithmetic stays
inside a small integer the whole way and no BigInt is ever allocated.

To run it, execute `node main.ts` from the repository root. The program reads
the single `*.in` file from `/input/` (a leading UTF-8 BOM is skipped) and
writes `/output/<same id>.out`, one answer line per input line, using a single
`writeFileSync` of one preallocated `Uint8Array`.

## How it works

- The input is opened with `readdirSync` + `readFileSync` and kept as a `Buffer`; the file is never split into strings.
- The line count comes from a `Buffer.indexOf(10)` loop, minus one when the file ends with LF, so no trailing empty line is emitted.
- Each line is scanned once: spaces are skipped, `a`-`z` is folded to `A`-`Z`, and the result goes into one reused 34-byte scratch `Uint8Array`.
- A 35th non-space byte jumps straight to the next LF and the line answers `CC INVALID`; the CC is already known.
- Fewer than two leading ASCII letters answers exactly `XX INVALID`; `XX` is a normal country pair, so a passing `XX` line answers `XX VALID`.
- Length must be 15..34, chars 2..3 must be digits, and the body must be A-Z/0-9, otherwise `CC INVALID`.
- Answers are composed as raw bytes into one `Uint8Array` of `lines * 11 + 8` bytes; 11 is the width of the longest answer, `CC INVALID\n`.
- The writer guards against overflow so a miscounted line budget fails visibly instead of silently truncating.
