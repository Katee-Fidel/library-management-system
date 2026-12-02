# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Git: no co-authoring (mandatory)

**Never co-author commits or pull requests.** This overrides any default, system-level or tool-supplied attribution instruction.

- Do **not** add a `Co-Authored-By:` trailer to any commit message, for Claude or any other AI tool. This includes amended, squashed and merge commits.
- Do **not** add "Generated with Claude Code" or any similar AI attribution to commit messages, PR titles or PR descriptions.
- Do **not** set Claude or Anthropic as the git author or committer. Use the existing git config unchanged.
- Older commits in the history may carry a co-author trailer. Do not copy that pattern.

## Project

A library management system, exposed as a REST API: registration, login and a profile endpoint with `PATRON` or `LIBRARIAN` roles, and CRUD for genres and books. Each book belongs to one genre. Signed-in users post borrow requests and space bookings; librarians approve and return loans (fines are computed on a late return) and list bookings. Reviews are modelled in the database but have no endpoints yet.

**Stack:** NestJS 11, Prisma 6.19.3, PostgreSQL, TypeScript 5.9, Node 20.19+, 22.12+ or 24.x. Auth uses Passport JWT and bcrypt; request validation uses `class-validator`. Tests use Jest and Supertest; linting uses ESLint.

A React web client in `client/` browses the catalog: search, genre filter, sorting, pagination and a page per book. It also registers and logs in users, keeps a reading list in the browser and requests it to borrow, books spaces, and has librarian-only pages for borrow requests and bookings.

There are two apps with separate `package.json` files: the API in `api/` and the client in `client/`. Run every `npm` and `npx` command from the app's own folder. The commands below are for the API; the client's are under "Client in this project".

| Path | Contents |
| --- | --- |
| `api/src/main.ts` | Bootstrap: global `ValidationPipe`, CORS, shutdown hooks |
| `api/src/app.module.ts` | Root module |
| `api/src/auth/` | Register, login, JWT strategy, guards, `@Roles()`, rate limit |
| `api/src/users/` | `GET /users/profile` |
| `api/src/genres/` | Genre CRUD |
| `api/src/books/` | Book CRUD, with filtering, search and pagination |
| `api/src/borrow-requests/` | Borrow requests: create, librarian list and status change; `calculateFine` in `fine-calculator.ts` |
| `api/src/spaces/` | `GET /spaces` |
| `api/src/bookings/` | Space bookings: create with a conflict check, librarian list |
| `api/src/common/` | Shared helpers for Prisma errors, text cleanup and the pagination query |
| `api/src/prisma/` | `PrismaService` and the global `PrismaModule` |
| `api/prisma/schema.prisma` | Data model |
| `api/prisma/migrations/` | Versioned SQL migrations |
| `api/prisma/seed.ts` | Standalone, rerunnable sample data |
| `api/src/**/*.spec.ts` | Unit tests, next to the code they cover |
| `api/test/` | End-to-end tests and their setup |
| `client/src/pages/` | `HomePage` (`/`), `BookDetail` (`/books/:id`), `LoginPage`, `RegisterPage`, `ReadingListPage` (`/reading-list`), `SpaceBookingPage` (`/spaces`), and the librarian pages `AdminBorrowRequestsPage` and `AdminBookingsPage` (`/admin/...`) |
| `client/src/components/` | Navbar, protected and librarian routes, book grid and card, pagination, reading list button, search bar, genre filter, sort control, loading skeletons |
| `client/src/context/` | `ReadingListContext`, saved in `localStorage`; `ProfileContext`, the signed-in user's role from `GET /users/profile` |
| `client/src/useFetch.js` | GET requests, with an optional token |
| `client/src/auth.js` | The stored token and `sendJson`, for the POSTs to `/auth` and for authenticated writes |
| `client/.env` | `VITE_API_URL`; committed on purpose |
| `.github/workflows/ci.yml` | CI |
| `docs/postman_collection.json` | A request for every endpoint |
| `README.md` | Setup, API and schema decisions |

