# Notice

This repository's original code is licensed under the MIT License (see
`LICENSE`). The following bundled material is **not** licensed by Xibalba
Solutions LLC under MIT:

- `docs/forwardhealth-forms/` — Wisconsin ForwardHealth / DHS government form
  PDFs. Copyright and terms remain with the issuing agencies; included as
  reference forms for the workflows that fill them.
- `vendor/wheels/` — built wheels of sibling Xibalba repositories, pinned in
  `vendor/wheels/README.md` (`integrity-sdk` and `xibalba-shield` from
  integrity-core / xibalba-shield, `xibalba-ontology`, `xibalba-auth0`).
  Each wheel carries its source repository's license.
- Third-party dependencies (Python and npm) retain their own licenses, as
  recorded in `pyproject.toml` / `uv.lock` / `package-lock.json` files.

Demo, seed, and fixture data in this repository is fictional. Never commit
real protected health information (PHI), credentials, or customer data.
