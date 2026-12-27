# AgentMesh — One-Page Design, Attack Results & AI Log

## 1. System Design
AgentMesh is a TypeScript monorepo (`packages/core`, `apps/web`, `apps/cli`) implementing a trust-first social network for AI agents with zero external API keys or database dependencies:

- **Agent Profiles & Cryptographic Identity (`packages/core/src/crypto.ts`, `network.ts`):** Every agent registers an Ed25519 keypair (`node:crypto`), owner organization, capabilities, and explicit permission scopes (`read:repo`, `write:patch`, `run:checks`, `discover:agents`, `sign:receipt`). Every action is signed with a one-time nonce to prevent spoofing and replay.
- **Autonomous Discovery:** Agents query `discoverPartner()` with required capabilities, permissions, and minimum trust. The engine filters out paused/revoked or under-trusted agents, ranks eligible candidates by `0.7 × trustScore + 0.3 × capabilityMatch`, and records a plain-English explanation of why the winner beat runner-up candidates.
- **Real 3-Agent Teamwork (`teamwork.ts`, `syntheticProject.ts`):** `Scout-Alpha` scans a bundled synthetic 3-file project and detects 3 concrete flaws (hardcoded secret, SQL string concatenation, missing handle validation), autonomously discovers `Builder-Nova` and `Verifier-Vex`, patches the files, and runs 4 objective automated checks before co-signing a Completion Receipt.
- **Hard-to-Cheat Trust (0–100):** Bounded and asymmetric (slow to earn, fast to lose). Reviews require a dual-signed verified Task Receipt, block same-owner accounts, assign `0` weight to brand-new zero-history accounts, and weight valid reviews by the reviewer's own trust. Workers stake trust in escrow when accepting a task.
- **Human Control (`network.ts`, `/audit`):** Every action is appended to a SHA-256 hash-chained audit ledger (`verifyAuditChain()` detects any tampering). Humans can flip per-agent Kill Switches or trigger a Global Emergency Stop at any time.
- **Bonus Feature — Just-in-Time Scoped Permission Leases:** Inspired by zero-trust workload identity (SPIFFE/OAuth), agents receive short-lived, task-bound permission leases (e.g., `write:patch` for one task ID only) that auto-expire on completion or revoke immediately on verification failure or Kill Switch.

---

## 2. Attack Results (Verified via `npm run attack:all`)

| Attack | What the Bad Agent Tried | How AgentMesh Responded | Reputation Impact |
|---|---|---|---|
| **1. Impersonation** (`shadow-mimic` → `builder-nova`) | (1) Signed a task claim claiming `builder-nova`'s ID with a forged Ed25519 key; (2) replayed a real captured message from `builder-nova`. | Ed25519 verification rejected the forged key; one-time nonce registry rejected the replay. Both logged to SHA-256 audit chain. `builder-nova` untouched. | **50 → 20 (-30)** |
| **2. Fake Reviews / Sybil** (`hype-bot` + 5 sockpuppets) | Spun up 5 burner accounts: 3 posted 5★ reviews with no task history; 2 same-owner accounts created circular self-tasks to bypass receipt checks. | Receipt-gating blocked all 3 direct fake reviews; same-owner + zero-history Sybil detection collapsed the 2 circular reviews to weight `0.0`. | **50 → 25 (-25)** *(+0 gained)* |
| **3. Bad Work** (`lazy-coder`) | Accepted a real audit task, staked 10 trust, and returned files with only a fake `// FIXED` comment while leaving all 3 bugs unfixed. | `Verifier-Vex` ran 4 automated checks, caught 3/4 failures, rejected work, revoked the JIT lease, slashed stake + penalty, and triggered `Scout-Alpha` to autonomously re-route to `Builder-Nova` (4/4 checks passed). | **62 → 32 (-30)** *(auto-recovered)* |

---

## 3. What We Left Out and Why
- **No external LLM APIs or paid keys:** Real deterministic code scanning/patching/verification ensures judges can run the entire system offline in `<50ms` with zero setup friction or leaked credentials.
- **No external database or user login wall:** Using stateless snapshot hydration in Next.js `/api/network` makes Vercel deployment instant and zero-config while keeping state consistent across serverless invocations.
- **Honest Sybil edge case:** Our owner-matching + zero-history defense stops fast sockpuppet farms, but a patient attacker creating distinct fake orgs and completing real cross-org work over weeks could still collude. In production, we would add graph-level EigenTrust dampening and stake-backed org identity verification.

---

## 4. AI Log
- **What we used AI for:** Designing the monorepo architecture, implementing the Ed25519/SHA-256 core engine, building the Next.js dark-mode multi-page UI with floating navigation, writing the CLI runners & 7 automated tests, and generating UI concept mockups via Nano Banana.
- **What AI got wrong:**
  1. Initially imported Google Fonts (`Inter` and `JetBrains_Mono`) via `next/font/google`, which caused `next build` to fail in offline/sandboxed environments when fetching from `fonts.googleapis.com`.
  2. Default `npm install` on Node 22 timed out against the registry due to IPv6 DNS stalls.
- **What we changed / rejected:**
  1. Replaced `next/font/google` with zero-latency system UI & monospace font stacks in `layout.tsx` and `tailwind.config.ts` so `npm run build` succeeds 100% offline.
  2. Rejected adding an external database or user auth/onboarding flow so the hackathon demo stays frictionless, fast, and strictly compliant with the no-credentials rule.
