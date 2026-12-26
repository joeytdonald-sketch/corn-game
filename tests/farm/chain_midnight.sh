#!/bin/zsh
# When the 22:00 run has let its last games finish, start the same run again until 23:59 (saved games are never replayed).
F=$(cd "$(dirname "$0")" && pwd); cd $F/../..
until grep -q "finished:" $F/run_base.log; do sleep 30; done
rm -f $F/out/stop_*.flag(N) $F/out/base_done_*(N) $F/out/base_live_*(N)
nohup python3 $F/run_base.py 2 0.6 23:59 > /dev/null 2>&1 & echo $! > $F/run_base.pid
echo "chained to 23:59 $(date)" >> $F/run_base.log
