import { QueryFailedError } from 'typeorm';

export function queryFailure(): QueryFailedError {
  const query = 'SELECT `id` FROM `portfolios` WHERE `username` = ?';
  const sqlMessage = "Table 'portfolios' doesn't exist";
  return new QueryFailedError(
    query,
    ['private-value'],
    Object.assign(new Error(sqlMessage), {
      code: 'ER_NO_SUCH_TABLE',
      sql: query,
      sqlMessage,
    }),
  );
}
