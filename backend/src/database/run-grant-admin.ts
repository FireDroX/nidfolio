import dataSource from '../config/data-source.js';
import { grantAdmin } from './grant-admin.js';

const [email, ...others] = process.argv.slice(2);

if (!email || others.length > 0) {
  console.error('Usage: admin:grant <e-mail of an existing account>');
  process.exit(1);
}

await dataSource.initialize();
try {
  const granted = await grantAdmin(dataSource, email);
  if (granted === null) {
    console.error('No account has this e-mail address, nothing changed');
    process.exitCode = 1;
  } else {
    const { accountId, alreadyAdmin } = granted;
    console.log(
      alreadyAdmin
        ? `Account ${accountId} is already an administrator`
        : `Account ${accountId} is now an administrator`,
    );
  }
} finally {
  await dataSource.destroy();
}
