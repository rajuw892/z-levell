#!/bin/sh
# Materialize Google service-account credentials, then exec the given command.
#
# Both the Node google-auth-library AND the Python Veo poller expect
# GOOGLE_APPLICATION_CREDENTIALS to be a FILE PATH. On most hosts secrets arrive
# as env vars, so we support two ways to supply the JSON, in priority order:
#
#   1. A real file already present (e.g. Render "Secret File", Fly mounted file)
#      → GOOGLE_APPLICATION_CREDENTIALS points at it; we leave it alone.
#   2. The whole JSON in the GCP_SA_JSON env var
#      → we write it to /tmp/gcp-sa.json and point the var there.
#
# This keeps the credential off disk in the image and out of git.
set -e

if [ -n "$GOOGLE_APPLICATION_CREDENTIALS" ] && [ -f "$GOOGLE_APPLICATION_CREDENTIALS" ]; then
  : # already a real file — nothing to do
elif [ -n "$GCP_SA_JSON" ]; then
  printf '%s' "$GCP_SA_JSON" > /tmp/gcp-sa.json
  export GOOGLE_APPLICATION_CREDENTIALS=/tmp/gcp-sa.json
fi

# Derive GOOGLE_CLOUD_PROJECT from the key file if not explicitly set.
if [ -z "$GOOGLE_CLOUD_PROJECT" ] && [ -n "$GOOGLE_APPLICATION_CREDENTIALS" ] && [ -f "$GOOGLE_APPLICATION_CREDENTIALS" ]; then
  GOOGLE_CLOUD_PROJECT=$(python3 -c "import json,os;print(json.load(open(os.environ['GOOGLE_APPLICATION_CREDENTIALS'])).get('project_id',''))" 2>/dev/null || true)
  export GOOGLE_CLOUD_PROJECT
fi

exec "$@"
