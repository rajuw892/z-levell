"""
Standalone Veo-on-Vertex diagnostic. Answers: does video gen with Veo 3 on
this GCP project actually work? Prints the RAW API response at every step.

Tries the pipeline's model first; if rejected, tries other Veo 3 IDs so we
learn whether ANY works and which. Only the first ACCEPTED model is polled to
completion (one billable generation). Saves the video on success.
"""
import sys, json, time, base64, os, urllib.request, urllib.error

PROJECT  = os.environ["GOOGLE_CLOUD_PROJECT"]
LOCATION = os.environ.get("GOOGLE_CLOUD_LOCATION", "us-central1")
IMAGE    = sys.argv[1] if len(sys.argv) > 1 else None
OUT      = sys.argv[2] if len(sys.argv) > 2 else "/tmp/veo-probe.mp4"
PROMPT   = "Slow cinematic dolly push toward a luxury amber perfume flacon on black stone, dramatic overhead light, dust motes, the amber liquid glowing warmer as the camera nears. 8s, smooth continuous motion."

MODELS = [
    "veo-3.0-fast-generate-001",   # what the pipeline uses
    "veo-3.0-generate-001",
    "veo-3.1-fast-generate-preview",
    "veo-3.1-generate-preview",
    "veo-2.0-generate-001",        # sanity: older GA model
]

def log(*a): print(*a, flush=True)

# ── Auth ──
from google.oauth2 import service_account
from google.auth.transport.requests import Request
creds = service_account.Credentials.from_service_account_file(
    os.environ["GOOGLE_APPLICATION_CREDENTIALS"],
    scopes=["https://www.googleapis.com/auth/cloud-platform"],
)
creds.refresh(Request())
log(f"AUTH: token minted OK  project={PROJECT}  location={LOCATION}")

img_b64 = None
if IMAGE and os.path.exists(IMAGE):
    with open(IMAGE, "rb") as f:
        img_b64 = base64.b64encode(f.read()).decode()
    log(f"IMAGE: {IMAGE} ({os.path.getsize(IMAGE)//1024}KB) attached as seed")
else:
    log("IMAGE: none (text-to-video)")

def post(model):
    url = f"https://{LOCATION}-aiplatform.googleapis.com/v1/projects/{PROJECT}/locations/{LOCATION}/publishers/google/models/{model}:predictLongRunning"
    inst = {"prompt": PROMPT}
    if img_b64:
        inst["image"] = {"bytesBase64Encoded": img_b64, "mimeType": "image/png"}
    body = json.dumps({"instances": [inst], "parameters": {"sampleCount": 1, "durationSeconds": 8}}).encode()
    req = urllib.request.Request(url, data=body, method="POST")
    req.add_header("Content-Type", "application/json")
    req.add_header("Authorization", f"Bearer {creds.token}")
    try:
        r = urllib.request.urlopen(req)
        return 200, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()

# ── Find an accepted model ──
op_name, used_model = None, None
for m in MODELS:
    code, resp = post(m)
    if code == 200 and isinstance(resp, dict) and resp.get("name"):
        op_name, used_model = resp["name"], m
        log(f"POST {m}: 200 ACCEPTED  op={op_name}")
        break
    else:
        snippet = resp if isinstance(resp, str) else json.dumps(resp)
        log(f"POST {m}: {code} REJECTED  {snippet[:240]}")

if not op_name:
    log("VERDICT: NO Veo model accepted the request on this project. Veo gen NOT working.")
    sys.exit(2)

# ── Poll the accepted operation ──
fetch_url = f"https://{LOCATION}-aiplatform.googleapis.com/v1/projects/{PROJECT}/locations/{LOCATION}/publishers/google/models/{used_model}:fetchPredictLongRunning"
t0 = time.time()
for i in range(78):  # ~13 min
    time.sleep(10)
    creds.refresh(Request())
    req = urllib.request.Request(fetch_url, data=json.dumps({"operationName": op_name}).encode(), method="POST")
    req.add_header("Content-Type", "application/json")
    req.add_header("Authorization", f"Bearer {creds.token}")
    try:
        data = json.loads(urllib.request.urlopen(req).read())
    except urllib.error.HTTPError as e:
        log(f"POLL {i+1} ({int(time.time()-t0)}s): HTTP {e.code} {e.read().decode()[:200]}")
        continue

    done = data.get("done", False)
    has_resp = "response" in data or "generateVideoResponse" in data
    err = data.get("error")
    log(f"POLL {i+1} ({int(time.time()-t0)}s): done={done} hasResponse={has_resp} error={json.dumps(err)[:160] if err else 'none'}")

    if err:
        log(f"VERDICT: Veo operation ERRORED: {json.dumps(err)[:400]}")
        sys.exit(3)

    gvr = data.get("response", {}).get("generateVideoResponse") or data.get("generateVideoResponse")
    if gvr:
        samples = gvr.get("generatedSamples") or gvr.get("videos") or []
        if samples:
            v = samples[0].get("video", samples[0])
            uri = v.get("uri", "")
            b64 = v.get("bytesBase64Encoded", "")
            if uri:
                vr = urllib.request.Request(uri); vr.add_header("Authorization", f"Bearer {creds.token}")
                open(OUT, "wb").write(urllib.request.urlopen(vr).read())
            elif b64:
                open(OUT, "wb").write(base64.b64decode(b64))
            else:
                log(f"VERDICT: done but no video payload. raw={json.dumps(gvr)[:400]}"); sys.exit(4)
            log(f"VEO WORKS ✓  model={used_model}  saved={OUT}  size={os.path.getsize(OUT)//1024}KB  elapsed={int(time.time()-t0)}s")
            sys.exit(0)
    if done:
        log(f"VERDICT: done=true but no video in response. raw={json.dumps(data)[:400]}"); sys.exit(5)

log(f"VERDICT: still not done after {int(time.time()-t0)}s — Veo is slow but the API is functioning (no error).")
sys.exit(6)
