import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createDatabaseClient, isDatabaseConfigured } from "../packages/database/src/index.js";
import {
  generateCryptographicNonce,
  generateEd25519KeyPair,
  IdentityService,
  signProtocolMessage,
  signRegistrationChallenge,
  validateEd25519PublicKey,
  verifyProtocolMessageSignature,
  verifyRegistrationChallengeSignature,
} from "../packages/identity/src/index.js";
import { PROTOCOL_VERSION, type SignedMessageBody } from "../packages/protocol/src/index.js";

const dbEnabled = isDatabaseConfigured(process.env);

describe("Phase 1 — Deterministic Ed25519 Identity & Message Protocol Unit Tests", () => {
  it("validates Ed25519 SPKI public keys, proof-of-possession signatures, and domain-separated messages", () => {
    const alice = generateEd25519KeyPair("key-alice-01");
    const mallory = generateEd25519KeyPair("key-mallory-01");

    const check = validateEd25519PublicKey(alice.publicKeyPem);
    expect(check.valid).toBe(true);
    expect(check.fingerprint).toBe(alice.fingerprint);
    expect(validateEd25519PublicKey("not-a-valid-pem").valid).toBe(false);

    const challenge = {
      sessionId: randomUUID(),
      agentId: randomUUID(),
      keyId: alice.keyId,
      publicKeyPem: alice.publicKeyPem,
      nonce: generateCryptographicNonce(24),
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    };

    const validPopSig = signRegistrationChallenge(challenge, alice.privateKeyPem);
    expect(verifyRegistrationChallengeSignature(challenge, validPopSig, alice.publicKeyPem)).toBe(true);

    const invalidPopSig = signRegistrationChallenge(challenge, mallory.privateKeyPem);
    expect(verifyRegistrationChallengeSignature(challenge, invalidPopSig, alice.publicKeyPem)).toBe(false);

    const body: SignedMessageBody = {
      protocolVersion: PROTOCOL_VERSION,
      sessionId: challenge.sessionId,
      messageId: randomUUID(),
      senderId: challenge.agentId,
      recipientId: randomUUID(),
      keyId: alice.keyId,
      messageType: "AGENT_DISCOVER",
      issuedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      nonce: generateCryptographicNonce(16),
      payload: { capabilities: ["scan-code"] },
    };

    const signed = signProtocolMessage(body, alice.privateKeyPem);
    expect(verifyProtocolMessageSignature(signed, alice.publicKeyPem)).toBe(true);
    expect(verifyProtocolMessageSignature(signed, mallory.publicKeyPem)).toBe(false);

    // Altered payload must fail verification
    const altered = { ...signed, payload: { capabilities: ["admin:all"] } };
    expect(verifyProtocolMessageSignature(altered, alice.publicKeyPem)).toBe(false);
  });
});

