#!/bin/zsh
# Swap in a new watchdog without losing a game: stop the old watchdog (its Chrome workers keep playing),
# ask each worker to stop after its current game, wait, then start the new watchdog (it resumes from saved results).
F=$(cd "$(dirname "$0")" && pwd); cd $F/../..
kill $(cat $F/run_base.pid) 2>/dev/null
for w in "$@"; do touch $F/out/stop_$w.flag; done
for t in $(seq 1 160); do ok=1; for w in "$@"; do [ -f $F/out/base_done_$w.json ] || ok=0; done; [ $ok = 1 ] && break; sleep 15; done
pkill -f "prof-base-"; sleep 5
rm -f $F/out/stop_*.flag(N) $F/out/base_done_*(N) $F/out/base_live_*(N)
nohup python3 $F/run_base.py 2 0.6 22:00 > /dev/null 2>&1 & echo $! > $F/run_base.pid
echo "swapped $(date)" >> $F/run_base.log