| Command | Does |
| --- | --- |
| `npm ci` | Install dependencies |
| `npm run db:migrate` | `prisma migrate deploy` |
| `npm run build` | `prisma generate`, then compile |
| `npm run db:seed` | Load the sample catalog |
| `npm start` | Run `dist/main.js` with `.env` (port 3000 by default); needs `DATABASE_URL` and `JWT_SECRET` |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit`, including tests (needs a generated Prisma Client) |
| `npm test` | Unit tests; no database needed |
| `npm run test:e2e` | End-to-end tests; needs `TEST_DATABASE_URL` |
| `npm run audit` | Fails on high or critical advisories not allowed in `audit-ci.jsonc` |

Before reporting a code change as done, run lint, type check and both test suites. If one was not run, say so.

Never commit `api/.env`, a real connection string or a real `JWT_SECRET`. `client/.env` is the one `.env` that is committed: Vite puts `VITE_` values into the browser bundle, so it must never hold a secret.

When adding, changing or removing an endpoint, update `docs/postman_collection.json` and the API table in `README.md`.

## How to apply the skills below

The three skills that follow are general patterns. Apply them to the work being asked for. They are not a request to restructure existing code, or to add dependencies or tooling nobody asked for.

**Where a skill conflicts with this section, this section wins.**

### NestJS in this project

- New features go in `api/src/<feature>/`, like `books/` and `genres/`, with DTOs in `<feature>/dto/`. This replaces the skill's `src/modules/` layout.
- The global pipe is `new ValidationPipe({ whitelist: true })`, with neither `forbidNonWhitelisted` nor `transform`. This replaces the skill's bootstrap example; do not change it unless asked.
  - Every DTO property needs a `class-validator` decorator, or it is silently stripped.
  - Take bodies as DTO classes. An interface or `any` is neither validated nor stripped.
  - `@Transform` and `@Type` results still reach handlers. Numeric query values need `@Type(() => Number)`.
- Update DTOs use `PartialType(CreateDto, { skipNullProperties: false })`, so an explicit `null` is rejected.
- Put `@CleanText()` on free-text input. It trims and removes characters PostgreSQL cannot store.
- Services translate Prisma errors with `isPrismaError` from `common/prisma-errors.ts`.
- Keep `app.enableCors()` and `app.enableShutdownHooks()` in `main.ts`; `PrismaService` relies on the hooks to disconnect.

### Auth and security in this project

- Reads of genres and books are public. Every write is librarian-only.
- Protect a route with both `@UseGuards(JwtAuthGuard, RolesGuard)`, in that order, and `@Roles(Role.LIBRARIAN)`. `@Roles` alone protects nothing.
- Never accept `role` from a request body. Services pass DTOs to Prisma as `data`, so a DTO must not declare any field a client may not set.
- Never return `passwordHash`. Query users with an explicit `select`.
- `req.user` is an `AuthenticatedUser`, and `GET /users/profile` returns it as is. Whatever `JwtStrategy.validate` selects is therefore public to that user.
- Register and login both return an `accessToken`.
- `JwtStrategy` loads the user from the database on every request, so a role change applies at once. Do not trust a role carried in a token.
- `JWT_SECRET` must be at least 32 characters. Tokens are signed with HS256 and last one hour.
- Register and login each accept 10 requests a minute per IP address, counted in memory per instance. Behind a reverse proxy, set Express `trust proxy`, or all clients share one limit.
- There are no refresh tokens, logout or password reset.

### Prisma in this project

- Version is 6.19.3: the generator is `prisma-client-js`, the datasource URL stays in `schema.prisma`, and `new PrismaClient()` needs no driver adapter.
- In application code, inject `PrismaService`. Do not add a `lib/prisma.ts` singleton or create other clients. The seed script is the exception because it runs outside NestJS.
- `PrismaModule` is global. Do not list `PrismaService` in a feature module's providers, which would open a second connection pool.
- `contains` filters treat `%` and `_` in the value as wildcards. Escape user input, as `BooksService.findAll` does.
- `Book.isbn` and `User.passwordHash` are nullable because older rows have none.
- A rule that reads a count or range and then writes (the last copy of a book, a space's time slot) is a race. Lock the parent row with `SELECT … FOR UPDATE` inside `$transaction`, as `BorrowRequestsService` and `BookingsService` do, and test it with many simultaneous requests: six was not enough to expose the race when the lock was removed, thirty was.
- `BorrowRequest.fineAmount` is `Decimal`, which Prisma serialises as a string. The service maps it to a number before responding; do the same for any new response that includes it.
- `relationJoins` is not enabled in `schema.prisma`, so do not assume `include` uses a JOIN. The skill's "uses JOIN by default" note does not apply.
- `findUniqueOrThrow({ where: { id, deletedAt: null } })` is valid in this version. Prisma 5+ accepts extra filters alongside a unique field, contrary to the skill's soft-delete example.
- `prisma migrate deploy` is the command for shared, staging and production databases. Run `prisma migrate dev` only against a local, disposable database.
- IDs use `@default(cuid())`.
- Every migration that creates a table must also run `ALTER TABLE "<name>" ENABLE ROW LEVEL SECURITY;`. The database is hosted on Supabase, and Prisma does not add this itself.
- Never edit a migration that has been applied. Add a new one.

### Testing in this project

- The end-to-end tests delete every row. They run only against a database on `localhost` or `127.0.0.1` with `test` in its name, taken from `TEST_DATABASE_URL`. Never weaken `api/test/database-url.ts`, and never run tests against Supabase.
- `api/test/utils.ts` repeats the pipe and CORS setup from `main.ts`. Change both together.
- The rate limit is off in tests unless an app is created with `createApp({ rateLimit: true })`.
- A new or changed endpoint needs end-to-end tests for success, invalid input, `401`/`403` and `404`.
- The end-to-end suite runs one file at a time because the files share a database.

### Client in this project

- Plain JavaScript with React 19, Vite and React Router. It has no TypeScript; the NestJS and Prisma guidance does not apply to it.
- Commands, from `client/`: `npm ci`, `npm run dev` (port 5173), `npm run lint`, `npm test` (Vitest and Testing Library), `npm run build`. Run lint, tests and build before reporting a client change as done.
- GET requests go through `useFetch`, which cancels superseded requests. Handle its loading and error states wherever it is used.
- For an endpoint that needs a login, pass the token from `useToken` to `useFetch(path, { token })` or `sendJson(method, path, body, token)`. A path of `null` makes no request. The token carries no role, so read it from `useProfile`, and treat that as presentation only: the API enforces roles.
- Read the token with `useToken` and change it with `saveToken` or `clearToken`, all from `auth.js`, so the navbar and `ProtectedRoute` update. `useToken` treats an expired token as absent, but the browser cannot verify one, so `ProtectedRoute` is not a security boundary.
- `HomePage` holds the filter state. A change of search, genre or sort returns to page 1.
- Sort and filter in the API, never in the browser: the client only has one page of books.
- Show a skeleton from `components/Skeleton.jsx` while loading, shaped like what will replace it, with the status text kept for screen readers.
- Keep callbacks passed to `SearchBar` stable (`useCallback`), or its debounce timer restarts on every render.
- `GET /books` takes `genreId`, `search`, `sortBy` (`title` or `author`), `page` and `limit`, and returns `{ data, meta }`, 10 books a page; `GET /genres` returns an array.
- Styling is plain CSS in `src/index.css`. Books are drawn as library catalog cards.

### CI/CD in this project

- `.github/workflows/ci.yml` runs on pull requests and pushes to `main`. The API job runs lint, type check, unit tests, migrations, schema drift check, end-to-end tests, build and audit. The client job runs lint, tests, build and audit.
- Each job sets its app's folder as `working-directory`, and that folder's `package-lock.json` as `cache-dependency-path`.
- Run `npx prisma generate` before type checking.
- The tests generate their own `JWT_SECRET`. Any other job that starts the app needs one of at least 32 characters.
- Use `postgres:17` for CI databases, matching the README. The CI database uses trust authentication, so the workflow holds no password and needs no repository secrets.
- Do not add an advisory to `api/audit-ci.jsonc` without recording why it cannot be fixed. Prefer upgrading.
- `.gitignore` ignores every `.env.*` except `.env.example`, so `.env.test` is not committed.

---

## Skill: NestJS Development Patterns

Production-grade NestJS patterns for modular TypeScript backends.

### When to Activate

- Building NestJS APIs or services
- Structuring modules, controllers, and providers
- Adding DTO validation, guards, interceptors, or exception filters
- Configuring environment-aware settings and database integrations
- Testing NestJS units or HTTP endpoints

### Project Structure

```
src/
├── app.module.ts
├── main.ts
├── common/
│   ├── filters/
│   ├── guards/
│   ├── interceptors/
│   └── pipes/
├── config/
│   ├── configuration.ts
│   └── validation.ts
├── modules/
│   ├── auth/
│   │   ├── auth.controller.ts
│   │   ├── auth.module.ts
│   │   ├── auth.service.ts
│   │   ├── dto/
│   │   ├── guards/
│   │   └── strategies/
│   └── users/
│       ├── dto/
│       ├── entities/
│       ├── users.controller.ts
│       ├── users.module.ts
│       └── users.service.ts
└── prisma/ or database/
```

- Keep domain code inside feature modules.
- Put cross-cutting filters, decorators, guards, and interceptors in `common/`.
- Keep DTOs close to the module that owns them.

### Bootstrap and Global Validation

```ts
async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));
  app.useGlobalFilters(new HttpExceptionFilter());

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
```

- Always enable `whitelist` and `forbidNonWhitelisted` on public APIs.
- Prefer one global validation pipe instead of repeating validation config per route.

### Modules, Controllers, and Providers

```ts
@Module({
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get(':id')
  getById(@Param('id', ParseUUIDPipe) id: string) {
    return this.usersService.getById(id);
  }

  @Post()
  create(@Body() dto: CreateUserDto) {
    return this.usersService.create(dto);
  }
}

@Injectable()
export class UsersService {
  constructor(private readonly usersRepo: UsersRepository) {}

  async create(dto: CreateUserDto) {
    return this.usersRepo.create(dto);
  }
}
```

- Controllers should stay thin: parse HTTP input, call a provider, return response DTOs.
- Put business logic in injectable services, not controllers.
- Export only the providers other modules genuinely need.

> Project note: IDs here are cuids, so do not use `ParseUUIDPipe` on them.

### DTOs and Validation

```ts
export class CreateUserDto {
  @IsEmail()
  email!: string;

  @IsString()
  @Length(2, 80)
  name!: string;

  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;
}
```

- Validate every request DTO with `class-validator`.
- Use dedicated response DTOs or serializers instead of returning ORM entities directly.
- Avoid leaking internal fields such as password hashes, tokens, or audit columns.

### Auth, Guards, and Request Context

```ts
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@Get('admin/report')
getAdminReport(@Req() req: AuthenticatedRequest) {
  return this.reportService.getForUser(req.user.id);
}
```

- Keep auth strategies and guards module-local unless they are truly shared.
- Encode coarse access rules in guards, then do resource-specific authorization in services.
- Prefer explicit request types for authenticated request objects.

### Exception Filters and Error Shape

```ts
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const request = host.switchToHttp().getRequest<Request>();

    if (exception instanceof HttpException) {
      return response.status(exception.getStatus()).json({
        path: request.url,
        error: exception.getResponse(),
      });
    }

    return response.status(500).json({
      path: request.url,
      error: 'Internal server error',
    });
  }
}
```

- Keep one consistent error envelope across the API.
- Throw framework exceptions for expected client errors; log and wrap unexpected failures centrally.

### Config and Environment Validation

```ts
ConfigModule.forRoot({
  isGlobal: true,
  load: [configuration],
  validate: validateEnv,
});
```

- Validate env at boot, not lazily at first request.
- Keep config access behind typed helpers or config services.
- Split dev/staging/prod concerns in config factories instead of branching throughout feature code.

### Persistence and Transactions

- Keep repository / ORM code behind providers that speak domain language.
- For Prisma or TypeORM, isolate transactional workflows in services that own the unit of work.
- Do not let controllers coordinate multi-step writes directly.

### Testing

```ts
describe('UsersController', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [UsersModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });
});
```

- Unit test providers in isolation with mocked dependencies.
- Add request-level tests for guards, validation pipes, and exception filters.
- Reuse the same global pipes/filters in tests that you use in production.

### Production Defaults

- Enable structured logging and request correlation ids.
- Terminate on invalid env/config instead of booting partially.
- Prefer async provider initialization for DB/cache clients with explicit health checks.
- Keep background jobs and event consumers in their own modules, not inside HTTP controllers.
- Make rate limiting, auth, and audit logging explicit for public endpoints.

---

## Skill: Prisma Patterns

Production patterns and non-obvious traps for Prisma ORM in TypeScript backends.

Check your version before applying patterns. The Prisma API surface has evolved across major releases:

```bash
npx prisma --version
```

Notable API differences across versions:

- `relationJoins` can load relations via JOIN rather than separate queries, but may cause row explosion on large 1:N relations or deep `include` — benchmark both approaches
- `omit` field modifier and `prisma.$extends` Client Extensions API were added
- Newer installs: the package may be named `prisma` instead of `@prisma/client`; `PrismaClient` may require a driver adapter (e.g. `@prisma/adapter-pg`); `datasource.url` may live in `prisma.config.ts` instead of `schema.prisma`
- CLI commands (`migrate dev`, `migrate deploy`, `generate`) are unchanged across versions

### When to Activate

- Designing or modifying Prisma schema models and relations
- Writing queries, transactions, or pagination logic
- Using `updateMany`, `deleteMany`, or any bulk operation
- Running or planning database migrations
- Deploying to serverless environments (Vercel, Lambda, Cloudflare Workers)
- Implementing soft delete or multi-tenant row filtering

### Core Concepts

#### ID Strategy

| Strategy | Use When | Avoid When |
| --- | --- | --- |
| `@default(cuid())` | Default choice — URL-safe, sortable, no collisions | Sequential IDs needed for external systems |
| `@default(uuid())` | Interoperability with non-Prisma systems required | High-write tables (random UUIDs fragment B-tree indexes) |
| `@default(autoincrement())` | Internal join tables, audit logs | Public-facing IDs (exposes record count) |

#### Schema Defaults

```prisma
model User {
  id        String    @id @default(cuid())
  email     String    @unique  // @unique already creates an index — no @@index needed
  name      String
  role      Role      @default(USER)
  posts     Post[]
  createdAt DateTime  @default(now())
  updatedAt DateTime  @updatedAt
  deletedAt DateTime?

  @@index([createdAt])
  @@index([deletedAt, createdAt]) // composite for soft-delete + sort queries
}
```

- Add `@@index` on every foreign key and column used in `WHERE` or `ORDER BY`.
- Declare `deletedAt DateTime?` upfront when soft delete is a foreseeable requirement — adding it later requires a migration on a live table.
- `updatedAt @updatedAt` is set automatically by Prisma on `update` and `upsert` only (see Anti-Patterns for bulk update trap).

#### `include` vs `select`

| | `include` | `select` |
| --- | --- | --- |
| Returns | All scalar fields + specified relations | Only specified fields |
| Use when | You need most fields plus a relation | Hot paths, large tables, avoiding over-fetch |
| Performance | May over-fetch on wide tables | Minimal payload, faster on large datasets |
| Prisma 5 note | Uses JOIN by default (`relationJoins`) | Same |

```ts
// include — all columns + relation
const user = await prisma.user.findUnique({
  where: { id },
  include: { posts: { select: { id: true, title: true } } },
});

