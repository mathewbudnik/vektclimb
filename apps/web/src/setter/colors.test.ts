import { describe, expect, it } from 'vitest';
import { SetterError } from './api';
import { retireAsk, retireMessage } from './colors';

describe('retire wording', () => {
  it('asks in plain words', () => expect(retireAsk('Orange')).toBe('Retire orange? It disappears from new plans. Climbs already up keep it.'));
  it('says how many climbs still use the colour', () => {
    expect(retireMessage(new SetterError(409, 'in_use', [], undefined, 4), 'Orange')).toBe('4 climbs on the walls or in a plan still use orange. Strip or change them first.');
    expect(retireMessage(new SetterError(409, 'in_use', [], undefined, 1), 'Orange')).toBe('1 climb on the walls or in a plan still uses orange. Strip or change it first.');
  });
  it('has one line for anything else', () => expect(retireMessage(new Error('x'), 'Orange')).toBe('That didn’t go through. Try again.'));
});
