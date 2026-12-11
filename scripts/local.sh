#!/bin/bash
# CI and deploy for the docs, run on your own machine. Use it when GitHub Actions is down or
# locked: it runs the same steps as .github/workflows/docs-ci.yml and docs-site.yml.
#
#   bash scripts/local.sh ci        the checks, the site build, and every URL through a local Worker
#   bash scripts/local.sh deploy    ci, then deploy to docs.pre.dev and check the live site
#
# deploy needs a clean checkout of origin/main (page dates come from git history) and a wrangler
# login that can deploy the docs Worker (`npx wrangler login`, or CLOUDFLARE_API_TOKEN and
# CLOUDFLARE_ACCOUNT_ID). The Turnstile site key is read from the repository's variables with gh,
# or from NEXT_PUBLIC_TURNSTILE_SITE_KEY when it is already set.
set -eu
cd "$(dirname "$0")/.."

mode="${1:-}"
case "$mode" in ci | deploy) ;; *) echo "usage: bash scripts/local.sh ci | deploy" >&2; exit 1 ;; esac

failed=0
step() {
    name="$1"; shift
    start=$(date +%s)
    if out=$("$@" 2>&1); then
        echo "[PASS] $name ($(($(date +%s) - start))s)"
    else
        echo "[FAIL] $name ($(($(date +%s) - start))s)"
        echo "$out" | tail -25 | sed 's/^/      /'
        failed=1
    fi
}
stop_if_failed() { [ "$failed" = 0 ] || { echo "Stopped: a step failed." >&2; exit 1; }; }

if [ "$mode" = deploy ]; then
    git fetch -q origin main
    [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] || { echo "deploy runs from origin/main: this checkout is at another commit" >&2; exit 1; }
    [ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "deploy needs a checkout without local changes" >&2; exit 1; }
fi

if [ -z "${NEXT_PUBLIC_TURNSTILE_SITE_KEY:-}" ]; then
    NEXT_PUBLIC_TURNSTILE_SITE_KEY=$(gh variable get TURNSTILE_SITE_KEY 2>/dev/null || true)
    [ -n "$NEXT_PUBLIC_TURNSTILE_SITE_KEY" ] || echo "warning: no Turnstile site key (gh variable get TURNSTILE_SITE_KEY failed); the feedback form is built without it" >&2
fi
export NEXT_PUBLIC_TURNSTILE_SITE_KEY WRANGLER_SEND_METRICS=false

echo "docs $(git log -1 --format='%h %s' | cut -c1-80)"
[ -d node_modules ] || step "install" npm ci --no-audit --no-fund
[ -d site/node_modules ] || step "install (site)" npm --prefix site ci --no-audit --no-fund
stop_if_failed
step "docs checks" npm run check
step "node guides" npm run check:node
# The Python guides need the predev-api version CI installs (the same one package.json pins for Node).
sdk=$(node -p 'require("./package.json").devDependencies["predev-api"]')
if [ "$(python3 -c 'import importlib.metadata as m; print(m.version("predev-api"))' 2>/dev/null)" = "$sdk" ]; then
    step "python guides" npm run check:python
else
    echo "[SKIP] python guides (run: python3 -m pip install predev-api==$sdk, e.g. in a virtualenv)"
fi
step "site build" npm --prefix site run build
step "worker types" npm --prefix site run check:worker
step "build output" npm --prefix site run check:out
stop_if_failed

parity_local() {
    cd site
    log="${TMPDIR:-/tmp}/docs-wrangler-dev.log"
    # A free port: 8799 (the workflow's) is often taken on a developer's machine.
    port=$(node -e 'const s=require("net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
    npx wrangler dev --port "$port" > "$log" 2>&1 &
    pid=$!
    trap 'kill "$pid" 2>/dev/null || true' RETURN
    up=0
    for _ in $(seq 60); do
        [ "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port/overview")" = 200 ] && { up=1; break; }
        sleep 1
    done
    [ "$up" = 1 ] || { echo "the local Worker did not start on port $port"; tail -20 "$log"; return 1; }
    node scripts/parity.mjs "http://127.0.0.1:$port" || { tail -20 "$log"; return 1; }
}
step "every URL through a local Worker" parity_local
stop_if_failed
[ "$mode" = ci ] && { echo "CI passed."; exit 0; }

# With more than one Cloudflare account on the login, wrangler cannot choose: use the one that has the docs Worker.
if [ -z "${CLOUDFLARE_ACCOUNT_ID:-}" ]; then
    for id in $(cd site && npx wrangler whoami 2>/dev/null | grep -oE '[0-9a-f]{32}' | sort -u); do
        if (cd site && CLOUDFLARE_ACCOUNT_ID="$id" npx wrangler deployments list > /dev/null 2>&1); then export CLOUDFLARE_ACCOUNT_ID="$id"; break; fi
    done
    [ -n "${CLOUDFLARE_ACCOUNT_ID:-}" ] || { echo "No Cloudflare account on this login has the docs Worker: run npx wrangler login, or set CLOUDFLARE_ACCOUNT_ID" >&2; exit 1; }
fi
step "deploy" bash -c "cd site && npx wrangler deploy"
stop_if_failed
step "docs.pre.dev against the baseline" bash -c "cd site && node scripts/parity.mjs https://docs.pre.dev"
stop_if_failed
echo "Deployed $(git rev-parse --short HEAD) to docs.pre.dev."
