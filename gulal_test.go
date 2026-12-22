package gulal

import (
	"encoding/json"
	"fmt"
	"math"
	"os"
	"reflect"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"testing"
)

// The vectors: every call of js/test/cases.mjs, written down by the TypeScript.

type vecEnv struct {
	Seed       string            `json:"seed"`
	Scheme     string            `json:"scheme"`
	Background string            `json:"background"`
	Accent     string            `json:"accent"`
	Contrast   string            `json:"contrast"`
	Text       float64           `json:"text"`
	Hues       [][2]float64      `json:"hues"`
	Avoid      []json.RawMessage `json:"avoid"`
	Spread     float64           `json:"spread"`
	Inks       []string          `json:"inks"`
}

type vecCall struct {
	Call string            `json:"call"`
	Args []json.RawMessage `json:"args"`
	Out  json.RawMessage   `json:"out"`
}

type vectors struct {
	Version int `json:"version"`
	Cases   []struct {
		Env   json.RawMessage `json:"env"`
		Calls []vecCall       `json:"calls"`
	} `json:"cases"`
	Mix []struct {
		Args [3]json.RawMessage `json:"args"`
		Out  string             `json:"out"`
	} `json:"mix"`
}

// avoidList reads a JSON list of hex strings and numbers into Go's Avoid strings.
func avoidList(raw []json.RawMessage) []string {
	var out []string
	for _, r := range raw {
		var s string
		if json.Unmarshal(r, &s) == nil {
			out = append(out, s)
			continue
		}
		var f float64
		mustArg(r, &f)
		out = append(out, strconv.FormatFloat(f, 'f', -1, 64))
	}
	return out
}

func optionsOf(raw json.RawMessage) Options {
	var v vecEnv
	mustArg(raw, &v)
	return Options{Seed: v.Seed, Scheme: v.Scheme, Background: v.Background, Accent: v.Accent, Contrast: v.Contrast, Text: v.Text,
		Hues: v.Hues, Avoid: avoidList(v.Avoid), Spread: v.Spread, Inks: v.Inks}
}

// The serialisers of cases.mjs: swatchOut, colourOut, paletteOut.

func swatchOut(s *Swatch) map[string]any {
	m := map[string]any{
		"background": s.Background, "border": s.Border, "ink": s.Ink, "muted": s.Muted,
		"tonal": s.Tonal, "complementary": s.Complementary, "harmony": s.Harmony(), "turn75": s.Turn(75),
	}
	if s.Accent != "" {
		m["accent"] = s.Accent
	}
	return m
}

func orNull(s string) any {
	if s == "" {
		return nil
	}
	return s
}

func colourOut(c *Colour) map[string]any {
	return map[string]any{"hex": c.Hex(), "css": c.CSS(), "ink": c.Ink(), "mark": c.Mark(),
		"soft": swatchOut(c.Soft()), "solid": swatchOut(c.Solid()), "replay": orNull(c.Replay)}
}

func paletteOut(p Palette) map[string]any {
	cs := make([]any, len(p.Colours))
	for i, c := range p.Colours {
		cs[i] = colourOut(c)
	}
	return map[string]any{"replay": orNull(p.Replay), "colours": cs}
}

type callOpts struct {
	Avoid       []json.RawMessage `json:"avoid"`
	Spread      float64           `json:"spread"`
	Independent bool              `json:"independent"`
	Arc         float64           `json:"arc"`
	From        string            `json:"from"`
	Around      string            `json:"around"`
	Inks        []string          `json:"inks"`
	Up          bool              `json:"up"`
	Picks       []json.RawMessage `json:"picks"`
	Shuffle     bool              `json:"shuffle"`
	Radiant     bool              `json:"radiant"`
	Soft        bool              `json:"soft"`
	Keep        bool              `json:"keep"`
}

func mustArg(raw json.RawMessage, v any) {
	if err := json.Unmarshal(raw, v); err != nil {
		panic(err)
	}
}

