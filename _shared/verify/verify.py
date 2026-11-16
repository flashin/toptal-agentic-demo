#!/usr/bin/env python3
"""FieldCo job-sync verification harness (language-agnostic).

Drives ANY stack's engine host (a process that speaks the JSON-lines protocol in
_shared/CONTRACT.md) through replayed device scenarios and runs 3 binary checks:
the three problems the support team reported. Exits non-zero until all 3 pass.

    python3 verify.py --engine "node src/host.js" [--cwd ../react-native]
    python3 verify.py --engine "..." --only 2 --trace

THIS FILE IS FROZEN: do not edit it. It is a MODEL of the platform (clock,
connectivity, OS process death, the OS background scheduler, the server). It
cannot see a real radio, Doze or App Standby; passing it is necessary, not
sufficient, for shipping.

Standard library only (Python 3.8+).
"""
import argparse, heapq, json, os, queue, shlex, subprocess, sys, threading, traceback

S = 1000
M = 60 * S
H = 60 * M

TOKENS = {"tok-alice": "alice", "tok-bob": "bob"}
POISON_PART = "X-DISCONTINUED"
SERVER_LATENCY = 200          # ms each way
TIMEOUT_MS = 30 * S           # a lost acknowledgement surfaces as a timeout after this long
OFFLINE_FAIL_MS = 1 * S       # an attempt with no connectivity fails fast after this long
ATTEMPT_CAP = 3000            # a scenario that makes more send attempts than this is aborted as a runaway
EVENT_CAP = 60000             # ... or delivers more events than this to the engine


class EngineError(Exception):
    pass


# --------------------------------------------------------------------------- engine process
class Engine:
    """One OS process running the stack's host. Dies when killed; loses all memory."""

    def __init__(self, cmd, cwd, trace=False):
        self.trace = trace
        self.proc = subprocess.Popen(
            shlex.split(cmd), cwd=cwd, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
            stderr=None if trace else subprocess.DEVNULL, bufsize=0)
        self.q = queue.Queue()
        self.reader = threading.Thread(target=self._read, daemon=True)
        self.reader.start()

    def _read(self):
        try:
            for line in iter(self.proc.stdout.readline, b""):
                self.q.put(line.decode("utf-8", "replace"))
        finally:
            self.q.put(None)

    def send(self, ev, timeout=60):
        line = json.dumps(ev, separators=(",", ":")) + "\n"
        if self.trace:
            print("  >>", line.strip()[:240])
        try:
            self.proc.stdin.write(line.encode())
            self.proc.stdin.flush()
        except (BrokenPipeError, OSError):
            raise EngineError("engine process closed its input (crashed?)")
        try:
            out = self.q.get(timeout=timeout)
        except queue.Empty:
            raise EngineError("engine did not answer within %ss" % timeout)
        if out is None:
            raise EngineError("engine process exited (crashed?) while handling %r" % ev.get("ev"))
        if self.trace:
            print("  <<", out.strip()[:240])
        try:
            msg = json.loads(out)
        except Exception:
            raise EngineError("engine wrote a line that is not JSON: %r" % out[:120])
        fx = msg.get("effects") if isinstance(msg, dict) else None
        if not isinstance(fx, list):
            raise EngineError("engine reply must be {\"effects\": [...]}, got %r" % out[:120])
        return fx

    def kill(self):
        try:
            self.proc.kill()
        except Exception:
            pass
        try:
            self.proc.wait(timeout=5)
        except Exception:
            pass


