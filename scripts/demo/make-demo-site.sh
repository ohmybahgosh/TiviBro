#!/usr/bin/env bash
# The demo playlist's channels (Settings > first screen > Try a demo playlist; relay/demo.js): for each channel a
# one-minute loop of TiviBro's own demo picture (a moving gradient and the channel's name, marked as a demo, no
# sound), cut into ten six-second MPEG-TS pieces that each start on a key frame, plus a logo.  The relay plays
# the pieces round and round as a live channel.  Nothing here comes from anyone else.
#   bash scripts/demo/make-demo-site.sh        writes site/demo/<channel>/0.ts .. 9.ts and site/demo/logos/<channel>.png
# Needs ffmpeg with libx264 and drawtext, and python3 with Pillow for the logos.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/site/demo"; mkdir -p "$OUT/logos"
FONT="${DEMO_FONT:-$(fc-match -f '%{file}' 'Inter:bold' 2>/dev/null || echo /usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf)}"
SEG=6; COUNT=10; DUR=$((SEG * COUNT))
# id | name on screen | three gradient colours (the same looks as scripts/demo/make-media.sh)
CHANNELS=(
  "news|NEWS|0x0b1d4a|0x1f55ff|0x0b0e1a"
  "sports|SPORTS|0x0a3d2a|0x1fbf73|0x06140e"
  "movies|MOVIES|0x2a0b3d|0x8b5cf6|0x0c0a14"
  "kids|KIDS|0x3d2a0b|0xffb547|0x1c1408"
  "docs|DOCUMENTARY|0x0b3a3d|0x14b8a6|0x071214"
  "music|MUSIC|0x3d0b2a|0xff4fa3|0x14070e"
)
for c in "${CHANNELS[@]}"; do
  IFS='|' read -r id title c0 c1 c2 <<< "$c"
  dir="$OUT/$id"; [ -s "$dir/$((COUNT - 1)).ts" ] && continue
  echo "making $id"
  mkdir -p "$dir"
  ffmpeg -hide_banner -loglevel error -y \
    -f lavfi -i "gradients=s=960x540:r=25:d=$DUR:c0=$c0:c1=$c1:c2=$c2:nb_colors=3:speed=0.012" \
    -f lavfi -i "anullsrc=r=48000:cl=stereo" -t "$DUR" \
    -vf "drawtext=fontfile=$FONT:text='$title':fontcolor=white:fontsize=96:x=(w-tw)/2:y=(h-th)/2:shadowcolor=black@0.5:shadowx=4:shadowy=4,\
drawtext=fontfile=$FONT:text='TIVIBRO DEMO CHANNEL':fontcolor=white@0.55:fontsize=22:x=(w-tw)/2:y=(h-th)/2+88,\
drawbox=x=(w-14)/2+cos(t*2*PI/$DUR*4)*220:y=h*0.30+sin(t*2*PI/$DUR*4)*30:w=12:h=12:color=white@0.6:t=fill" \
    -c:v libx264 -preset slow -profile:v main -pix_fmt yuv420p -g $((SEG * 25)) -keyint_min $((SEG * 25)) -sc_threshold 0 -b:v 450k -maxrate 600k -bufsize 900k \
    -c:a aac -b:a 32k -shortest \
    -f segment -segment_time $SEG -segment_format mpegts -reset_timestamps 0 "$dir/%d.ts"
done
# Logos: the channel's name in white on its colour, square, like a station's mark.
python3 - "$OUT/logos" "$FONT" "${CHANNELS[@]}" <<'EOF'
import sys
from PIL import Image, ImageDraw, ImageFont
out, font = sys.argv[1], sys.argv[2]
for c in sys.argv[3:]:
    cid, title, c0, c1, c2 = c.split('|')
    im = Image.new('RGB', (256, 256), '#' + c1[2:])
    d = ImageDraw.Draw(im)
    size = 64 if len(title) <= 6 else 30
    f = ImageFont.truetype(font, size)
    w = d.textlength(title, font=f)
    d.text(((256 - w) / 2, 128 - size * 0.6), title, font=f, fill='white')
    im.save(f'{out}/{cid}.png', optimize=True)
EOF
du -sh "$OUT"