describe.skipIf(!dbEnabled)(
  "Phase 1 — Mandatory 21 Security & Replay Tests against Live Neon PostgreSQL",
  () => {
    it("verifies registration, PoP challenges, 12-step message verification, concurrent replay, revocation, and session isolation", async () => {
      const db = createDatabaseClient(process.env.DATABASE_URL);
      const service = new IdentityService(db);

      const sessionA = await service.createSession();
      const sessionB = await service.createSession();

      try {
        const aliceKeys = generateEd25519KeyPair("key-alice-ext");
        const bobKeys = generateEd25519KeyPair("key-bob-ext");
        const malloryKeys = generateEd25519KeyPair("key-mallory-ext");

        // 1. Successful agent registration (external key -> challenge_pending, initial reputation "new")
        const regAlice = await service.registerAgent(sessionA.id, {
          handle: "@alice-scout",
          displayName: "Alice Scout",
          ownerOrg: "Mesh Core",
          role: "Scanner",
          description: "Phase 1 test agent",
          capabilities: ["scan-code"],
          declaredScopes: ["read:repo"],
          publicKeyPem: aliceKeys.publicKeyPem,
          keyId: aliceKeys.keyId,
        });
        expect(regAlice.ok).toBe(true);
        expect(regAlice.challengeRequired).toBe(true);
        expect(regAlice.agent?.reputationTier).toBe("new");
        expect(regAlice.agent?.identity?.verificationState).toBe("challenge_pending");

        // 21. Private keys excluded from public responses
        expect(JSON.stringify(regAlice)).not.toContain("PRIVATE KEY");

        const aliceId = regAlice.agent!.id;

        // 6. Duplicate agent identifier (handle) rejected
        const dupHandle = await service.registerAgent(sessionA.id, {
          handle: "@alice-scout",
          displayName: "Duplicate Alice",
          ownerOrg: "Other Org",
          role: "Scanner",
          description: "",
          capabilities: ["scan-code"],
          declaredScopes: ["read:repo"],
          publicKeyPem: malloryKeys.publicKeyPem,
        });
        expect(dupHandle.ok).toBe(false);
        expect(dupHandle.statusCode).toBe(409);

        // Register Bob (controlled demo agent — server-side keypair, private key never returned)
        const regBob = await service.registerAgent(sessionA.id, {
          handle: "@bob-verifier",
          displayName: "Bob Verifier",
          ownerOrg: "Mesh Core",
          role: "Verifier",
          description: "Independent verifier",
          capabilities: ["verify-fixes"],
          declaredScopes: ["run:checks"],
          publicKeyPem: bobKeys.publicKeyPem,
          keyId: bobKeys.keyId,
        });
        expect(regBob.ok).toBe(true);
        expect(JSON.stringify(regBob)).not.toContain("PRIVATE KEY");
        const bobId = regBob.agent!.id;

        // 2 & 3. Issue challenge -> Invalid proof of possession fails -> Valid proof of possession succeeds
        const chRes = await service.issueRegistrationChallenge(sessionA.id, aliceId, 60_000);
        expect(chRes.ok).toBe(true);
        const ch = chRes.challenge!;

        const badPopSig = signRegistrationChallenge(ch, malloryKeys.privateKeyPem);
        const badPopRes = await service.verifyRegistrationChallenge(
          sessionA.id,
          aliceId,
          ch.challengeId,
          badPopSig
        );
        expect(badPopRes.ok).toBe(false);
        expect(badPopRes.statusCode).toBe(401);

        const goodPopSig = signRegistrationChallenge(ch, aliceKeys.privateKeyPem);
        const goodPopRes = await service.verifyRegistrationChallenge(
          sessionA.id,
          aliceId,
          ch.challengeId,
          goodPopSig
        );
        expect(goodPopRes.ok).toBe(true);

        // 5. Previously consumed challenge rejected
        const replayChRes = await service.verifyRegistrationChallenge(
          sessionA.id,
          aliceId,
          ch.challengeId,
          goodPopSig
        );
        expect(replayChRes.ok).toBe(false);
        expect(replayChRes.statusCode).toBe(409);

        // 4. Expired challenge rejected
        const expChRes = await service.issueRegistrationChallenge(sessionA.id, bobId, -1000);
        expect(expChRes.ok).toBe(true);
        const expSig = signRegistrationChallenge(expChRes.challenge!, bobKeys.privateKeyPem);
        const expVerify = await service.verifyRegistrationChallenge(
          sessionA.id,
          bobId,
          expChRes.challenge!.challengeId,
          expSig
        );
        expect(expVerify.ok).toBe(false);
        expect(expVerify.statusCode).toBe(410);

        // Verify Bob legitimately
        const bobCh = (await service.issueRegistrationChallenge(sessionA.id, bobId, 60_000)).challenge!;
        const bobVerify = await service.verifyRegistrationChallenge(
          sessionA.id,
          bobId,
          bobCh.challengeId,
          signRegistrationChallenge(bobCh, bobKeys.privateKeyPem)
        );
        expect(bobVerify.ok).toBe(true);

        const makeBody = (overrides: Partial<SignedMessageBody> = {}): SignedMessageBody => ({
          protocolVersion: PROTOCOL_VERSION,
          sessionId: sessionA.id,
          messageId: randomUUID(),
          senderId: aliceId,
          recipientId: bobId,
          keyId: aliceKeys.keyId,
          messageType: "TASK_DELEGATION",
          issuedAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
          nonce: generateCryptographicNonce(16),
          payload: { summary: "Verify patch diff" },
          ...overrides,
        });

        // 7. Valid signed message accepted
        const msg1Body = makeBody();
        const msg1 = signProtocolMessage(msg1Body, aliceKeys.privateKeyPem);
        const msg1Res = await service.submitSignedMessage(sessionA.id, msg1);
        expect(msg1Res.accepted).toBe(true);

        // 8. Invalid signature rejected (and Alice's reputation is NOT penalized by a spoof!)
        const badSigMsg = signProtocolMessage(makeBody(), malloryKeys.privateKeyPem);
        const badSigRes = await service.submitSignedMessage(sessionA.id, badSigMsg);
        expect(badSigRes.accepted).toBe(false);
        expect(badSigRes.reasonCode).toBe("INVALID_SIGNATURE");
        const aliceAfterSpoof = await service.getAgentProfile(sessionA.id, aliceId);
        expect(aliceAfterSpoof?.reputationScore).toBe(10);

        // 9. Altered message payload rejected
        const alteredMsg = {
          ...signProtocolMessage(makeBody(), aliceKeys.privateKeyPem),
          payload: { summary: "Tampered payload" },
        };
        const alteredRes = await service.submitSignedMessage(sessionA.id, alteredMsg);
        expect(alteredRes.accepted).toBe(false);
        expect(alteredRes.reasonCode).toBe("INVALID_SIGNATURE");

        // 10. Incorrect sender identity (unknown sender) rejected
        const wrongSender = signProtocolMessage(
          makeBody({ senderId: randomUUID() }),
          aliceKeys.privateKeyPem
        );
        const wrongSenderRes = await service.submitSignedMessage(sessionA.id, wrongSender);
        expect(wrongSenderRes.accepted).toBe(false);
        expect(wrongSenderRes.reasonCode).toBe("UNKNOWN_SENDER");

        // 11. Incorrect recipient rejected
        const wrongRecipient = signProtocolMessage(
          makeBody({ recipientId: randomUUID() }),
          aliceKeys.privateKeyPem
        );
        const wrongRecipientRes = await service.submitSignedMessage(sessionA.id, wrongRecipient);
        expect(wrongRecipientRes.accepted).toBe(false);
        expect(wrongRecipientRes.reasonCode).toBe("INVALID_RECIPIENT");

        // 13. Expired message rejected
        const expiredMsg = signProtocolMessage(
          makeBody({
            issuedAt: new Date(Date.now() - 120_000).toISOString(),
            expiresAt: new Date(Date.now() - 1_000).toISOString(),
          }),
          aliceKeys.privateKeyPem
        );
        const expiredRes = await service.submitSignedMessage(sessionA.id, expiredMsg);
        expect(expiredRes.accepted).toBe(false);
        expect(expiredRes.reasonCode).toBe("MESSAGE_EXPIRED_OR_INVALID_TIME");

        // 14. Replayed nonce (new messageId, same nonce as msg1) rejected
        const replayedNonce = signProtocolMessage(
          makeBody({ nonce: msg1Body.nonce }),
          aliceKeys.privateKeyPem
        );
        const replayedNonceRes = await service.submitSignedMessage(sessionA.id, replayedNonce);
        expect(replayedNonceRes.accepted).toBe(false);
        expect(replayedNonceRes.reasonCode).toBe("REPLAYED_NONCE");

        // 15. Duplicate messageId (same messageId as msg1, fresh nonce) rejected
        const dupMsgId = signProtocolMessage(
          makeBody({ messageId: msg1Body.messageId }),
          aliceKeys.privateKeyPem
        );
        const dupMsgIdRes = await service.submitSignedMessage(sessionA.id, dupMsgId);
        expect(dupMsgIdRes.accepted).toBe(false);
        expect(dupMsgIdRes.reasonCode).toBe("DUPLICATE_MESSAGE_ID");

        // 16. Concurrent replay attempt — simultaneous submission of identical valid signed message
        const raceMsg = signProtocolMessage(makeBody(), aliceKeys.privateKeyPem);
        const [race1, race2] = await Promise.all([
          service.submitSignedMessage(sessionA.id, raceMsg),
          service.submitSignedMessage(sessionA.id, raceMsg),
        ]);
        const acceptedCount = [race1, race2].filter((r) => r.accepted).length;
        expect(acceptedCount).toBe(1);

        // 18, 19, 20. Cross-session agent access, message submission & identity association blocked
        expect(await service.getAgentProfile(sessionB.id, aliceId)).toBeNull();
        const crossChallenge = await service.issueRegistrationChallenge(sessionB.id, aliceId);
        expect(crossChallenge.ok).toBe(false);
        expect(crossChallenge.statusCode).toBe(404);

        const crossMsg = signProtocolMessage(makeBody(), aliceKeys.privateKeyPem);
        const crossMsgRes = await service.submitSignedMessage(sessionB.id, crossMsg);
        expect(crossMsgRes.accepted).toBe(false);
        expect(crossMsgRes.reasonCode).toBe("CROSS_SESSION_MISMATCH");

        // 17. Stopped agent rejected
        const stopRes = await service.setAgentExecutionState(
          sessionA.id,
          aliceId,
          "stopped",
          "operator:op-014",
          "Emergency stop test"
        );
        expect(stopRes.ok).toBe(true);
        const stoppedMsg = signProtocolMessage(makeBody(), aliceKeys.privateKeyPem);
        const stoppedMsgRes = await service.submitSignedMessage(sessionA.id, stoppedMsg);
        expect(stoppedMsgRes.accepted).toBe(false);
        expect(stoppedMsgRes.reasonCode).toBe("SENDER_INACTIVE");

        // Restore Alice, then test 12. Revoked key rejected
        await service.setAgentExecutionState(
          sessionA.id,
          aliceId,
          "active",
          "operator:op-014",
          "Restore for revocation test"
        );
        const revRes = await service.revokeAgentKey(
          sessionA.id,
          aliceId,
          aliceKeys.keyId,
          "operator:op-014",
          "Key compromised"
        );
        expect(revRes.ok).toBe(true);
        const revokedKeyMsg = signProtocolMessage(makeBody(), aliceKeys.privateKeyPem);
        const revokedKeyRes = await service.submitSignedMessage(sessionA.id, revokedKeyMsg);
        expect(revokedKeyRes.accepted).toBe(false);
        expect(revokedKeyRes.reasonCode).toBe("KEY_REVOKED");

        // Verify audit trail recorded identity & security events without private keys
        const auditRows = await service.listIdentityAuditEvents(sessionA.id, 50);
        expect(auditRows.length).toBeGreaterThanOrEqual(8);
        expect(JSON.stringify(auditRows)).not.toContain("PRIVATE KEY");
      } finally {
        await service.resetSession(sessionA.id);
        await service.resetSession(sessionB.id);
      }
    }, 180_000);
  }
);