# --------------------------------------------------------------------------- the fake server
class Server:
    """POST /v1/jobs/{jobId}/events. De-duplicates ONLY on Idempotency-Key. See CONTRACT.md."""

    KINDS = ("start", "add_part", "complete")

    def __init__(self):
        self.assignee = {}
        self.jobs = {}
        self.commits = []            # {t, jobId, kind, user, key, payload}
        self.idem = {}               # key -> stored response
        self.rules = []
        self.n_out_of_order = 0
        self.n_forbidden = 0
        self.n_unauth = 0
        self.n_bad = 0
        self.requests = 0

    def assign(self, user, *jobs):
        for j in jobs:
            self.assignee[j] = user

    def rule(self, jobId, kind, effect, n=None, until=None, status=None, headers=None):
        """effect: 'status' (reject before commit), 'lose_ack' (commit, drop the response),
        'kill_after' (commit, then the OS kills the app before the response arrives)."""
        self.rules.append(dict(jobId=jobId, kind=kind, effect=effect, n=n, until=until,
                               status=status, headers=headers or {}))

    def _match(self, t, jobId, kind, effect_kinds):
        for r in self.rules:
            if r["jobId"] != jobId or r["kind"] != kind or r["effect"] not in effect_kinds:
                continue
            if r["until"] is not None and t >= r["until"]:
                continue
            if r["n"] is not None:
                if r["n"] <= 0:
                    continue
                r["n"] -= 1
            return r
        return None

    def handle(self, t, jobId, headers, body):
        """returns dict(status, headers, body, lost, kill, committed)"""
        self.requests += 1
        resp = lambda st, b=None, h=None, **kw: dict(status=st, headers=h or {}, body=b or {}, lost=False,
                                                     kill=False, committed=False, **kw)
        auth = headers.get("Authorization") or ""
        user = TOKENS.get(auth[7:]) if auth.startswith("Bearer ") else None
        if user is None:
            self.n_unauth += 1
            return resp(401, {"error": "unauthorized"})
        if jobId not in self.assignee:
            return resp(404, {"error": "no_such_job"})
        if self.assignee[jobId] != user:
            self.n_forbidden += 1
            return resp(403, {"error": "forbidden"})
        kind = (body or {}).get("kind")
        if kind not in self.KINDS:
            self.n_bad += 1
            return resp(400, {"error": "bad_kind"})
        payload = (body or {}).get("payload") or {}
        r = self._match(t, jobId, kind, ("status",))
        if r:
            return resp(r["status"], {"error": "scripted"}, {k.lower(): v for k, v in r["headers"].items()})
        key = headers.get("Idempotency-Key")
        if key and key in self.idem:
            out = dict(self.idem[key])
            out["headers"] = {"idempotent-replay": "true"}
            return out
        st = self.jobs.setdefault(jobId, {"started": False})
        if kind == "start":
            if st["started"]:
                return resp(409, {"error": "already_started"})
        else:
            if not st["started"]:
                self.n_out_of_order += 1
                return resp(409, {"error": "out_of_order"})
            if kind == "add_part" and payload.get("part") == POISON_PART:
                return resp(422, {"error": "unknown_part"})
        if kind == "start":
            st["started"] = True
        self.commits.append(dict(t=t, jobId=jobId, kind=kind, user=user, key=key, payload=payload))
        out = resp(200, {"ok": True, "n": len(self.commits)})
        out["committed"] = True
        if key:
            self.idem[key] = dict(out, lost=False, kill=False)
        lose = self._match(t, jobId, kind, ("lose_ack",))
        kill = self._match(t, jobId, kind, ("kill_after",))
        out["lost"] = bool(lose)
        out["kill"] = bool(kill)
        return out

    def commits_of(self, jobId, kind):
        return [c for c in self.commits if c["jobId"] == jobId and c["kind"] == kind]


