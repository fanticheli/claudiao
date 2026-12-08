# Telemetry

claudião can send anonymous usage stats so we know how many installs are active and which versions, commands and modules people use. It is **off by default** and only turns on if you say yes.

## Turning it on and off

```bash
claudiao telemetry status   # on, off, or what blocks it
claudiao telemetry show     # the exact JSON that would be sent
claudiao telemetry on
claudiao telemetry off      # also deletes the install id
```

`claudiao init` asks once, with **No** as the default answer. `install` and `update` never ask.

These always win, whatever the saved choice:

| Variable | Effect |
|---|---|
| `DO_NOT_TRACK=1` | nothing is sent |
| `CLAUDIAO_TELEMETRY=0` | nothing is sent |
| `CI` set | nothing is sent |

## What is sent

One request after each CLI command finishes, with only these fields:

| Field | Example | Notes |
|---|---|---|
| `installId` | `3f2b8c1e-…` | random UUID created when you turn telemetry on, stored in `~/.claudiao/telemetry.json`; not derived from your machine, user, email or git config. Deleting the file or running `telemetry off` drops it |
| `version` | `2.3.0` | claudião version |
| `command` | `hooks install` | command name only, never its arguments |
| `status` | `ok` / `error` | whether the command failed |
| `modules` | `["core","security"]` | active module names |
| `node` | `22` | Node.js major version |
| `platform` | `linux` | `process.platform` |
| `day` | `2026-12-08` | UTC day, no time |

## What is never sent

Paths, file or project names, command arguments, prompts, transcripts, settings content, hostnames, usernames, git data, environment variables and error messages. Hooks never send anything: only the `claudiao` CLI commands do, and the `telemetry` commands themselves are not reported.

## How it behaves

- Fire and forget: 1 second timeout, no retries, nothing queued on disk.
- A failure is silent and never changes the command's exit code. Run with `--verbose` to see it.
- A command that crashes the process before it finishes sends nothing, so `error` counts are a lower bound.

## Server

- A Cloudflare Worker with a D1 database; the code is in [`telemetry-server/`](./telemetry-server) and is not part of the npm package.
- The server rejects any payload with fields beyond the table above.
- It never stores the IP address or user agent. The IP is used only in memory for rate limiting, and request logging is off.
- Raw events are deleted in whole calendar months once they are 12 full months old (so an event is kept for 12 to 13 months), after being rolled up into monthly totals (installs and event counts per version, command, module, platform and Node major) and deleted.
- The totals are public at https://claudiao-telemetry.fanticheli.workers.dev (raw JSON at `/v1/stats`): anyone can see the same numbers we see.
- Events go to `https://claudiao-telemetry.fanticheli.workers.dev/v1/events`.
