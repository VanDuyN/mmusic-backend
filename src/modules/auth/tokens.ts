import jwt from "jsonwebtoken";
import type { Config } from "../../config.js";

const ALGORITHM = "HS256";

export interface TokenClaims {
  sessionId: string;
  email: string;
}

export function signToken(claims: TokenClaims, config: Config): string {
  // The app reads `email` straight out of the token, so it must stay in the payload.
  return jwt.sign({ email: claims.email }, config.jwtSecret, {
    algorithm: ALGORITHM,
    jwtid: claims.sessionId,
    expiresIn: config.jwtExpiresInSeconds,
  });
}

/** Returns the claims, or null when the token is malformed, forged or expired. */
export function verifyToken(token: string, config: Config): TokenClaims | null {
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: [ALGORITHM] });
    if (typeof payload === "string" || !payload.jti || typeof payload.email !== "string") {
      return null;
    }
    return { sessionId: payload.jti, email: payload.email };
  } catch {
    return null;
  }
}