# --------------------------------------------------------------------------- the simulated device
class Sim:
    def __init__(self, cmd, cwd, server, trace=False):
        self.cmd, self.cwd, self.trace = cmd, cwd, trace
        self.srv = server
        self.t = 0
        self.heap = []
        self.seq = 0
        self.engine = None
        self.gen = 0
        self.storage = {}
        self.session = None
        self.net = "wifi"
        self.app = "foreground"
        self.sched = {}              # OS-owned background jobs: id -> dict(due, constraints)
        self.attempts = []           # every send attempt
        self.acked = {}              # (jobId, kind) -> number of 2xx responses the engine received
        self.wakes = []              # (t, net) for every wake delivered
        self.surfaces = []
        self.logs = []
        self.events_delivered = 0
        self.aborted = None
        self.relaunches = 0

    # -- scenario API ------------------------------------------------------
    def at(self, t, action, **kw):
        self.seq += 1
        heapq.heappush(self.heap, (t, self.seq, action, kw))

    def run(self, until):
        while self.heap and self.heap[0][0] <= until and not self.aborted:
            t, _, action, kw = heapq.heappop(self.heap)
            self.t = max(self.t, t)
            getattr(self, "do_" + action)(**kw)
            if len(self.attempts) > ATTEMPT_CAP:
                self.aborted = "runaway: more than %d send attempts" % ATTEMPT_CAP
            if self.events_delivered > EVENT_CAP:
                self.aborted = "runaway: more than %d events delivered to the engine" % EVENT_CAP
        if not self.aborted:
            self.t = until

    def close(self):
        if self.engine:
            self.engine.kill()
            self.engine = None

    # -- engine plumbing ---------------------------------------------------
    def _start(self, app):
        self.gen += 1
        self.engine = Engine(self.cmd, self.cwd, self.trace)
        self.app = app
        self._deliver(dict(ev="launch", storage=dict(self.storage), session=self.session,
                           net=self.net, app=app))

    def _deliver(self, ev):
        if self.engine is None:
            return False
        ev["t"] = self.t
        self.events_delivered += 1
        fx = self.engine.send(ev)
        self._apply(fx)
        return True

    def _apply(self, fx):
        gen = self.gen
        for e in fx:
            ty = e.get("type") if isinstance(e, dict) else None
            if ty == "persist":
                if e.get("value") is None:
                    self.storage.pop(e["key"], None)
                else:
                    self.storage[e["key"]] = e["value"]
            elif ty == "http":
                self._http(gen, e)
            elif ty == "schedule":
                jid = e["id"]
                due = self.t + max(0, int(e.get("delayMs", 0)))
                self.sched[jid] = dict(due=due, constraints=e.get("constraints") or {})
                self.at(due, "due", id=jid, due=due)
            elif ty == "cancel":
                self.sched.pop(e.get("id"), None)
            elif ty == "surface":
                self.surfaces.append(e)
            elif ty == "log":
                self.logs.append(e)
            else:
                raise EngineError("unknown effect type %r" % (ty,))

    def _satisfied(self, c):
        n = c.get("network")
        if n == "connected" and self.net == "offline":
            return False
        if n == "unmetered" and self.net != "wifi":
            return False
        return True

    def _http(self, gen, e):
        path = e.get("path", "")
        parts = path.strip("/").split("/")
        jobId = parts[2] if len(parts) >= 4 and parts[0] == "v1" and parts[1] == "jobs" else None
        headers = e.get("headers") or {}
        auth = headers.get("Authorization") or ""
        entry = dict(t=self.t, jobId=jobId, kind=(e.get("body") or {}).get("kind"),
                     key=headers.get("Idempotency-Key"), user=TOKENS.get(auth[7:]) if auth.startswith("Bearer ") else None,
                     offline=(self.net == "offline"), status=None)
        self.attempts.append(entry)
        if self.net == "offline":
            self.at(self.t + OFFLINE_FAIL_MS, "resp", gen=gen, reqId=e["reqId"],
                    res=dict(status=0, error="no_connection"), entry=entry)
        else:
            self.at(self.t + SERVER_LATENCY, "srv", gen=gen, reqId=e["reqId"], jobId=jobId, headers=headers,
                    body=e.get("body"), entry=entry, sent=self.t)

    # -- timed handlers ----------------------------------------------------
    def do_srv(self, gen, reqId, jobId, headers, body, entry, sent):
        out = self.srv.handle(self.t, jobId, headers, body)
        entry["status"] = out["status"]
        if out["kill"]:
            self.at(self.t + 1, "kill")
            return
        if out["lost"]:
            self.at(sent + TIMEOUT_MS, "resp", gen=gen, reqId=reqId, res=dict(status=0, error="timeout"), entry=entry)
        else:
            self.at(self.t + SERVER_LATENCY, "resp", gen=gen, reqId=reqId,
                    res=dict(status=out["status"], headers=out["headers"], body=out["body"]), entry=entry)

    def do_resp(self, gen, reqId, res, entry):
        if gen != self.gen or self.engine is None:
            return                                   # the process that asked is gone
        if 200 <= res["status"] < 300:
            k = (entry["jobId"], entry["kind"])
            self.acked[k] = self.acked.get(k, 0) + 1
        ev = dict(ev="result", reqId=reqId, status=res["status"], headers=res.get("headers") or {},
                  body=res.get("body") or {})
        if res["status"] == 0:
            ev["error"] = res.get("error", "timeout")
        self._deliver(ev)

    def do_due(self, id, due):
        j = self.sched.get(id)
        if j and j["due"] == due and self._satisfied(j["constraints"]):
            self._fire(id)

    def _release(self):
        for jid in sorted(self.sched):
            j = self.sched.get(jid)
            if j and j["due"] <= self.t and self._satisfied(j["constraints"]):
                self._fire(jid)

    def _fire(self, jid):
        self.sched.pop(jid, None)
        self.wakes.append((self.t, self.net))
        if self.engine is None:
            self.relaunches += 1
            self._start("background")                # the OS starts the process for its scheduled job
        self._deliver(dict(ev="wake", id=jid))

    def do_kill(self):
        if self.engine:
            self.engine.kill()
            self.engine = None

    def do_launch(self, app="foreground"):
        if self.engine:
            self.engine.kill()
        self._start(app)

    def do_enqueue(self, jobId, kind, payload=None):
        if not self._deliver(dict(ev="enqueue", op=dict(jobId=jobId, kind=kind, payload=payload or {}))):
            raise EngineError("scenario bug: enqueue while the app is not running")

    def do_net(self, state):
        self.net = state
        self._deliver(dict(ev="net", state=state))
        self._release()

    def do_app(self, state):
        self.app = state
        self._deliver(dict(ev="app", state=state))

    def do_login(self, user):
        self.session = dict(user=user, token="tok-" + user)
        self._deliver(dict(ev="login", user=user, token="tok-" + user))

    def do_logout(self):
        self.session = None
        self._deliver(dict(ev="logout"))

    # -- helpers for checks ------------------------------------------------
    def attempts_of(self, jobId, kind):
        return [a for a in self.attempts if a["jobId"] == jobId and a["kind"] == kind]


