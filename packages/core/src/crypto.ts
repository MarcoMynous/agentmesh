import { createHash, generateKeyPairSync, randomBytes, sign, verify } from "node:crypto";
import type { SignedEnvelope } from "./types.js";

export interface AgentKeyPair {
  publicKeyPem: string;
  privateKeyPem: string;
  fingerprint: string;
}

/**
 * Generates an Ed25519 keypair using Node's native crypto module.
 * Zero external dependencies and sub-millisecond signing/verification.
 */
export function generateAgentKeyPair(): AgentKeyPair {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const publicKeyPem = publicKey.export({ type: "spki", format: "pem" }).toString();
  const privateKeyPem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  const fingerprint = sha256Hex(publicKeyPem).slice(0, 16);
  return { publicKeyPem, privateKeyPem, fingerprint };
}

/**
 * Deterministic canonical JSON serialization so signatures and hashes
 * are stable regardless of object key insertion order.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  const sortedKeys = Object.keys(record).sort();
  const entries = sortedKeys.map((k) => `${JSON.stringify(k)}:${canonicalJson(record[k])}`);
  return `{${entries.join(",")}}`;
}

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

export function generateNonce(): string {
  return randomBytes(12).toString("hex");
}

function envelopeSigningMessage(
  agentId: string,
  action: string,
  payload: unknown,
  timestamp: string,
  nonce: string
): Buffer {
  return Buffer.from(
    canonicalJson({ agentId, action, payload, timestamp, nonce }),
    "utf8"
  );
}

/**
 * Signs an agent action with its Ed25519 private key and attaches a fresh nonce.
 */
export function signEnvelope<T>(
  agentId: string,
  action: string,
  payload: T,
  privateKeyPem: string,
  customNonce?: string
): SignedEnvelope<T> {
  const timestamp = new Date().toISOString();
  const nonce = customNonce ?? generateNonce();
  const message = envelopeSigningMessage(agentId, action, payload, timestamp, nonce);
  const signature = sign(null, message, privateKeyPem).toString("base64");

  return {
    agentId,
    action,
    payload,
    timestamp,
    nonce,
    signature,
  };
}

/**
 * Verifies an Ed25519 signature against the agent's registered public key.
 */
export function verifyEnvelopeSignature<T>(
  envelope: SignedEnvelope<T>,
  publicKeyPem: string
): boolean {
  try {
    const message = envelopeSigningMessage(
      envelope.agentId,
      envelope.action,
      envelope.payload,
      envelope.timestamp,
      envelope.nonce
    );
    const sigBuffer = Buffer.from(envelope.signature, "base64");
    return verify(null, message, publicKeyPem, sigBuffer);
  } catch {
    return false;
  }
}