// call makes one recorded call on g and serialises its result as cases.mjs does.
func call(g *Env, c vecCall) any {
	var o callOpts
	if len(c.Args) > 1 && c.Call != "contrast" && c.Call != "shade" && c.Call != "sceneShade" {
		mustArg(c.Args[1], &o)
	}
	str := func(i int) string { var s string; mustArg(c.Args[i], &s); return s }
	num := func(i int) int { var n int; mustArg(c.Args[i], &n); return n }
	switch c.Call {
	case "fromText":
		return colourOut(g.FromText(str(0)))
	case "random":
		if len(c.Args) == 0 {
			return colourOut(g.Random())
		}
		return paletteOut(g.RandomN(num(0), RandomOptions{Avoid: avoidList(o.Avoid), Spread: o.Spread, Independent: o.Independent}))
	case "fluent":
		return paletteOut(g.Fluent(num(0), FluentOptions{Arc: o.Arc, From: o.From}))
	case "distinct":
		return paletteOut(g.Distinct(num(0), DistinctOptions{From: o.From, Avoid: avoidList(o.Avoid), Spread: o.Spread}))
	case "next":
		var list []string
		mustArg(c.Args[0], &list)
		return colourOut(g.Next(list))
	case "adapt":
		return colourOut(g.Adapt(str(0), AdaptOptions{Keep: o.Keep}))
	case "hue":
		var h float64
		mustArg(c.Args[0], &h)
		return colourOut(g.Hue(h))
	case "swatch":
		return swatchOut(g.Swatch(str(0), SwatchOptions{Around: o.Around, Inks: o.Inks}))
	case "hover":
		return g.Swatch(str(0), SwatchOptions{Around: o.Around, Inks: o.Inks}).Hover()
	case "shade":
		var h, steps float64
		mustArg(c.Args[0], &h)
		mustArg(c.Args[1], &steps)
		mustArg(c.Args[2], &o)
		return g.Hue(h).Shade(steps, ShadeOptions{From: o.From, Up: o.Up})
	case "scene":
		return paletteOut(g.Scene(num(0), SceneOptions{Picks: avoidList(o.Picks), Shuffle: o.Shuffle, Radiant: o.Radiant, Soft: o.Soft}))
	case "sceneShade":
		var so callOpts
		var i int
		var steps float64
		mustArg(c.Args[1], &o)
		mustArg(c.Args[2], &i)
		mustArg(c.Args[3], &steps)
		mustArg(c.Args[4], &so)
		p := g.Scene(num(0), SceneOptions{Picks: avoidList(o.Picks), Shuffle: o.Shuffle, Radiant: o.Radiant, Soft: o.Soft})
		return p.Colours[i].Shade(steps, ShadeOptions{From: so.From, Up: so.Up})
	case "contrast":
		v, _ := strconv.ParseFloat(strconv.FormatFloat(g.Contrast(str(0), str(1)), 'f', 6, 64), 64)
		return v
	}
	panic("unknown call " + c.Call)
}

// generic turns a value into what encoding/json gives back for it, for comparing.
func generic(v any) any {
	b, err := json.Marshal(v)
	if err != nil {
		panic(err)
	}
	var out any
	mustArg(b, &out)
	return out
}

// diff is the first place two decoded JSON values differ, as a path and both values.
func diff(path string, want, got any) string {
	switch w := want.(type) {
	case map[string]any:
		g, ok := got.(map[string]any)
		if !ok {
			return fmt.Sprintf("%s: want %v, got %v", path, want, got)
		}
		keys := map[string]bool{}
		for k := range w {
			keys[k] = true
		}
		for k := range g {
			keys[k] = true
		}
		for _, k := range sortedKeys(keys) {
			if d := diff(path+"."+k, w[k], g[k]); d != "" {
				return d
			}
		}
		return ""
	case []any:
		g, ok := got.([]any)
		if !ok || len(g) != len(w) {
			return fmt.Sprintf("%s: want %v, got %v", path, want, got)
		}
		for i := range w {
			if d := diff(fmt.Sprintf("%s[%d]", path, i), w[i], g[i]); d != "" {
				return d
			}
		}
		return ""
	}
	if !reflect.DeepEqual(want, got) {
		return fmt.Sprintf("%s: want %v, got %v", path, want, got)
	}
	return ""
}

func sortedKeys(m map[string]bool) []string {
	var out []string
	for k := range m {
		out = append(out, k)
	}
	sort.Strings(out)
	return out
}

