# Demo video — shot list

File: `video/demo.mp4` — 1920×1080, H.264 + AAC, **82.8 s** (≤ 3 min),
6.2 MB. Voiceover: Piper neural TTS (`en_US-ryan-medium`), English.
Subtitles: burned in, `video/voiceover.srt` (17 cues). Narration text:
`video/narration.txt`. Assembly: `scripts/assemble-video.sh`
(ffmpeg; title/end cards via drawtext; screen footage slowed 1.09× to fit
the voiceover). Raw capture: `video/raw/*.webm` (Playwright video capture,
not committed).

All footage is the REAL app running with live data (recorded
2026-12-10 ~08:38 WIB via `scripts/record-demo.mjs`). No fake UI.

| Time      | Shot                                                                        | Narration                                                           |
| --------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| 0:00–0:05 | Title card: "Solana Tokenized-Asset Premium Tracker — Data by CoinGecko"    | Tokenized stocks trade on Solana 24/7…                              |
| 0:05–0:20 | Dashboard: live premium table (15 rows), stats strip, alert log             | …premium/discount vs reference; a premium is a signal, not a profit |
| 0:20–0:35 | Click top row (STRCX +10.87%) → detail: 30-day premium chart                | Premium history, real pools, risk warnings                          |
| 0:35–0:50 | Detail scroll: top pools, Jupiter execution quote, mint facts               | Execution check: what $100 USDC actually buys                       |
| 0:50–1:05 | Back to top: tighten threshold to 0.1% → alert log fills                    | Alert thresholds, no login                                          |
| 1:05–1:12 | Dashboard hold (screenshot 01)                                              | Every number is reproducible                                        |
| 1:12–1:23 | End card: "A premium is a signal to investigate — not a profit." + repo URL | CoinGecko is the core; no key required                              |

## Verification

```
$ ffprobe -v error -show_entries format=duration,size \
    -show_entries stream=codec_name,width,height -of default=noprint_wrappers=1 video/demo.mp4
codec_name=h264
width=1920
height=1080
codec_name=aac
duration=82.813016
size=6150103
```
