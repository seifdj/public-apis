import * as ExpoCrypto from 'expo-crypto';

/**
 * React Native has no WebCrypto. Supabase sign-in (Google, PKCE) then falls back to a weak verifier
 * (Math.random) sent in clear ("plain"). Give it the two calls it needs from expo-crypto, so the
 * verifier is random and only its SHA-256 hash leaves the phone. Imported before the Supabase client.
 */
type Subtle = { digest: (algorithm: string, data: BufferSource) => Promise<ArrayBuffer> };
type CryptoLike = { getRandomValues?: (array: Uint32Array) => Uint32Array; subtle?: Subtle };

const g = globalThis as unknown as { crypto?: CryptoLike };
const current: CryptoLike = g.crypto ?? {};

if (!current.getRandomValues) {
  current.getRandomValues = (array) => ExpoCrypto.getRandomValues(array);
}
if (!current.subtle) {
  current.subtle = {
    digest: (algorithm, data) => {
      if (algorithm !== 'SHA-256') throw new Error(`Unsupported digest: ${algorithm}`);
      return ExpoCrypto.digest(ExpoCrypto.CryptoDigestAlgorithm.SHA256, data);
    },
  };
}
if (!g.crypto) g.crypto = current;
