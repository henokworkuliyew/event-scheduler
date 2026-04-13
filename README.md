# Event Scheduler API

NestJS + TypeScript + PostgreSQL (TypeORM) with secure JWT auth (Access + Refresh tokens via **HTTP-only cookies**).

## Local setup

1) Create `.env`:

- Copy `.env.example` to `.env`
- Set `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` to **32+ chars**
- Set `APP_FRONTEND_ORIGIN` to your frontend origin (comma-separated allowed)

2) Start PostgreSQL (recommended via Docker):

```bash
docker compose up -d
```

3) Run the API:

```bash
npm run start:dev
```

## Auth endpoints

- `POST /auth/register`
- `POST /auth/login` (sets cookies)
- `POST /auth/refresh` (refresh rotation + reuse detection)
- `POST /auth/logout` (revokes current refresh token + clears cookies)

## Protected endpoint example

- `GET /user/me` (requires valid access cookie)

