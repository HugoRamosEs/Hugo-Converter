# Contributing

Thanks for helping to improve Hugo Converter. For a large change, [open an issue](https://github.com/HugoRamosEs/Hugo-Converter/issues) first.

## Set up

You need [Git](https://git-scm.com) and [Node.js 26](https://nodejs.org).

1. Fork the repository on GitHub. Clear **Copy the `main` branch only**, so your fork includes `develop`.
2. Clone your fork and create a branch from `develop`:

   ```bash
   git clone https://github.com/YOUR-USERNAME/Hugo-Converter.git
   cd Hugo-Converter
   git switch develop
   git switch -c feat/my-change
   ```

3. Install the dependencies and start the app at <http://localhost:3000>:

   ```bash
   npm ci
   npm run dev
   ```

## Send your change

1. Check that everything passes:

   ```bash
   npm run check
   npm run build
   ```

2. Push your branch and open a pull request to `develop`. Pull requests to `main` are moved to `develop` automatically.

[@HugoRamosEs](https://github.com/HugoRamosEs) and [@encamina-hramos](https://github.com/encamina-hramos) review and merge pull requests.

## Guidelines

- Write code, comments, documentation and commits in English.
- Add interface text in English and Spanish, in `src/i18n/dictionaries`.
- Keep comments to one or two lines, and explain why rather than what.
- Use browser and Node.js APIs before adding a dependency.
- Add or update a test in `tests/` when you change how links or files are read, songs are matched or formats are chosen.
- Follow [Conventional Commits](https://www.conventionalcommits.org), for example `fix: retry blocked videos`.
- Do not bypass copy protection. Those changes are not accepted.

## Agent skills (optional)

[APM](https://github.com/microsoft/apm) 1.0 or later installs the project's skills for Claude Code:

```bash
apm install
```

## Release a version (maintainers)

1. Update the version in `develop` with `npm version <version> --no-git-tag-version`.
2. Open a pull request from `develop` to `main`. Merging it publishes the version.

By contributing, you agree to publish your code under the [MIT License](./LICENSE).
