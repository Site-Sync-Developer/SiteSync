process.env.DATABASE_URL ||= 'postgresql://sitesync:sitesync@127.0.0.1:5432/sitesync?schema=public';
process.env.DIRECT_URL ||= process.env.DATABASE_URL;
process.env.JWT_SECRET ||= 'training-test-secret';