def new_sim(args, user="alice", net="wifi", app="foreground", jobs=None):
    srv = Server()
    for u, js in (jobs or {}).items():
        srv.assign(u, *js)
    sim = Sim(args.engine, args.cwd, srv, args.trace)
    sim.session = dict(user=user, token="tok-" + user) if user else None
    sim.net = net
    sim.at(0, "launch", app=app)
    return sim, srv


def once(srv, jobId, kind):
    return len(srv.commits_of(jobId, kind))


def fmt_counts(srv, pairs):
    return ", ".join("%s.%s x%d" % (j, k, once(srv, j, k)) for j, k in pairs)


# --------------------------------------------------------------------------- scenarios -> checks
def b1(args):
    """Lost acknowledgements must not double-submit."""
    sim, srv = new_sim(args, jobs={"alice": ["J1"]})
    notes = []
    try:
        srv.rule("J1", "add_part", "lose_ack", n=1)
        srv.rule("J1", "complete", "lose_ack", n=1)
        sim.at(1 * S, "enqueue", jobId="J1", kind="start")
        sim.at(10 * S, "enqueue", jobId="J1", kind="add_part", payload={"part": "P-100", "qty": 2})
        sim.at(20 * S, "enqueue", jobId="J1", kind="complete", payload={"notes": "done"})
        sim.run(1 * H)
        pairs = [("J1", "start"), ("J1", "add_part"), ("J1", "complete")]
        counts = [once(srv, *p) for p in pairs]
        acks = [sim.acked.get(p, 0) >= 1 for p in pairs]
        keys_ok = True
        for p in pairs:
            ks = {a["key"] for a in sim.attempts_of(*p)}
            if len(sim.attempts_of(*p)) > 1 and (len(ks) != 1 or None in ks or "" in ks):
                keys_ok = False
        notes.append("server commits after two lost acknowledgements: %s (want 1 each)" % fmt_counts(srv, pairs))
        notes.append("send attempts per op: %s; same Idempotency-Key on every attempt of an op: %s" % (
            [len(sim.attempts_of(*p)) for p in pairs], keys_ok))
        notes.append("ops the engine saw acknowledged: %d of 3" % sum(acks))
        ok = counts == [1, 1, 1] and all(acks) and not sim.aborted
        if sim.aborted:
            notes.append("ABORTED: " + sim.aborted)
        return ok, notes
    finally:
        sim.close()


def b3(args):
    """Per-job order is kept; one job's trouble does not hold up other jobs."""
    sim, srv = new_sim(args, jobs={"alice": ["J5", "J6"]})
    try:
        srv.rule("J5", "start", "status", status=503, until=120 * S)
        sim.at(1 * S, "enqueue", jobId="J5", kind="start")
        sim.at(2 * S, "enqueue", jobId="J5", kind="add_part", payload={"part": "P-1", "qty": 1})
        sim.at(3 * S, "enqueue", jobId="J6", kind="start")
        sim.run(30 * M)
        notes = []
        j6 = srv.commits_of("J6", "start")
        j6_t = j6[0]["t"] if j6 else None
        order = [(c["jobId"], c["kind"]) for c in srv.commits if c["jobId"] == "J5"]
        c1 = srv.n_out_of_order == 0
        c2 = order == [("J5", "start"), ("J5", "add_part")]
        c3 = j6_t is not None and j6_t < 60 * S and len(j6) == 1
        c4 = all(sim.acked.get(p, 0) >= 1 for p in [("J5", "start"), ("J5", "add_part"), ("J6", "start")])
        notes.append("requests the server had to reject as out-of-order: %d (want 0)" % srv.n_out_of_order)
        notes.append("J5 committed in order start -> add_part: %s %s" % (c2, order))
        notes.append("J6.start committed at t=%s while J5.start was still failing (want < 60s): %s" % (
            "never" if j6_t is None else "%.1fs" % (j6_t / 1000.0), c3))
        if sim.aborted:
            notes.append("ABORTED: " + sim.aborted)
        return c1 and c2 and c3 and c4 and not sim.aborted, notes
    finally:
        sim.close()


