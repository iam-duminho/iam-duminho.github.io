# Portfolio

A paper boat sails through my profile. Scroll for the tour, or take the helm and play.

## Run it

```sh
pnpm install
pnpm dev      # local server
pnpm test     # game rules, boat handling, tour path, page copy
pnpm build    # type check and production build in dist/
```

## Change the content

Edit `src/content/profile.ts`. The chapter text is also in `index.html`, so it reads without JavaScript. `pnpm test` fails if the two differ.

Add contact links to `links` in `src/content/profile.ts`. The contact row stays hidden while the list is empty.

## Deploy to GitHub Pages

In the repository, open Settings, then Pages, and set Source to "GitHub Actions". Every push to `main` then runs the tests, builds the site and deploys it. The build uses relative URLs, so it works at `<user>.github.io` and at `<user>.github.io/<repo>/`.
