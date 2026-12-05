// Chiffrement du fichier de données : PBKDF2-SHA256 (310 000 itérations) -> AES-256-GCM. Tout se passe dans le navigateur (Web Crypto).
// Le fichier data.enc.json ne contient que du texte chiffré + sel + IV + horodatage ; rien de lisible sans la phrase secrète.
const Vault = (() => {
  const enc = new TextEncoder(), dec = new TextDecoder(), ITER = 310000;
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function derive(pass, salt, iter) {
    const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  }
  // Nouveau coffre (premier lancement) : sel aléatoire
  async function create(pass) { const salt = crypto.getRandomValues(new Uint8Array(16)); return { key: await derive(pass, salt, ITER), salt: b64(salt), iter: ITER }; }
  async function seal(ctx, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, ctx.key, enc.encode(JSON.stringify(obj)));
    return { v: 1, kdf: 'PBKDF2-SHA256', iter: ctx.iter, salt: ctx.salt, iv: b64(iv), ts: obj.updated_at || '', data: b64(new Uint8Array(ct)) };
  }
  // Ouvre un fichier chiffré avec la phrase secrète ; lève 'BAD_PASSPHRASE' si elle est fausse (ou le fichier altéré : GCM authentifie).
  async function open(pass, file) {
    const ctx = { key: await derive(pass, unb64(file.salt), file.iter), salt: file.salt, iter: file.iter };
    return { ctx, data: await decrypt(ctx, file) };
  }
  async function decrypt(ctx, file) {
    try { return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(file.iv) }, ctx.key, unb64(file.data)))); }
    catch { throw new Error('BAD_PASSPHRASE'); }
  }
  // « Se souvenir sur cet appareil » : on garde la clé dérivée (pas la phrase) dans le stockage local
  async function exportKey(ctx) { return { k: (await crypto.subtle.exportKey('jwk', ctx.key)).k, salt: ctx.salt, iter: ctx.iter }; }
  async function importKey(o) { return { key: await crypto.subtle.importKey('jwk', { kty: 'oct', k: o.k, alg: 'A256GCM', ext: true }, { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']), salt: o.salt, iter: o.iter }; }
  return { create, seal, open, decrypt, exportKey, importKey, b64, unb64 };
})();
if (typeof module !== 'undefined') module.exports = Vault;
