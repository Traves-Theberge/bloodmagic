# Native and WebAssembly performance

The [Blood workload](src/benchmark.blood) covers the same geometry, camera positions, timestamps and pixels on both targets. It has no runtime or clock imports. The native driver, [bm_measure](../bm_measure/src/main.blood), supplies the clock and input files. A browser harness uses the [exported functions](src/abi.blood) directly. Neither benchmark is part of the published studio.

## Run from the repository root

```sh
blood build bm_measure.main --release --opt 3 -o ./bm_measure
blood build bm_benchmark --release --opt 3 --target wasm32-unknown-unknown --emit cdylib -o ./suite.wasm
./bm_measure > components.csv
./bm_measure --survey > survey.csv
./bm_measure --memory > components-memory.csv
./bm_measure --survey --memory > survey-memory.csv
```

Select one or more named timing cases with `./bm_measure new_orbit pick_4096` or `./bm_measure --survey survey_frame`. Every timing row has the workload name, zero-based sample, elapsed nanoseconds and one final result check for the case. Compute median and p95 separately per workload using nearest rank. Record compiler and engine versions, CPU, power state and whether other work was running. Use multiple rounds on the same machine, alternating which target runs first.

| Index | Case | Operation | Warmup | Timed |
|---:|---|---|---:|---:|
| 0 | decompress | Decode all LASzip records from resident bytes | 5 | 31 |
| 1 | open_cloud | Decode, validate, rebase times and index strips | 5 | 31 |
| 2 | new_orbit | Project and shade a new 1430 × 896 view at full detail | 12 | 61 |
| 3 | moving_window | Restore the terrain and overlay the last 300 ms of returns | 12 | 121 |
| 4 | pick_4096 | Resolve a batch of 4,096 point selections with an 8 px radius | 12 | 121 |
| 5 | recorder_frame | Seek and draw the 1504 × 945 loopback recorder | 12 | 121 |
| 6 | survey_frame | Seek and draw the 1504 × 945 survey with footprint, profile and timeline | 12 | 121 |
| 7 | drag_orbit | Reset the view, scrub, press and drag the camera, then draw the interactive view | 12 | 121 |
| 8 | release_orbit | Same input with a release before drawing, including full resolution and cache refresh | 12 | 61 |

Cases 0–5 keep one survey, a point renderer and a device recorder live. Opening another cloud briefly holds two. **Use the isolated survey group (6–8) to estimate memory during single-survey interaction.** The sample is [655,613 real returns at Mount St. Helens](../../docs/web_signals_studio/data/README.md). The [device take](../../docs/guides/signals.md) is a simulated loopback.

## Browser protocol

Start each group in a fresh instance. Read the following assets as binary, in order, using the same files as the studio.

1. `docs/fonts/IBMPlexSansCondensed-SemiBold.woff2`
2. `docs/fonts/Inter-Medium.woff2`
3. `docs/fonts/JetBrainsMono-Regular.woff2`
4. `docs/web_signals_studio/data/bench.bin`
5. `docs/web_signals_studio/data/rim-passes.laz`

Call `inputs()` for a 64-bit handle. For each asset allocate with `blood_alloc(byteLength, 16)`, copy into the current memory buffer, call `append(inputs, ptr, byteLength)`, then `blood_free(ptr, byteLength)`. Renew any memory views after a call that can grow memory. Pass the handle to `start` for indices from 0 up to `count()` exclusive, or to `survey` for indices from `count()` up to `total()` exclusive. Both operations consume the input handle and return a 64-bit run handle. Reject zero handles and failed calls.

For each index, call `run(handle, index, j)` for `j` from zero up to `warmup(index)` exclusive. Restart `j` at zero and time each of `samples(index)` calls using the browser's monotonic clock. Store the raw durations and the unsigned 32-bit `result(handle, index)` after the final call. Finish the group with `stop(handle)`. Results for views are CRC32 of the final RGBA buffer. Picking returns an ID sum. Decode and open return counts plus a data probe. These are lightweight comparisons. Run the independent decoder and view tests for correctness.

These measurements exclude asset reads, WASM compilation, startup, warmup, checksums, the final display copy, browser compositing and refresh. Browser timer resolution may be coarser than a millisecond. Record that resolution and avoid inferring screen frame rate from reciprocal compute times.

## Memory

A memory run uses 12 cycles in one process or instance. Create a new input set and handle, run each case once using the cycle index as the step, then release the handle. Compare stage boundaries and check for growth after the first few cycles. Keep memory profiling separate from timing.

- The exported `allocs()`, `bytes()` and `copies()` and the corresponding `std.perf` counters are cumulative per-thread traffic. Take a difference around each call. A buffer may be freed or reused during the call.
- WASM linear memory size measures capacity. A browser may keep the buffer after objects have been released. Record browser renderer RSS separately when the host exposes it.
- The native driver accepts `--memory --wait` for an external process sampler. After each data row it waits for one input byte, so the sampler can read resident memory and acknowledge. On macOS, `/usr/bin/time -l ./bm_measure --survey --memory` reports process peak RSS in bytes. The native Blood profiler reports live allocations, a different measure.

```sh
blood profile bm_measure.main --heap-live --release --warmup 0 --runs 1 -- --survey --memory
blood profile bm_measure.main --lines --release --no-checksum -- --survey drag_orbit
blood test bm_laz bm_point_cloud bm_point_view bm_field_recorder field_recorder_wasm bm_folio --timeout 180
```
