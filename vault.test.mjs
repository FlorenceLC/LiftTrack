import { createRequire } from 'node:module'; import assert from 'node:assert/strict'; import { test } from 'node:test';
const require = createRequire(import.meta.url); const Vault = require('../js/vault.js');
test('chiffrement : aller-retour, mauvaise phrase, altération, clé mémorisée', async () => {
  const ctx = await Vault.create('une phrase secrète solide'), data = { updated_at: '2026-01-01T00:00:00Z', secret: 'développé couché 100 kg', n: Array(5000).fill('é') };
  const file = await Vault.seal(ctx, data); const txt = JSON.stringify(file);
  assert.ok(!txt.includes('développé') && !txt.includes('secret'), 'rien de lisible dans le fichier');
  assert.equal(file.kdf, 'PBKDF2-SHA256'); assert.equal(file.iter, 310000);
  const o = await Vault.open('une phrase secrète solide', file); assert.deepEqual(o.data, data);
  await assert.rejects(Vault.open('mauvaise', file), /BAD_PASSPHRASE/);
  const bad = { ...file, data: file.data.slice(0, -8) + (file.data.slice(-8) === 'AAAAAAAA' ? 'BBBBBBBB' : 'AAAAAAAA') }; await assert.rejects(Vault.open('une phrase secrète solide', bad), /BAD_PASSPHRASE/);
  const k = await Vault.importKey(await Vault.exportKey(ctx)); assert.deepEqual(await Vault.decrypt(k, file), data);
  const f2 = await Vault.seal(ctx, data); assert.notEqual(f2.iv, file.iv, 'IV différent à chaque enregistrement');
});
