package gulal

import (
	"math"
	"math/big"
	"sync"
)

// Colour is a made colour: a hue and a chroma, with its fill, inks and swatches worked out
// when first asked for and kept.
type Colour struct {
	// Replay makes the colour again, when it was drawn at random; "" otherwise.
	Replay string

	r       *resolved
	hue     float64
	chroma  float64
	free    float64 // the drawn lightness, when hasFree
	hasFree bool
	shift   float64    // lightness offset for fluent palettes that alternate
	exact   string     // the fill, when it is a colour that was picked
	keep    bool       // its ink and mark take its own chroma, not one lifted and capped for reading
	shadeK  [2]float64 // Shade's chroma cap min(k[0]·L, k[1]·(1 − L)): 0.35 calm, 0.6 radiant, 0.2 dark soft

	hexOnce, solidOnce, softOnce, inkOnce, markOnce sync.Once
	hex, ink, mark                                  string
	solid, soft                                     *Swatch
}

type ctx struct {
	score     scoreFn
	prefersUp bool
}

func (c *Colour) page() rgb8 {
	if c.r.page != nil {
		return *c.r.page
	}
	return white
}

// Hex is the colour as a solid fill.
func (c *Colour) Hex() string {
	c.hexOnce.Do(func() {
		if c.exact != "" {
			c.hex = c.exact
		} else {
			c.hex = hexOf(c.fill())
		}
	})
	return c.hex
}

// String is Hex.
func (c *Colour) String() string { return c.Hex() }

func (c *Colour) fill() rgb8 {
	r := c.r
	L0 := 0.6
	if c.hasFree {
		L0 = c.free
	} else if r.page != nil {
		if r.pageDark {
			L0 = 0.62
		}
		if math.Abs(L0-r.pageL) < 0.15 {
			if r.pageL >= 0.5 {
				L0 = r.pageL - 0.15
			} else {
				L0 = r.pageL + 0.15
			}
		}
	}
	L0 += c.shift
	fill := rgb(L0, c.chroma, c.hue)
	inks := r.inks
	if len(inks) == 0 {
		inks = []rgb8{white, nearBlack}
	}
	score := measureOf(r.measure)
	ink := best(inks, fill, score)
	level := r.text
	if score(ink, fill) >= level {
		return fill
	}
	// move the fill away from its ink until the ink reads
	iL, _, _ := lch(ink)
	end := 1.0
	if iL > L0 {
		end = 0
	}
	reads := func(L float64) bool { return score(ink, rgb(L, c.chroma, c.hue)) >= level }
	if !reads(end) {
		return rgb(end, c.chroma, c.hue)
	}
	return rgb(bisect(L0, end, reads), c.chroma, c.hue)
}

// bisect narrows lo (does not read) and hi (reads) twenty times and returns hi.
func bisect(lo, hi float64, reads func(float64) bool) float64 {
	for i := 0; i < 20; i++ {
		mid := (lo + hi) / 2
		if reads(mid) {
			hi = mid
		} else {
			lo = mid
		}
	}
	return hi
}

// OKLCH is the fill's lightness, chroma and hue.
func (c *Colour) OKLCH() (l, ch, h float64) {
	v, _ := parse(c.Hex())
	return lch(v)
}

// CSS is the fill as a CSS oklch() colour.
func (c *Colour) CSS() string {
	l, ch, h := c.OKLCH()
	return "oklch(" + toFixed(l, 3) + " " + toFixed(ch, 3) + " " + toFixed(h, 1) + ")"
}

// Solid is the swatch on the colour's solid fill.
func (c *Colour) Solid() *Swatch {
	c.solidOnce.Do(func() {
		v, _ := parse(c.Hex())
		c.solid = newSwatch(c.r, v, c.r.page, c.r.inks)
	})
	return c.solid
}

// Soft is the swatch on the colour's soft tint, a step off the background.
func (c *Colour) Soft() *Swatch {
	c.softOnce.Do(func() { c.soft = c.makeSoft() })
	return c.soft
}

func (c *Colour) makeSoft() *Swatch {
	r := c.r
	page := c.page()
	pL, pC, dark := r.pageL, r.pageC, r.pageDark
	k := 0.45
	if dark {
		k = 0.55
	}
	C := math.Max(c.chroma*k, 0.85*pC)
	var L float64
	switch {
	case pL < 0.45:
		L = math.Max(0.3, pL+0.09)
	case pL < 0.8:
		L = 0.93
		if dark {
			L = 0.3
		}
	default:
		L = math.Min(0.93, pL-0.05)
	}
	away := -0.005
	if L > pL {
		away = 0.005
	}
	need := float64(0.65*pC) + 0.05
	fill := rgb(L, C, c.hue)
	for i := 0; i < 200 && apart(fill, page) < need && L > 0 && L < 1; i++ {
		L += away
		fill = rgb(L, C, c.hue)
	}
	return newSwatch(r, fill, r.page, r.inks)
}

// onPage is the colour as it reads at level on the environment's background, starting from
// lightness onLight or onDark by the page's scheme.
func (c *Colour) onPage(onLight, onDark, level float64) string {
	L0 := onLight
	if c.r.pageDark {
		L0 = onDark
	}
	C := c.chroma
	if !c.keep {
		C = math.Min(math.Max(c.chroma*1.3, 0.06), 0.15)
	}
	return hexOf(reach(L0, C, c.hue, c.page(), level, ctx{measureOf(c.r.measure), c.r.pageDark}))
}

// Ink is the colour as ink on the environment's background.
func (c *Colour) Ink() string {
	c.inkOnce.Do(func() { c.ink = c.onPage(0.5, 0.8, c.r.text) })
	return c.ink
}

