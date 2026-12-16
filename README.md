# pre.dev documentation

Source for [docs.pre.dev](https://docs.pre.dev). Pages, `docs.json`, snippets and redirects use Mintlify's content format; [`site/`](#the-site) renders them as a static Fumadocs build served by a Cloudflare Worker. No Mintlify service or CLI is involved. Changes on `main` deploy automatically; use a feature branch and review before publishing. Every pull request builds and checks the site; preview it locally with `npm run dev` or `npm run preview` in `site/`.

## Preview and validate

Use Node.js 22 or later. Tool versions are pinned in `package-lock.json`.

```bash
npm ci
npm run check
npm run check:node
# With predev-api==1.4.0 installed in your Python environment:
npm run check:python
```

`check` validates both OpenAPI files (every JSON response needs an example that matches its schema), that every operation has exactly one reference page, that `llms.txt` lists every navigation page once with a unique title, lifecycle fixtures, JSON and curl examples, snippet imports, diagram pairs and their alt text, page metadata, navigation coverage, and mirrored redirects. `check:node` compiles and runs the guide snippets against pinned SDK 1.1.0; `check:python` runs the Python snippets. Both mock every HTTP call. The site build then fails on any MDX error, and `check:out` covers links, anchors, redirects, images and alt text (see below). Inspect the local preview in light/dark mode and at a narrow viewport after layout changes.

## The site

`site/` is the renderer and server for docs.pre.dev. It reads the MDX, `docs.json` and `snippets/` in place, so content edits never touch it.

```bash
cd site
npm ci
npm run dev           # live preview at http://localhost:3100 (also `npm run dev` from the repo root)
npm run build         # static build in site/out, Markdown twins, share cards, search data
npm run check:out     # every nav page, share card, internal link, anchor, redirect, image and agent file
npm run check:worker  # type-check the Worker
npm run preview       # serve site/out through the Worker at http://localhost:8799
npm run test:mcp      # exercise /mcp and /api/search against the preview
```

How it reads the Mintlify-format content, and where:

- Navigation, tabs, anchors, navbar, footer, redirects, SEO and PostHog come from `docs.json` (`lib/docs-config.ts`, `lib/tree.tsx`, `scripts/prepare.mjs`).
- Mintlify components (`Card`, `CardGroup`, `Steps`, `Tabs`, `CodeGroup`, `Note`, `Warning`, `Tip`) map to `components/mintlify.tsx`. Add a mapping there before using a new one. Font Awesome icon names map to Lucide in `components/icons.tsx`.
- Snippet imports are inlined at build time (`lib/remark-mintlify.ts`), so their text reaches the Markdown output too.
- Heading anchors follow Mintlify's slug rule (`lib/slug.mjs`), so existing deep links keep working.
- `openapi:` frontmatter renders the operation with an interactive playground (`fumadocs-openapi`).
- Every page has a share card, the pre.dev card design (`lib/share-card.mjs`, an exact copy of the card spec in `predev-app`; change the spec there first, then copy it here) filled with the page's section, title and description (`lib/og-card.ts`). The build draws each one with satori and resvg (`app/og/[...slug]/route.ts`) at `/og/<page>/<hash>.png`. The hash covers what the card shows and the design version, so a changed card gets a new URL and link previews fetch it again; `/og/<page>/image.png` serves the current card too. The section is the page's group in `docs.json`, at most two levels below its tab.
- Every page has a Markdown twin at `/<page>.md`, also served for `Accept: text/markdown` and to AI fetchers. `llms-full.txt` is generated; `llms.txt` and `skill.md` are served as written.
- The Worker (`worker/`) answers `/api/search`, the docs MCP server at `/mcp` (`search_pre_dev`, `query_docs_filesystem_pre_dev`, `submit_feedback`), and Ask AI at `/api/chat`. Ask AI answers from these docs with two models: Jev, a decision model, turns away off-topic questions and picks the sections that answer the rest, and DeepSeek V4.1 Flash writes the answer from those sections. It has a per-IP rate limit and Turnstile.

Worker secrets (`wrangler secret put`): `ASK_AI_KEY` and `ASK_AI_CHAT_URL` (the writer model's key and its OpenAI-compatible chat completions URL), `ASK_AI_JEV_KEY`, and `TURNSTILE_SECRET`. Without `ASK_AI_JEV_KEY`, or with the `ASK_AI_JEV` variable set to `off`, Ask AI answers from keyword search alone. The GitHub workflow deploys from `main` with `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets in the `production` environment, which only `main` can use, and reads the `TURNSTILE_SITE_KEY` repository variable. `docs.pre.dev` is a zone route (`site/wrangler.jsonc`) on a proxied placeholder record (`AAAA 100::`); the Worker answers every request, so no origin server is involved.

The **Docs site** workflow publishes a new version of the existing `predev-docs` Worker after a push to `main`. The `production` environment allows only `main`. Its `CLOUDFLARE_API_TOKEN` needs **Editor** on the individual `predev-docs` Worker. Keep `CLOUDFLARE_ACCOUNT_ID` in the same environment. The workflow leaves routes and DNS unchanged. Manage changes to the `docs.pre.dev/*` route separately with an authorized operator account.

To roll back a bad deploy, run `npx wrangler rollback` in `site/` (it restores the previous version; pass a version ID from `npx wrangler versions list` for an older one), then revert the commit on `main` so the next deploy does not bring it back.

When sibling product repositories are available, also run:

```bash
npm run check -- --source-root ..
```

This compares public REST routes, AI Gateway routes (`routes/ai_gateway.ts` and the catalog paths in `services/AiGateway/catalog.ts`), and MCP registrations with `predev-app`. It deliberately excludes the internal agent screenshot and flow-recording upload routes, and the proposal-review routes, which stay live but undocumented. It reads the sibling checkout's working tree, so check out or export `origin/main` first. It does not run authenticated requests or prove deployed behavior.

## Sources to check when editing

| Contract | Implementation |
| --- | --- |
| Specs API (REST) | `predev-app/backend/src/routes/api_endpoints.ts` and `helpers/api/` |
| Authentication | `routes/api_endpoint/helpers.ts` and `unified_api_key_auth.ts` |
| API keys | `services/PersonalApiKeys.ts`, `services/WorkspaceApiKeys.ts`, `queries/api_keys.ts` and `api_key_access.ts`, `queries/workspace_api_key.ts`, the Integrations → API keys tab (`ApiKeysCard.tsx`, `ApiKeyRowItem.tsx`, `AdvancedKeys.tsx`), and `predev-agent` `cli_subcommands/keys*.ts` |
| Browser REST | `routes/browser_agents.ts` and `services/BrowserAgents/` |
| MCP | `routes/mcp.ts` and `services/MCP/` |
| AI Gateway | `routes/ai_gateway.ts`, `services/AiGateway/` (`scrub_upstream.ts` decides what callers see), and `config/ai_gateway_pricing.ts` |
| Built-in AI, payments, and sign-in in apps | the sandbox environment builder in `helpers/codegen/deploy/`, `services/Payments/`, `routes/payments_gateway.ts`, and `predev-agent/src/prompts/dev-environment-instructions.ts` |
| Publish | `helpers/publish/` (`publish_gate.ts`, `publish_project.ts`, `app_worker_module.ts`) and `frontend/src/components/ProjectDashboard/Publish/` |
| Browser event payloads | `browser-tasks/src/types.ts`, the runner, and public event sanitization |
| Published SDK behavior | npm/PyPI release artifacts, then `predev-api` source |
| CLI commands | `predev-agent/src/constants/slash_manifest.ts` plus actual `tui-v2/slash_commands.ts` handlers |
| Web controls and connections | Current frontend handlers (the web slash menu is `TerminalChat/components/SlashCommandMenu.tsx`), ProjectConfigModal, and `components/Integrations/` |
| Commercial plans | Live pricing page, `frontend/src/components/Pricing/prices.tsx`, `services/credit_core.ts`, and the entitlement checks |
| Labs: RL task bundles | `predev-agent/src/helpers/rl_env/` (`export_env.ts`, `flat_verifier.ts`, `qc_bundle.ts`, `calibration_bands.ts`) and `scripts/export_final_env.ts` |
| Labs: codebase deliveries | `services/CodeLicensing/` (`delivery_zip.ts`, `delivery_batch.ts`, `delivery_checks.ts`, `metadata_sheet.ts`, `anonymize_repo.ts`, `public_exposure_check.ts`, `token_count.ts`) |

Source comments and type declarations can lag runtime behavior. Compare handlers, serializers, and published package code; identify differences instead of documenting an intended behavior as implemented. Use Doppler config `dev` or `prd` if an authorized check needs environment configuration, and never print secret values.

## Editing rules

- Keep the OpenAPI schema and endpoint MDX in the same change. Bind pages explicitly, for example `openapi: "/api-reference/openapi.json GET /credits-balance"`. AI Gateway pages bind to `api-reference/ai-gateway.openapi.json`, for example `openapi: "/api-reference/ai-gateway.openapi.json POST /v1/chat/completions"`.
- OpenAPI is the machine-readable public reference; product handlers determine actual behavior. Record backend defects separately from public documentation.
- Write product guides in the present tense. Keep audit dates, "checked on" notes, and "at the time of writing" caveats out of published docs. Keep estimates in their canonical guide, label them as estimates, and update facts when the product changes. Dates belong in release history and versioned protocol identifiers.
- pre.dev API keys (`pdk_…`) are created in **Integrations → API keys** (`https://pre.dev/projects/integrations?tab=keys`) and shown once. `api-reference/api-keys.mdx` is the one page on creating, rotating, revoking, and team keys; other pages link to it. State the key's location only through `snippets/api-key-location.mdx` and that page. Never tell readers to copy or reveal a stored key, or to use an account, team, or user ID as a key. Third-party service keys belong in **Integrations → Environment variables**. For Sovereign service credentials link to the setup section of the key guide.
- Product MCP executes tools at `https://api.pre.dev/mcp`; documentation search MCP is `https://docs.pre.dev/mcp`, served by the site's Worker (`site/worker/mcp.ts`). The local pre.dev MCP server is the open-source npm package `@predotdev/mcp` (`npx -y @predotdev/mcp setup`, source `github.com/predotdev/mcp`): it passes through every hosted tool on the user's key and adds Browser Agents Local's `chrome_*` tools. Lead MCP install instructions with the setup command, and keep the hosted URL as the alternative.
- SDK calls live in two places only: each wrapped operation's `x-codeSamples` in `api-reference/openapi.json` (cURL, then `TypeScript SDK`, then `Python SDK`; shown on the endpoint page and run by `check:node` / `check:python`), and the one SDK page (`architect-agent/sdks/overview`) for setup, complete flows, streams and errors. Do not add per-language SDK pages. An operation with no SDK method gets no SDK sample and a `REST only` row in that page's Methods table.
- Match examples to a published SDK version. Check Python dictionary/object responses, file MIME types, stream termination, and terminal task outcomes.
- Say each repeated fact once, in a `snippets/*.mdx` file imported where it is needed: key location (`api-key-location`), base URLs, auth headers, SDK install lines, MCP URL, credit value, the browser credit floor, and limits. Change the snippet, not a copy.
- Draw diagrams as SVG light and dark pairs with alt text (see [Visuals](#visuals)), and state every fact a diagram shows in the page's prose or a table, so Markdown exports carry the facts. Do not add JSX components: Markdown exports inline their source.
- Put each page in `docs.json` under its tab, split by where pre.dev is used: Cloud (the web app and cloud sandbox, plus the concepts every surface shares: how it works, sessions, memory, verification, plan), CLI (the local workspace, laptop and cloud, permissions, scripts, reference), API (every endpoint, the SDKs and MCP; browser tasks and models are groups here, not tabs), Teams (workspaces, roles, team memory, integrations, billing), and Labs. Inside a tab the groups run Get started, Concepts, guides, Reference. A concept has one page in one tab; other tabs link to it. Group placement does not require moving a file: keep paths stable and move a file only when a merge or rename demands it.
- Keep Coding Agent guides short and true to the agent: one page per concept, no page that only restates another, and no hedging ("where available", "can", "may") in place of a fact. Check behavior against `predev-agent` main (`src/platform/constants/slash_manifest.ts` for commands, `src/platform/run_guard*.ts` for `--allow`) before describing it. Name customers' tools generically; never describe a pre.dev internal tool as if customers use it.
- One page per shared topic: authentication, errors, and plans, credits, and pricing each have a single page; product pages link to them instead of restating them.
- Preserve useful old URLs in both `docs.json` and `_redirects`; a redirect must never hide a real page.
- Do not document the proposal-review endpoints or the media API (`/media/*`); both stay out of the public docs. The AI Gateway is described as pre.dev AI: never name the upstream router or providers, never call it a proxy or pass-through, never show dollar costs next to credit prices, and never state the margin.
- The published build serves the static front end plus `/predev-ai`; server routes (checkout, webhooks, APIs) run in the project's sandbox. Do not claim otherwise.
- Keep internal infrastructure, credentials, and private audit findings out of public pages.
- Labs pages carry no counts of tasks, environments, or repositories, no prices or rates, and no names of labs, buyers, sellers, or source repositories. Samples are walked through on a call, never offered for download.
- Add product-release changelog entries only for verified releases. Label documentation-only updates accordingly. No prices and no vendor or upstream names in the changelog. `node scripts/changelog-gaps.mjs` lists in-app changelog entries (`https://pre.dev/changelog.json`, or `--source-root ..` for a sibling checkout) dated after the latest docs entry; add `--details`, `--type feature,improvement`, `--since YYYY-MM-DD` or `--json`. It never edits files.
- `llms.txt`, `skill.md`, and the AI Gateway OpenAPI file at the repo root and in `api-reference/` are written by hand and served as they are. When you add, move, or rename a page, add it to `llms.txt` under its tab with a unique title (`npm run check` fails otherwise), and update `skill.md` if a fact it states changes.
- `agents.mdx` sorts first in the path-ordered `llms-full.txt` on purpose, so agents read it first; keep that path.

## Visuals

Diagrams are SVG pairs in `images/diagrams/`: `<name>-light.svg` and `<name>-dark.svg`. Both are generated from one layout in `scripts/diagrams/diagrams.mjs`, so a pair differs only in its `<style>` block. Edit the source, then regenerate:

```bash
npm run diagrams
```

Show a pair with the theme classes and alt text that states what the figure shows:

```mdx
<img className="block dark:hidden" src="/images/diagrams/async-jobs-light.svg" alt="The async job pattern in four steps: submit, save the ID, poll or stream it, and read the result." />
<img className="hidden dark:block" src="/images/diagrams/async-jobs-dark.svg" alt="The async job pattern in four steps: submit, save the ID, poll or stream it, and read the result." />
```

State every fact a diagram shows in the page's prose or a table as well. Screen readers and Markdown exports get the text, not the picture. Layouts are 540 units wide and stacked, so text stays legible at a 390px viewport; keep text at 13 units or larger. Colors are black, white, and neutral grays with one blue accent, and every text color keeps a contrast ratio of at least 4.5:1, which the generator enforces.

`check` fails when a committed SVG differs from its source, a page shows only one file of a pair, the theme classes or alt text are missing, or a diagram is not used on any page. After changing a diagram, inspect it in both themes at desktop width and at 390px.

## Structure

Paths predate the tabs and stay stable; `docs.json` decides where each page appears.

- `overview.mdx`, `agents.mdx`, `changelog.mdx`: entry points for humans and agents, and release history
- `llms.txt`, `skill.md`: hand-written agent entry points served at `/llms.txt` and `/skill.md`
- `api-reference/`: API overview, authentication, errors, and the two OpenAPI files (`openapi.json` for REST, `ai-gateway.openapi.json` for `/v1`)
- `coding-agent/`: the web app, building and shipping, integrations, plans, and `built-in.mdx` (AI, payments, and sign-in inside apps)
- `cli/`: the terminal workflow
- `payments/`: Payments guides
- `architect-agent/`: specifications, the SDKs (`sdks/`, covering specifications and browser tasks), and MCP setup
- `browser-agents/`: browser tasks, lifecycle, and streaming
- `ai-gateway/`: AI Gateway guides and reference
- `mcp/`: product tool reference
- `scripts/`: offline documentation checks, `changelog-gaps.mjs` for changelog upkeep, and the diagram generator in `scripts/diagrams/`
- `labs/`: RL Tasks and Codebases for AI labs
- `snippets/`: shared fact snippets (`*.mdx`)
- `images/diagrams/`: diagram SVG pairs, generated from `scripts/diagrams/`

## When GitHub Actions is down

`scripts/local.sh` runs the same steps as the two workflows on your own machine.

```bash
npm run ci:local       # the checks, the site build, and every URL through a local Worker
npm run deploy:local   # the same, then deploy to docs.pre.dev and check the live site
```

`deploy:local` runs only from a clean checkout of `origin/main`. It needs a wrangler login that can deploy the docs Worker (`npx wrangler login`) and the `gh` CLI, which reads the Turnstile site key from the repository's variables.
