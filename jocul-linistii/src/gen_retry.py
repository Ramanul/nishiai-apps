import time, gen
for k in ("otter","bird"):
    for i in range(4):
        r = gen.go(k); print(*r, flush=True)
        if r[1] == "ok": break
        time.sleep(15)
