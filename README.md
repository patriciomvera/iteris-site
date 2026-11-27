# iterisnotation.org

Source of [iterisnotation.org](https://iterisnotation.org), the home of **Iteris**, a base-10,000 numeral notation derived from Cistercian numerals.

- The notation, reference implementation and paper checks live in [patriciomvera/Iteris](https://github.com/patriciomvera/Iteris).
- Foundational paper: *Rational Numerals and Carry Geometry in Iteris* — [hexagon:2611.01089v1](https://hexagonmath.org/2611.01089v1) · [DOI 10.5281/zenodo.24569612](https://doi.org/10.5281/zenodo.24569612)

## Structure

Plain static HTML, no build step. Deployed on Vercel.

```
index.html            Home
research/index.html   Foundational paper, open problems, how to contribute
spec/index.html       Core v1.0 summary
lab/index.html        Converter, clock, mirrors, digit chart
history/index.html    Cistercian origins and timeline
assets/iteris.js      Glyph engine (geometry from Core v1.0)
assets/site.css       Styles
```

Glyphs are drawn at runtime from declarative markup:

```html
<div data-iteris-row="0.1(6)"></div>     <!-- a full numeral -->
<span data-iteris-node="1057"></span>    <!-- a single node -->
```

To preview locally: `python -m http.server` and open http://localhost:8000.

The site is in English for now. Chinese and Japanese, which also group numbers by ten thousand, are planned.
