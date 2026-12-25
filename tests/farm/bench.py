# usage: python3 tests/farm/bench.py <workers> <seconds> <tpm>  - launch N base workers, measure total Planner trials/s, stop them.
import subprocess, sys, time, json, glob, os, shutil
F = os.path.dirname(os.path.abspath(__file__)); C = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
N, S, T = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
for f in glob.glob(F + "/out/base_*_b*.json"): os.remove(f)
procs = []
for k in range(N):
    prof = f"{F}/prof-bench-{k}"; shutil.rmtree(prof, ignore_errors=True)
    url = f"http://127.0.0.1:5185/__run.html?test=base&from=0&to=480&every={N}&k={k}&id=b{k}&tpm={T}"
    procs.append(subprocess.Popen([C, "--headless=new", f"--user-data-dir={prof}", "--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check",
        "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--window-size=1280,800", url],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
t0 = time.time()
def snap(): return {f: json.load(open(f)) for f in glob.glob(F + "/out/base_live_b*.json")}
while len(snap()) < N and time.time() - t0 < 600: time.sleep(5)
load = time.time() - t0
time.sleep(25); a = snap(); time.sleep(S); b = snap()
tr = sum(b[f]["trials"] - a[f]["trials"] for f in a if f in b); ms = sum(b[f]["ms"] - a[f]["ms"] for f in a if f in b)
dec = sum(b[f]["decisions"] - a[f]["decisions"] for f in a if f in b)
secs = sum((b[f]["at"] - a[f]["at"]) / 1000 for f in a if f in b) / max(1, len(a))
print(f"workers {N} tpm {T}: load {load:.0f}s; total trials/s {tr/secs:.0f}; per worker {tr/secs/N:.0f}; decisions/s {dec/secs:.2f}; trials per thinking ms {tr/max(1,ms):.2f}; thinking share {ms/1000/secs/N:.0%}", flush=True)
for p in procs: p.terminate()
time.sleep(3)