func TestVectors(t *testing.T) {
	b, err := os.ReadFile("vectors/vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var v vectors
	if err := json.Unmarshal(b, &v); err != nil {
		t.Fatal(err)
	}
	if v.Version != 1 {
		t.Fatalf("vectors version %d, want 1", v.Version)
	}
	n, bad := 0, 0
	for _, c := range v.Cases {
		g := New(optionsOf(c.Env))
		if g == nil {
			t.Fatalf("env %s does not validate: %v", c.Env, optionsOf(c.Env).Validate())
		}
		for _, s := range c.Calls {
			n++
			var want any
			if err := json.Unmarshal(s.Out, &want); err != nil {
				t.Fatal(err)
			}
			got := generic(call(g, s))
			var d string
			if s.Call == "contrast" {
				if w, g := want.(float64), got.(float64); math.Abs(w-g) > 1e-6 {
					d = fmt.Sprintf(": want %v, got %v", w, g)
				}
			} else {
				d = diff("", want, got)
			}
			if d != "" {
				bad++
				if bad <= 8 {
					args, _ := json.Marshal(s.Args)
					t.Errorf("differs: env %s, call %d %s(%s)\n  at out%s", c.Env, n, s.Call, args, d)
				}
			}
		}
	}
	for _, m := range v.Mix {
		n++
		var a, b string
		var x float64
		mustArg(m.Args[0], &a)
		mustArg(m.Args[1], &b)
		mustArg(m.Args[2], &x)
		if got := Mix(a, b, x); got != m.Out {
			bad++
			t.Errorf("differs: mix(%s, %s, %v): want %s, got %s", a, b, x, m.Out, got)
		}
	}
	if bad > 0 {
		t.Fatalf("vectors: %d of %d calls differ", bad, n)
	}
	t.Logf("vectors: all %d calls match", n)
}

// What the API promises, beyond the vectors (js/test/api.test.mjs).

func TestSameTextSameColour(t *testing.T) {
	a := New(Options{Seed: "api", Scheme: "light", Accent: "#0faaaa"}).FromText("news.example.com").Hex()
	b := New(Options{Seed: "other", Scheme: "light", Accent: "#0faaaa"}).FromText("news.example.com").Hex()
	if a != b {
		t.Fatalf("same text, different colours: %s %s", a, b)
	}
}

func hexes(p Palette) []string {
	var out []string
	for _, c := range p.Colours {
		out = append(out, c.Hex())
	}
	return out
}

func TestReplay(t *testing.T) {
	a, b := New(Options{Seed: "s1"}), New(Options{Seed: "s1"})
	one := a.Random()
	b.Random()
	pa, pb := a.RandomN(5, RandomOptions{}), b.RandomN(5, RandomOptions{})
	if !reflect.DeepEqual(hexes(pa), hexes(pb)) {
		t.Fatal("same seed and calls, different colours")
	}
	r, err := Replay(pa.Replay)
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(hexes(r), hexes(pa)) {
		t.Fatalf("replay %q gives %v, want %v", pa.Replay, hexes(r), hexes(pa))
	}
	r1, err := Replay(one.Replay)
	if err != nil || len(r1.Colours) != 1 || r1.Colours[0].Hex() != one.Hex() || r1.Replay != one.Replay {
		t.Fatalf("replay of one colour: %v %v", r1, err)
	}
	// an environment with everything set, and a seed that needs escaping
	e := New(Options{Seed: "a;b=c%d", Scheme: "dark", Background: "#1c1d20", Accent: "#faa804", Contrast: "wcag2",
		Hues: [][2]float64{{20, 200.5}}, Avoid: []string{"#d93025", "350"}, Spread: 30, Inks: []string{"#fff4d6", "#14213d"}})
	e.Fluent(2, FluentOptions{From: "random"})
	for _, p := range []Palette{
		e.Distinct(3, DistinctOptions{From: "random", Avoid: []string{"#3470d0"}, Spread: 10}),
		e.Fluent(4, FluentOptions{Arc: 90, From: "random"}),
		e.RandomN(3, RandomOptions{Independent: true, Avoid: []string{"120"}}),
	} {
		r, err := Replay(p.Replay)
		if err != nil {
			t.Fatal(err)
		}
		if !reflect.DeepEqual(hexes(r), hexes(p)) || r.Replay != p.Replay {
			t.Fatalf("replay %q gives %v, want %v", p.Replay, hexes(r), hexes(p))
		}
	}
	// negative bands and bare hex round-trip: bands as a..b, colours as #rrggbb, hues as numbers
	n := New(Options{Seed: "neg", Hues: [][2]float64{{-10, 20}, {180, 300.5}}, Avoid: []string{"D93025", "-20", "350.0"}})
	for _, p := range []Palette{
		n.RandomN(4, RandomOptions{Avoid: []string{"3470d0", "abc", "90"}, Spread: 12}),
		n.Distinct(3, DistinctOptions{From: "random", Avoid: []string{"#3470D0"}}),
	} {
		for _, part := range []string{"hues=-10..20,180..300.5", "eavoid=#d93025,-20,350"} {
			if !strings.Contains(p.Replay, part) {
				t.Fatalf("replay %q lacks %q", p.Replay, part)
			}
		}
		r, err := Replay(p.Replay)
		if err != nil {
			t.Fatal(err)
		}
		if !reflect.DeepEqual(hexes(r), hexes(p)) || r.Replay != p.Replay {
			t.Fatalf("replay %q gives %v %q, want %v", p.Replay, hexes(r), r.Replay, hexes(p))
		}
	}
	if p := n.RandomN(1, RandomOptions{Avoid: []string{"3470d0", "abc", "90"}}); !strings.Contains(p.Replay, "avoid=#3470d0,#aabbcc,90;") {
		t.Fatalf("avoid written as %q", p.Replay)
	}
	if _, err := Replay("gulal0;random;seed=x"); err == nil {
		t.Fatal("a replay from another version was accepted")
	}
}

// A shuffled scene keeps its picks, changes its others call to call, and replays.
func TestSceneShuffle(t *testing.T) {
	g := New(Options{Seed: "shuffle", Scheme: "dark"})
	o := SceneOptions{Picks: []string{"#3f6b4a", "#a7c48a"}, Shuffle: true}
	p, q := g.Scene(5, o), g.Scene(5, o)
	if p.Colours[0].Hex() != "#3f6b4a" || q.Colours[1].Hex() != "#a7c48a" || p.Colours[2].Hex() == q.Colours[2].Hex() {
		t.Fatalf("shuffle: %v %v", p.Colours[2], q.Colours[2])
	}
	r, err := Replay(q.Replay)
	if err != nil || len(r.Colours) != 5 {
		t.Fatal(err)
	}
	for i := range r.Colours {
		if r.Colours[i].Hex() != q.Colours[i].Hex() {
			t.Errorf("replay %d: %s, want %s", i, r.Colours[i].Hex(), q.Colours[i].Hex())
		}
	}
}

// Radiant: chroma 0.24 companions, shade keeps more strength than calm, and a replay.
func TestRadiant(t *testing.T) {
	g := New(Options{Seed: "radiant", Scheme: "dark"})
	vivid := g.Scene(5, SceneOptions{Picks: []string{"#3f6b4a"}, Radiant: true})
	if vivid.Colours[1].chroma != 0.24 {
		t.Errorf("companion chroma %v", vivid.Colours[1].chroma)
	}
	// a companion's shade passes the calm cap of 0.35 × min(L, 1 − L)
	L, C, _ := lch(mustParse(vivid.Colours[1].Shade(2, ShadeOptions{})))
	if C <= 0.35*math.Min(L, 1-L)+0.005 {
		t.Errorf("radiant shade chroma %v at L %v held to the calm cap", C, L)
	}
	p := g.Scene(5, SceneOptions{Radiant: true})
	r, err := Replay(p.Replay)
	if err != nil || r.Colours[3].Hex() != p.Colours[3].Hex() {
		t.Fatalf("replay %v %v", err, p.Replay)
	}
}

func mustParse(h string) rgb8 {
	v, err := parse(h)
	if err != nil {
		panic(err)
	}
	return v
}

// Soft: out of the olive band, airy fills, slate rather than brown at the dark end, a replay.
func TestSoft(t *testing.T) {
	g := New(Options{Seed: "soft", Scheme: "dark"})
	for k := 0; k < 20; k++ {
		for _, c := range g.Scene(5, SceneOptions{Soft: true}).Colours {
			if c.hue > 75 && c.hue < 125 {
				t.Fatalf("soft hue %v in the olive band", c.hue)
			}
		}
	}
	red := g.Scene(1, SceneOptions{Picks: []string{"#c0392b"}, Soft: true}).Colours[0]
	L, C, _ := lch(mustParse(red.Shade(1, ShadeOptions{})))
	if C > 0.2*L+0.01 {
		t.Errorf("soft night shade chroma %v at L %v", C, L)
	}
	p := g.Scene(5, SceneOptions{Soft: true})
	r, err := Replay(p.Replay)
	if err != nil || r.Colours[4].Hex() != p.Colours[4].Hex() {
		t.Fatalf("replay %v %v", err, p.Replay)
	}
	if len(g.Scene(5, SceneOptions{Soft: true, Radiant: true}).Colours) != 0 {
		t.Error("soft and radiant together")
	}
}

func TestPickedSeed(t *testing.T) {
	if s := New(Options{}).Seed(); !regexp.MustCompile(`^[0-9a-f]{8}$`).MatchString(s) {
		t.Fatalf("picked seed %q", s)
	}
}

func TestSwatchReads(t *testing.T) {
	g := New(Options{Seed: "api", Scheme: "light", Accent: "#0faaaa"})
	s := g.Swatch("#5b2a86", SwatchOptions{})
	for _, ink := range []string{s.Ink, s.Muted, s.Tonal, s.Complementary, s.Accent} {
		if g.Contrast(ink, s.Background) < 60 {
			t.Errorf("%s does not read on %s", ink, s.Background)
		}
	}
	h := s.Harmony()
	for _, list := range [][]string{h.Analogous, h.Complementary, h.Split, h.Triadic, h.Square} {
		for _, c := range list {
			if g.Contrast(c, s.Background) < 60 {
				t.Errorf("harmony %s does not read on %s", c, s.Background)
			}
		}
	}
	if ink := g.Swatch("#ffffff", SwatchOptions{Inks: []string{"#eeeeee", "#14213d", "#333333"}}).Ink; ink != "#14213d" {
		t.Errorf("best ink %s", ink)
	}
	if v := s.Vars(""); v["--gulal-accent"] != s.Accent || len(v) != 7 {
		t.Errorf("vars %v", v)
	}
}

// A colour adapted with Keep has its own strength, where its lightness can hold it: a brand
// colour is not dulled, a near-grey is not coloured, and both read.
func TestAdaptKeep(t *testing.T) {
	for _, scheme := range []string{"light", "dark"} {
		g := New(Options{Seed: "api", Scheme: scheme, Accent: "#0faaaa"})
		page := map[string]string{"light": "#ffffff", "dark": "#1c1d20"}[scheme]
		chroma := func(hex string) float64 { v, _ := parse(hex); _, c, _ := lch(v); return c }
		grey, brand := g.Adapt("#64748b", AdaptOptions{Keep: true}), g.Adapt("#8b5cf6", AdaptOptions{Keep: true})
		for _, x := range []string{grey.Hex(), grey.Ink(), grey.Mark()} {
			if c := chroma(x); math.Abs(c-chroma("#64748b")) > 0.005 {
				t.Errorf("%s: near-grey became %s, chroma %.3f", scheme, x, c)
			}
		}
		if chroma(brand.Hex()) < chroma(g.Adapt("#8b5cf6").Hex())+0.05 {
			t.Errorf("%s: a vivid colour was dulled to %s", scheme, brand.Hex())
		}
		for _, c := range []*Colour{grey, brand} {
			if g.Contrast(c.Ink(), page) < 60 || g.Contrast(c.Solid().Ink, c.Hex()) < 60 {
				t.Errorf("%s: %s or its ink %s does not read", scheme, c.Hex(), c.Ink())
			}
		}
	}
}

// A hover is a step off its background that the ink still reads on, at the background's
// strength, or what the new lightness can hold of it.
func TestHover(t *testing.T) {
	for _, contrast := range []string{"apca", "wcag2"} {
		g := New(Options{Seed: "api", Contrast: contrast})
		level := levelsOf(contrast).ink
		for h := 0.0; h < 360; h += 15 {
			for l := 0.0; l <= 1; l += 0.05 {
				for _, c := range []float64{0, 0.04, 0.12, 0.3} {
					bg := rgb(l, c, h)
					s := g.Swatch(hexOf(bg), SwatchOptions{})
					hover, _ := parse(s.Hover())
					was, is := g.Contrast(s.Ink, s.Background), g.Contrast(s.Ink, s.Hover())
					if is < level && is < was {
						t.Errorf("%s %s: %s reads %.1f, on its hover %s %.1f", contrast, s.Background, s.Ink, was, s.Hover(), is)
					}
					if d := apart(bg, hover); d < 0.03 {
						t.Errorf("%s %s: the hover %s does not show: %.3f", contrast, s.Background, s.Hover(), d)
					}
					L, C, H := lch(bg)
					hL, hC, _ := lch(hover)
					// 8 bits have too few levels near black to compare strengths
					if _, most, _ := lch(rgb(hL, C, H)); L > 0.15 && math.Abs(hC-most) > 0.01 {
						t.Errorf("%s %s: chroma %.3f became %.3f", contrast, s.Background, C, hC)
					}
				}
			}
		}
	}
}

func TestBadInput(t *testing.T) {
	if New(Options{Background: "nope"}) != nil {
		t.Error("New took a bad background")
	}
	g := New(Options{Seed: "x"})
	if g.Adapt("#12") != nil || g.Swatch("zz", SwatchOptions{}) != nil || g.Next([]string{"q"}) != nil {
		t.Error("a bad colour was taken")
	}
	if !math.IsNaN(g.Contrast("#fff", "nope")) {
		t.Error("contrast of a bad colour")
	}
	if g.Hue(0).Shade(-1, ShadeOptions{}) != "" || g.Hue(0).Shade(1, ShadeOptions{From: "nope"}) != "" || Mix("#fff", "nope", 0.5) != "" || Mix("#fff", "#000", math.NaN()) != "" {
		t.Error("shade or mix took bad input")
	}
	if len(g.Scene(5, SceneOptions{Picks: []string{"#fff", "#000", "#f00"}}).Colours) != 0 || len(g.Scene(5, SceneOptions{Picks: []string{"#zz"}}).Colours) != 0 || len(g.Scene(0, SceneOptions{}).Colours) != 0 {
		t.Error("scene took bad input")
	}
	if !strings.HasPrefix(fmt.Sprint(Options{Accent: "x"}.Validate()), "gulal:") {
		t.Error("Validate")
	}
}

// Depth tones: six steps from the page or a sky are six distinct tones, never black or white.
func TestShadeDistinct(t *testing.T) {
	for _, k := range []struct {
		scheme, from string
		up           bool
	}{{"light", "", false}, {"dark", "", false}, {"dark", "", true}, {"light", "#9ec9e8", true}, {"dark", "#0b1026", false}} {
		c := New(Options{Seed: "api", Scheme: k.scheme}).Hue(140)
		seen := map[string]bool{}
		for n := 0; n <= 6; n++ {
			h := c.Shade(float64(n), ShadeOptions{From: k.from, Up: k.up})
			if seen[h] || h == "#000000" || h == "#ffffff" {
				t.Errorf("%v: step %d gives %s again or an end", k, n, h)
			}
			seen[h] = true
		}
	}
	if Mix("#9ec9e8", "#2f4f2f", 0) != "#9ec9e8" || Mix("#9ec9e8", "#2f4f2f", 7) != "#2f4f2f" {
		t.Error("mix ends")
	}
}

func TestConcurrent(t *testing.T) {
	g := New(Options{Seed: "c"})
	done := make(chan bool)
	for i := 0; i < 8; i++ {
		go func() {
			for j := 0; j < 50; j++ {
				g.Random().Hex()
			}
			done <- true
		}()
	}
	for i := 0; i < 8; i++ {
		<-done
	}
	if g.at != 8*50*3 {
		t.Fatalf("stream at %d", g.at)
	}
}
