// The end-to-end tests delete every row. They run only against a database that is
// on this machine and has "test" in its name, never the one configured in api/.env.
export function testDatabaseUrl(): string {
  const value = process.env.TEST_DATABASE_URL;
  if (!value) {
    throw new Error('Set TEST_DATABASE_URL to a disposable local database, such as library_test.');
  }

  const { hostname, pathname } = new URL(value);
  const database = pathname.slice(1);
  if (!['localhost', '127.0.0.1'].includes(hostname) || !database.includes('test')) {
    throw new Error(
      `Refusing to run: the tests delete data, and "${database}" on "${hostname}" is not a local test database.`,
    );
  }
  return value;
}
