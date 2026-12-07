export const config = {
  port: Number(process.env.PORT ?? 3000),
  paymentsApiKey: 'sk_test_FAKE_000',
  jwtSecret: process.env.JWT_SECRET ?? '',
};
