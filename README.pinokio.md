# Cendaro ERP · Pinokio deployment

Requires Pinokio with schema 8 support, Node 22.13+ (24 LTS recommended), npm, git, and an existing **authorized, initialized** Cendaro Supabase project. The launcher does not create a database or modify its schema.

1. Clone the deployment branch into a new directory under your configured Pinokio app home:
   `git clone --branch deploy/pinokio --single-branch https://github.com/alias-prod/Cendaro.git Cendaro`
2. Open Cendaro in Pinokio. Run **Install dependencies**; if missing, a private root `.env` template is created without overwriting anything.
3. Fill in `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `PII_VAULT_MASTER_KEY` locally. Existing encrypted data requires its original vault key. See `.env.example` for optional integrations; omit unset optional values. No secrets belong in Git or chat.
4. Select **Check configuration**, then **Build & start**. The launcher uses the pinned pnpm 10.30.3 through npm exec, installs the frozen lockfile, builds workspace libraries and the production Next app, and probes the login route.
5. **Open ERP** opens the app as a separate browser page to preserve frame protection. The service binds to `127.0.0.1:3210`; remote clients need an authorized private tunnel or reverse proxy with HTTPS. Stop it using Pinokio's script Stop control.
6. Stop before selecting **Update**. A fast-forward-only Git pull and frozen install are performed; then Build & start again.

No automatic DB pushes, schema migrations, public sharing, firewall changes, source-map upload credentials, or SEO notification are performed. Validate login and tenant permissions with an authorized test identity before operational use. If this is a new database, follow the repository's versioned migration procedure separately after review.