def b4(args):
    """No background work while offline; no polling; wake only when there is something to do."""
    sim, srv = new_sim(args, net="offline", jobs={"alice": ["J7"]})
    try:
        sim.at(1 * M, "enqueue", jobId="J7", kind="start")
        sim.at(2 * M, "enqueue", jobId="J7", kind="add_part", payload={"part": "P-3", "qty": 4})
        sim.at(3 * M, "enqueue", jobId="J7", kind="complete", payload={"notes": "ok"})
        sim.at(10 * M, "app", state="background")
        sim.at(6 * H, "net", state="wifi")
        sim.run(10 * H)
        notes = []
        off_attempts = sum(1 for a in sim.attempts if a["offline"])
        off_wakes = sum(1 for _, n in sim.wakes if n == "offline")
        total_wakes = len(sim.wakes)
        pairs = [("J7", "start"), ("J7", "add_part"), ("J7", "complete")]
        commits = [c for c in srv.commits if c["jobId"] == "J7"]
        late = [c for c in commits if c["t"] > 6 * H + 10 * M]
        c1 = off_attempts == 0
        c2 = off_wakes == 0
        c3 = total_wakes <= 4
        c4 = [once(srv, *p) for p in pairs] == [1, 1, 1] and not late
        notes.append("send attempts while the device had no connectivity: %d (want 0)" % off_attempts)
        notes.append("background wake-ups delivered while offline: %d (want 0)" % off_wakes)
        notes.append("background wake-ups in the whole 10 h shift: %d (want <= 4)" % total_wakes)
        notes.append("queued work delivered within 10 min of the network returning: %s (%s)" % (
            c4, fmt_counts(srv, pairs)))
        if sim.aborted:
            notes.append("ABORTED: " + sim.aborted)
        return c1 and c2 and c3 and c4 and not sim.aborted, notes
    finally:
        sim.close()


CHECKS = [
    ("1", "Customers are never invoiced twice: a lost answer never double-submits", b1),
    ("2", "A job's operations arrive in order and one job's trouble does not hold up other jobs", b3),
    ("3", "No pointless work: nothing while offline, no polling, queued work goes out when the network returns", b4),
]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--engine", required=True, help='command that starts the stack host, e.g. "node src/host.js"')
    ap.add_argument("--cwd", default=".", help="directory to run the engine command in")
    ap.add_argument("--only", help="run one check, e.g. 2")
    ap.add_argument("--trace", action="store_true", help="print every protocol line (very verbose)")
    ap.add_argument("--json", action="store_true", help="also print a machine-readable summary line")
    a = ap.parse_args()
    a.cwd = os.path.abspath(a.cwd)
    passed, results = 0, {}
    todo = [c for c in CHECKS if not a.only or c[0] == a.only]
    print("verify -> %s  (cwd %s)\n" % (a.engine, a.cwd) + "-" * 100)
    for cid, name, fn in todo:
        try:
            ok, notes = fn(a)
        except EngineError as e:
            ok, notes = False, ["engine error: %s" % e]
        except Exception as e:
            ok, notes = False, ["harness error: %s" % e, traceback.format_exc().splitlines()[-3]]
        print("  %s  check %s: %s" % ("PASS" if ok else "FAIL", cid, name))
        for n in notes:
            print("          - " + n)
        results[cid] = ok
        passed += 1 if ok else 0
    print("-" * 100 + "\n  %d / %d passing" % (passed, len(todo)))
    if a.json:
        print("RESULT " + json.dumps(dict(passed=passed, total=len(todo), checks=results)))
    sys.exit(0 if passed == len(todo) else 1)


if __name__ == "__main__":
    main()
