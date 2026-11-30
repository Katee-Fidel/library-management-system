import { Transform } from 'class-transformer';
import { ValidateBy } from 'class-validator';

// Lowercased so one address cannot register twice. A lone surrogate makes
// @IsEmail() throw instead of fail, so it is replaced with a rejected character.
export const NormalizeEmail = () =>
  Transform(({ value }) =>
    typeof value === 'string'
      ? value.replace(/\p{Cs}/gu, '�').trim().toLowerCase()
      : value,
  );

// bcrypt ignores everything after 72 bytes. class-validator's @IsByteLength()
// is not used because it throws on a lone surrogate.
export const FitsBcrypt = () =>
  ValidateBy({
    name: 'fitsBcrypt',
    validator: {
      validate: (value) => typeof value === 'string' && Buffer.byteLength(value) <= 72,
      defaultMessage: () => '$property must be at most 72 bytes',
    },
  });
