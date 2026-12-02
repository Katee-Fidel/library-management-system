import { IsISO8601, IsNotEmpty, IsString, Matches } from 'class-validator';

// A date and time that names its own UTC offset, so the server never has to guess whether
// "10:00" means the patron's clock or its own
const WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const OFFSET_MESSAGE =
  '$property must be an ISO 8601 date and time with a UTC offset, such as 2030-01-15T10:00:00Z';

// The booker comes from the token and the status starts as CONFIRMED, so neither is
// declared here: whitelist strips anything a client sends for them.
export class CreateBookingDto {
  @IsString()
  @IsNotEmpty()
  spaceId!: string;

  // IsISO8601 in strict mode also rejects dates that do not exist, such as 30 February
  @Matches(WITH_OFFSET, { message: OFFSET_MESSAGE })
  @IsISO8601({ strict: true })
  startTime!: string;

  @Matches(WITH_OFFSET, { message: OFFSET_MESSAGE })
  @IsISO8601({ strict: true })
  endTime!: string;
}
