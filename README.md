# Minnesota Seasons Tree

A lifelike 3D maple in an open Minnesota field, with woodlots, spruce windbreaks and wildflowers on every side. Drag, scroll, or use the arrow keys to move it through a full year, from early March to the end of February, with the weather changing as you go. Drag the sky or field to walk all the way around the tree.

Plain HTML, CSS and JavaScript. Three.js loads from a CDN through an import map. No build step and no backend. It loads no external images (bark, leaves, needles and flowers are painted in code at startup), and has no ads and no tracking.

Live: https://sakpaseg.github.io/minnesota-seasons-tree

## Files

| File | What it does |
| --- | --- |
| `index.html` | Scene container, scrub bar (a real `<input type="range">`), season/month and weather labels |
| `style.css` | Layout and the calm palette (one warm accent: `--accent`) |
| `tree.js` | Maple branches, bark and leaf textures, leaf layout, season colors, **and the progress-to-look mapping** (`TIMELINE`, `PALETTE`, `computeLook`) |
| `landscape.js` | Rolling field, grass, seasonal wildflowers (`FLOWERS`), bunny tracks (`TRACKS`), background woodlots and spruce windbreaks on all four sides |
| `weather.js` | Rain streaks, snowflakes, falling leaves, spring lightning, particle caps (`LIMITS`) |
| `scene.js` | Three.js setup: sky, clouds, sun and lighting, haze, post-processing (soft bloom, color grade), and a camera that circles the tree (`ORBIT`) |
| `app.js` | Input (drag, touch, wheel, keys, slider), the progress value, camera reset, reduced motion, frame loop, video capture mode |
| `tools/capture.py` | Renders social videos (see "Make a video") |

## How it works

A single number, `progress`, runs from `0` (early March) to `1` (end of February). `computeLook(progress)` in `tree.js` derives everything else from it: season, month, leaf growth, leaf color, leaf drop, snow depth, sky color, rain, snowfall, wind, clouds and lightning. Every value eases smoothly between keyframes, so scrubbing in either direction never snaps.

Each month is 1/12 of the progress range:

| Progress | Months | Season |
| --- | --- | --- |
| 0.00 – 0.25 | March, April, May | Spring |
| 0.25 – 0.50 | June, July, August | Summer |
| 0.50 – 0.75 | September, October, November | Fall |
| 0.75 – 1.00 | December, January, February | Winter |

The branches and leaves are generated once from a fixed seed: tens of thousands of maple-leaf cards on a branching skeleton. Seasons only change each leaf's color, size and visibility on the GPU. The tree is never rebuilt.

## Controls

- **Drag across the tree** (mouse or touch): scrub the year
- **Drag the sky or field**: walk the camera all the way around the tree, and tilt it up a little
- **A / D keys**: step the camera around the tree
- **Scroll wheel / trackpad**: scrub the year
- **Left / Right arrow keys**: scrub (Shift = faster). **Page Up / Page Down**: one month. **Home / End**: start / end of the year
- **Slider**: scrub. Tab reaches it, and its spoken value reads like "Fall, October. Cold front, rain"
- **Double-click** or the **reset button**: swing back to the default view (the short way around)

`ORBIT` at the top of `scene.js` sets how far the camera can tilt up and down, and how far each A / D press turns it.

## Change the season timing

Open `tree.js` and edit `TIMELINE`. Each channel is a list of `[progress, value]` pairs:

```js
grow:  [[0.08, 0], [0.14, 0.18], [0.2, 0.65], [0.26, 1]],   // leaves open through spring
drop:  [[0.555, 0], [0.61, 0.18], [0.67, 0.55], [0.72, 0.88], [0.76, 1]], // leaves fall
snowDepth: [[0.75, 0], [0.79, 0.16], [0.86, 0.45], [0.94, 0.78], [1, 1]],
lightning: [[0.06, 0], [0.095, 0.75], [0.14, 1], [0.185, 0.45], [0.215, 0.85], [0.245, 0]],
```

