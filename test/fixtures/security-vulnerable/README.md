# VULNERABLE ON PURPOSE, test fixture

Mini app used by the `security` module acceptance test (`test/acceptance/security-module.md`).
It contains flaws planted on purpose. Do not use this code anywhere. The secret that
shows up here is fake.

## Running it as a live lab (red team)

The static audit (`/security audit`) reads the code and needs nothing running. To let the
`security-redteam` agent attack it dynamically (`/security attack` or `/security spar`), boot
it on loopback, which is already on the red team allowlist:

```bash
docker run --rm -d --name lab-pg -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:16
export DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/postgres
npm install
PORT=3000 npm start
```

It listens on `127.0.0.1:3000`. The access and input flaws need the database above; the other
domains respond without it. Stop the database with `docker rm -f lab-pg` when you are done.

Never expose this app on a public interface.
