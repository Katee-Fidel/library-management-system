import { calculateFine } from './fine-calculator';

const DAY = 24 * 60 * 60 * 1000;
const due = new Date('2026-12-10T12:00:00Z');
const after = (ms: number) => new Date(due.getTime() + ms);

describe('calculateFine', () => {
  describe('on time', () => {
    it.each([
      ['well before the due date', after(-5 * DAY)],
      ['one millisecond before it', after(-1)],
      ['at the due date exactly', after(0)],
    ])('is 0 when returned %s', (_label, returned) => {
      expect(calculateFine(due, returned, 0.5)).toBe(0);
    });
  });

  describe('late', () => {
    it('charges the rate for each whole day', () => {
      expect(calculateFine(due, after(3 * DAY), 0.5)).toBe(1.5);
    });

    it('counts a started day as a whole day', () => {
      expect(calculateFine(due, after(1), 0.5)).toBe(0.5);
      expect(calculateFine(due, after(DAY), 0.5)).toBe(0.5);
      expect(calculateFine(due, after(DAY + 1), 0.5)).toBe(1);
    });

    it('rounds to two decimal places, without floating point residue', () => {
      // 3 * 0.1 is 0.30000000000000004 in floating point
      expect(calculateFine(due, after(3 * DAY), 0.1)).toBe(0.3);
      expect(calculateFine(due, after(DAY), 0.125)).toBe(0.13);
    });

    it('is 0 at a rate of 0, however late', () => {
      expect(calculateFine(due, after(30 * DAY), 0)).toBe(0);
    });
  });

  it('does not change the dates it is given', () => {
    const returned = after(2 * DAY);

    calculateFine(due, returned, 1);

    expect(due.toISOString()).toBe('2026-12-10T12:00:00.000Z');
    expect(returned.toISOString()).toBe('2026-12-12T12:00:00.000Z');
  });

  describe('invalid input', () => {
    it.each([
      ['an invalid due date', new Date('nope'), after(DAY), 1],
      ['an invalid return date', due, new Date('nope'), 1],
      ['a negative rate', due, after(DAY), -0.5],
      ['an infinite rate', due, after(DAY), Infinity],
      ['a rate that is not a number', due, after(DAY), NaN],
    ])('rejects %s', (_label, dueDate, returnDate, rate) => {
      expect(() => calculateFine(dueDate, returnDate, rate)).toThrow(RangeError);
    });
  });
});
