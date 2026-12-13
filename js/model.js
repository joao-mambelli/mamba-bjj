/**
 * The domain model: belts, validation of what is saved, and the fields derived from it. Pure (no DOM, no Firebase),
 * tested in tests/model.test.mjs.
 *
 * DRAFT: the belt system below is a placeholder until the research step confirms it (IBJJF kids and adult belts,
 * stripes, minimum ages and times). Do not build business rules on it without checking docs/business-rules.md.
 */
import {
  onlyDigits, upper, validCpf, parseIsoDate, searchTerms,
} from './rules.js';

// id → label, color (UI and certificate), maximum stripes. Order = progression.
export const BELTS = [
  { id: 'white', label: 'White', color: '#F2F2F2', ink: '#16201C', stripes: 4 },
  { id: 'grey', label: 'Grey', color: '#8C8C8C', ink: '#FFFFFF', stripes: 4, kids: true },
  { id: 'yellow', label: 'Yellow', color: '#F2C81B', ink: '#16201C', stripes: 4, kids: true },
  { id: 'orange', label: 'Orange', color: '#EF7D1A', ink: '#16201C', stripes: 4, kids: true },
  { id: 'green', label: 'Green', color: '#2E8B3A', ink: '#FFFFFF', stripes: 4, kids: true },
  { id: 'blue', label: 'Blue', color: '#1F5FBF', ink: '#FFFFFF', stripes: 4 },
  { id: 'purple', label: 'Purple', color: '#6A2C91', ink: '#FFFFFF', stripes: 4 },
  { id: 'brown', label: 'Brown', color: '#6B3E1E', ink: '#FFFFFF', stripes: 4 },
  { id: 'black', label: 'Black', color: '#141414', ink: '#FFFFFF', stripes: 6 },
];
export const belt = (id) => BELTS.find((b) => b.id === id) || BELTS[0];

/** "Blue belt, 2 stripes" / "Black belt, 3rd degree". */
export function rankText(beltId, stripes = 0) {
  const b = belt(beltId);
  const n = Number(stripes) || 0;
  if (!n) return b.label + ' belt';
  if (b.id === 'black') return `${b.label} belt, ${n}${ordinal(n)} degree`;
  return `${b.label} belt, ${n} stripe${n > 1 ? 's' : ''}`;
}
const ordinal = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');

/** Errors are thrown as ValidationError: the screens show the message as it is. */
export class ValidationError extends Error {}
const fail = (msg) => { throw new ValidationError(msg); };

/** Teacher profile (users/{uid}) from the onboarding form. */
export function validateTeacher({ name, cpf }) {
  const n = upper(name).trim();
  const c = onlyDigits(cpf);
  if (!n) fail('Enter your name.');
  if (!validCpf(c)) fail('This CPF is not valid. Check the numbers.');
  return { name: n, cpf: c };
}

/** A person (people/{cpf}) from the student form. */
export function validatePerson({ name, cpf, birthDate = '', belt: beltId = 'white', stripes = 0 }) {
  const n = upper(name).trim();
  const c = onlyDigits(cpf);
  if (!validCpf(c)) fail('This CPF is not valid. Check the numbers.');
  if (!n) fail('Enter the name.');
  if (birthDate && !parseIsoDate(birthDate)) fail('The birth date is not valid.');
  const b = belt(beltId);
  const s = Number(stripes) || 0;
  if (s < 0 || s > b.stripes) fail(`A ${b.label.toLowerCase()} belt has at most ${b.stripes} stripes.`);
  return { name: n, cpf: c, birthDate, belt: b.id, stripes: s };
}

export function validateGym({ name, city = '' }) {
  const n = upper(name).trim();
  if (!n) fail('Enter the gym name.');
  return { name: n, city: upper(city).trim() };
}

/** Graduation: the new rank must be different from the current one. */
export function validateGraduation(current, { belt: beltId, stripes, date }) {
  const b = belt(beltId);
  const s = Number(stripes) || 0;
  if (s < 0 || s > b.stripes) fail(`A ${b.label.toLowerCase()} belt has at most ${b.stripes} stripes.`);
  if (!parseIsoDate(date)) fail('Choose the graduation date.');
  if (current && current.belt === b.id && Number(current.stripes || 0) === s) fail('This is already the current rank.');
  return { belt: b.id, stripes: s, date };
}

/** Fields of an enrollment derived from the person (copied so the gym's list can sort and search). */
export function enrollmentFields(person) {
  return {
    cpf: person.cpf,
    name: person.name,
    belt: person.belt,
    stripes: person.stripes,
    search: searchTerms(person.name),
  };
}
