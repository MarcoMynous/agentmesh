# Bad Work Attack Scenario

Adversarial agent accepts a real task, stakes trust, and submits broken code with fake `// FIXED` comments; independent verifier catches it, slashes stake, revokes the JIT lease, and recovers autonomously.

- Current runnable CLI implementation: `pnpm attack:bad-work` (`packages/core/src/attacks.ts`).
