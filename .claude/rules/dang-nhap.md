---
paths:
  - 'src/modules/core/{auth,users,rbac,account}/**'
  - 'src/proxy.ts'
  - 'src/server/{permissions,rate-limit}*'
  - 'src/app/api/{login,logout,me,users}/**'
  - 'src/app/**/login/**'
  - 'scripts/create-user.mjs'
---

## Auth flow

**No public self-registration.** Accounts are provisioned by an admin via `POST /api/users`
(or `scripts/create-user.mjs` for the first admin). Then:

1. POST `/api/login` → fetch user → bcrypt verify (constant-ish time even if user missing) → sign JWT → set `session` cookie.
2. `proxy.ts` verifies the cookie on every request; missing/invalid → redirect to `/login` (HTML routes) or 401 (`/api/*` routes).
3. POST `/api/logout` → delete cookie.

### Bootstrap the first admin

```
node scripts/create-user.mjs --email admin@hg.com --password "Str0ngPass!" --role admin --name "Admin"
# or promote an existing user:
node scripts/create-user.mjs --email someone@hg.com --promote --role admin
```

## Security caveats (custom auth)

- `/api/login` has in-memory rate limiting (`src/server/rate-limit.ts`, 5 fails / 15 min per IP+email). Single-instance only — switch to Upstash/Redis if deploying multi-instance/serverless.
- No email verification, password reset, account lockout, or audit log.
- No CSRF token — relying on `sameSite=lax` cookie + JSON-only API. If you ever accept form posts cross-origin, add CSRF.
- Consider switching to Supabase Auth or Auth.js if any of the above matter.

## API quick reference

```
# Sign in (admin-provisioned account)
curl -X POST http://localhost:3000/api/login \
  -H "content-type: application/json" \
  -c cookies.txt \
  -d '{"email":"admin@hg.com","password":"Str0ngPass!"}'

curl http://localhost:3000/api/me -b cookies.txt

# Admin creates a user (no public registration)
curl -X POST http://localhost:3000/api/users -b cookies.txt \
  -H "content-type: application/json" \
  -d '{"email":"nv@hg.com","password":"pass1234","name":"Nhân viên","role":"employee"}'

curl -X POST http://localhost:3000/api/logout -b cookies.txt
```
