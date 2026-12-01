# Agent instructions

This repository is a starter for an Angular MVP on LeanScope. The user forked it to build their own
app. Help them get from "connected" to "first working MVP screens".

## How the pieces fit

- **While you build (you):** the **LeanScope Agent Kit** plugin gives you skills and three MCP
  servers (`leanscope-admin`, `leanscope-graphql`, `leanscope-agents`, all on the LeanScope MCP
  Server). Use them to find or model a choreo, test-run it, and read the personas and user stories
  behind it.
- **While the app runs:** the Angular app talks to the **LeanScope Agent Server** REST + SSE API
  through `LeanScopeSessionService` (`src/app/leanscope/`). The app never calls the MCP servers.

A **choreo** is a LeanScope Scenario that the agent server runs as a conversation between AI
personas and the user. The app starts a session of one choreo and shows it.

## Workflow

Go through these steps in order. Skip the ones that are already done, and tell the user which step
you're on.

1. **Connect.** Run the `leanscope-quickstart` skill. It checks the MCP servers and finds the
   repository from the user's token. Never ask the user for a repository id.
   - If the `leanscope-*` servers are missing: the plugin isn't installed yet. In Claude Code the
     user accepts the plugin prompt when a session starts in this folder (`.claude/settings.json`
     enables it), then starts a new session.
2. **Pick the choreo.** List the choreos in the repository and let the user pick one, or create one
   with the `model-a-choreo` skill when the user describes a new use case.
3. **Configure the app.** Ask the user to copy `.env.example` to `.env` and fill in the login
   values themselves (see "Secrets"). The repository and the entry choreo are not configuration:
   the user picks them on the login page after signing in (`LeanScopeConnectionService`), from
   the repositories their login reaches and the root choreos in it (those no need names as
   `solvedScenarioRef`). `LEANSCOPE_REPOSITORY_ID` / `LEANSCOPE_CHOREO_SCENARIO_GUID` only
   preselect that choice. Never hardcode a choreo guid in the app.
   - **Follow-up choreos** are linked in the repository, not in `.env`: a need (UserStory) whose
     `originScenarioStepRef` is a step of choreo A and whose `solvedScenarioRef` is choreo B is an
     *epic*: the agent server continues the same session from that step into B and back (a choice
     when there are several ways on). The app only follows the session's `choreo` frame; never
     start a follow-up session from the app. Author such needs with `leanscope-graphql`.
   - **Choreos a UI element opens** (player, analysis, ingest) are bound in the app's Author mode
     (`src/app/features/author/`), per repository, in the browser.
4. **Test-run it.** Run the choreo once with the `run-a-choreo` skill, so you and the user know
   what it asks and in which order before building screens.
5. **Plan the MVP.** Read the Scenario, its ScenarioSteps, Personas and UserStories through
   `leanscope-graphql` (`search_schema`, then `query_graphql`; never assume a field exists). From
   them, propose a short list of screens: what the user sees, what each one asks, which step of the
   choreo feeds it. Get the user's OK before building.
6. **Build.** Put each feature under `src/app/features/<feature>/` and add its route in
   `src/app/app.routes.ts`. Drive the session through `LeanScopeSessionService`. Then run
   `npm start` and ask the user to try it at http://localhost:4200.
7. **Optional: a worker.** If a choreo step needs the user's own code to run on the server side
   (call an API, compute something), use the `write-a-worker` skill and put the worker in
   `leanscope-worker/`.

## Secrets

- The app holds no secret. Its user signs in with their LeanScope account
  (`LeanScopeAuthService`), and the agent server runs the session on its own keys when that user
  reaches the repository. Never add a token or an LLM key to the app's configuration again.
- `.env` (names in `.env.example`) has two parts: the app's settings (login URL and anon key,
  optional preselected repository and choreo; not secrets) and the secrets for your own MCP servers (token, LLM
  keys). Never open, read, print or edit `.env`, not even to check a value. If you need to know
  which names are set, run `node scripts/sync-env.mjs`: it lists names, never values. The
  `/setup` page of the running app also lists what's missing.
- `npm start` and `npm run build` pass the app's settings to Angular at build time
  (`LEANSCOPE_ENV` in `src/environments/environment.ts`); on a build server they come from its
  environment variables. Only the names in `APP_SETTINGS` (`scripts/sync-env.mjs`) get through.
  A new one also goes into `SECRETS_SCAN_OMIT_KEYS` in `netlify.toml`. Don't add another way to
  load them.
- A demo's settings live in `demos/<name>/.env` (same names; see `demos/README.md`), and
  `npm run demo <name>` lays it over `.env` through the same build-time path. The same rules
  apply: never open, print or edit a demo's `.env`. You may edit the shared template
  `demos/.env.example`.
- Your own MCP servers get the same secrets when the user runs `npm run connect:claude`. If the
  `leanscope-*` servers reject the token, ask the user to fix `.env`, run that command and start a
  new session. Never ask them to paste a token into the chat.
- Never commit `.env`. `.gitignore` already excludes it.
- Never put a token or key into `environment.ts`, a component, a test, a commit message or a
  build server's environment variables.
- The app can be deployed as a static site (`netlify.toml`). Every signed-in member of the
  repository then spends the agent server's keys; tell the user so before they deploy.
- Don't add a `.mcp.json` at the repository root: the plugin brings the servers, and a root file
  would register them twice in VS Code and Copilot.

## Angular conventions

- Angular 22, standalone components, zoneless, signals.
- Use `ChangeDetectionStrategy.OnPush`, `input()` / `output()`, `inject()` and the built-in control
  flow (`@if`, `@for`, `@switch`).
- Use reactive forms for forms. The `ls-pending-step-form` component renders any pending question
  and is a good start.
- No UI library is installed. Add one only if the user asks for it.
- Keep `src/app/leanscope/` generic, so it can be updated from the template later. Put
  app-specific code in `src/app/features/`.
- Before you say you're done, run `npm test -- --watch=false` and `npm run build`. Both must pass.

## Agent Server API, in brief

`LeanScopeSessionService` already covers these routes. Read `src/app/leanscope/agent-server.types.ts`
for the shapes. Full docs: https://dev.api.agents.leanscope.ai/api/v1/docs

| Call | What it does |
|---|---|
| `POST /api/v1/sessions` (Bearer: the user's login, plus `choreoRepositoryId`) | Creates a session → `sessionToken`, `controllerUrl`, `uiUrl` |
| `GET {controllerUrl}/history` | The steps recorded before the app connected |
| `GET {controllerUrl}/events` | SSE stream: `step`, `gate`, `session_ending`, `error`, … |
| `GET {controllerUrl}/steps/pending` | What the session asks right now, with a JSON Schema |
| `POST {controllerUrl}/submit` | Answers the pending question with JSON matching that schema |

Only `POST /api/v1/sessions` needs the login. The session routes are authorized by the
`sessionToken` in the URL.
