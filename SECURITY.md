# Security Policy

## Supported versions

Security fixes land on `main` and ship in the next release. Please reproduce
issues against `main` (or the latest release tag) before reporting.

## Reporting a vulnerability

Please do **not** open a public GitHub issue for security vulnerabilities,
especially anything involving authentication, authorization, tenant/client
isolation, secrets handling, or PHI exposure.

Email **jacob@xibalbasolutions.com** with:

- a description of the issue and its impact,
- reproduction steps or a proof of concept (against synthetic data only),
- affected versions/commits, if known.

We aim to acknowledge reports within a few business days and to coordinate a
fix and disclosure timeline with you. Please do not test against deployments
you do not own, and do not access or modify other people's data.

## Scope notes

- Never commit credentials, private keys, real connection strings, real
  protected health information (PHI), or customer data. Demo/seed data must
  stay fictional.
- Authentication, RBAC/tenant scoping, encryption at rest, and audit-log
  integrity are security-sensitive: expect maintainer review on changes there.