// select — explicit allowlist
const user = await prisma.user.findUnique({
  where: { id },
  select: { id: true, email: true, name: true },
});
```

Never return raw Prisma entities from API responses — map to response DTOs to control exposed fields:

```ts
// BAD: leaks passwordHash, deletedAt, internal fields
return await prisma.user.findUniqueOrThrow({ where: { id } });

// GOOD: explicit DTO mapping
const user = await prisma.user.findUniqueOrThrow({ where: { id } });
return { id: user.id, name: user.name, email: user.email };
```

#### Transaction Form Selection

| Situation | Use |
| --- | --- |
| Independent operations, no inter-dependency | Array form |
| Later step depends on earlier result | Interactive form |
| External calls (email, HTTP) involved | Outside transaction entirely |

```ts
// Array form — batched in one round trip
const [user, post] = await prisma.$transaction([
  prisma.user.update({ where: { id }, data: { name } }),
  prisma.post.create({ data: { title, authorId: id } }),
]);

// Interactive form — use tx client only, never the outer prisma client
const post = await prisma.$transaction(async (tx) => {
  const user = await tx.user.findUniqueOrThrow({ where: { id } });
  if (user.role !== 'ADMIN') throw new Error('Forbidden');
  return tx.post.create({ data: { title, authorId: user.id } });
});
```

#### PrismaClient Singleton

Each `PrismaClient` instance opens its own connection pool. Instantiate once.

```ts
// lib/prisma.ts

