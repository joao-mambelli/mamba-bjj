/** Domain model (js/model.js) and the pure part of the certificate (js/pdf.js). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validatePerson, validateTeacher, validateGraduation, rankText, belt, ValidationError, enrollmentFields,
} from '../js/model.js';
import {
  fill, certificateValues, certificateDefinition, DEFAULT_TEMPLATE, definitionForPdf,
} from '../js/pdf.js';
import { fakeCpf } from '../tools/fake-cpf.mjs';

const CPF = fakeCpf(1);

test('person: upper case name, digits-only CPF, stripes within the belt', () => {
  const p = validatePerson({ name: ' ana teste ', cpf: CPF.replace(/(\d{3})(\d{3})/, '$1.$2.'), belt: 'blue', stripes: 2 });
  assert.equal(p.name, 'ANA TESTE');
  assert.equal(p.cpf, CPF);
  assert.throws(() => validatePerson({ name: 'A', cpf: '12345678900' }), ValidationError);
  assert.throws(() => validatePerson({ name: '', cpf: CPF }), /name/);
  assert.throws(() => validatePerson({ name: 'A', cpf: CPF, belt: 'blue', stripes: 5 }), /at most 4/);
  assert.throws(() => validatePerson({ name: 'A', cpf: CPF, birthDate: '2026-02-31' }), /birth date/);
});

test('teacher needs name and a valid CPF', () => {
  assert.deepEqual(validateTeacher({ name: 'prof', cpf: CPF }), { name: 'PROF', cpf: CPF });
  assert.throws(() => validateTeacher({ name: 'prof', cpf: '1' }), /CPF/);
});

test('graduation must change the rank and have a date', () => {
  const now = { belt: 'blue', stripes: 2 };
  assert.deepEqual(validateGraduation(now, { belt: 'blue', stripes: 3, date: '2026-12-13' }), { belt: 'blue', stripes: 3, date: '2026-12-13' });
  assert.throws(() => validateGraduation(now, { belt: 'blue', stripes: 2, date: '2026-12-13' }), /already/);
  assert.throws(() => validateGraduation(now, { belt: 'purple', stripes: 0, date: '' }), /date/);
});

test('rank text', () => {
  assert.equal(rankText('white', 0), 'White belt');
  assert.equal(rankText('blue', 1), 'Blue belt, 1 stripe');
  assert.equal(rankText('black', 2), 'Black belt, 2nd degree');
  assert.equal(belt('unknown').id, 'white');
});

test('enrollment copies name and rank, with search terms', () => {
  const e = enrollmentFields({ cpf: CPF, name: 'ANA TESTE', belt: 'blue', stripes: 1 });
  assert.equal(e.name, 'ANA TESTE');
  assert.ok(e.search.includes('tes'));
});

test('certificate: template filled with the graduation', () => {
  assert.equal(fill('Hi {{Name}}{{Missing}}', { Name: 'X' }), 'Hi X');
  const values = certificateValues({
    person: { name: 'ANA TESTE' },
    graduation: { belt: 'black', stripes: 1, date: '2026-12-13', gymName: 'ACADEMIA TESTE', teacherName: 'PROF TESTE' },
  });
  assert.equal(values.Rank, 'BLACK BELT, 1ST DEGREE');
  assert.equal(values.Date, '13/12/2026');
  assert.equal(values.BarColor, '#C81E1E');
  const def = certificateDefinition(DEFAULT_TEMPLATE, values);
  assert.deepEqual(def.pageSize, { width: 842, height: 595 });
  assert.match(def.content[0].svg, /fill="#141414"/);
  assert.ok(def.content.some((c) => c.table && c.table.body[0][0].text === 'ANA TESTE'));
  assert.equal(definitionForPdf({ text: 'N⁰ 1' }).text, 'Nº 1');
});
