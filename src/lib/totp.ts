import * as OTPAuth from "otpauth";

export interface TotpEntry {
  name: string;
  issuer: string;
  secret: string;
  algorithm: string;
  digits: number;
  period: number;
}

/**
 * Generate a TOTP code from a secret
 */
export function generateTotpCode(
  secret: string,
  algorithm = "SHA1",
  digits = 6,
  period = 30
): string {
  try {
    const totp = new OTPAuth.TOTP({
      algorithm,
      digits,
      period,
      secret: OTPAuth.Secret.fromBase32(secret),
    });
    return totp.generate();
  } catch {
    return "------";
  }
}

/**
 * Get remaining seconds in the current TOTP period
 */
export function getRemainingSeconds(period = 30): number {
  return period - (Math.floor(Date.now() / 1000) % period);
}

/**
 * Parse an otpauth:// URI into a TotpEntry
 */
export function parseOtpAuthUri(uri: string): TotpEntry | null {
  try {
    const parsed = OTPAuth.URI.parse(uri);
    if (parsed instanceof OTPAuth.TOTP) {
      return {
        name: parsed.label || "Sem Nome",
        issuer: parsed.issuer || "",
        secret: parsed.secret.base32,
        algorithm: parsed.algorithm || "SHA1",
        digits: parsed.digits || 6,
        period: parsed.period || 30,
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Decode Google Authenticator migration QR code payload
 * Format: otpauth-migration://offline?data=BASE64_PROTOBUF
 */
export function parseGoogleAuthMigration(uri: string): TotpEntry[] {
  try {
    if (!uri.startsWith("otpauth-migration://offline")) return [];

    const url = new URL(uri);
    const dataParam = url.searchParams.get("data");
    if (!dataParam) return [];

    const binaryStr = atob(dataParam);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }

    return decodeProtobufMigration(bytes);
  } catch {
    return [];
  }
}

// Simple protobuf decoder for Google Authenticator migration format
function decodeProtobufMigration(data: Uint8Array): TotpEntry[] {
  const entries: TotpEntry[] = [];
  let offset = 0;

  while (offset < data.length) {
    const { fieldNumber, wireType, newOffset } = readTag(data, offset);
    offset = newOffset;

    if (fieldNumber === 1 && wireType === 2) {
      // otp_parameters - length-delimited
      const { value, newOffset: nextOffset } = readLengthDelimited(data, offset);
      offset = nextOffset;
      const entry = decodeOtpParameters(value);
      if (entry) entries.push(entry);
    } else {
      // Skip unknown fields
      offset = skipField(data, offset, wireType);
    }
  }

  return entries;
}

function decodeOtpParameters(data: Uint8Array): TotpEntry | null {
  let secret = "";
  let name = "";
  let issuer = "";
  let algorithm = "SHA1";
  let digits = 6;
  let offset = 0;

  while (offset < data.length) {
    const { fieldNumber, wireType, newOffset } = readTag(data, offset);
    offset = newOffset;

    if (fieldNumber === 1 && wireType === 2) {
      // secret bytes
      const { value, newOffset: nextOffset } = readLengthDelimited(data, offset);
      offset = nextOffset;
      secret = bytesToBase32(value);
    } else if (fieldNumber === 2 && wireType === 2) {
      // name
      const { value, newOffset: nextOffset } = readLengthDelimited(data, offset);
      offset = nextOffset;
      name = new TextDecoder().decode(value);
    } else if (fieldNumber === 3 && wireType === 2) {
      // issuer
      const { value, newOffset: nextOffset } = readLengthDelimited(data, offset);
      offset = nextOffset;
      issuer = new TextDecoder().decode(value);
    } else if (fieldNumber === 4 && wireType === 0) {
      // algorithm enum
      const { value, newOffset: nextOffset } = readVarint(data, offset);
      offset = nextOffset;
      algorithm = [undefined, "SHA1", "SHA256", "SHA512", "MD5"][value] || "SHA1";
    } else if (fieldNumber === 5 && wireType === 0) {
      // digits enum
      const { value, newOffset: nextOffset } = readVarint(data, offset);
      offset = nextOffset;
      digits = value === 2 ? 8 : 6;
    } else {
      offset = skipField(data, offset, wireType);
    }
  }

  if (!secret) return null;

  // Clean up name - Google Auth uses "issuer:account" format
  if (name.includes(":")) {
    const parts = name.split(":");
    if (!issuer) issuer = parts[0].trim();
    name = parts.slice(1).join(":").trim() || parts[0].trim();
  }

  return { name, issuer, secret, algorithm, digits, period: 30 };
}

function readTag(data: Uint8Array, offset: number) {
  const { value, newOffset } = readVarint(data, offset);
  return {
    fieldNumber: value >>> 3,
    wireType: value & 0x7,
    newOffset,
  };
}

function readVarint(data: Uint8Array, offset: number) {
  let value = 0;
  let shift = 0;
  let byte: number;
  do {
    byte = data[offset++];
    value |= (byte & 0x7f) << shift;
    shift += 7;
  } while (byte & 0x80);
  return { value, newOffset: offset };
}

function readLengthDelimited(data: Uint8Array, offset: number) {
  const { value: length, newOffset } = readVarint(data, offset);
  const value = data.slice(newOffset, newOffset + length);
  return { value, newOffset: newOffset + length };
}

function skipField(data: Uint8Array, offset: number, wireType: number): number {
  switch (wireType) {
    case 0: return readVarint(data, offset).newOffset;
    case 1: return offset + 8;
    case 2: {
      const { value: length, newOffset } = readVarint(data, offset);
      return newOffset + length;
    }
    case 5: return offset + 4;
    default: return data.length; // unknown, skip all
  }
}

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function bytesToBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = "";

  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}
