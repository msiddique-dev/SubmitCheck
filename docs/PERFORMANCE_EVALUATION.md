# Performance evaluation

## Environment and method

Measured on Windows x64 build 26300 with an Intel Core i7-8650U, eight logical processors, 7.85 GiB of RAM, Node.js 24.21.0 and .NET SDK 10.0.402. A Release API listened on loopback in Production mode with AI disabled. Requests used synthetic multipart uploads. Timings start immediately before the HTTP request and end after the response JSON is parsed. Each upload had one warm-up and five measured runs. PDF timing includes starting a new worker. Times below describe this machine and workload.

| Workload | Input | Median | Maximum |
| --- | --- | ---: | ---: |
| Small ZIP | 269 bytes, 2 files | 4.75 ms | 13.25 ms |
| Large ZIP | 12,583,166 bytes, 2 stored files | 162.34 ms | 177.35 ms |
| Many entries | 147,812 bytes, 900 files | 44.82 ms | 60.68 ms |
| Deep ZIP | 915 bytes, 18 folder levels, 229-character ZIP and entry filenames | 2.52 ms | 3.15 ms |
| Multi-page PDF | 24,825 bytes, 35 text pages | 1,144.31 ms | 1,712.40 ms |
| Repeated validation | 500 required-file rules against 900 entries | 3.03 ms | 4.27 ms |

Repeated validation used the actual TypeScript engine in Node.js, five warm-up runs, and 30 measured iterations against the same inspected metadata. All 500 checks passed on every measured run. This measurement excludes rendering and file upload.

## Concurrent and interrupted requests

Concurrent small ZIP, large ZIP and 35-page PDF requests all returned HTTP 200 in 2.40 ms, 117.97 ms and 1,001.47 ms respectively. Two interrupted ZIP streams and one interrupted PDF stream then occupied all three upload slots. Additional ZIP and PDF requests returned HTTP 503. After cancellation, both formats were successfully processed again within 2,013 ms, including the time to process the replacement 35-page PDF. Malformed ZIP and PDF fixtures returned HTTP 400 and 422.

The shared gate limits aggregate in-flight upload work. These checks did not measure peak process RSS or exercise the maximum allowed expansion, native parser allocation, sustained load, or a public network. The observed PDF latency includes one process start per request. The process boundary remains in place for isolation and cancellation.
