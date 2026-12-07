import { describe, expect, it } from 'vitest';
import { tagLabel } from './tags';

describe('tagLabel', () => {
  it('drops the group', () => expect(tagLabel('movement-drop-knee')).toBe('drop knee'));
});