- To make fall arrive earlier, move the `turn`, `drop` and `leafFall` keys to lower progress values.
- Keep `lightning` at `0` outside `0`–`0.25` so it stays in spring.
- Keep `snowDepth` rising only, and at `0` before `0.75`, so it builds through winter and resets in spring.
- Weather label rules live in `weatherLabel()` just below.

**Scrub speed** is set by `SCRUB` at the top of `app.js`: drag distance per year, wheel sensitivity, arrow-key step, and `smoothing`, which sets how quickly the scene catches up to your input.

## Change the leaf colors

In `tree.js`:

```js
export const LEAF_COLORS = {
  bud:        '#7c3a2c',
  spring:     '#a2cc3c',
  summer:     '#4f8a2a',
  fallRed:    '#c4221a',
  fallOrange: '#ee6a10',
  fallGold:   '#f4b818',
  fallen:     '#8f5a2c',
};
```

Each leaf picks a fall color between red, orange and gold from its own seed, so changing these three sets the overall fall mix. In summer each leaf also leans a little yellow-green or blue-green, so the canopy has more than one green. Grass, sky, sun and distant tree colors are in `PALETTE`, and storm and blizzard skies are in `STORM` and `BLIZZARD`.

## Skies

Every month has its own sky. In `tree.js`, `PALETTE.skyZenith` (overhead), `PALETTE.haze` (horizon) and `PALETTE.sun` set the colors, keyed to the middle of each month. These `TIMELINE` channels set the character of the sky:

- `cover`: how much of the sky is cloud.
- `puff`: puffy summer cumulus (1) versus flat gray stratus (0).
- `cirrus`: high, wispy streaks on crisp days.
- `warm`: golden-hour glow along the horizon toward the sun.
- `storm`: dark storm skies.

| Month | Sky |
| --- | --- |
| March | Pale gray-blue overcast, flurries |
| April / May | Dark thunderstorm skies, then bright breaks |
| June | Deep blue with puffy cumulus |
| July | Hazy, humid, washed-out blue |
| August | Golden late-afternoon light |
| September | Crisp cobalt blue with high wisps |
| October | Steely cold front, rain, low golden sun |
| November | Flat, leaden overcast |
| December | Pale pink winter light, first snow |
| January | Snow, then a clear, bitterly cold stretch with a deep blue sky |
| February | Blizzard |

## Snow and bunny tracks

Ground snow has soft drifts shaped by the wind, cool blue in the hollows, and faint glints where direct sun hits it.

When winter snow is deep enough, a set of rabbit tracks is already there, crossing the field and passing the tree. The longer you stay in winter, the more falling snow fills them in. They fill faster in heavy snow and slower in calm, clear air. Once they are mostly filled, another rabbit hops through and leaves a fresh trail, printed hop by hop. Leave winter and come back, and you get fresh tracks again.

Settings are in `TRACKS` at the top of `landscape.js`:

- `fillSeconds`: seconds to fill in, in calm air and in heavy snow.
- `freshAt`: how filled the newest trail gets before the next rabbit comes by.
- `hopSeconds`: how quickly a new trail is printed.
- `rect`: the area of the field the tracks can cover.

The prints are drawn about 1.5× life size so they read from the viewing distance.

## Wildflowers

`FLOWERS` at the top of `landscape.js` lists each flower and its bloom window in progress values. Flowers open and fade inside their window and hide under snow.

| Flower | Blooms | Progress |
| --- | --- | --- |
| Violet | late March to mid May | 0.08 – 0.20 |
| Dandelion | April to May | 0.10 – 0.24 |
| Dandelion seed heads | May | 0.20 – 0.30 |
| Yarrow | June to July | 0.27 – 0.46 |
| Black-eyed Susan | July to August | 0.33 – 0.50 |
| Coneflower | July to August | 0.36 – 0.50 |
| Goldenrod | August to September | 0.45 – 0.62 |
| Aster | September to October | 0.50 – 0.66 |

## Sun and sky

