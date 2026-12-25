# The all-day Leader-kill baseline, gentle on an 8 GB Mac.
# usage: python3 tests/farm/run_base.py <workers> <tpm> <stop HH:MM>
# Each worker plays every Nth game of the 480-game list in rounds of 12, then restarts (frees memory).
# Every 30 s: if free memory < 20% or swap > 3.6 GB, one worker is dropped (it resumes later if memory recovers).
import subprocess, sys, time, json, glob, os, shutil, re, datetime
F = os.path.dirname(os.path.abspath(__file__)); C = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
N, T, STOP = int(sys.argv[1]), sys.argv[2], sys.argv[3]
ROUND = 12
stop_at = datetime.datetime.combine(datetime.date.today(), datetime.time(*map(int, STOP.split(":"))))
log = open(F + "/run_base.log", "a")
def say(*a): print(datetime.datetime.now().strftime("%H:%M:%S"), *a, file=log, flush=True)
def free_pct():
    try: return int(re.search(r"(\d+)%", subprocess.run(["memory_pressure"], capture_output=True, text=True).stdout.splitlines()[-1]).group(1))
    except Exception: return 50
def swap_mb():  # swap still FREE (used swap stays high after programs close, so free is the signal)
    try: return float(re.search(r"free = ([\d.]+)M", subprocess.run(["sysctl", "vm.swapusage"], capture_output=True, text=True).stdout).group(1))
    except Exception: return 4096
def played(k):  # games this worker has finished, across its restarts
    return sum(len(json.load(open(f))["games"]) for f in glob.glob(f"{F}/out/base_result_w{k}r*.json"))
total = {k: len(range(k, 480, N)) for k in range(N)}
procs, rnd, started = {}, {k: 0 for k in range(N)}, {}
def launch(k):
    skip = played(k)
    if skip >= total[k]: return
    prof = f"{F}/prof-base-{k}"; shutil.rmtree(prof, ignore_errors=True)
    url = f"http://127.0.0.1:5185/__run.html?test=base&from=0&to=480&every={N}&k={k}&skip={skip}&quit={ROUND}&id=w{k}r{rnd[k]}&tpm={T}"
    procs[k] = subprocess.Popen([C, "--headless=new", f"--user-data-dir={prof}", "--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check",
        "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--window-size=1280,800", url],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    started[k] = time.time()
    say(f"start w{k} round {rnd[k]} (skip {skip}/{total[k]})")
def stop(k, why):
    p = procs.pop(k, None)
    if p: p.terminate(); time.sleep(3); p.kill() if p.poll() is None else None
    rnd[k] += 1; say(f"stop w{k}: {why}")
say(f"run_base: {N} workers, tpm {T}, stop at {STOP}")
for k in range(N): launch(k); time.sleep(20)
dropped, soft = [], set()
while datetime.datetime.now() < stop_at:
    time.sleep(30)
    fp, sw = free_pct(), swap_mb()
    for k in list(procs):
        if os.path.exists(f"{F}/out/base_done_w{k}r{rnd[k]}.json") or os.path.exists(f"{F}/out/base_error_w{k}r{rnd[k]}.json"):
            if k in soft: soft.discard(k); stop(k, "stopped between games for memory"); dropped.append(k)
            else: stop(k, "round finished"); time.sleep(5); launch(k)
    # A worker whose page never starts (or hangs) reports nothing: restart it after 5 minutes.
    for k in list(procs):
        live = f"{F}/out/base_live_w{k}r{rnd[k]}.json"
        age = time.time() - (os.path.getmtime(live) if os.path.exists(live) else started[k])
        if age > 300 and k not in soft: stop(k, f"no report for {age:.0f}s"); time.sleep(5); launch(k)
    if (fp < 12 or sw < 250) and procs:   # emergency: stop now, losing at most the game in progress
        k = max(procs); stop(k, f"memory critical (free {fp}%, swap free {sw:.0f} MB)"); dropped.append(k)
    elif fp < 20 and procs and not soft:
        # gentle: the worker finishes its current game, then stops (see the stop flag in runner.js)
        k = max(procs); open(f"{F}/out/stop_w{k}r{rnd[k]}.flag", "w").close(); soft.add(k); say(f"asking w{k} to stop after this game (free {fp}%, swap free {sw:.0f} MB)")
    elif dropped and fp > 35 and sw > 400:
        k = dropped.pop(); say(f"memory back (free {fp}%, swap free {sw:.0f} MB)"); launch(k)
    if not procs and not dropped: say("all games played"); break
for k in list(procs): stop(k, "stop time")
say(f"finished: {sum(played(k) for k in range(N))} games")
