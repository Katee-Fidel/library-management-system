import { Transform } from 'class-transformer';

// Runs before validation: trims, so a value of only spaces fails @IsNotEmpty(), and
// drops NUL and lone surrogates, which the database rejects with a server error.
export const CleanText = () =>
  Transform(({ value }) =>
    typeof value === 'string' ? value.replace(/[\0\p{Cs}]/gu, '').trim() : value,
  );