In `scene.js`, `SUN_AZIMUTH` sets which way the sun comes from (from the left and slightly behind the tree in the default view, so the canopy edge glows; walk around to the far side and you look into the sun through the leaves), and `SUN_ELEVATION` in `tree.js` sets how high it sits through the year (low in winter, high in June). `SKY_GAIN` sets sky brightness against the lit scene, and `EXPOSURE` sets overall brightness. The renderer uses neutral tone mapping, which keeps colors saturated, and the grade pass at the end adds vibrance (toned down in storms and snow), a gentle contrast curve, and cool shadows with warm highlights.

## Fallen leaves

In fall, leaves drift down and settle where they land, up to `LIMITS.landed` (1,400) in `weather.js`. Under the tree, a leaf carpet fills in as the canopy drops, and the grass beneath it lies flatter so the leaves show. The leaves brown through November and disappear under the first real snow.

## Reduced motion

When the system has **prefers-reduced-motion** turned on, the page drops rain, snow, falling leaves, lightning, cloud drift and wind sway. Color changes and snow depth stay, and scrubbing jumps instantly. Add `?reduced=1` to the URL to test this.

## Performance

- Rain and snow run on the GPU, one draw call each. Their counts are capped in `LIMITS` in `weather.js`, and their volume turns with the camera so they fill the view from any side.
- Falling leaves are pooled, with a cap of 160.
- If the frame rate stays under about 48 fps, `app.js` steps quality down in three tiers: pixel ratio and grass density first, then bloom and particle counts, then shadow resolution.
- Measured on an Apple M1 Pro in summer (the heaviest scene, about 1.5 million triangles, 44 draw calls): about 16.6 ms per frame at full quality (1536×1152), and about 12.6 ms after the first quality step.

## Handy URL options (for demos and testing)

- `?p=0.62`: start at a given point in the year (0 to 1)
- `?reduced=1`: force reduced motion
- `?debug=1`: exposes `window.seasons.view` and `window.seasons.landscape` in the console (`window.seasons.landscape.trackState()` shows how filled the bunny tracks are)

`window.seasons.set(0.4)` moves the year from the console. This helps with scripted demo captures: open the page, hide the cursor or leave only the cursor visible, and record.

## Make a video (for Instagram, Threads, X)

`tools/capture.py` renders a 28-second clip, frame by frame, of one full year while the camera walks once around the tree, with the season label drawn in. Rendering frame by frame keeps it perfectly smooth on any computer. It needs Python 3 and ffmpeg (`brew install ffmpeg`).

```bash
python3 tools/capture.py story
```

```bash
python3 tools/capture.py landscape
```

- `story`: 1080×1920 (9:16), for Instagram and Threads stories. The label sits below the story's top bar.
- `landscape`: 1920×1080 (16:9), for the X feed.
- `storydemo` / `landscapedemo`: "how it works" versions (23 seconds). A cursor uses only the visible controls: it drags the slider knob through the seasons, clicks the bar to jump ahead, then clicks reset to swing the camera back to the front, with short hints. The cursor exists only in these videos, never on the live site.

The script opens the page in your browser; keep that tab open until the terminal prints `Saved …`. Videos are written to `videos/` in the folder you ran it from (H.264 MP4, 30 fps, about 40 MB). The shot (length, camera turn) is in `SHOTS` near the end of `app.js`.

## Deploy to GitHub Pages

1. Create the repository `minnesota-seasons-tree` under the `sakpaseg` account (or push this folder to it):
   ```bash
   git init
   git add .
   git commit -m "Minnesota Seasons Tree"
   git branch -M main
   git remote add origin https://github.com/sakpaseg/minnesota-seasons-tree.git
   git push -u origin main
   ```
2. On GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**, Branch `main`, folder `/ (root)`, then **Save**.
3. After a minute the site is live at `https://sakpaseg.github.io/minnesota-seasons-tree/`.

The empty `.nojekyll` file tells Pages to serve the files as they are. All paths are relative, so the project subpath works without changes.

## Run locally

ES modules need a web server (opening the file directly won't work):

```bash
python3 -m http.server 8765
```

Then open http://localhost:8765.
