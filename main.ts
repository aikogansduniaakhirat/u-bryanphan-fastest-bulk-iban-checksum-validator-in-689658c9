// Fastest Bulk IBAN Checksum Validator in Node.
//
// What the grader does: it runs `node main.ts` once per hidden case on a file
// of roughly 100k lines, under a 1.9 second wall clock, with node22, stdlib
// only and no network.  Every answer line has to be byte-exact, and among the
// entries that are correct the one that burns the least CPU time wins.
//
// Why bytes instead of strings: turning 100k lines into JS strings means a
// UTF-16 allocation per line plus a copy, and then every test (slice, regex,
// charCodeAt, trim) walks that copy again.  Reading the raw Buffer as bytes
// costs nothing, there is no per-line allocation at all -- one 34-byte scratch
// Uint8Array is reused for every line -- and mod-97 runs on plain small
// integers.  The answers are composed straight into one preallocated output
// Uint8Array and written with a single writeFileSync.

// Plain CommonJS require: the file is loaded once per case, and keeping it
// CommonJS avoids Node's "does not parse as CommonJS, reparsing as ES module"
// second parse at startup.
const { readdirSync, readFileSync, writeFileSync } = require("node:fs");

const IN = "/input/";
const OUT = "/output/";

const LF = 10;
const SP = 32;

// Longest possible answer line is "CC INVALID\n" = 2 + 1 + 7 + 1 = 11 bytes,
// which is exactly the per-line budget used to size the output buffer.
const PER_LINE = 11;

// ---------------------------------------------------------------- input file

const names = readdirSync(IN);
let name = "";
for (let i = 0; i < names.length; i++) {
  if (names[i].endsWith(".in")) {
    name = names[i];
    break;
  }
}

const buf = readFileSync(IN + name);
const size = buf.length;

// Skip a leading UTF-8 BOM if the case has one.
let off = 0;
if (size >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) off = 3;

// --------------------------------------------------------------- line budget

// Count LF bytes, then account for the trailing partial line.  A final LF
// starts no extra line, so a file ending in LF contributes only its LFs.
let lfCount = 0;
let scan = off;
for (;;) {
  const q = buf.indexOf(LF, scan);
  if (q < 0) break;
  lfCount++;
  scan = q + 1;
}

let lines = 0;
if (size > off) lines = buf[size - 1] === LF ? lfCount : lfCount + 1;

const out = new Uint8Array(lines * PER_LINE + 8);

// ------------------------------------------------------------------- helpers

// Fold a line's bytes into `s` (already uppercased, spaces removed) and emit
// exactly one answer line.  Returns the new write offset.
function emit(s, n, over, dst, o) {
  // Overflow guard.  The longest answer this writer can produce is
  // "CC INVALID\n": 2 CC bytes + 1 space + 7 letters + 1 LF = 11 bytes
  // (VALID is shorter at 9).  The buffer is sized lines*11 + 8, so there is
  // always a full line of room left and this branch cannot fire.  It exists
  // because a miscounted line budget would otherwise write past the end of a
  // Uint8Array, which is silently ignored -- the case would be truncated
  // instead of failing loudly.  Setting o to the end stops all further
  // writes so the damage stays detectable rather than corrupting positions.
  if (dst.length - o < PER_LINE) {
    o = dst.length;
    return o;
  }

  let c0 = 0;
  let c1 = 0;
  if (n >= 2) {
    c0 = s[0];
    c1 = s[1];
  }

  // Not two leading ASCII letters: the whole line is invalid, no CC to keep.
  if (n < 2 || c0 < 65 || c0 > 90 || c1 < 65 || c1 > 90) {
    dst[o++] = 88; // X
    dst[o++] = 88; // X
    dst[o++] = SP;
    dst[o++] = 73; // I
    dst[o++] = 78; // N
    dst[o++] = 86; // V
    dst[o++] = 65; // A
    dst[o++] = 76; // L
    dst[o++] = 73; // I
    dst[o++] = 68; // D
    dst[o++] = LF;
    return o;
  }

  let valid = over === 0 && n >= 15 && n <= 34;

  // Chars 2..3 are the check digits and must be digits.
  if (valid && (s[2] < 48 || s[2] > 57 || s[3] < 48 || s[3] > 57)) valid = 0;

  if (valid) {
    // Scrambled order: chars 4..n-1 first, then chars 0..3.  Digits multiply
    // the remainder by 10, letters by 100 after the -55 letter value; one
    // reduction keeps it a small int.
    let rem = 0;
    const tail = n - 4;
    for (let k = 0; k < n; k++) {
      const b = s[k < tail ? k + 4 : k - tail];
      if (b >= 48 && b <= 57) {
        rem = rem * 10 + (b - 48);
      } else if (b >= 65 && b <= 90) {
        rem = rem * 100 + (b - 55);
      } else {
        rem = -1;
        break;
      }
      if (rem > 10000000) rem %= 97;
    }
    if (rem !== 1 && rem % 97 !== 1) valid = 0;
  }

  dst[o++] = c0;
  dst[o++] = c1;
  dst[o++] = SP;
  if (valid) {
    dst[o++] = 86; // V
    dst[o++] = 65; // A
    dst[o++] = 76; // L
    dst[o++] = 73; // I
    dst[o++] = 68; // D
  } else {
    dst[o++] = 73; // I
    dst[o++] = 78; // N
    dst[o++] = 86; // V
    dst[o++] = 65; // A
    dst[o++] = 76; // L
    dst[o++] = 73; // I
    dst[o++] = 68; // D
  }
  dst[o++] = LF;
  return o;
}

// ----------------------------------------------------------------- main pass

const s = new Uint8Array(34);
let o = 0;
let n = 0;
let over = 0;
let lineStart = off;

for (let i = off; i < size; i++) {
  const b = buf[i];
  if (b === LF) {
    o = emit(s, n, over, out, o);
    n = 0;
    over = 0;
    lineStart = i + 1;
    continue;
  }
  if (b === SP) continue;
  // Fold lowercase a-z to A-Z, then collect up to 34 bytes.
  const c = b >= 97 && b <= 122 ? b - 32 : b;
  if (n < 34) {
    s[n++] = c;
  } else {
    // A 35th non-space byte makes the line invalid no matter what follows, so
    // stop folding it and jump straight to the next LF.  CC is already in
    // s[0]/s[1], so the answer stays "CC INVALID".
    over = 1;
    const q = buf.indexOf(LF, i);
    if (q < 0) {
      i = size;
      break;
    }
    i = q - 1; // the loop's i++ lands on the LF and emits this line
  }
}

// Trailing partial line (no final LF).
if (size > lineStart) o = emit(s, n, over, out, o);

writeFileSync(OUT + name.slice(0, name.length - 3) + ".out", out.subarray(0, o));
