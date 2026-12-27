# Design observations (24 Dec 2026)

Borrow the patterns. Don't copy another site's artwork, logo, text or code.

## 1. Operación Carbón (seen top to bottom)

**Idea:** a Christmas storybook used to sell an AI security contest. Every section is a physical object from that world.

| Section | Object it becomes | Pattern to reuse |
|---|---|---|
| Hero | Snowy village, Santa's sleigh | One illustrated scene, with the text in the open sky |
| Countdown | Four hanging gift tags | Turn a plain widget into a prop |
| Story | Lined "incident report" with tape and a SABOTAGED stamp | Present information as evidence |
| Challenges | Twelve numbered doors, like an advent calendar | A list becomes something you want to open |
| Key facts | Airmail envelope with striped border and a handwritten note | Frame a spec table as a letter |
| Prizes | Snow-capped podium | Show rank by shape |
| Dividers and footer | String lights, snow waves, tree line | No section ends in a straight edge |

- **Type:** Fraunces for headings, Karla for body, Caveat for handwritten labels.
- **Colour:** navy text, cream paper, holly red, pine green, mustard gold, pale blue.
- **Style:** dark outlines, hard offset shadows, slightly rotated cards.
- **Motion:** CSS animations on SVG art, plus one canvas. Sleigh flies in (2.6 s), reindeer gallop (0.62 s loop), tags swing (3.6 to 4.7 s, deliberately out of step), stars twinkle, clouds drift (26 to 42 s), sun rays turn (90 s).
- **Hover:** buttons tilt and lift; doors straighten and rise.
- **Care:** it has a reduced-motion rule that switches animation off.

## 2. Active Theory (home and Work seen)

**Idea:** the site is a 3D world, not a page.

- Loader: a circle filling with slash characters and a percentage.
- Hero: a glass logo on a looping wire, floating particles, "Scroll down".
- Scrolling moves through the scene. Huge headline "Creative Digital Experiences" sits in the same space as the 3D object.
- Work: project screens arranged around a spine-like column, with glitch and colour-fringe effects.
- Filters are phrased as a question, "What are you looking for?", with an "Ask me anything" box.
- One squared technical font (NB Architekt), one pill-shaped menu, near-black background.
- Drawn on a single canvas with very little HTML.

## 3. Colorlib's list

It is an article reviewing 24 animated sites. Its advice: animate to explain, let scroll drive the story, keep it fast, respect reduced motion, use 3D only when it earns its weight, and don't hide content behind a loader.

### Featured sites I saw

| Site | What I observed | Pattern |
|---|---|---|
| Apple AirPods Pro | Huge product on pale grey; silhouette dancer inside a rainbow ring | One object or image per screen |
| darkroom.engineering | Red on black, one stretched headline edge to edge, then full-screen project art | Two colours, extreme type |
| Graza | Condensed serif, flat green and cream blocks, hand-drawn olive with "DRIP" labels | Brand voice through doodles |
| Lando Norris | Portrait inside a wireframe helmet; lime signature drawn over giant mixed serif and sans headlines | Layer handwriting over type |
| Stripe | Flowing colour ribbon behind a two-tone headline; live GDP counter | Calm motion, one live number |
| 1Minus1 | Pixel letters, lime on deep purple, tilted image card over the headline | Borrow the audience's visual language (games) |
| Hello Monday | Two line-drawn characters and one changing word; staggered project grid | White space plus illustration |
| Dogstudio | 3D wolf-like dog behind the project list | One character ties sections together |
| Rive | Black hero, dim phones, wide geometric headline (hero only) | Product as backdrop |
| Castor & Pollux | Collage images at uneven positions; three keywords each in its own colour | Break the grid, colour-code ideas |
| Eszter Bial | Percentage loader, huge centred statement, italic serif against heavy condensed | Type is the artwork |
| Duolingo | Mascot, lots of white, chunky buttons (opening screen only) | One friendly focal point |
| Les Animals | Dark, plain, large text revealed by scroll (hero effect didn't appear) | Restraint |
| Verholy | Dark green, thin wide serif, photo showing through headline letters | Slow pacing for a calm brand |
| OLIPOP | Split screen, red panel and illustrated gift scene | Seasonal art in the brand style |
| Waaark | Three coloured panels with isometric objects, one screen | No scroll needed |
| Brain Bakery | Orange and teal, outlined headline line under a solid one, brush-edge panels | Cheap tricks that add character |

### Featured sites that did not render for me

Lusion, Igloo Inc., Bruno Simon, Resn, Chartipedia and Louis Ansa stayed on a loader or blank. Per Colorlib (not verified by me): a live 3D scene as the pitch, a 3D ice world used as navigation, a portfolio you drive around, one glass shard, a logo built from chart shapes, and self-playing project previews.

## What the good ones share

1. **One concept decides everything.** Christmas village, darkroom red, game pixels.
2. **One hero moment**, with everything else quieter.
3. **Type with a personality**, very large, often two contrasting styles.
4. **A small palette**, used with confidence.
5. **Motion that belongs to the concept**: reindeer gallop, a signature draws itself.
6. **Custom shapes** instead of rows of identical rounded cards.
7. **Small jokes and details**: "No cat yet.", "We will supply the coal."

## Prompt recipe

> Topic: ___. Concept world: ___ (a place, object or era). Each section is an object from that world: ___. Fonts: one display, one body, one accent. Colours: 4 to 5. One hero animation: ___. Two or three small ambient loops. Hover behaviour: ___. Respect reduced motion. Avoid: identical card grids, default gradients, emoji.

For slides, the same applies: one object per section, one idea per slide.
