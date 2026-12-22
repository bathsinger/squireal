# Squireal games

Small browser games for PC and phone, served by GitHub Pages at https://bathsinger.github.io/squireal/

- `index.html` is the home page that lists the games.
- `squirrel/` is Squireal, a first-person squirrel game.
- `shared/` holds the icon, the Grandstander font (SIL Open Font License) and three.js 0.170.0 (MIT).

There is no build step. To run it locally, start `python3 -m http.server` in this folder and open http://localhost:8000/.

To add a game, put it in its own folder with an `index.html` and a `cover.jpg`, then add a link to the list in the home page.
