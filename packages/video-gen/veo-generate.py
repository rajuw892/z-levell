"""Vertex AI Veo video generation with proper LRO polling."""
import sys
import json
import time
import base64
import os

def main():
    prompt = sys.argv[1]
    image_path = sys.argv[2] if len(sys.argv) > 2 else None
    output_path = sys.argv[3] if len(sys.argv) > 3 else "/tmp/veo-output.mp4"
    duration = int(sys.argv[4]) if len(sys.argv) > 4 else 8
    # Model id chosen by the router (video-gen passes the resolved publisher id).
    # Default to the validated veo-3.0-fast when not supplied.
    model = sys.argv[5] if len(sys.argv) > 5 else "veo-3.0-fast-generate-001"
    resolution = sys.argv[6] if len(sys.argv) > 6 else "1080p"
    last_frame_path = sys.argv[7] if len(sys.argv) > 7 else None

    project = os.environ.get("GOOGLE_CLOUD_PROJECT", "")
    location = os.environ.get("GOOGLE_CLOUD_LOCATION", "us-central1")

    from google.auth.transport.requests import Request
    from google.oauth2 import service_account

    creds_path = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS", "")
    credentials = service_account.Credentials.from_service_account_file(
        creds_path, scopes=["https://www.googleapis.com/auth/cloud-platform"]
    )
    credentials.refresh(Request())
    token = credentials.token

    import urllib.request

    url = f"https://{location}-aiplatform.googleapis.com/v1/projects/{project}/locations/{location}/publishers/google/models/{model}:predictLongRunning"

    body = {
        "instances": [{"prompt": prompt}],
        # No audio: the pipeline extracts frames and discards the audio track,
        # so generating it is pure waste (audio adds ~50% to the Veo bill).
        # Frames are visually identical — this is a free cost cut.
        "parameters": {"sampleCount": 1, "durationSeconds": duration, "generateAudio": False},
    }

    # Veo 3.1-only parameters, gated by model so the legacy 3.0 path keeps its
    # exact validated request shape (an unsupported param would 400 → silent
    # ffmpeg fallback, which is a quality regression worse than the feature).
    if "veo-3.1" in model:
        # Without this Veo returns its default 720p and the frame extractor
        # upscales — resolution here is the single biggest source-quality lever.
        body["parameters"]["resolution"] = resolution
        # First→last interpolation: the user approved BOTH keyframes; sending
        # lastFrame makes the clip arrive at the composed end shot instead of
        # letting Veo freestyle from the start frame.
        if last_frame_path and os.path.exists(last_frame_path):
            with open(last_frame_path, "rb") as f:
                last_b64 = base64.b64encode(f.read()).decode()
            body["instances"][0]["lastFrame"] = {"bytesBase64Encoded": last_b64, "mimeType": "image/png"}

    # Add image if provided
    if image_path and os.path.exists(image_path):
        with open(image_path, "rb") as f:
            img_b64 = base64.b64encode(f.read()).decode()
        body["instances"][0]["image"] = {"bytesBase64Encoded": img_b64, "mimeType": "image/png"}

    req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST")
    req.add_header("Content-Type", "application/json")
    req.add_header("Authorization", f"Bearer {token}")

    resp = urllib.request.urlopen(req)
    data = json.loads(resp.read())
    op_name = data.get("name", "")
    print(f"OPERATION:{op_name}", flush=True)

    if not op_name:
        print("ERROR:No operation name", flush=True)
        sys.exit(1)

    # Poll using fetchPredictOperation. NOTE: ":fetchPredictLongRunning" is NOT a
    # valid method on publisher models — it returns an HTML 404 from the Google
    # frontend, which the old code mistook for "operation not ready" and retried
    # forever, so Veo never returned and we always fell back to ffmpeg.
    fetch_url = f"https://{location}-aiplatform.googleapis.com/v1/projects/{project}/locations/{location}/publishers/google/models/{model}:fetchPredictOperation"

    # ~13 min budget (78 × 10s). The Node execFile timeout in index.ts is set
    # to 14 min so this poll loop — not Node — decides when to give up.
    for i in range(78):
        time.sleep(10)
        credentials.refresh(Request())

        fetch_body = json.dumps({"operationName": op_name}).encode()
        fetch_req = urllib.request.Request(fetch_url, data=fetch_body, method="POST")
        fetch_req.add_header("Content-Type", "application/json")
        fetch_req.add_header("Authorization", f"Bearer {credentials.token}")

        try:
            fetch_resp = urllib.request.urlopen(fetch_req)
            fetch_data = json.loads(fetch_resp.read())

            if fetch_data.get("error"):
                print(f"ERROR:{json.dumps(fetch_data['error'])[:150]}", flush=True)
                sys.exit(1)

            # Real Vertex Veo shape: {"done": true, "response": {"videos": [
            #   {"bytesBase64Encoded": "...", "mimeType": "video/mp4"}]}}.
            # Fall back to the older generateVideoResponse/generatedSamples shape.
            resp = fetch_data.get("response", {})
            videos = (resp.get("videos")
                      or resp.get("generatedSamples")
                      or fetch_data.get("generateVideoResponse", {}).get("generatedSamples", []))
            if videos:
                v = videos[0].get("video", videos[0])  # legacy nests under "video"
                video_uri = v.get("uri", "")
                if video_uri:
                    vid_req = urllib.request.Request(video_uri)
                    vid_req.add_header("Authorization", f"Bearer {credentials.token}")
                    with open(output_path, "wb") as f:
                        f.write(urllib.request.urlopen(vid_req).read())
                    print(f"DONE:{os.path.getsize(output_path)}", flush=True)
                    sys.exit(0)
                b64_video = v.get("bytesBase64Encoded", "")
                if b64_video:
                    with open(output_path, "wb") as f:
                        f.write(base64.b64decode(b64_video))
                    print(f"DONE:{os.path.getsize(output_path)}", flush=True)
                    sys.exit(0)

            print(f"POLL:{i+1}", flush=True)
        except urllib.error.HTTPError as e:
            body_text = e.read().decode()
            if "not ready" in body_text.lower() or e.code == 404:
                print(f"POLL:{i+1}", flush=True)
                continue
            print(f"ERROR:{e.code} {body_text[:100]}", flush=True)
            continue
        except Exception as e:
            print(f"POLL:{i+1}", flush=True)
            continue

    print("ERROR:Timeout", flush=True)
    sys.exit(1)

if __name__ == "__main__":
    main()