// Mark is the colour as a dot or a line on the environment's background.
func (c *Colour) Mark() string {
	c.markOnce.Do(func() { c.mark = c.onPage(0.62, 0.66, levelsOf(c.r.measure).mark) })
	return c.mark
}

func best(inks []rgb8, bg rgb8, score scoreFn) rgb8 {
	pick, top := inks[0], score(inks[0], bg)
	for _, c := range inks[1:] {
		if s := score(c, bg); s > top {
			top, pick = s, c
		}
	}
	return pick
}

// reach is the colour of hue H and chroma C, lightness moved from L0 as little as it must for
// it to read on against at level: the least move up past the background's lightness, or
// down, each by bisection; the smaller wins.
func reach(L0, C, H float64, against rgb8, level float64, x ctx) rgb8 {
	bgL, _, _ := lch(against)
	reads := func(L float64) bool { return x.score(rgb(L, C, H), against) >= level }
	side := func(from, to float64) (float64, bool) {
		if !reads(to) {
			return 0, false
		}
		if reads(from) {
			return from, true
		}
		return bisect(from, to, reads), true
	}
	up, okUp := side(math.Max(L0, bgL), 1)
	down, okDown := side(math.Min(L0, bgL), 0)
	var L float64
	switch {
	case !okUp && !okDown:
		L = 0
		if x.score(rgb(1, C, H), against) >= x.score(rgb(0, C, H), against) {
			L = 1
		}
	case !okUp:
		L = down
	case !okDown:
		L = up
	default:
		du, dd := up-L0, L0-down
		switch {
		case math.Abs(du-dd) < 1e-9:
			L = down
			if x.prefersUp {
				L = up
			}
		case du < dd:
			L = up
		default:
			L = down
		}
	}
	return rgb(L, C, H)
}

// toFixed is JavaScript's Number.prototype.toFixed for finite numbers below 1e21: the exact
// value rounded to d decimals, a tie away from zero (Go's 'f' format rounds a tie to even).
func toFixed(x float64, d int) string {
	neg := x < 0
	r := new(big.Rat).SetFloat64(math.Abs(x))
	scale := new(big.Int).Exp(big.NewInt(10), big.NewInt(int64(d)), nil)
	r.Mul(r, new(big.Rat).SetInt(scale))
	r.Add(r, big.NewRat(1, 2))
	n := new(big.Int).Quo(r.Num(), r.Denom()) // floor, as r >= 0
	s := n.String()
	for len(s) <= d {
		s = "0" + s
	}
	if d > 0 {
		s = s[:len(s)-d] + "." + s[len(s)-d:]
	}
	if neg { // JavaScript keeps the sign of a negative that rounds to zero
		s = "-" + s
	}
	return s
}

// ShadeOptions are Shade's: the colour it steps away from, and which way.
type ShadeOptions struct {
	// From is the reference colour; "" means the environment's page (white with none).
	From string
	// Up steps lighter (a sun, a moon, stars) instead of darker (land below the sky).
	Up bool
}

// Shade is the colour's hue and chroma, steps even lightness steps darker than From (or
// lighter, with Up): a depth tone for layered scenes. It never reaches black or white; steps
// shrink and chroma eases near the ends. It returns "" when From is not a colour or steps is
// negative or not a number.
func (c *Colour) Shade(steps float64, o ShadeOptions) string {
	ref := c.page()
	if o.From != "" {
		v, err := parse(o.From)
		if err != nil {
			return ""
		}
		ref = v
	}
	if !(steps >= 0) || math.IsInf(steps, 0) {
		return ""
	}
	refL, _, _ := lch(ref)
	return hexOf(shade(refL, steps, o.Up, c.chroma, c.hue, c.shadeK))
}

// lightStep is a step of lightness: Shade's, and a hover's.
const lightStep = 0.06

func shade(refL, steps float64, up bool, C, H float64, k [2]float64) rgb8 {
	// spec §5.12: a step is 0.06; it eases into the floor 0.1 from 0.3 and the ceiling 0.98 from 0.88
	t := refL - float64(steps*lightStep)
	if up {
		t = refL + float64(steps*lightStep)
	}
	L := t
	if t < 0.3 {
		L = 0.1 + float64(0.2*math.Exp((t-0.3)/0.2))
	} else if t > 0.88 {
		L = 0.98 - float64(0.1*math.Exp((0.88-t)/0.1))
	}
	return rgb(L, math.Min(C, math.Min(float64(k[0]*L), float64(k[1]*(1-L)))), H)
}

// Mix is two colours mixed in OKLab: t 0 is a, 1 is b, clamped to that. It returns "" when a
// or b is not a colour or t is not a number.
func Mix(a, b string, t float64) string {
	x, err1 := parse(a)
	y, err2 := parse(b)
	if err1 != nil || err2 != nil || math.IsNaN(t) || math.IsInf(t, 0) {
		return ""
	}
	t = math.Min(1, math.Max(0, t))
	pL, pC, pH := lch(x)
	qL, qC, qH := lch(y)
	pr, qr := float64(pH*math.Pi)/180, float64(qH*math.Pi)/180
	pa, pb := float64(pC*math.Cos(pr)), float64(pC*math.Sin(pr))
	qa, qb := float64(qC*math.Cos(qr)), float64(qC*math.Sin(qr))
	L := pL + float64((qL-pL)*t)
	A := pa + float64((qa-pa)*t)
	B := pb + float64((qb-pb)*t)
	C := math.Sqrt(float64(A*A) + float64(B*B))
	H := 0.0
	if C >= 1e-4 {
		H = float64(math.Atan2(B, A)*180) / math.Pi
		if H < 0 {
			H += 360
		}
	}
	return hexOf(rgb(L, C, H))
}
