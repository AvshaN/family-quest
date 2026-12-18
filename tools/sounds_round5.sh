#!/bin/bash
# The creature's sounds of round 5 (SOUNDS.md): the takes Avsha chose on 2026-12-19 from what MiniMax H3 made on his
# PC (tools/sounds_h3.py), cut into audio/ in place of Suno's. Run from the repo's root with the folder of the takes:
#     PY=/c/Users/user/ComfyUI/.venv/Scripts/python.exe bash tools/sounds_round5.sh C:/Users/user/aura-sounds/h3
# tools/sounds_round1.sh makes the sounds that are still Suno's, and makes the old ones of these too: run it first,
# and this after it. Every sound here is a plain cut of one take (trimmed, levelled, its end faded): he heard these
# very cuts and chose them. Nothing is made drier (--dry): these have no echo.
H="$1"; PY="${PY:-python3}"
[ -f "$H/pet_eat_s1.flac" ] || { echo "usage: bash tools/sounds_round5.sh FOLDER_OF_THE_TAKES"; exit 1; }
M="$PY tools/sounds.py make"
set -e
# --v is the sound's level in the app. Three of these are held under the common level by their sharpest click, and
# have a higher v for it, up to where that click would clip (its peak is 0.95): eat, bump and the dressing.
$M pet_eat "$H/pet_eat_s1.flac,0.56,3.40" --out=0.3 --v=1
$M pet_play "$H/pet_play_s2.flac,0.16,3.0" --out=0.3 --v=0.65
# "maybe", he said of this one: it is a sixth cheer beside the five he had chosen before, in turn with them.
$M pet_chirp_6 "$H/pet_chirp_s1.flac,0.60,1.56" --out=0.12 --v=0.4
$M pet_wash "$H/pet_wash_s2.flac,0.18,2.25" --out=0.4 --v=0.6
$M pet_scrub_1 "$H/pet_scrub_s1.flac,0.15,0.75" --out=0.08 --v=0.5
$M pet_scrub_2 "$H/pet_scrub_s1.flac,1.05,1.65" --out=0.08 --v=0.5
$M pet_bed "$H/pet_bed_s3.flac,3.08,4.40" --out=0.25 --v=0.45
$M pet_wake "$H/pet_wake_s1.flac,3.02,4.06" --out=0.1 --v=0.45
$M pet_swing "$H/pet_swing_s1.flac,2.98,4.62" --out=0.2 --v=0.5
$M pet_bump "$H/pet_bump_s2.flac,0.84,1.26" --out=0.06 --v=0.6
# one sound for dressing now, where there were two in turn
rm -f audio/wear_on_1.mp3 audio/wear_on_2.mp3
$M wear_on "$H/wear_on_b_s1.flac,3.02,3.38" --out=0.08 --v=1
$PY tools/sounds.py table && $PY tools/sounds.py check
