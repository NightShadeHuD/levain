# T-2c: numeric boundaries and test floor

- Risk: medium.
- Reads: SPEC.md section 4, row T-2c. AC-6, AC-7 and AC-58. Design sections 3.4, 4.5 and 17. INVARIANTS sections C and H. The audit's implemented numeric findings.
- May change: `.gitignore`, `tests/expected-count.txt`, `src/core/cost.ts`, `src/core/data.ts`, `src/core/format.ts`, `test/cost.test.ts`, `test/format.test.ts`, this brief, the plan row and task records.
- Build: use one formatter for both directions. Choose the three-digit decimal boundary by comparing the parsed candidate directly with the original amount. Keep the scientific setting from 1,000 up and default scientific from `1e36`.
- Build: sum the same growing prices as single quotes and stop at the first unaffordable total. Return `null` for a quote beyond the amount cap and reject invalid price inputs. The existing flat-price utility keeps its direct multiplication. Growing game curves start at 1.15. The helper accepts growth from 1.1, so iterating actual prices stays finite even at the amount cap. T-7 must settle bulk purchases through the same individual debits as single buys.
- Done means: the original tests and the new exact boundary cases pass, the tracked floor matches the suite, and the full gates pass.
- Breaks:

```text
test/cost.test.ts.cost: a bulk quote sums exactly the same floating-point prices as single quotes fails when src/core/cost.ts has `const next = total + price;` as `const next = price;`
test/cost.test.ts.cost: buy max reaches the largest payable quantity fails when src/core/cost.ts has `let high = limit;` as `let high = Math.min(limit, 10000);`
test/cost.test.ts.cost: invalid inputs and unreachable quotes cannot authorize a purchase fails when src/core/cost.ts has `if (!isAmount(have) || have === 0) return 0;` as `if (!isAmount(have)) return 1;`
test/format.test.ts.format: rounds across decimal boundaries using the original amount fails when src/core/format.ts has `up && candidate < value` as `up && candidate > value`
test/format.test.ts.format: scientific mode survives a suffix boundary and rejects invalid amounts fails when src/core/format.ts has `const suffix = scientific ? undefined : SUFFIXES[group];` as `const suffix = SUFFIXES[group];`
```

- Separating inputs, in order: five prices from base 10 and factor 1.15 at zero owned, a flat price of 1 with 10,010 available, a NaN balance, a cost of `1010000.0000000001`, and a scientific display of `1e6`.
