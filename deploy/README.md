# Oskar Lab production

Production URL: https://oskarlab.dev. Server: `167.235.153.117`.
The frontend repository owns orchestration; each repository owns its image and
GitHub Actions workflow. A push to `main` deploys when `DEPLOY_ENABLED=true`.
Manual runs use Actions → Deploy Oskar Lab → Run workflow. Images are tagged with
the exact commit SHA and transferred over pinned SSH; no registry token is needed.

## Isolation and layout

`/opt/oskar-lab` contains root-owned `compose.yml`, `production.env` (0600),
`images.env`, `bin/`, `backups/` and `releases/`. The Compose project is always
`oskar-lab-production`. Its Postgres 16 instance has its own network, credentials
and `oskar-lab-production_postgres-data` volume. No database or backend port is
published. The platform is available on loopback port 10030 for diagnostics.

Only the platform joins `oskar-lab-edge`. The existing Caddy ingress joins this
network and routes `oskarlab.dev` to `oskar-lab-platform:3000`. Lilsi's services,
database and volumes remain separate. Ports 80/443 and the physical host are
shared; this is application isolation, not a separate VM. Resource limits and
off-server builds keep resource usage bounded. Never run global Docker prune or
`down -v` as part of deployment. Caddy updates must preserve both projects' routes.

Seven independent Next.js processes use one tested workspace image. Shared source
and TypeScript are included because Core & Design generates source documentation
at runtime. All build contexts exclude local environment files and credentials.
ClothLab and its inference integration have been retired.

## GitHub configuration

Both repositories use a `production` environment, repository variables
`DEPLOY_ENABLED=true`, `DEPLOY_HOST=167.235.153.117`, and environment secrets
`DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS` and `DEPLOY_WIREGUARD_CONFIG`. The frontend also needs
`PUBLIC_URL=https://oskarlab.dev` as a repository variable (build-time routing).
The dedicated SSH user `oskar-lab-ci` has no Docker-group access. Its forced
command accepts only `deploy frontend|backend <40-character SHA>` and invokes the
root-owned deployment script through a narrow sudo rule. Deployment credentials
authorize application releases; protect `main` and access to Actions accordingly.
The personal root SSH key is never copied to GitHub.

Workflow changes apply on push. Changes under `deploy/` require explicitly copying
the reviewed files into `/opt/oskar-lab`; workflows cannot overwrite their own
privileged deployment script. Keep installed files and this directory in sync.

## Updates and migrations

The Docker builds run frontend type checks, ESLint, tests and all seven production
builds, or backend tests and the production jar build. The deployment command
serializes both repositories with a server-side lock, loads the image, saves a
compressed Postgres dump before backend updates, and waits for healthy services.
Start backend first on a fresh server, then frontend. The frontend update starts
the platform followed by each product to bound simultaneous startup load.

Flyway runs pending migrations on backend startup; production disables automatic
baselining. Never edit applied migrations. Existing local accounts/logs are not
automatically copied to production. A failed deployment exits with an error and
does not mark the candidate image as the successful release. Inspect container
state: a partially updated release may still be running. Fix forward, or restore
a compatible image after reviewing schema compatibility. There is no automatic
database downgrade. The previous image references are retained in `releases/`.

```sh
cd /opt/oskar-lab
docker compose --env-file production.env --env-file images.env -f compose.yml ps
docker compose --env-file production.env --env-file images.env -f compose.yml logs --tail 100 backend
```

Backups are local pre-migration recovery points, not disaster recovery. Copy them
to independent storage and test restoration before relying on them. Images and
backups are retained; periodically review disk usage and remove only identified,
unused Oskar Lab artifacts. Deployment never deletes shared Docker resources.

## Domain and login

Set Cloudflare DNS `A @ → 167.235.153.117`, initially DNS-only. Caddy obtains TLS
once DNS points here. Do not add an AAAA record without verifying the exact host
IPv6 address; the provided /64 is a network prefix, not a host address.
If enabling Cloudflare proxying later, use Full (strict) TLS.

