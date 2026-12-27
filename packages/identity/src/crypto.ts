import {
  createHash,
  createPublicKey,
  generateKeyPairSync,
  randomBytes,
  sign,
  verify,
} from "node:crypto";
import {
  SIGNING_CONTEXT_CHALLENGE,
  SIGNING_CONTEXT_MESSAGE,
  type SignedMessageBody,
  type SignedMessageEnvelope,
} from "@agentmesh/protocol";

export interface GeneratedEd25519KeyPair {
  keyId: string;
  publicKeyPem: string;
  privateKeyPem: string;
  fingerprint: string;
}

export interface ChallengePayloadInput {
  sessionId: string;
  agentId: string;
  keyId: string;
  publicKeyPem: string;
  nonce: string;
  expiresAt: string;
}

/**
 * Deterministic canonical JSON serialization (recursive lexicographical key sort).
 * Guarantees identical byte output across runtimes before hashing or signing.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  const sortedKeys = Object.keys(record)
    .filter((k) => record[k] !== undefined)
    .sort();
  const entries = sortedKeys.map((k) => `${JSON.stringify(k)}:${canonicalJson(record[k])}`);
  return `{${entries.join(",")}}`;
}

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

export function generateCryptographicNonce(bytes: number = 16): string {
  return randomBytes(bytes).toString("hex");
}

/**
 * Generates an Ed25519 keypair using Node.js native crypto.
 */
export function generateEd25519KeyPair(customKeyId?: string): GeneratedEd25519KeyPair {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const publicKeyPem = publicKey.export({ type: "spki", format: "pem" }).toString();
  const privateKeyPem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  const fingerprint = sha256Hex(publicKeyPem).slice(0, 24);
  const keyId = customKeyId ?? `key-${fingerprint.slice(0, 12)}`;
  return { keyId, publicKeyPem, privateKeyPem, fingerprint };
}

/**
 * Validates that an externally supplied PEM string is a genuine Ed25519 SPKI public key.
 * Returns normalized SPKI PEM and deterministic SHA-256 fingerprint.
 */
export function validateEd25519PublicKey(publicKeyPem: string): {
  valid: boolean;
  normalizedPem?: string;
  fingerprint?: string;
  error?: string;
} {
  try {
    const keyObj = createPublicKey(publicKeyPem);
    if (keyObj.asymmetricKeyType !== "ed25519") {
      return {
        valid: false,
        error: `Unsupported key type "${keyObj.asymmetricKeyType ?? "unknown"}"; Ed25519 required.`,
      };
    }
    const normalizedPem = keyObj.export({ type: "spki", format: "pem" }).toString();
    const fingerprint = sha256Hex(normalizedPem).slice(0, 24);
    return { valid: true, normalizedPem, fingerprint };
  } catch {
    return { valid: false, error: "Invalid Ed25519 SPKI public key PEM." };
  }
}

/**
 * Domain-separated signing input for Proof-of-Possession registration challenges.
 */
export function buildChallengeSigningInput(input: ChallengePayloadInput): Buffer {
  const canonical = canonicalJson({
    agentId: input.agentId,
    expiresAt: input.expiresAt,
    keyId: input.keyId,
    nonce: input.nonce,
    publicKeyFingerprint: sha256Hex(input.publicKeyPem).slice(0, 24),
    sessionId: input.sessionId,
  });
  return Buffer.from(`${SIGNING_CONTEXT_CHALLENGE}:${canonical}`, "utf8");
}

export function signRegistrationChallenge(
  input: ChallengePayloadInput,
  privateKeyPem: string
): string {
  const msg = buildChallengeSigningInput(input);
  return sign(null, msg, privateKeyPem).toString("base64");
}

export function verifyRegistrationChallengeSignature(
  input: ChallengePayloadInput,
  signatureBase64: string,
  publicKeyPem: string
): boolean {
  try {
    const msg = buildChallengeSigningInput(input);
    const sig = Buffer.from(signatureBase64, "base64");
    return verify(null, msg, publicKeyPem, sig);
  } catch {
    return false;
  }
}

/**
 * Domain-separated signing input for Phase 1 structured agent-to-agent messages.
 */
export function buildMessageSigningInput(body: SignedMessageBody): Buffer {
  const canonical = canonicalJson({
    expiresAt: body.expiresAt,
    issuedAt: body.issuedAt,
    keyId: body.keyId,
    messageId: body.messageId,
    messageType: body.messageType,
    nonce: body.nonce,
    payload: body.payload,
    protocolVersion: body.protocolVersion,
    recipientId: body.recipientId,
    senderId: body.senderId,
    sessionId: body.sessionId,
    ...(body.taskId ? { taskId: body.taskId } : {}),
    ...(body.workspaceId ? { workspaceId: body.workspaceId } : {}),
  });
  return Buffer.from(`${SIGNING_CONTEXT_MESSAGE}:${canonical}`, "utf8");
}

export function signProtocolMessage(
  body: SignedMessageBody,
  privateKeyPem: string
): SignedMessageEnvelope {
  const msg = buildMessageSigningInput(body);
  const signature = sign(null, msg, privateKeyPem).toString("base64");
  return { ...body, signature };
}

export function verifyProtocolMessageSignature(
  envelope: SignedMessageEnvelope,
  publicKeyPem: string
): boolean {
  try {
    const { signature, ...body } = envelope;
    const msg = buildMessageSigningInput(body);
    const sig = Buffer.from(signature, "base64");
    return verify(null, msg, publicKeyPem, sig);
  } catch {
    return false;
  }
}
