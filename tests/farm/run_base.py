# The all-day Leader-kill baseline, gentle on an 8 GB Mac.
# usage: python3 tests/farm/run_base.py <workers> <tpm> <stop HH:MM>
# Each worker plays every Nth game of the 480-game list in rounds of 12, then restarts (frees memory).
# Every 30 s: if free memory < 20% or swap > 3.6 GB, one worker is dropped (it resumes later if memory recovers).
import subprocess, sys, time, json, glob, os, shutil, re, datetime
F = os.path.dirname(os.path.abspath(__file__)); C = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
N, T, STOP = int(sys.argv[1]), sys.argv[2], sys.argv[3]
TEST = os.environ.get("TEST", "base")   # "dune": the 80-game Duneborn list, played in order
TOTAL = 80 if TEST == "dune" else 480
# HALF=1 (dune only): 2 games per pairing instead of 4, one going first (r=0) and one going second (r=2)
KEEP = {i for i in range(TOTAL) if TEST != "dune" or os.environ.get("HALF") != "1" or i % 4 in (0, 2)}
ROUND = 4   # short rounds, so the list of full factions is refreshed often
stop_at = datetime.datetime.combine(datetime.date.today(), datetime.time(*map(int, STOP.split(":"))))
log = open(F + "/run_base.log", "a")
def say(*a): print(datetime.datetime.now().strftime("%H:%M:%S"), *a, file=log, flush=True)
def free_pct():
    try: return int(re.search(r"(\d+)%", subprocess.run(["memory_pressure"], capture_output=True, text=True).stdout.splitlines()[-1]).group(1))
    except Exception: return 50
def swap_mb():  # swap still FREE (used swap stays high after programs close, so free is the signal)
    try: return float(re.search(r"free = ([\d.]+)M", subprocess.run(["sysctl", "vm.swapusage"], capture_output=True, text=True).stdout).group(1))
    except Exception: return 4096
def cpu(k):  # CPU % of this worker's busiest Chrome process
    try:
        out = subprocess.run(["ps", "-axo", "%cpu,command"], capture_output=True, text=True).stdout.splitlines()
        return max([float(l.split()[0]) for l in out if f"prof-base-{k}" in l] or [0])
    except Exception: return 100
def saved():  # every game index with a saved result, from any worker
    return {g["i"] for f in glob.glob(f"{F}/out/{TEST}_result_w*r*.json") for g in json.load(open(f))["games"]}
TARGET = int(os.environ.get("TARGET", 20))  # games per faction; a faction at the target stops being picked
ALLL = ["daemon_karzul","daemon_malgrith","elphin_nyxa","elphin_oakheart","humanum_darius","humanum_seraphine","nereid_leader","nereid_ondine","sylph_voltaris","sylph_zephyra","dune_sehkara","dune_yusef"]
PAIRS = [(ALLL[a], ALLL[b]) for rep in range(4) for a in range(12) for b in range(12) if a != b and ALLL[a].split("_")[0] != ALLL[b].split("_")[0]]
def full():  # factions with TARGET games saved
    c = {}
    for i in saved():
        for l in PAIRS[i]: c[l.split("_")[0]] = c.get(l.split("_")[0], 0) + 1
    return sorted(f for f, n in c.items() if n >= TARGET)
def pick(k):  # this worker's next games: emptiest faction pairing first, then the factions furthest below target
    sv = saved(); pair, tot = {}, {}
    for i in sv:
        a, b = (l.split("_")[0] for l in PAIRS[i]); pair[frozenset((a, b))] = pair.get(frozenset((a, b)), 0) + 1
        tot[a] = tot.get(a, 0) + 1; tot[b] = tot.get(b, 0) + 1
    out = []
    for i in range(k, 480, N):
        if i in sv: continue
        a, b = (l.split("_")[0] for l in PAIRS[i]); n = pair.get(frozenset((a, b)), 0)
        if n > 0 and tot.get(a, 0) >= TARGET and tot.get(b, 0) >= TARGET: continue   # two full factions play only to fill an empty pairing
        out.append((n, tot.get(a, 0) + tot.get(b, 0), (i * 7919) % 480, i))
    chosen, used = [], {}
    for n, t, _, i in sorted(out):   # spread a round over different pairings
        key = frozenset(l.split("_")[0] for l in PAIRS[i])
        if used.get(key): continue
        used[key] = 1; chosen.append(i)
        if len(chosen) >= ROUND: break
    return chosen
def played(k):  # games this worker has finished, across its restarts
    return sum(len(json.load(open(f))["games"]) for f in glob.glob(f"{F}/out/{TEST}_result_w{k}r*.json"))
