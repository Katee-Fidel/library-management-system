const MS_PER_DAY = 24 * 60 * 60 * 1000;

function assertValidDate(value: Date, name: string): void {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new RangeError(`${name} must be a valid Date`);
  }
}

/**
 * The fine for a book brought back after its due date: `ratePerDay` for every day, or part
 * of a day, between the due date and the return. A return at or before the due date costs
 * nothing, so one minute late is a full day's fine and 24 hours and one minute is two.
 *
 * The result is rounded to two decimal places. Pure: it reads only its arguments.
 */
export function calculateFine(dueDate: Date, returnDate: Date, ratePerDay: number): number {
  assertValidDate(dueDate, 'dueDate');
  assertValidDate(returnDate, 'returnDate');
  if (!Number.isFinite(ratePerDay) || ratePerDay < 0) {
    throw new RangeError('ratePerDay must be a number of 0 or more');
  }

  const lateMs = returnDate.getTime() - dueDate.getTime();
  if (lateMs <= 0) {
    return 0;
  }

  const daysLate = Math.ceil(lateMs / MS_PER_DAY);
  return Math.round(daysLate * ratePerDay * 100) / 100;
}
