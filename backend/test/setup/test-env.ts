import '../../src/config/load-env.js';

process.env.DB_DATABASE = `${process.env.DB_DATABASE ?? 'nidfolio'}_test`;
process.env.MINIO_BUCKET = `${process.env.MINIO_BUCKET ?? 'nidfolio'}-test`;
