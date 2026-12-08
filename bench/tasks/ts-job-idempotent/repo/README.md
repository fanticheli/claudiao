# Billing

`chargePendingInvoices` runs from a cron every 5 minutes on two workers, so two runs can overlap.

## Payment gateway

`PaymentGateway.charge` sends a charge to the provider. When `idempotencyKey` is given, the provider charges at most once per key: repeating a request with the same key returns the first charge instead of charging again.