Credentials login works immediately. Google login is optional: configure a web
OAuth client with redirect URI `https://oskarlab.dev/api/auth/callback/google`,
then set `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` in the server-only env file and
recreate only `platform`. `AUTH_SECRET`, `AUTH_BRIDGE_SECRET` and database password
are independently generated production credentials. Never commit this file.

## OrbitStorage file delivery

The backend now uses the existing OrbitStorage service through the dedicated
`oskar-lab-storage` network. `compose.orbit.yml` supplies the read-only configuration
directory and scoped app credentials; it does not expose the service or its database.
Keep this overlay, `bin/orbit_storage.py` and the installed deployment script in sync.

Run `python3 /opt/oskar-lab/bin/orbit_storage.py --configure` as the operator for initial
provisioning/migration. It creates one `oskar-lab/<app>` project per app using the existing
S3 provider, records keys only under UID-10001-readable `storage-config`, copies source
assets from the live image and verifies every object by round-trip SHA-256. Original files
and unrelated projects are retained. Configured cloud region was nbg1.

Frontend deployment automatically runs the script with `--image <exact-revision-image>`
after loading the image and before replacing any app. A temporary networkless, read-only
source container supplies candidate assets, so newly added images do not get omitted.
Failed migration stops rollout. Unchanged objects are verified/reused, not duplicated.

Production rewrites retain existing public image/favicon URLs and route them to the
backend's explicit public allowlist. Private legacy files use a separate authenticated
adapter; they are never anonymously exposed. Browser drafts, temporary try-on uploads,
compiled code/fonts and database backups are not silently copied to app object storage.

The retired Thailand container and its empty `/opt/oskar-lab/private/thailand`
directory have been removed from the server. TravelTime is the replacement; its
storage and database are independent of that retired directory.

See the backend `docs/orbit-storage.md` for bytea migration, retry/deletion behavior,
backup coordination and remaining per-user quota/retention work. Never commit or print
`storage-config/orbit-projects.json`.

## Image retention
After a successful deployment, retain_images.py keeps the current and one previous successful image per frontend/backend using releases/history.log. Images referenced by any container are protected. Cleanup uses no force, never touches volumes or other repositories, and a cleanup failure does not invalidate a successful rollout. Install bin/retain_images.py together with bin/deploy.sh on the server.


## WireGuard deployment access

Each repository has its own WireGuard peer and private production environment secret
`DEPLOY_WIREGUARD_CONFIG`. Frontend uses `10.77.0.10/32`, backend uses
`10.77.0.11/32`, and the server is `10.77.0.1` on interface `wg-lilsi`.
The operator PC is a separate peer at `10.77.0.2`; its private VPN and root SSH
keys are never copied to GitHub. Production environments allow only branch `main`.

After building, the runner installs the Ubuntu WireGuard tools, writes its private
configuration as a root-only temporary file, and establishes the tunnel through
`167.235.153.117:51820/udp`. Only the server VPN address is routed into it.
The workflow checks SSH reachability and sends the image to
`oskar-lab-ci@10.77.0.1`. `DEPLOY_HOST` remains the public server address solely
as the SSH `HostKeyAlias`, preserving the existing pinned host-key secret.
There is no public-SSH fallback.

An always-run cleanup step removes the runner configuration and disconnects its
tunnel. GitHub stores the private peer configuration as an encrypted environment
secret until the operator replaces or deletes it; jobs using production receive it
only for the deployment. Do not print it, commit it, or upload it as an artifact.
The server retains only each runner's public key and assigned address. To revoke
one repository's VPN access, remove its peer from the running interface and
`/etc/wireguard/wg-lilsi.conf`, then replace/delete that repository's secret.

Keep the existing public SSH route until both repositories have successfully
deployed through WireGuard and operator recovery access has been checked. Closing
public SSH does not limit public HTTP(S), object-storage traffic, or cloud charges.