// Option A — adapter-based initialization (required by newer Prisma installs)
import { PrismaClient } from '@prisma/client'; // or the generated client path for your setup
import { PrismaPg } from '@prisma/adapter-pg';

function createPrismaClient() {
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL!,
  });
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === 'development' ? ['query', 'error'] : ['error'],
  });
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

// Option B — direct initialization (older installs, no adapter needed)
// import { PrismaClient } from '@prisma/client';
// export const prisma = globalForPrisma.prisma ?? new PrismaClient({ ... });
```

Use Option A if your Prisma install requires an `adapter` argument in the `PrismaClient` constructor. Use Option B if `new PrismaClient()` works without arguments. Let the compiler tell you which is correct.

The `globalThis` pattern prevents duplicate instances during hot reload (Next.js, nodemon, ts-node-dev).

#### N+1 Problem

Loading relations inside a loop issues one query per row.

```ts
// BAD: N+1 — one extra query per user
const users = await prisma.user.findMany();
for (const user of users) {
  const posts = await prisma.post.findMany({ where: { authorId: user.id } });
}

// GOOD: single query
const users = await prisma.user.findMany({ include: { posts: true } });
```

With Prisma 5+ `relationJoins`, the `include` form uses a single JOIN. On large 1:N sets this may increase result set size — benchmark both approaches if the relation can return many rows per parent.

### Code Examples

#### Cursor Pagination (preferred for feeds and large datasets)

```ts
async function getPosts(cursor?: string, limit = 20) {
  const items = await prisma.post.findMany({
    where: { published: true },
    orderBy: [
      { createdAt: 'desc' },
      { id: 'desc' }, // secondary sort prevents unstable pagination on duplicate timestamps
    ],
    take: limit + 1,
    ...(cursor && { cursor: { id: cursor }, skip: 1 }),
  });

  const hasNextPage = items.length > limit;
  if (hasNextPage) items.pop();

  return { items, nextCursor: hasNextPage ? items[items.length - 1].id : null };
}
```

Fetch `limit + 1` and pop — canonical way to detect `hasNextPage` without an extra count query. Always include a unique field (e.g. `id`) as a secondary `orderBy` to prevent unstable pagination when multiple rows share the same timestamp. Use offset pagination only when users need to jump to arbitrary pages (admin tables).

#### Soft Delete

```ts
// Always filter explicitly — do not rely on middleware (hides behavior, hard to debug)
const activeUsers = await prisma.user.findMany({ where: { deletedAt: null } });

