import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Score, type Guide } from './TerritoryLayer';

const maya = { id: 'm', name: 'Maya', hex: '#4C70FF', points: 390, own: false };
const words = (guide: Guide | null) => renderToStaticMarkup(<Score name="Wave Wall 5" took={false} ends={[maya]} all={[maya]} open={false} guide={guide} />).replace(/<[^>]+>/g, '');
const send = (...grades: string[]) => grades.map((grade) => ({ id: grade, grade, hex: '#2DBD5C' }));

describe('the line under the score', () => {
  it('names the climb that takes the wall, or every one of them', () => {
    expect(words(send('V5'))).toContain('Send V5 to take it');
    expect(words(send('V4', 'V6'))).toContain('Send V4+V6 to take it');
    expect(words(send('V4', 'V5', 'V6'))).toContain('Send V4+V5+V6 to take it');
  });
  it('says so when the choice under the finger takes it, and nothing when no climb would', () => {
    expect(words('takes')).toContain('Takes it');
    expect(words(null)).not.toContain('take');
  });
});
