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

## Sound

The sea plays softly the whole time, with more surf near an isle, a rushing wake when the boat is fast, and gulls that call now and then, more often near the shore. The button under the top bar turns it on or off, and the browser remembers the choice. It starts at load if the browser allows that. Most browsers block sound on a first visit, and then it starts on your first click, tap or key press. If you turned it off, nothing is downloaded until you turn it on again.

The sea is "Sea Waves with Tern Calls" by DenisChardonnet, from https://bigsoundbank.com/sea-waves-and-seagulls-s0267.html. The gulls are cut from "Gulls on the Harbor" by Joseph Sardin, from https://bigsoundbank.com/gulls-on-the-harbor-s2573.html. Both are CC0 from BigSoundBank.

## Deploy to GitHub Pages

In the repository, open Settings, then Pages, and set Source to "GitHub Actions". Every push to `main` then runs the tests, builds the site and deploys it. The build uses relative URLs, so it works at `<user>.github.io` and at `<user>.github.io/<repo>/`.
