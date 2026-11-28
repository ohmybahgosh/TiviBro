#!/usr/bin/env bash
# Test clips for a codec pass on a TV: each audio codec in MKV (stereo and 5.1), then MP4, MPEG-TS, DVD-style
# MPEG-PS, Windows Media, AVI, WebM and FLV files, and the video codecs.  10 s each, a test picture and a 440 Hz tone,
# about 170 MB in all.  Needs a host ffmpeg with libx264, libx265, libaom, libvpx, libopus, libvorbis and libmp3lame.
# Usage: scripts/tv/make-codec-clips.sh [out-dir]   (copy the folder to the TV's USB drive, then play each in My media)
set -u
O="${1:-codec-clips}"
mkdir -p "$O"
V=(-f lavfi -i testsrc2=size=1280x720:rate=25:duration=10)
A1=(-f lavfi -i sine=frequency=440:sample_rate=48000:duration=10)
L51=(-filter_complex "[1:a]pan=5.1(side)|FL=c0|FR=0.8*c0|FC=0.6*c0|LFE=0.3*c0|SL=0.5*c0|SR=0.4*c0[a]" -map 0:v -map "[a]")
L2=(-map 0:v -map 1:a -ac 2)
H=(-c:v libx264 -preset ultrafast -pix_fmt yuv420p -g 50 -crf 32)
mk() { local n="$1"; shift; ffmpeg -hide_banner -loglevel error -y "$@" "$O/$n" && echo "ok $n" || echo "FAIL $n"; }
for c in aac:aac ac3:ac3 eac3:eac3 mp3:libmp3lame mp2:mp2 opus:libopus vorbis:libvorbis flac:flac pcm:pcm_s16le alac:alac wma:wmav2; do
  mk "a-${c%%:*}-2ch.mkv" "${V[@]}" "${A1[@]}" "${L2[@]}" "${H[@]}" -c:a "${c#*:}"
done
# Opus 5.1 needs the back-surround layout for its mapping family 1.
mk a-opus-51.mkv "${V[@]}" "${A1[@]}" -filter_complex "[1:a]pan=5.1|FL=c0|FR=0.8*c0|FC=0.6*c0|LFE=0.3*c0|BL=0.5*c0|BR=0.4*c0[a]" -map 0:v -map "[a]" "${H[@]}" -c:a libopus -mapping_family 1
for c in aac ac3 eac3 libvorbis flac pcm_s16le; do
  mk "a-${c#lib}-51.mkv" "${V[@]}" "${A1[@]}" "${L51[@]}" "${H[@]}" -c:a "$c"
done
mk a-dts-51.mkv "${V[@]}" "${A1[@]}" "${L51[@]}" "${H[@]}" -c:a dca -strict -2
mk a-truehd-51.mkv "${V[@]}" "${A1[@]}" "${L51[@]}" "${H[@]}" -c:a truehd -strict -2
mk a-aac-96k.mkv "${V[@]}" -f lavfi -i sine=frequency=440:sample_rate=96000:duration=10 "${L2[@]}" "${H[@]}" -c:a aac
for c in aac ac3 eac3 alac flac libopus; do mk "c-mp4-${c#lib}.mp4" "${V[@]}" "${A1[@]}" "${L2[@]}" "${H[@]}" -c:a "$c"; done
for c in ac3 eac3 mp2 aac; do mk "c-ts-$c.ts" "${V[@]}" "${A1[@]}" "${L2[@]}" "${H[@]}" -c:a "$c"; done
mk c-ts-dts.ts "${V[@]}" "${A1[@]}" "${L51[@]}" "${H[@]}" -c:a dca -strict -2
mk c-vob-ac3.vob "${V[@]}" "${A1[@]}" "${L2[@]}" -c:v mpeg2video -b:v 1500k -c:a ac3 -f vob
mk c-mpg-mp2.mpg "${V[@]}" "${A1[@]}" "${L2[@]}" -c:v mpeg2video -b:v 1500k -c:a mp2 -f vob
mk c-wmv-wma.wmv "${V[@]}" "${A1[@]}" "${L2[@]}" -c:v wmv2 -b:v 1500k -c:a wmav2
mk c-avi-mp3.avi "${V[@]}" "${A1[@]}" "${L2[@]}" -c:v mpeg4 -b:v 1500k -c:a libmp3lame
mk c-avi-ac3.avi "${V[@]}" "${A1[@]}" "${L2[@]}" -c:v mpeg4 -b:v 1500k -c:a ac3
mk c-webm-vp9-opus.webm "${V[@]}" "${A1[@]}" "${L2[@]}" -c:v libvpx-vp9 -b:v 1M -deadline realtime -cpu-used 8 -c:a libopus
mk c-flv-h264.flv "${V[@]}" "${A1[@]}" "${L2[@]}" "${H[@]}" -c:a aac
mk v-hevc10.mkv "${V[@]}" "${A1[@]}" "${L2[@]}" -c:v libx265 -preset ultrafast -pix_fmt yuv420p10le -x265-params log-level=error -c:a aac
mk v-av1.mkv "${V[@]}" "${A1[@]}" "${L2[@]}" -c:v libaom-av1 -cpu-used 8 -row-mt 1 -b:v 1M -c:a aac
mk v-mpeg2.mkv "${V[@]}" "${A1[@]}" "${L2[@]}" -c:v mpeg2video -b:v 1500k -c:a ac3
mk v-vp8.webm "${V[@]}" "${A1[@]}" "${L2[@]}" -c:v libvpx -b:v 1M -deadline realtime -cpu-used 8 -c:a libvorbis
