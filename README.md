# receipt-lens-hackonomics
A browser-local unit price lesson using fictional package sizes and prices.

Two packs stand on a shop shelf with the same price tag. The later one is smaller, so the same amount costs more. Drag either pack, turn the later tag over to see what the old amount costs now, nudge its price, or press "Make it fair" to jump to the price that matches. Play shrinks the later pack to half. Undo, Save and a link that carries the four numbers are there too.

## Run it
Any web server works, for example `python3 -m http.server`, or open `index.html` from disk. There is no build step, and the page makes no request to another site.

## Files
- `index.html`: the page, the form and `compare()`, which does every calculation
- `shelf.js`: the controls, the curve, undo and saved packs. All of them write to the form's four fields and read `compare()`
- `shelf3d.js`: draws the shelf from what `shelf.js` hands it. Without WebGL, a flat shelf in `shelf.css` takes over
- `pile.js`: where 625 equal spheres settle in the pack, worked out once in advance

## Test
`node tests/receipt-lens-regression.test.cjs`

## Third-party files
`vendor/` holds the parts of three.js 0.188.0 this page uses (MIT) and the Rubik typeface (SIL Open Font License), each with its licence.

## Contributions
Terry Wang contributed the 3D shelf redesign, implemented with Claude (AI-assisted code).
