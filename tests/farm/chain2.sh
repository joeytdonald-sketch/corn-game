#!/bin/zsh
# Start the Guard test on 4 workers as soon as Nereid workers w0-w3 finish (w4dbg/w5 keep going).
cd "/Users/joeydonald/Documents/Codex/2026-12-13/files-mentioned-by-the-user-codex/work/corn-game-multiplayer-mvp"
F=$PWD/tests/farm; C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
for t in $(seq 1 600); do n=0; for w in w0 w1 w2 w3; do [ -f $F/out/nereid_done_$w.json -o -f $F/out/nereid_error_$w.json ] && n=$((n+1)); done; [ $n -ge 4 ] && break; sleep 60; done
kill 1856 1915 2012 2090 2>/dev/null; sleep 5; : > $F/guard.pids
i=0; for a in 0 20 40 60; do b=$((a+20))
"$C" --headless=new --user-data-dir=$F/prof-guard-$i --remote-debugging-port=0 --no-first-run --no-default-browser-check \
  --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows \
  --window-size=1280,800 "http://127.0.0.1:5185/__run.html?test=guard&from=$a&to=$b&id=w$i" > $F/chrome-guard-$i.log 2>&1 &
echo $! >> $F/guard.pids; i=$((i+1)); sleep 15; done
echo "guard started $(date)"