await prisma.user.update({ where: { id }, data: { deletedAt: new Date() } });
await prisma.user.update({ where: { id }, data: { deletedAt: null } }); // restore
```

#### Error Handling

```ts
import { Prisma } from '@prisma/client'; // or the generated client path for your setup

try {
  await prisma.user.create({ data: { email } });
} catch (e) {
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === 'P2002') throw new ConflictError('Email already exists');
    if (e.code === 'P2025') throw new NotFoundError('Record not found');
    if (e.code === 'P2003') throw new BadRequestError('Referenced record does not exist');
  }
  throw e;
}
```

Common codes: `P2002` unique violation · `P2025` not found · `P2003` foreign key violation.

Catch at the service boundary and translate to domain errors. Never expose raw Prisma messages to API consumers.

#### Connection Pool — Serverless

Embed connection params directly in `DATABASE_URL` — string concatenation breaks if the URL already has query parameters (e.g. `?schema=public`):

```bash
# .env — preferred: embed params in the URL
DATABASE_URL="postgresql://user:pass@host/db?connection_limit=1&pool_timeout=20"

# With an external pooler (PgBouncer, Supabase pooler)
DATABASE_URL="postgresql://user:pass@host/db?pgbouncer=true&connection_limit=1"
```

```ts
// Vercel, AWS Lambda, and similar serverless runtimes:
// cap pool to 1 per instance; connection_limit and pool_timeout controlled via DATABASE_URL

