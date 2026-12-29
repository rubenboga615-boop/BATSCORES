class_name Interface extends Control
## Stick, buttons and the two sheets of moods and gestures, drawn in the colours of her clothes. Every finger is followed by itself, so she can run, turn the view and jump at once.
signal appui(quoi: String)
var manche := Vector2.ZERO; var vue := Vector2.ZERO; var courir := false; var contexte := "": set = _contexte
var saut_dit := "Sauter": set = _saut
var doigts := {}; var feuille := ""; var choisi := ""; var astuce := 9.0
const SARCELLE := Color("1f6f6c"); const CREME := Color("fff3e0"); const OR := Color("e8b04a"); const ROUGE := Color("c0392f")
const HUMEURS := [["neutre", "Neutre"], ["sourire", "Sourire"], ["joie", "Joie"], ["rire", "Rire"], ["clin", "Clin d'œil"], ["timidite", "Timide"], ["tristesse", "Triste"], ["colere", "Colère"], ["surprise", "Surprise"], ["peur", "Peur"], ["determination", "Décidée"], ["sommeil", "Sommeil"]]
const GESTES := [["Wave", "Coucou"], ["Bow", "Saluer"], ["Cheer", "Hourra"], ["Dance", "Danser"], ["Idle_Look", "Regarder derrière"], ["parler", "Parler"]]
var ombre: Theme

func _ready() -> void: set_anchors_and_offsets_preset(PRESET_FULL_RECT); mouse_filter = MOUSE_FILTER_IGNORE; resized.connect(queue_redraw)
func _contexte(v: String) -> void:
	if v != contexte: contexte = v; queue_redraw()
func _saut(v: String) -> void:
	if v != saut_dit: saut_dit = v; queue_redraw()
func base() -> Vector2: return Vector2(170, size.y - 165)
const R := 105.0
## Name, middle, radius, colour, words.
func ronds() -> Array:
	var w := size.x; var h := size.y
	var l := [["saut", Vector2(w - 125, h - 125), 78.0, ROUGE, saut_dit], ["courir", Vector2(w - 292, h - 92), 58.0, OR if courir else SARCELLE, "Courir"], ["coup", Vector2(w - 272, h - 226), 58.0, SARCELLE, "Coup"], ["pied", Vector2(w - 132, h - 290), 58.0, SARCELLE, "Coup de pied"], ["esquive", Vector2(w - 418, h - 80), 50.0, SARCELLE, "Esquive"]]
	if contexte != "": l.append(["action", Vector2(w - 412, h - 212), 68.0, OR, contexte])
	return l
func onglets() -> Array: var w := size.x; return [["humeurs", Rect2(w - 660, 22, 200, 56), "Expressions"], ["gestes", Rect2(w - 448, 22, 200, 56), "Gestes"], ["portrait", Rect2(w - 236, 22, 200, 56), "Voir son visage"]]
func cases() -> Array:
	var l: Array = HUMEURS if feuille == "humeurs" else (GESTES if feuille == "gestes" else []); var a := []; var x0 := size.x - 660
	for i in l.size(): a.append([l[i][0], Rect2(x0 + (i % 3) * 210, 92 + (i / 3) * 64, 200, 56), l[i][1]])
	return a

func _input(e: InputEvent) -> void:
	if e is InputEventScreenTouch:
		if e.pressed: _pose(e.index, e.position)
		else:
			if doigts.get(e.index) == "manche": manche = Vector2.ZERO
			doigts.erase(e.index)
		queue_redraw()
	elif e is InputEventScreenDrag:
		var q: String = doigts.get(e.index, "")
		if q == "manche": manche = ((e.position - base()) / (R * 0.8)).limit_length(1.0); queue_redraw()
		elif q == "vue": vue += e.relative
func _pose(i: int, p: Vector2) -> void:
	astuce = minf(astuce, 3.0)
	for r: Array in ronds():
		if p.distance_to(r[1]) < r[2] + 8: doigts[i] = r[0]; if r[0] == "courir": courir = not courir
		if doigts.get(i, "") == r[0]: appui.emit(r[0]); return
	for o: Array in onglets():
		if o[1].has_point(p): doigts[i] = o[0]; if o[0] == "portrait": appui.emit("portrait")
		if doigts.get(i, "") == o[0]: feuille = "" if feuille == o[0] or o[0] == "portrait" else o[0]; return
	for c: Array in cases():
		if c[1].grow(4).has_point(p): doigts[i] = "case"; choisi = c[0]; appui.emit(("humeur:" if feuille == "humeurs" else "geste:") + c[0]); return
	if p.distance_to(base()) < R * 1.9 and not doigts.values().has("manche"): doigts[i] = "manche"; manche = ((p - base()) / (R * 0.8)).limit_length(1.0); return
	doigts[i] = "vue"; if feuille != "": feuille = ""
func _process(dt: float) -> void:
	if astuce > 0.0: astuce -= dt; queue_redraw()

func _mot(t: String, au: Vector2, large: float, taille: int, c: Color) -> void:
	var f := get_theme_default_font(); var lignes := t.split(" ") if f.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, taille).x > large else PackedStringArray([t])
	if lignes.size() == 3: lignes = PackedStringArray([lignes[0], lignes[1] + " " + lignes[2]])
	for i in lignes.size(): var s := f.get_string_size(lignes[i], HORIZONTAL_ALIGNMENT_LEFT, -1, taille); draw_string(f, au + Vector2(-s.x / 2, taille * 0.36 + (i - (lignes.size() - 1) / 2.0) * taille * 1.12), lignes[i], HORIZONTAL_ALIGNMENT_LEFT, -1, taille, c)
func _draw() -> void:
	var b := base(); draw_circle(b, R, Color(SARCELLE, 0.42), true, -1, true); draw_circle(b, R, Color(CREME, 0.75), false, 3.0, true); draw_circle(b + manche * R * 0.62, 44, CREME, true, -1, true); draw_circle(b + manche * R * 0.62, 44, OR, false, 4.0, true)
	for r: Array in ronds():
		var bas: bool = doigts.values().has(r[0]); var clair: bool = r[3] == OR
		draw_circle(r[1], r[2] * (0.94 if bas else 1.0), Color(r[3], 0.96 if bas else 0.84), true, -1, true); draw_circle(r[1], r[2] * (0.94 if bas else 1.0) - 5, Color(CREME, 0.8), false, 2.5, true); _mot(r[4], r[1], r[2] * 1.72, 23 if r[2] > 60 else 20, Color("2a1512") if clair else CREME)
	for o: Array in onglets(): _case(o[1], o[2], feuille == o[0])
	for c: Array in cases(): _case(c[1], c[2], choisi == c[0])
	if astuce > 0.0:
		var a := clampf(astuce, 0.0, 1.0); draw_style_box(_boite(Color(SARCELLE, 0.86 * a)), Rect2(size.x / 2 - 330, size.y - 74, 420, 50)); _mot("Glisse à droite pour tourner la vue", Vector2(size.x / 2 - 120, size.y - 49), 410, 21, Color(CREME, a))
func _boite(c: Color) -> StyleBoxFlat: var s := StyleBoxFlat.new(); s.bg_color = c; s.set_corner_radius_all(16); s.set_border_width_all(2); s.border_color = Color(CREME, 0.7 * c.a); return s
func _case(r: Rect2, t: String, oui: bool) -> void: draw_style_box(_boite(OR if oui else Color(SARCELLE, 0.88)), r); _mot(t, r.get_center(), r.size.x - 16, 21, Color("2a1512") if oui else CREME)