total = {k: len(range(k, 480, N)) for k in range(N)}
def next_round(k):  # never reuse a round number: a restarted watchdog must not overwrite saved results
    ns = [int(m.group(1)) for f in glob.glob(f"{F}/out/{TEST}_*_w{k}r*.json") if (m := re.search(rf"_w{k}r(\d+)\.json$", f))]
    return max(ns) + 1 if ns else 0
procs, rnd, started = {}, {k: next_round(k) for k in range(N)}, {}
def launch(k):
    mine = set(sorted(KEEP)[k::N]) if TEST == "dune" else set(range(k, TOTAL, N))   # which of these to play is pick()'s job
    left = mine - saved()
    if not left: return
    skip = len(mine) - len(left)
    prof = f"{F}/prof-base-{k}"; shutil.rmtree(prof, ignore_errors=True)
    have = ",".join(str(i) for i in sorted(mine & saved()))
    pk = pick(k) if TEST == "base" else sorted(mine - saved())[:ROUND]
    if not pk: return
    av = ",".join(map(str, pk))
    url = f"http://127.0.0.1:5185/__run.html?test={TEST}&from=0&to={TOTAL}&every={N}&k={k}&pick={av}&quit={ROUND}&id=w{k}r{rnd[k]}&tpm={T}"
    procs[k] = subprocess.Popen([C, "--headless=new", f"--user-data-dir={prof}", "--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check",
        "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--window-size=1280,800", url],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    started[k] = time.time()
    say(f"start w{k} round {rnd[k]} (skip {skip}/{total[k]})")
def stop(k, why):
    p = procs.pop(k, None)
    if p: p.terminate(); time.sleep(3); p.kill() if p.poll() is None else None
    rnd[k] += 1; say(f"stop w{k}: {why}")
say(f"run_base {TEST}: {N} workers, tpm {T}, stop at {STOP}")
dropped, soft = [], set()
for k in range(N):  # extra workers start only while memory is comfortable; the loop adds them later
    if k >= 2 and (free_pct() < 30 or swap_mb() < 800): dropped.append(k); say(f"w{k} waits for memory"); continue
    launch(k); time.sleep(20)
while datetime.datetime.now() < stop_at:
    time.sleep(30)
    fp, sw = free_pct(), swap_mb()
    for k in list(procs):
        if os.path.exists(f"{F}/out/{TEST}_done_w{k}r{rnd[k]}.json") or os.path.exists(f"{F}/out/{TEST}_error_w{k}r{rnd[k]}.json"):
            if k in soft: soft.discard(k); stop(k, "stopped between games for memory"); dropped.append(k)
            else: stop(k, "round finished"); time.sleep(5); launch(k)
    # A worker whose page never starts (or hangs) reports nothing: restart it after 5 minutes.
    for k in list(procs):
        live = f"{F}/out/{TEST}_live_w{k}r{rnd[k]}.json"
        age = time.time() - (os.path.getmtime(live) if os.path.exists(live) else started[k])
        # Busy bots can go quiet for minutes (the report timer waits behind long thinking), so a
        # worker only counts as stuck when it is silent AND its Chrome is idle.
        if age > 300 and k not in soft and cpu(k) < 5: stop(k, f"no report for {age:.0f}s and idle"); time.sleep(5); launch(k)
    if (fp < 12 or sw < 250) and procs:   # emergency: stop now, losing at most the game in progress
        k = max(procs); stop(k, f"memory critical (free {fp}%, swap free {sw:.0f} MB)"); dropped.append(k)
    elif fp < 20 and procs and not soft:
        # gentle: the worker finishes its current game, then stops (see the stop flag in runner.js)
        k = max(procs); open(f"{F}/out/stop_w{k}r{rnd[k]}.flag", "w").close(); soft.add(k); say(f"asking w{k} to stop after this game (free {fp}%, swap free {sw:.0f} MB)")
    for k in range(N):
        if k not in procs and k not in dropped and k not in soft: launch(k)
    if dropped and fp > 35 and sw > 800:
        k = dropped.pop(); say(f"memory back (free {fp}%, swap free {sw:.0f} MB)"); launch(k)
    if TEST == "base" and len(full()) >= 6:   # target reached: say so, then keep going toward the next 10 until the stop time
        say(f"TARGET {TARGET} REACHED: every faction has {TARGET} games ({len(saved())} saved)"); TARGET += 10
    if KEEP <= saved(): say(f"all {len(KEEP)} games played"); break
# At the stop time, let each worker finish the game it is playing (up to 20 minutes), then stop.
for k in list(procs): open(f"{F}/out/stop_w{k}r{rnd[k]}.flag", "w").close()
end = time.time() + 1200
while procs and time.time() < end:
    time.sleep(20)
    for k in list(procs):
        if os.path.exists(f"{F}/out/{TEST}_done_w{k}r{rnd[k]}.json"): stop(k, "finished its last game")
    if free_pct() < 12: break
for k in list(procs): stop(k, "stop time")
say(f"finished: {len(saved())} games")