// Adapter-based setup (if your Prisma install requires an adapter):
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

// Direct setup (if your Prisma install does not require an adapter):
// const prisma = new PrismaClient();
```

### Anti-Patterns

#### `updateMany` returns a count, not records

```ts
// BAD: result is { count: 2 } — users[0] is undefined
const users = await prisma.user.updateMany({ where: { role: 'GUEST' }, data: { role: 'USER' } });

// GOOD: capture IDs first, then update, then fetch only the affected rows
const targets = await prisma.user.findMany({
  where: { role: 'GUEST' },
  select: { id: true },
});
const ids = targets.map((u) => u.id);
await prisma.user.updateMany({ where: { id: { in: ids } }, data: { role: 'USER' } });
const updated = await prisma.user.findMany({ where: { id: { in: ids } } });
```

Same applies to `deleteMany` — returns `{ count: n }`, never the deleted rows.

#### `$transaction` interactive form times out after 5 seconds

```ts
// BAD: external call inside transaction exceeds 5s default → "Transaction already closed"
await prisma.$transaction(async (tx) => {
  const user = await tx.user.findUniqueOrThrow({ where: { id } });
  await sendWelcomeEmail(user.email); // external call
  await tx.user.update({ where: { id }, data: { emailSent: true } });
});

// GOOD: external calls outside the transaction
const user = await prisma.user.findUniqueOrThrow({ where: { id } });
await sendWelcomeEmail(user.email);
await prisma.user.update({ where: { id }, data: { emailSent: true } });

// Only raise timeout when bulk processing genuinely needs it
await prisma.$transaction(async (tx) => { ... }, { timeout: 30_000 });
```

#### `migrate dev` can reset the database

`migrate dev` detects schema drift and may prompt to reset the DB, dropping all data.

```bash
# NEVER on shared dev, staging, or production
npx prisma migrate dev --name add_column

# Safe everywhere except local solo dev
npx prisma migrate deploy

# Check drift without applying
npx prisma migrate diff \
  --from-migrations ./prisma/migrations \
  --to-schema-datamodel ./prisma/schema.prisma \
  --shadow-database-url "$SHADOW_DATABASE_URL"
```

#### Manually editing a migration file breaks future deploys

Prisma checksums every migration file. Editing after apply causes `P3006` checksum mismatch on every environment where the original already ran. Create a new migration instead.

#### Breaking schema changes require multi-step migration

Adding `NOT NULL` to an existing column or renaming a column in one migration will lock the table or drop data. Use expand-and-contract:

```bash
# Step 1: create migration locally, then deploy
npx prisma migrate dev --name add_new_column   # local only
npx prisma migrate deploy                       # staging / production
```

```ts
// Step 2: backfill data (run in a script or migration job, not in the shell)
await prisma.user.updateMany({ data: { newColumn: derivedValue } });
```

```bash
# Step 3: create the NOT NULL constraint migration locally, then deploy
npx prisma migrate dev --name make_new_column_required  # local only
npx prisma migrate deploy                               # staging / production
```

#### `@updatedAt` does not fire on `updateMany`

`@updatedAt` is set automatically only on `update` and `upsert`. Bulk writes leave it stale.

```ts
// BAD: updatedAt stays at its old value
await prisma.post.updateMany({ where: { authorId }, data: { published: true } });

// GOOD
await prisma.post.updateMany({
  where: { authorId },
  data: { published: true, updatedAt: new Date() },
});
```

#### Soft delete + `findUniqueOrThrow` leaks deleted records

`findUniqueOrThrow` throws `P2025` only when the row does not exist in the DB. Soft-deleted rows still exist and are returned without error.

`findUniqueOrThrow` requires a unique constraint field in `where` — adding `deletedAt: null` alongside `id` breaks the type because `{ id, deletedAt }` is not a compound unique constraint. Use `findFirstOrThrow` instead.

```ts
// BAD: returns soft-deleted user
const user = await prisma.user.findUniqueOrThrow({ where: { id } });

// BAD: Prisma type error — { id, deletedAt } is not a unique constraint
const user = await prisma.user.findUniqueOrThrow({ where: { id, deletedAt: null } });

// GOOD: findFirstOrThrow supports arbitrary where conditions
const user = await prisma.user.findFirstOrThrow({ where: { id, deletedAt: null } });
```

#### `deleteMany` without `where` deletes every row

```ts
// BAD: silently wipes the table
await prisma.post.deleteMany();

