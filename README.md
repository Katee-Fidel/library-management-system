# Library Management System

This project is a REST API for a book catalog, with a React [web client](#web-client) for browsing it. It stores user accounts with patron or librarian roles, classifies each book under one genre, and records users' reviews of books. Users register, log in and read their own profile, anyone can browse genres and books, and librarians manage them. Signed-in users ask to borrow books and book study spaces; librarians approve loans, record returns, charge fines for late ones, and see every booking. Reviews are stored but have no endpoints yet.

## Architecture

| Layer | What it does |
| --- | --- |
| NestJS | Serves the auth, genre, book, borrow request, space and booking endpoints, validates request bodies and queries, and manages `PrismaService` through dependency injection. The service connects during startup and disconnects during shutdown. |
| Prisma ORM | Reads the models in `api/prisma/schema.prisma`, generates a typed client, and applies versioned SQL migrations. |
| PostgreSQL | Stores the catalog and enforces foreign keys, uniqueness, allowed role values, and the review rating range. |
| Seed script | Loads four genres, 16 books and four bookable spaces in one transaction. Rerunning the seed updates the same sample records. |

## Setup

Install Node.js 20.19+, 22.12+, or 24.x, with npm, and create a dedicated PostgreSQL database. The examples below use PowerShell, starting from the repository root. Run every `npm` and `npx` command from the `api` folder, which holds `package.json` and `package-lock.json`. `npm ci` fails if you run it from the repository root.

```powershell
Set-Location api
npm ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Open `api/.env` and set `DATABASE_URL` and `JWT_SECRET`. Git ignores this file.

`JWT_SECRET` signs login tokens. It must be at least 32 characters, or the app will not start. If your `.env` predates it, add the line yourself. Generate a value with:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

- **Local PostgreSQL.** Connect to your PostgreSQL 17 instance in pgAdmin or `psql` and create a database named `library_management`. Use `postgresql://USER:PASSWORD@127.0.0.1:5432/library_management?schema=public`, replacing the role and password with your local login. `5432` is the default port; change it if your server uses another. Percent-encode special characters in the password, such as `@` as `%40`.
- **Hosted PostgreSQL.** For Supabase, open the project dashboard's **Connect** dialog and copy the Session pooler connection string on port `5432`. Save it as `DATABASE_URL` in `api/.env`. This works over IPv4 for Prisma migrations. Keep the provider's TLS options in the URL and never commit the environment file.

```powershell
npm run db:migrate
npm run build
npm run db:seed
npm start
```

The migrations create the tables and constraints. The build generates the Prisma Client and compiles the NestJS application. The seed adds the sample catalog. NestJS connects to the database on startup and listens for HTTP on port 3000 by default. Open Prisma Studio from another terminal in `api` to browse the catalog.

```powershell
npx prisma studio
```

## API

| Endpoint | Access | Notes |
| --- | --- | --- |
| `POST /auth/register` | Public | Body: `email`, `name`, `password` (8 characters or more, at most 72 bytes). Returns the new user and an `accessToken`. New users are always patrons. |
| `POST /auth/login` | Public | Body: `email`, `password`. Returns `accessToken`, valid for one hour. |
| `GET /users/profile` | Signed in | Returns the caller's `id`, `email`, `name` and `role`. |
| `GET /genres`, `GET /genres/:id` | Public | |
| `POST /genres`, `PATCH /genres/:id`, `DELETE /genres/:id` | Librarian | Body: `name`. A genre that still has books cannot be deleted. |
| `GET /books` | Public | Optional query: `genreId`, `search` (title or author, any case), `sortBy` (`title`, the default, or `author`), `page` (default 1), `limit` (default 10, maximum 100). Returns `data` and `meta`. |
| `GET /books/:id` | Public | |
| `POST /books` | Librarian | Body: `title`, `author`, `isbn`, `totalCopies`, `genreId`, all required. |
| `PATCH /books/:id` | Librarian | Any subset of the create fields. |
| `DELETE /books/:id` | Librarian | Also deletes the book's reviews. A book that has borrow requests cannot be deleted (`409`), so loans and fines are kept. |
| `POST /borrow-requests` | Signed in | Body: `bookId`. The requester is the caller and the status starts as `PENDING`. `409` while the caller already has a `PENDING` or `APPROVED` request for the book. |
| `GET /borrow-requests` | Librarian | Optional query: `status` (`PENDING`, `APPROVED`, `REJECTED` or `RETURNED`), `page` (default 1), `limit` (default 10, maximum 100). Newest first. Returns `data` and `meta`, with each request's book and requester. |
| `PATCH /borrow-requests/:id` | Librarian | Body: `status`, one of `APPROVED`, `REJECTED` or `RETURNED`. See [borrowing and fines](#borrowing-and-fines). |
| `GET /spaces` | Public | The spaces that can be booked, by name. |
| `POST /bookings` | Signed in | Body: `spaceId`, `startTime`, `endTime`. The booker is the caller. See [space bookings](#space-bookings). |
| `GET /bookings` | Librarian | Optional query: `spaceId`, `page` (default 1), `limit` (default 10, maximum 100). Latest start first. Returns `data` and `meta`, with each booking's space and booker. |

Send the token as `Authorization: Bearer <accessToken>`. A missing or invalid token returns `401`, and a patron calling a librarian endpoint gets `403`. CORS is open to all origins.

Passwords are stored as bcrypt hashes. To slow password guessing, register and login each accept 10 requests a minute from one IP address, then return `429` with a `Retry-After` header. The count is held in memory by each running instance. Behind a reverse proxy, set Express `trust proxy`, or every client shares one limit. There are no refresh tokens, logout or password reset.

No endpoint grants the librarian role. To create a librarian, register the user, run `npx prisma studio` in `api`, change that user's `role` to `LIBRARIAN` and save. The change applies from the user's next request.

### Borrowing and fines

A request moves one way: `PENDING` to `APPROVED` or `REJECTED`, and `APPROVED` to `RETURNED`. Any other move returns `409`. `APPROVED` means the book is on loan.

- **Approving** sets `dueDate` 14 days out. It returns `409` when every copy is already on loan, counting the book's `APPROVED` requests against `totalCopies`, and a book with `totalCopies` of 0 can never be approved.
- **Returning** sets `returnedAt` to the server's clock and `fineAmount`. A return on or before the due date costs 0. A late one costs 0.50 for each day or part of a day past it, so one minute late is one day and 24 hours and one minute is two. `fineAmount` is a number, and `null` until the book is returned. The rule is [`calculateFine`](api/src/borrow-requests/fine-calculator.ts), and the 14 days and the 0.50 are constants in [`borrow-requests.service.ts`](api/src/borrow-requests/borrow-requests.service.ts).
- **Two librarians acting at once** cannot both take the last copy, and a second change to the same request is refused with `409` rather than overwriting the first.

The API has no endpoint that lists a patron's own requests, and nothing cancels one.

### Space bookings

`startTime` and `endTime` are ISO 8601 and must name a UTC offset, such as `2030-01-15T10:00:00Z` or `2030-01-15T13:00:00+03:00`, so the server never guesses a time zone. A booking must start in the future, end after it starts, and last at most 8 hours (`400` otherwise). An unknown space returns `404`.

Two bookings of one space conflict when each starts before the other ends, so a booking that begins as another ends is fine. A conflict returns `409`. Simultaneous requests for one slot take turns: exactly one succeeds. A `CANCELLED` booking holds nothing, but no endpoint cancels one yet.

No endpoint creates spaces. `npm run db:seed` adds four; add more in `npx prisma studio`.

[`docs/postman_collection.json`](docs/postman_collection.json) has a request for every endpoint. Import it into Postman and follow the steps in the collection description.

## Web client

The client in `client/` lists books with search, a genre filter, sorting by title or author and pagination, and has a page for each book.

- **Accounts.** `/register` and `/login` post to the API and keep the returned token in `localStorage`. Once the token's one hour has passed, the client treats you as logged out from the next page change or reload, judging by your device's clock. This is a convenience: the browser cannot verify a token, and the API is what rejects an expired or forged one.
- **Reading list.** Books can be added or removed from the catalog and book pages, and the navigation bar shows the count. The list is saved in this browser only, not in your account. `/reading-list` (needs a login) lists it and has a button that sends one borrow request per book. A book leaves the list once its request is accepted; one that is refused, for example because you already have an open request for it, stays with the reason.
- **Space booking.** `/spaces` (needs a login) lists the API's spaces and books the one you choose. The date and times you enter are your own local time and are sent as UTC instants. If the space is taken for part of that time, the form says so.
- **Librarian pages.** `/admin/borrow-requests` and `/admin/bookings` need a librarian account; the navigation bar shows links to them only to one. The first lists requests by status, newest first, with buttons to approve, reject or mark returned, and shows each fine. The second lists bookings, optionally for one space. Because the token carries no role, the client asks `GET /users/profile` who you are. This only decides what to show: a patron who opens these addresses is told the page is for librarians, and the API refuses their requests anyway.

Start the API first, then in a second terminal, from the repository root:

```powershell
Set-Location client
npm ci
npm run dev
```

Open `http://localhost:5173`. `client/.env` sets `VITE_API_URL`, the API's address (`http://localhost:3000`). To use another address on your machine, set it in `client/.env.local`, which git ignores. The client's environment file is committed because everything in it is visible in the browser; never put a secret there.

From `client`, `npm run lint`, `npm test` and `npm run build` check it. CI runs the same, plus an audit.

## Tests and CI

These check the API. Run them from `api`, after `npm ci` and `npx prisma generate`.

| Command | Checks |
| --- | --- |
| `npm run lint` | ESLint |
| `npm run typecheck` | Types, including the tests |
| `npm test` | Unit tests; no database needed |
| `npm run test:e2e` | The HTTP API against a real PostgreSQL database |
| `npm run audit` | No unlisted high or critical dependency advisories |

The end-to-end tests delete data. They run only against a database on `localhost` or `127.0.0.1` with `test` in its name, given in `TEST_DATABASE_URL`, and ignore the one in `.env`. Create an empty database such as `library_test`; the tests apply the migrations themselves.

```powershell
$env:TEST_DATABASE_URL = "postgresql://USER:PASSWORD@127.0.0.1:5432/library_test?schema=public"
npm run test:e2e
```

GitHub Actions runs these checks on every pull request and push to `main`, along with the migrations, a check that they match the schema, and the build. It uses a PostgreSQL 17 service and needs no repository secrets. See [`ci.yml`](.github/workflows/ci.yml).

`api/audit-ci.jsonc` allows two high-severity advisories that reach the project only through the Prisma command-line tool and are fixed only in Prisma 7.

## Schema Decisions

`Book.genreId` references `Genre.id`. A genre can classify many books, and every book has one genre. Storing a genre in a single row gives its name one place to change and lets PostgreSQL reject books whose genre does not exist. Embedding a genre in every book would repeat the name and require updating each copy during a rename. The foreign key also prevents deleting a genre while books still reference it, and its index supports filtering the catalog by genre.

`User.email` is unique and stored in lower case. `User.role` uses the `Role` enum and defaults to `PATRON`. The other allowed value is `LIBRARIAN`, which the API requires for changes to genres and books. `User.passwordHash` holds a bcrypt hash, never the password. It is nullable so that users created before login existed remain valid, though they cannot log in.

`Book.isbn` is unique and stored without hyphens or spaces. It is nullable for books added before ISBNs were recorded, including the seeded ones; the API requires it for new books. `Book.totalCopies` defaults to 1, and a `CHECK` constraint keeps it from going below 0.

`Review` links a user to a book through `userId` and `bookId`, and stores a `rating` with an optional `comment`. A review carries its own data, so it is a model rather than a plain many-to-many link. A unique constraint on `bookId` and `userId` allows one review per user per book. A `CHECK` constraint limits ratings to 1 through 5; it is written in the migration SQL because the Prisma schema cannot express it. Deleting a book or a user also deletes the related reviews, because a review needs both.

`BorrowRequest` links a user to a book and carries what a loan needs: a `status` from the `BorrowStatus` enum, `dueDate` and `returnedAt` (null until they happen) and `fineAmount`. The fine is `DECIMAL(10,2)`, because money should not be a float, and a `CHECK` constraint keeps it at 0 or more. The API sends it as a number. Deleting a user deletes their requests, but a book with requests cannot be deleted (`ON DELETE RESTRICT`), so a loan or a fine never disappears with its book.

`Space` is a bookable room, and `Booking` links a user to a space for a `startTime` to `endTime`, with a `status` from the `BookingStatus` enum. A `CHECK` constraint requires the end to be later than the start. Times are stored as UTC.

Two rules read a count or a range and then write, which is a race when requests overlap: the last copy of a book, and a space's time slot. The services close it by locking the parent row (`SELECT … FOR UPDATE` on the book, or on the space) inside a transaction, so simultaneous requests for one book or space queue up and each sees the last one's result. The end-to-end tests fire 20 to 30 requests at once for each and expect exactly one to succeed. A PostgreSQL exclusion constraint could enforce the booking rule in the database itself, but Prisma's schema cannot express one, so it would live only in migration SQL. I kept the rule in the service, where the tests cover it.

Every table has row-level security enabled with no policies. Supabase can expose the `public` schema through its Data API, and this stops the `anon` and `authenticated` roles from reading or changing rows that way. Prisma connects as the table owner, which row-level security does not restrict, so the role in `DATABASE_URL` must own the tables. A migration that adds a table must enable row-level security on it.

In a document database, a book could embed a genre label and read it directly from the document. With Prisma and PostgreSQL, I modeled the genre as a shared row and made the link explicit so the database can enforce it on every write.
