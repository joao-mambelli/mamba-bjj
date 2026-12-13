/** Pure rules (js/rules.js): no emulator needed. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validCpf, maskCpf, hideCpf, typeDigit, caretPosition, maskDate, dateFromDigits, formatDate, parseIsoDate,
  searchTerms, normalize, blendColor,
} from '../js/rules.js';
import { fakeCpf } from '../tools/fake-cpf.mjs';

test('CPF: check digits', () => {
  assert.equal(validCpf('529.982.247-25'), true);
  assert.equal(validCpf('52998224725'), true);
  assert.equal(validCpf('52998224724'), false);
  assert.equal(validCpf('11111111111'), false);
  assert.equal(validCpf('123'), false);
  for (let i = 0; i < 50; i++) assert.equal(validCpf(fakeCpf(i)), true, 'fakeCpf ' + i);
});

test('CPF: mask and hidden form', () => {
  assert.equal(maskCpf('5299'), '529.9');
  assert.equal(maskCpf('52998224725'), '529.982.247-25');
  assert.equal(maskCpf('529982247251234'), '529.982.247-25');
  assert.equal(hideCpf('52998224725'), '***.982.247-**');
});

test('numeric keyboard: key at the caret and caret after the same digit', () => {
  // "529.9|82" + "1" → digits 5299182, caret after the 1 (2 digits after it)
  const { digits, after } = typeDigit('529.982', 5, 5, '1');
  assert.equal(digits, '5299182');
  assert.equal(after, 2);
  const masked = maskCpf(digits);
  assert.equal(masked, '529.918.2');
  assert.equal(caretPosition(masked, after), 6);
  assert.deepEqual(typeDigit('529.982', 7, 7, 'backspace'), { digits: '52998', after: 0 });
  assert.deepEqual(typeDigit('529.982', 2, 6, 'backspace'), { digits: '522', after: 1 });
});

test('dates', () => {
  assert.equal(maskDate('13122026'), '13/12/2026');
  assert.equal(dateFromDigits('13/12/2026'), '2026-12-13');
  assert.equal(dateFromDigits('31/02/2026'), '');
  assert.equal(dateFromDigits('1312'), '');
  assert.equal(formatDate('2026-12-13'), '13/12/2026');
  assert.equal(parseIsoDate('2026-13-01'), null);
});

test('search terms: every prefix of every word, without accents', () => {
  const t = searchTerms('MARIA JOSÉ');
  assert.ok(t.includes('m') && t.includes('mari') && t.includes('jo') && t.includes('jose'));
  assert.equal(normalize('  JOSÉ '), 'jose');
});

test('status bar color with dark layers', () => {
  assert.equal(blendColor('#FFFFFF'), '#FFFFFF');
  assert.equal(blendColor('#FFFFFF', [['#000000', 0.5]]), '#808080');
});
