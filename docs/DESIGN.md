# Design notes

The reasoning behind the structure, the visual language and the folder layout.
Moved here from the README so the README stays short.

## Five decisions worth knowing

**1. Capabilities, not companies.** The unit of construction is a Capability,
defined once in `lib/capabilities/registry.ts` and granted to every space.
Creating a company creates a *record*, not code — the registry already knows how
to render its headquarters. Adding a capability is a registry edit; it appears in
navigation, routing, HQ generation, the command palette and the specialist router
without another file changing.

**2. Panels are scope-agnostic.** A panel asks for "tasks in this scope", never
"this company's tasks". That is why one capability definition serves a company
*and* a life with no branch.

**3. Isolation is structural.** There is no `readEverything()`. Every store read
names a scope, and scopes are separate files on disk. Cross-space aggregation
exists — the founder owns all of it — but lives in one quarantined file that
agent code does not import. A company conversation cannot reach another company
or your health data, because there is no API shape that would let it.

**4. The system never upgrades itself.** It discovers, analyses, sandboxes,
measures and recommends — then stops. `applied` is unreachable without a recorded
human decision.

**5. Absence renders as an em dash.** No invented number. If recovery data is
missing, the energy score is `null` and the assistant says it is planning blind —
because the alternative is planning your week against a figure it made up.

---

## Design language: "Quiet Machine"

An instrument, not a dashboard.

- **The room is tinted; the instrument is not.** Each space owns a hue derived
  deterministically from its id, and the whole shell re-tints when you enter it —
  entering a company should feel like entering that company's environment. Only
  *hue* varies; lightness and chroma are fixed in `oklch`, so every space carries
  identical contrast and no company can mint an inaccessible accent. Text,
  numbers, tables and charts stay achromatic everywhere.
- **Depth from light, not shadow.** A surface ladder and a 1px raking highlight.
  Shadow only where something genuinely floats.
- **Motion reports state; it never performs.** The single ambient animation is
  the seam under the overview strip, and only while the assistant is working.
- Personal life differs by *material* — warmer canvas, more air. Same building,
  different flooring.

---

## Layout

```
proxy.ts           the edge access gate (Next 16's middleware successor)
app/(os)/          routes — the OS shell wraps every one
app/login/         the unlock screen, outside the (os) shell
app/api/           self-authenticating routes: telegram/webhook, health, brain-graph
components/
  shell/           rail, overview strip, copilot, command palette  (client)
  panels/          the capability panel renderer                   (server)
  approvals/ agents/ meetings/ connections/                        (interaction)
  ui/              primitives and the hand-drawn icon set
lib/
  domain/          types + the scope boundary
  auth/            session tokens, protection predicate, rate limit
  capabilities/    the registry
  data/            store port, filesystem adapter, seeds, aggregation
  generation/      deterministic HQ / life / intelligence / product plans
  ai/              specialists, router, context, composers, providers, tools
  approvals/       the deciding half of the gate
  business/        the launch playbook
  secrets/         the encrypted vault
  mcp/             MCP client + probe
  telegram/        bot + approval delivery
  brain/           the 3D brain graph model
  learning/        loop findings and reports
  personal/        energy derivation
  actions/         every mutation, as Server Actions
ops/               the Mac runbook: setup, tunnel, heartbeat, backup, launchd
styles/            tokens, base, shell, components
tests/             logic-layer tests (vitest, node)
```

Generation is seeded, never `Math.random()`: the same company always produces the
same headquarters across reloads and machines, which is what makes it testable
and what stops a refresh silently reshuffling your world.
