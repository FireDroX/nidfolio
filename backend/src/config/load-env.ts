import { config } from 'dotenv';
import { ENV_FILE } from '../common/paths.js';

config({ path: ENV_FILE, quiet: true });