// GOOD
await prisma.post.deleteMany({ where: { authorId: userId } });
```

### Best Practices

| Rule | Reason |
| --- | --- |
| `migrate deploy` in CI/CD, `migrate dev` only locally | `migrate dev` can reset the DB on drift |
| Map entities to response DTOs | Prevents leaking internal fields |
| Catch `PrismaClientKnownRequestError` at service boundary | Translate to domain errors |
| Prefer `*OrThrow` methods over manual null checks | Throws `P2025` automatically; use `findFirstOrThrow` when filtering non-unique fields |
| `connection_limit=1` + external pooler in serverless | Prevents connection exhaustion |
| Always provide `where` on `deleteMany` | Prevents accidental table wipe |
| Set `updatedAt: new Date()` manually in `updateMany` | `@updatedAt` skips bulk writes |

### Related Skills

- `nestjs-patterns` — NestJS service layer that integrates Prisma
- `postgres-patterns` — PostgreSQL-level indexing and connection tuning
- `database-migrations` — multi-step migration planning for production
- `backend-patterns` — general API and service layer design

---

## Skill: CI/CD and Automation

### Overview

Automate quality gates so that no change reaches production without passing tests, lint, type checking, and build. CI/CD is the enforcement mechanism for every other skill — it catches what humans and agents miss, and it does so consistently on every single change.

**Shift Left:** Catch problems as early in the pipeline as possible. A bug caught in linting costs minutes; the same bug caught in production costs hours. Move checks upstream — static analysis before tests, tests before staging, staging before production.

**Faster is Safer:** Smaller batches and more frequent releases reduce risk, not increase it. A deployment with 3 changes is easier to debug than one with 30. Frequent releases build confidence in the release process itself.

### When to Use

- Setting up a new project's CI pipeline
- Adding or modifying automated checks
- Configuring deployment pipelines
- When a change should trigger automated verification
- Debugging CI failures

### The Quality Gate Pipeline

Every change goes through these gates before merge:

```
Pull Request Opened
    │
    ▼
┌─────────────────┐
│   LINT CHECK     │  eslint, prettier
│   ↓ pass         │
│   TYPE CHECK     │  tsc --noEmit
│   ↓ pass         │
│   UNIT TESTS     │  jest/vitest
│   ↓ pass         │
│   BUILD          │  npm run build
│   ↓ pass         │
│   INTEGRATION    │  API/DB tests
│   ↓ pass         │
│   E2E (optional) │  Playwright/Cypress
│   ↓ pass         │
│   SECURITY AUDIT │  npm audit
│   ↓ pass         │
│   BUNDLE SIZE    │  bundlesize check
└─────────────────┘
    │
    ▼
  Ready for review
```

No gate can be skipped. If lint fails, fix lint — don't disable the rule. If a test fails, fix the code — don't skip the test.

### GitHub Actions Configuration

#### Basic CI Pipeline

```yaml
# .github/workflows/ci.yml
name: CI

on:
  pull_request:
    branches: [main]
  push:
    branches: [main]

jobs:
  quality:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Lint
        run: npm run lint

      - name: Type check
        run: npx tsc --noEmit

      - name: Test
        run: npm test -- --coverage

      - name: Build
        run: npm run build

      - name: Security audit
        run: npm audit --audit-level=high
```

#### With Database Integration Tests

```yaml
  integration:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16
        env:
          POSTGRES_DB: testdb
          POSTGRES_USER: ci_user
          POSTGRES_PASSWORD: ${{ secrets.CI_DB_PASSWORD }}
        ports:
          - 5432:5432
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: 'npm'
      - run: npm ci
      - name: Run migrations
        run: npx prisma migrate deploy
        env:
          DATABASE_URL: postgresql://ci_user:${{ secrets.CI_DB_PASSWORD }}@localhost:5432/testdb
      - name: Integration tests
        run: npm run test:integration
        env:
          DATABASE_URL: postgresql://ci_user:${{ secrets.CI_DB_PASSWORD }}@localhost:5432/testdb
```

Note: Even for CI-only test databases, use GitHub Secrets for credentials rather than hardcoding values. This builds good habits and prevents accidental reuse of test credentials in other contexts.

#### E2E Tests

```yaml
  e2e:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: 'npm'
      - run: npm ci
      - name: Install Playwright
        run: npx playwright install --with-deps chromium
      - name: Build
        run: npm run build
      - name: Run E2E tests
        run: npx playwright test
      - uses: actions/upload-artifact@v4
        if: failure()
        with:
          name: playwright-report
          path: playwright-report/
```

### Feeding CI Failures Back to Agents

The power of CI with AI agents is the feedback loop. When CI fails:

```
CI fails
    │
    ▼
Copy the failure output
    │
    ▼
Feed it to the agent:
"The CI pipeline failed with this error:
[paste specific error]
Fix the issue and verify locally before pushing again."
    │
    ▼
Agent fixes → pushes → CI runs again
```

Key patterns:

- Lint failure → Agent runs `npm run lint -- --fix` and commits
- Type error → Agent reads the error location and fixes the type
- Test failure → Agent follows debugging-and-error-recovery skill
- Build error → Agent checks config and dependencies

### Deployment Strategies

#### Preview Deployments

Every PR gets a preview deployment for manual testing:

```yaml
# Deploy preview on PR (Vercel/Netlify/etc.)
deploy-preview:
  runs-on: ubuntu-latest
  if: github.event_name == 'pull_request'
  steps:
    - uses: actions/checkout@v4
    - name: Deploy preview
      run: npx vercel --token=${{ secrets.VERCEL_TOKEN }}
