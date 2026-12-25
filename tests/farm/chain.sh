#!/bin/zsh
# Nereid test now; the Imperial Guard test once all 6 Nereid workers have finished.
cd "/Users/joeydonald/Documents/Codex/2026-12-13/files-mentioned-by-the-user-codex/work/corn-game-multiplayer-mvp"
tests/farm/launch.sh nereid 5185 80
for t in $(seq 1 900); do n=$(ls tests/farm/out | grep -c '^nereid_done_\|^nereid_error_'); [ "$n" -ge 6 ] && break; sleep 60; done
sleep 5; kill $(cat tests/farm/nereid.pids) 2>/dev/null; sleep 5
tests/farm/launch.sh guard 5185 80
