# Function icons

Function and category descriptors use an `icon` string. Each expression contains a
prefix, a colon and a value. Separate expressions with two or more consecutive
spaces. Single spaces and additional colons in the value are preserved.

An icon can contain any number of text layers and one SVG background. Text is
always drawn over the background, in expression order. If multiple backgrounds
are supplied, only the first valid background is used. Invalid expressions are
ignored.

## Text

The prefix selects a position and an optional font size in pixels:

| Expression                     | Meaning                                                |
| ------------------------------ | ------------------------------------------------------ |
| `:str`                         | Centered text, default size 18                         |
| `13:str`                       | Centered text at size 13                               |
| `l:a`, `t:a`, `r:a`, `b:a`     | Left, top, right or bottom, centered on the other axis |
| `tl:a`, `tr:a`, `bl:a`, `br:a` | A corner; `t` or `b` must come first                   |
| `tl13:a`                       | Top-left text at size 13                               |
| `17-2:[ ]`                     | Centered text at size 17, shifted upward by `2px`      |
| `10+2:Σ`                       | Centered text at size 10, shifted downward by `2px`    |

An optional signed vertical pixel offset (`+N` or `-N`) immediately before the
colon shifts the entire text layer vertically in pixels (`translateY`). Negative
values move text up and positive values move text down. It works with any
position and font size, including the defaults: `-2:text`, `t-1:text`,
`br13-1:text`, `svg:table-frame  10+2:Σ`. Other layers are unaffected.

Positioned text defaults to size 9. Opposing positions such as `lr` and `tb` are
invalid. Text uses Noto fonts, preferring local fonts with remote fallbacks.
There is no automatic sizing or truncation; choose an explicit size when text
needs to fit a smaller area.

```text
tl:s  br:2
svg:clock  b9:ui
path:M12 12H84V84H12Z  :A
```

## SVG backgrounds

`svg:clock` uses `icons/functions/fontawesome/clock.svg`. The curated function SVGs are organized
by source under `icons/functions/<source>/` (each with its own `LICENSE` file);
use the filename without its extension. SVG files retain their own viewBox and
explicit colors; `currentColor` becomes `white` when generating CSS backgrounds.
Run `pnpm build-icons` to regenerate `css/icons.css` after changing
assets. Vite and browser-test startup regenerate it automatically.

Custom file SVGs live in `icons/files/`. Their filenames name the exported React
components, such as `FileCodeOutlined` and `FileTicloOutlined`, in the generated
`packages/editor/icon/FileIcons.tsx`. The same build command regenerates these
inline components, which accept Ant Design `Icon` props and inherit text color
and font size. File SVGs use JSX-compatible SVG attributes.

`path:M12 12H84V84H12Z` creates a white SVG path from the supplied `d` data, using
`viewBox="0 0 96 96"`. Use single spaces within the path data: double spaces
separate icon expressions. Its background class is derived from a stable hash of
the path. Identical paths share one CSS rule, which is removed when no mounted
icons use it.