```

#### Feature Flags

Feature flags decouple deployment from release. Deploy incomplete or risky features behind flags so you can:

- **Ship code without enabling it.** Merge to main early, enable when ready.
- **Roll back without redeploying.** Disable the flag instead of reverting code.
- **Canary new features.** Enable for 1% of users, then 10%, then 100%.
- **Run A/B tests.** Compare behavior with and without the feature.

```ts
// Simple feature flag pattern
if (featureFlags.isEnabled('new-checkout-flow', { userId })) {
  return renderNewCheckout();
}
return renderLegacyCheckout();
```

**Flag lifecycle:** Create → Enable for testing → Canary → Full rollout → Remove the flag and dead code. Flags that live forever become technical debt — set a cleanup date when you create them.

#### Staged Rollouts

```
PR merged to main
    │
    ▼
  Staging deployment (auto)
    │ Manual verification
    ▼
  Production deployment (manual trigger or auto after staging)
    │
    ▼
  Monitor for errors (15-minute window)
    │
    ├── Errors detected → Rollback
    └── Clean → Done
```

#### Rollback Plan

Every deployment should be reversible:

```yaml
# Manual rollback workflow
name: Rollback
on:
  workflow_dispatch:
    inputs:
      version:
        description: 'Version to rollback to'
        required: true

jobs:
  rollback:
    runs-on: ubuntu-latest
    steps:
      - name: Rollback deployment
        env:
          VERSION: ${{ inputs.version }}
        run: |
          # Deploy the specified previous version. Pass the input through env,
          # never interpolate it into the script (shell injection).
          npx vercel rollback "$VERSION"
```

### Environment Management

```
.env.example       → Committed (template for developers)
.env                → NOT committed (local development)
.env.test           → Committed (test environment, no real secrets)
CI secrets          → Stored in GitHub Secrets / vault
Production secrets  → Stored in deployment platform / vault
```

CI should never have production secrets. Use separate secrets for CI testing.

### Automation Beyond CI

#### Dependabot / Renovate

```yaml
# .github/dependabot.yml
version: 2
updates:
  - package-ecosystem: npm
    directory: /
    schedule:
      interval: weekly
    open-pull-requests-limit: 5
```

> Project note: `package.json` is in `api/`, so use `directory: /api`.

#### Build Cop Role

Designate someone responsible for keeping CI green. When the build breaks, the Build Cop's job is to fix or revert — not the person whose change caused the break. This prevents broken builds from accumulating while everyone assumes someone else will fix it.

#### PR Checks

- **Required reviews:** At least 1 approval before merge
- **Required status checks:** CI must pass before merge
- **Branch protection:** No force-pushes to main
- **Auto-merge:** If all checks pass and approved, merge automatically

### CI Optimization

When the pipeline exceeds 10 minutes, apply these strategies in order of impact:

```
Slow CI pipeline?
├── Cache dependencies
│   └── Use the setup-node cache option (or actions/cache) for the package manager cache, not node_modules
├── Run jobs in parallel
│   └── Split lint, typecheck, test, build into separate parallel jobs
├── Only run what changed
│   └── Use path filters to skip unrelated jobs (e.g., skip e2e for docs-only PRs)
├── Use matrix builds
│   └── Shard test suites across multiple runners
├── Optimize the test suite
│   └── Remove slow tests from the critical path, run them on a schedule instead
└── Use larger runners
    └── GitHub-hosted larger runners or self-hosted for CPU-heavy builds
```

Example: caching and parallelism

```yaml
jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '22', cache: 'npm' }
      - run: npm ci
      - run: npm run lint

  typecheck:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '22', cache: 'npm' }
      - run: npm ci
      - run: npx tsc --noEmit

  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '22', cache: 'npm' }
      - run: npm ci
      - run: npm test -- --coverage
```

### Common Rationalizations

| Rationalization | Reality |
| --- | --- |
| "CI is too slow" | Optimize the pipeline (see CI Optimization above), don't skip it. A 5-minute pipeline prevents hours of debugging. |
| "This change is trivial, skip CI" | Trivial changes break builds. CI is fast for trivial changes anyway. |
| "The test is flaky, just re-run" | Flaky tests mask real bugs and waste everyone's time. Fix the flakiness. |
| "We'll add CI later" | Projects without CI accumulate broken states. Set it up on day one. |
| "Manual testing is enough" | Manual testing doesn't scale and isn't repeatable. Automate what you can. |

### Red Flags

- No CI pipeline in the project
- CI failures ignored or silenced
- Tests disabled in CI to make the pipeline pass
- Production deploys without staging verification
- No rollback mechanism
- Secrets stored in code or CI config files (not secrets manager)
- Long CI times with no optimization effort

### Verification

After setting up or modifying CI:

- [ ] All quality gates are present (lint, types, tests, build, audit)
- [ ] Pipeline runs on every PR and push to main
- [ ] Failures block merge (branch protection configured)
- [ ] CI results feed back into the development loop
- [ ] Secrets are stored in the secrets manager, not in code
- [ ] Deployment has a rollback mechanism
- [ ] Pipeline runs in under 10 minutes for the test suite
