# UfitGo Admin

Administration web app built with Next.js, React and TypeScript.

## Local development

Run commands from this repository's directory.
Use a Node.js version compatible with the project's dependencies and scripts.

```sh
npm ci
npm run dev
```

Open http://localhost:3000 in your browser.
Obtain approved development configuration from the maintainers.
Do not overwrite existing local environment files.

## Validation

```sh
npx --no-install tsc --noEmit --incremental false
npm run build
```

Run relevant regression tests for changed features and verify affected flows
before release.

The operator detail page includes Super Admin-only ownership transfer and
permanent closure actions. Transfer is limited to approved organisations and
existing team members. Confirm legal ownership documents before transferring;
closure preserves financial and booking history but revokes access and cannot
be undone.

## Production build

```sh
npm run build
npm start
```

## Configuration and releases

- Never commit credentials, private keys, personal documents or local environment files.
- Browser-exposed configuration must not contain secrets.
- Use only approved test accounts and synthetic data during development.
- Do not perform production administrative operations as part of testing.
- Coordinate backend compatibility, production configuration and releases with the maintainers.
