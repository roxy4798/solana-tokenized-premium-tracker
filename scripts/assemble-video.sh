#!/bin/bash
# Assemble the demo video from real app footage + Piper voiceover + subtitles.
# Run: bash scripts/assemble-video.sh
# Inputs: video/raw/*.webm (Playwright capture), video/voiceover.wav,
#         video/voiceover.srt, screenshots/01-dashboard.png
# Output: video/demo.mp4 (1920x1080, H.264 + AAC, ~83s, <=3 min)
set -euo pipefail
cd "$(dirname "$0")/.."
V=video
RAW=$(ls $V/raw/*.webm | head -1)
FONT=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf
FONT_R=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf

# 1. Title + end cards (dark background matching the app).
ffmpeg -y -v error -f lavfi -i color=c=0x0b1220:s=1920x1080:d=5 \
  -vf "drawtext=fontfile=$FONT:text='Solana Tokenized-Asset':fontcolor=white:fontsize=72:x=(w-text_w)/2:y=440,drawtext=fontfile=$FONT:text='Premium Tracker':fontcolor=0x22d3ee:fontsize=72:x=(w-text_w)/2:y=530,drawtext=fontfile=$FONT_R:text='Data by CoinGecko':fontcolor=0x94a3b8:fontsize=30:x=(w-text_w)/2:y=650" \
  -frames:v 1 $V/title.png
ffmpeg -y -v error -f lavfi -i color=c=0x0b1220:s=1920x1080:d=5 \
  -vf "drawtext=fontfile=$FONT:text='A premium is a signal to investigate':fontcolor=white:fontsize=56:x=(w-text_w)/2:y=450,drawtext=fontfile=$FONT:text='— not a profit.':fontcolor=0x22d3ee:fontsize=56:x=(w-text_w)/2:y=530,drawtext=fontfile=$FONT_R:text='Data by CoinGecko  ·  Code & setup in the repository':fontcolor=0x94a3b8:fontsize=32:x=(w-text_w)/2:y=660,drawtext=fontfile=$FONT_R:text='github.com/roxy4798/solana-tokenized-premium-tracker':fontcolor=0x94a3b8:fontsize=30:x=(w-text_w)/2:y=720" \
  -frames:v 1 $V/end.png

# 2. Segments (all 1920x1080, 25fps, H.264): title 5s, screen slowed 1.09x
#    (~66s), dashboard hold 6s, end card 5.8s -> ~82.8s total.
ffmpeg -y -v error -loop 1 -t 5 -i $V/title.png -vf "fps=25,format=yuv420p" -c:v libx264 -pix_fmt yuv420p $V/seg-title.mp4
ffmpeg -y -v error -i "$RAW" -vf "setpts=1.09*PTS,fps=25,format=yuv420p" -an -c:v libx264 -pix_fmt yuv420p $V/seg-screen.mp4
ffmpeg -y -v error -loop 1 -t 6 -i screenshots/01-dashboard.png -vf "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,fps=25,format=yuv420p" -c:v libx264 -pix_fmt yuv420p $V/seg-hold.mp4
ffmpeg -y -v error -loop 1 -t 5.8 -i $V/end.png -vf "fps=25,format=yuv420p" -c:v libx264 -pix_fmt yuv420p $V/seg-end.mp4

# 3. Concat video, mux voiceover, burn subtitles.
printf "file 'seg-title.mp4'\nfile 'seg-screen.mp4'\nfile 'seg-hold.mp4'\nfile 'seg-end.mp4'\n" > $V/concat.txt
ffmpeg -y -v error -f concat -safe 0 -i $V/concat.txt -i $V/voiceover.wav \
  -vf "subtitles=$V/voiceover.srt:force_style='FontName=DejaVu Sans,FontSize=20,PrimaryColour=&HFFFFFF,OutlineColour=&H000000,BackColour=&H80000000,Alignment=2,MarginV=48'" \
  -c:v libx264 -preset medium -crf 20 -pix_fmt yuv420p -c:a aac -b:a 128k -shortest $V/demo.mp4

# 4. Verify.
ffprobe -v error -show_entries format=duration,size -show_entries stream=codec_name,width,height -of default=noprint_wrappers=1 $V/demo.mp4
ls -la $V/demo.mp4 $V/voiceover.srt
