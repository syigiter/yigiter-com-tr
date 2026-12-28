import assert from 'node:assert/strict';
import test from 'node:test';
import { formatPhone } from '../src/lib/phone.ts';

test('Türkiye numaraları tek biçime gelir', () => {
  for (const input of [
    '5321234567', '05321234567', '905321234567', '+905321234567',
    '00905321234567', '0532 123 45 67', '+90 0532 123 45 67', '+90 (532) 123 45 67',
  ]) assert.equal(formatPhone(input), '+90 (532) 123 45 67', input);
  assert.equal(formatPhone('0212 670 20 25'), '+90 (212) 670 20 25');
});

test('yurt dışı numaraları değişmez ve kesilmez', () => {
  for (const input of [
    '+44 7700 900123', '00447700900123', '447700900123', '07700 900123',
    '+1 212 555 0123', '+49 1512 3456789', '+971 50 123 4567', '+964 750 123 4567',
  ]) assert.equal(formatPhone(input), input);
});

test('eksik veya boş giriş bozulmaz', () => {
  for (const input of ['', '+', '0532 123', '+90 532']) assert.equal(formatPhone(input), input);
});
