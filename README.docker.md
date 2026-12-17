# Docker (VPS)

Nginx Proxy Manager reaches this app by container name on the external Docker network `proxy`. The app listens on HTTP port 3000. SSL terminates in NPM. Compose does not publish ports.

## One-time on the VPS

```bash
docker network create proxy
```

Skip that if the network already exists. NPM must be attached to `proxy`.

## Configure

```bash
cp .env.example .env
```

Fill `.env`. `NEXT_PUBLIC_*` values are build args. Changing them requires a rebuild. `DATABASE_URL`, `REVALIDATION_SECRET`, and SMTP vars are runtime only.

## Run

```bash
docker compose up -d --build
```

Container name: `allied247-restoration-web`.

## NPM proxy host

- Domain: `www.allied247-restoration.com`
- Scheme: `http`
- Forward hostname: `allied247-restoration-web`
- Forward port: `3000`
- Request an SSL certificate in NPM
