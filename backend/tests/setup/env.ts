// Runs in every test worker before the tests. Fixed values keep tests repeatable.
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-1234';
process.env.BCRYPT_ROUNDS = '4';
process.env.NODE_ENV = 'test';
