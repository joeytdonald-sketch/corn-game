#!/bin/zsh
# Start 6 headless Chrome workers for one paired test.
# usage: tests/farm/launch.sh <test: nereid|guard> <port> <games>     (run from the repo root, server already up)
F=$(cd "$(dirname "$0")" && pwd); C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
T=$1; P=$2; N=$3; : > $F/$T.pids; per=$(( (N+5)/6 ))
i=0; for a in $(seq 0 $per $((N-1))); do b=$((a+per)); [ $b -gt $N ] && b=$N
"$C" --headless=new --user-data-dir=$F/prof-$T-$i --remote-debugging-port=0 --no-first-run --no-default-browser-check \
  --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows \
  --window-size=1280,800 "http://127.0.0.1:$P/__run.html?test=$T&from=$a&to=$b&id=w$i" > $F/chrome-$T-$i.log 2>&1 &
echo $! >> $F/$T.pids; i=$((i+1)); sleep 15; done
echo "$T started $(date)"
