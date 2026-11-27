import mariadb from 'mariadb';

const [url] = process.argv.slice(2);
if (!url) {
  console.error('sql-date-probe: missing database URL');
  process.exit(1);
}

const parsed = new URL(url);
const connection = await mariadb.createConnection({
  host: parsed.hostname,
  port: Number.parseInt(parsed.port || '3306', 10),
  user: decodeURIComponent(parsed.username),
  password: decodeURIComponent(parsed.password),
  database: decodeURIComponent(parsed.pathname.slice(1)),
  allowPublicKeyRetrieval: true,
});
try {
  await connection.query('CREATE TEMPORARY TABLE sql_date_probe (`d` DATE NOT NULL)');
  await connection.query(
    'INSERT INTO sql_date_probe (`d`) VALUES (?)',
    ['2026-03-01'],
  );
  const rows = await connection.query(
    'SELECT DATE_FORMAT(`d`, "%Y-%m-%d") AS `value` FROM sql_date_probe',
  );
  console.log(
    JSON.stringify({ timezone: process.env.TZ ?? 'system', value: rows[0].value }),
  );
} finally {
  await connection.end();
}
