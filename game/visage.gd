class_name Visage extends SkeletonModifier3D
## Everything that moves in a face: blinks, gaze, expressions, speech. The face is drawn live from these curves by visage.gdshader.
##   suzu.visage.exprimer("joie"); suzu.visage.regarder(ami); suzu.visage.parle = true
## The lines and their timing are after src/player/face.ts of anime-pilot, (c) 2026 Andrew DiZenzo, MIT License.

# brow inner, middle, outer (mm up), drawn together; upper lid up, tilt (+: inner end down), shut; lower lid up; shut as an arch;
# mouth corners, open, width, round, teeth; iris size, blush, gaze x, y; right eye shut (a wink)
const CLES := ["bi", "bm", "bo", "bx", "lid", "tilt", "shut", "low", "arch", "smile", "open", "wide", "round", "teeth", "iris", "blush", "gx", "gy", "wink"]
const REPOS := {"wide": 1.0, "teeth": 1.0, "iris": 1.0, "blush": 0.42}
const EXPRESSIONS := {
	"neutre": {"smile": 0.45, "bi": 0.6},
	"sourire": {"bm": 1.0, "low": 2.2, "smile": 1.7, "wide": 1.1, "blush": 0.5},
	"joie": {"bi": 1.5, "bm": 2.4, "bo": 1.5, "lid": 0.6, "low": 2.2, "smile": 1.0, "open": 9.0, "wide": 1.15, "blush": 0.6},
	"rire": {"bi": 2.0, "bm": 3.2, "bo": 1.5, "shut": 1.0, "arch": 1.0, "smile": 1.0, "open": 11.5, "wide": 1.25, "blush": 0.65},
	"tristesse": {"bi": 5.5, "bm": 0.5, "bo": -3.6, "bx": 1.0, "lid": -2.2, "tilt": -4.6, "low": 1.8, "smile": -1.3, "wide": 0.95, "gy": -2.4, "blush": 0.3},
	"colere": {"bi": -6.5, "bm": -2.2, "bo": 3.4, "bx": 4.0, "lid": -0.8, "tilt": 5.0, "low": 2.4, "smile": -1.5, "open": 9.5, "wide": 1.15, "iris": 0.92, "blush": 0.35},
	"surprise": {"bi": 4.0, "bm": 5.0, "bo": 4.0, "lid": 2.0, "low": -0.8, "open": 9.0, "wide": 0.52, "round": 1.0, "teeth": 0.0, "iris": 0.86},
	"peur": {"bi": 5.0, "bm": 2.6, "bo": -1.0, "bx": 2.5, "lid": 1.6, "tilt": -1.0, "smile": -1.0, "open": 4.5, "wide": 0.9, "iris": 0.74, "blush": 0.15},
	"determination": {"bi": -5.0, "bm": -1.6, "bo": 2.4, "bx": 3.0, "lid": -1.0, "tilt": 3.4, "low": 1.2, "smile": 0.35},
	"timidite": {"bi": 3.4, "bm": 1.6, "bo": -1.0, "bx": 1.0, "lid": -1.8, "tilt": -1.0, "low": 1.4, "smile": 0.3, "wide": 0.7, "blush": 0.95, "gx": 3.6, "gy": -2.6},
	"clin": {"bi": 1.0, "bm": 2.0, "bo": 1.0, "low": 1.8, "smile": 1.0, "arch": 1.0, "wink": 1.0, "open": 5.0, "blush": 0.55},
	"sommeil": {"bm": -0.8, "bo": -1.4, "shut": 1.0, "smile": 0.2},
}

## Seconds an expression takes to come.
@export var duree := 0.16
## Turn head and eyes to the target, at most this many degrees with the head.
@export var tour_max := 50.0
@export var parle := false
## Beyond this distance the painted face is shown instead, to spare the phone.
@export var portee := 14.0
var peaux: Array[ShaderMaterial] = []  # the face, its ink line, then all that gives way with it
var maille: MeshInstance3D; var surface := 0; var proche: Material; var loin: Material
var clignements := true
var cible: Variant = null
## How she bends her head beyond what the clip does; her hair hangs by it (vent.gd).
var incline := Quaternion.IDENTITY
var humeur := "neutre"
var tete := -1; var cou := -1; var repos: Basis
var but := PackedFloat32Array(); var etat := PackedFloat32Array(); var courbe := PackedVector2Array()
var suivant := 2.2; var depuis := -1.0; var double := false; var heure := 0.0
var regard := Vector2.ZERO; var saut := Vector2.ZERO; var prochain_saut := 1.0; var tourne := Vector2.ZERO; var voix := 0.0
static var _pts := {}
## A man's lines, in the same places of the same lists; `homme` is set before he enters the tree.
var homme := false; var bouche := 1434.0; var traces := {}; static var _pts_h := {}
const TEINTE := [Vector3(0.6353, 0.2902, 0.0863), Vector3(0.4314, 0.1647, 0.0627), Vector3(0.8863, 0.5412, 0.1216), Vector3(0.9843, 0.7412, 0.2353), Vector3(1.0, 0.8863, 0.4941), Vector3(0.4784, 0.1804, 0.0549), Vector3(0.2902, 0.1098, 0.0549), Vector3(0.1647, 0.0588, 0.0471), Vector3(0.1647, 0.0627, 0.0510), Vector3(0.4157, 0.1647, 0.0706)]
const TEINTE_H := [Vector3(0.15, 0.14, 0.66), Vector3(0.08, 0.07, 0.36), Vector3(0.20, 0.27, 0.93), Vector3(0.90, 0.68, 0.42), Vector3(1.0, 0.88, 0.56), Vector3(0.09, 0.08, 0.42), Vector3(0.09, 0.08, 0.36), Vector3(0.04, 0.03, 0.17), Vector3(0.04, 0.03, 0.14), Vector3(0.13, 0.11, 0.42)]
static func _tracer_h() -> void:
	var lid := [[-17.0, -5.5], [-15.0, -3.0], [-11.0, 0.2], [-6.0, 3.0], [0.0, 4.9], [6.0, 5.9], [12.0, 6.4], [17.0, 6.3], [21.5, 5.2]]
	_pts_h = {"lid": _le_long(lid, 16), "under": _le_long([[-19.0, -5.4], [-17.0, -4.0], [-14.6, -1.8]] + lid.slice(2), 16),
		"low": _le_long([[21.5, 5.2], [20.6, 1.8], [18.2, -1.9], [14.2, -4.8], [9.0, -6.7], [3.0, -7.7], [-3.0, -8.0], [-9.0, -7.6], [-14.0, -6.7], [-17.0, -5.5]], 16),
		"top": _le_long([[-19.0, -5.2], [-15.0, -0.9], [-9.4, 3.1], [-3.2, 6.3], [4.0, 8.5], [11.0, 9.7], [17.0, 10.0], [23.0, 9.4], [29.0, 7.9]], 16),
		"wing": _le_long([[29.0, 7.9], [25.0, 5.7], [23.0, 3.3], [21.0, 0.8], [19.4, -1.2], [20.2, 0.6], [20.9, 2.7], [21.5, 5.2]], 11),
		"t0": _le_long([[16.0, 8.8], [19.0, 9.2], [21.5, 10.0], [23.6, 11.2]], 5), "t1": _le_long([[20.0, 7.6], [23.0, 8.0], [25.5, 8.9], [27.6, 10.2]], 5), "t2": _le_long([[-11.0, 1.2], [-14.0, -1.4], [-16.6, -3.6], [-19.6, -5.6]], 5),
		"crease": _le_long([[19.0, 13.2], [12.0, 13.4], [4.0, 12.4], [-3.0, 10.2], [-8.6, 7.0], [-12.6, 3.6]], 8),
		"brow": _le_long([[15.0, 1501.2], [20.0, 1503.0], [27.0, 1505.2], [34.0, 1507.2], [41.0, 1509.0], [48.0, 1510.4], [55.0, 1511.0], [61.0, 1510.4], [66.0, 1508.4]], 12),
		"mouth": _le_long([[0.2, 1427.0], [4.0, 1427.2], [8.0, 1427.0], [12.6, 1426.2]], 8),
		"nose": _le_long([[0.2, 1466.0], [-3.4, 1457.0], [-7.6, 1447.6], [-4.0, 1444.4], [0.4, 1441.6], [0.5, 1448.0], [0.4, 1456.0], [0.3, 1464.0]], 8)}

static func _large(l: Array) -> Array:
	return l.map(func(p): return [p[0], p[1] + 1.9 * exp(-(p[0] - 1.0) * (p[0] - 1.0) / 170.0) * (1.0 if p[1] > 1.5 else (-0.35 if p[1] < -4.0 else 0.0))])
static func _le_long(l: Array, n: int) -> PackedVector2Array:
	var out := PackedVector2Array()
	for i in n:
		var s := minf(l.size() - 1.0001, float(i) / (n - 1) * (l.size() - 1)); var k := int(s); var b := Vector2(l[k][0], l[k][1]); var c := Vector2(l[k + 1][0], l[k + 1][1])
		var a := Vector2(l[k - 1][0], l[k - 1][1]) if k > 0 else 2.0 * b - c; var d := Vector2(l[k + 2][0], l[k + 2][1]) if k + 2 < l.size() else 2.0 * c - b
		out.append(b.cubic_interpolate(c, a, d, s - k))
	return out
static func _tracer() -> void:
	var lid := [[-14.8, -2.2], [-14.6, 0.0], [-13.3, 2.0], [-10.9, 3.9], [-7.8, 5.6], [-4.2, 7.1], [-0.2, 7.9], [4.3, 8.1], [8.7, 7.5], [13.2, 6.3], [16.8, 5.2], [19.7, 3.5]]
	var l2 := _large(lid)
	_pts = {
		"lid": _le_long(l2, 16), "under": _le_long([[-17.5, -1.0], [-15.7, 0.5], [-13.6, 2.2]] + l2.slice(3), 16),
		"low": _le_long(_large([[19.7, 3.5], [18.7, 0.9], [17.9, -1.8], [16.2, -4.6], [14.1, -7.1], [11.4, -9.2], [8.3, -10.6], [4.3, -11.4], [-0.2, -11.8], [-4.6, -11.3], [-8.7, -9.8], [-11.8, -7.7], [-13.9, -4.9], [-14.8, -2.2]]), 16),
		"top": _le_long(_large([[-17.5, -0.8], [-15.2, 1.7], [-12.9, 4.1], [-10.4, 6.8], [-7.3, 8.9], [-3.3, 10.6], [0.7, 11.6], [5.2, 12.1], [9.6, 12.1], [13.2, 11.6], [16.3, 10.5], [19.0, 9.3], [22.1, 8.0], [25.9, 6.6]]), 16),
		"wing": _le_long([[25.9, 6.6], [23.3, 3.2], [21.2, 0.7], [19.5, -2.1], [17.9, -4.5], [16.2, -6.1], [17.1, -3.8], [18.0, -1.6], [18.8, 0.9], [19.7, 3.5]], 11),
		"t0": _le_long([[10.1, 11.1], [12.8, 11.6], [14.6, 12.4], [16.1, 13.8]], 5), "t1": _le_long([[15.4, 9.3], [17.7, 9.7], [19.6, 10.7], [21.4, 12.4]], 5), "t2": _le_long([[-8.4, 7.2], [-11.8, 5.5], [-14.6, 3.8], [-17.2, 2.4]], 5),
		"crease": _le_long(_large([[5.6, 14.8], [1.6, 14.7], [-2.9, 14.2], [-6.9, 13.2], [-10.4, 12.0], [-13.4, 10.4], [-15.6, 8.9]]), 8),
		"brow": _le_long([[16.5, 1512.2], [20.0, 1514.0], [25.0, 1515.6], [30.4, 1516.8], [35.7, 1517.4], [41.1, 1517.4], [46.4, 1516.8], [51.8, 1515.6], [56.0, 1514.2], [59.0, 1512.8]], 12),
		"mouth": _le_long([[2.0, 1434.2], [4.0, 1434.5], [6.2, 1434.5], [8.5, 1434.2], [10.9, 1433.5]], 8),
		"nose": _le_long([[0.0, 1466.6], [-1.4, 1465.7], [-3.2, 1462.9], [-3.8, 1460.7], [-2.2, 1458.7], [-0.7, 1457.6], [0.1, 1458.4], [0.2, 1462.5]], 8)}

func _ready() -> void:
	if _pts.is_empty(): _tracer()
	if homme and _pts_h.is_empty(): _tracer_h()
	traces = _pts_h if homme else _pts
	for m in peaux: m.set_shader_parameter("uTeinte", TEINTE)
	if homme:
		bouche = 1427.0; for m in peaux: m.set_shader_parameter("homme", 1.0); m.set_shader_parameter("uBouche", bouche); m.set_shader_parameter("uOeil", Vector2(36.8, 1489.0)); m.set_shader_parameter("uSourcil", Vector3(0.150, 0.125, 0.235)); m.set_shader_parameter("uTeinte", TEINTE_H)
	but.resize(CLES.size()); etat.resize(CLES.size()); courbe.resize(260); suivant = 1.2 + randf() * 2.0
	for i in 8: courbe[220 + i] = traces["nose"][i]
	exprimer("neutre"); etat = but.duplicate()
	var k := get_skeleton(); tete = k.find_bone("Head"); cou = k.get_bone_parent(tete); repos = k.get_bone_global_rest(tete).basis.orthonormalized()

## Show an expression, wholly or in part. Unknown names are reported.
func exprimer(nom: String, force := 1.0) -> void:
	if not EXPRESSIONS.has(nom): push_error("expression inconnue : " + nom); return
	humeur = nom
	for i in CLES.size():
		var calme: float = REPOS.get(CLES[i], 0.0); but[i] = lerpf(calme, EXPRESSIONS[nom].get(CLES[i], calme), force)
	if homme:
		# He shows less: hardly a blush, and no smile when at rest.
		but[CLES.find("blush")] *= 0.30 if nom != "timidite" else 0.75
		if nom == "neutre": but[CLES.find("smile")] = -0.15; but[CLES.find("bi")] = 0.0
func immediat() -> void: etat = but.duplicate()
## Look at a node or a place in the world; null: straight ahead.
func regarder(quoi: Variant) -> void: cible = quoi; cligner()
func cligner() -> void:
	if depuis < 0.0: depuis = 0.0; double = true

func _e(nom: String) -> float: return etat[CLES.find(nom)]

func _oeil(at: int, ferme: float, cote: float, aside: float) -> void:
	var arch := _e("arch"); var lift := _e("lid"); var tilt := _e("tilt"); var low := _e("low")
	var seam := func(x: float) -> float: return lerpf(-7.6 + 0.018 * x * x, 3.4 - 0.030 * (x - 2.0) * (x - 2.0), arch) if not homme else lerpf(-5.6 + 0.012 * x * x + 0.10 * x, 2.6 - 0.022 * (x - 2.0) * (x - 2.0), arch)
	# In profile the upper lid is drawn higher, most of all its outer corner. An expression moves its middle or tilts it.
	var rise := func(x: float) -> float: return aside * (2.9 + (0.0125 if x > 4.0 else 0.006) * (x - 4.0) * (x - 4.0)) + lift * exp(-(x - 1.0) * (x - 1.0) / 130.0) + tilt * clampf((x - 4.0) / 16.0, -1.0, 0.55) * smoothstep(-17.5, -9.0, x)
	var narrow := func(x: float) -> float: return 3.4 * aside * smoothstep(3.0, 13.0, -x)
	var P := traces; var p: Vector2
	for i in 16:
		p = P["lid"][i]; p.y += rise.call(p.x); p.x += narrow.call(p.x); p.y = lerpf(p.y, seam.call(p.x), ferme); courbe[at + i] = p
		p = P["under"][i]; p.y += rise.call(p.x); p.y = lerpf(p.y, seam.call(p.x), ferme); courbe[at + 74 - i] = p
		p = P["low"][i]; p.y += low * smoothstep(2.0, 9.0, -p.y) + lerpf(3.4 * aside * smoothstep(-1.0, 13.0, p.x), rise.call(p.x), smoothstep(-5.0, 3.0, p.y)); p.x += narrow.call(p.x); p.y = lerpf(p.y, seam.call(p.x) - 0.1, ferme); courbe[at + 16 + i] = p
		p = P["top"][i]; p.y += rise.call(p.x); p.y = lerpf(p.y, seam.call(p.x) + 0.3 + 3.2 * sin(PI * pow(i / 15.0, 1.25)), ferme); courbe[at + 32 + i] = p
	for i in 11: p = P["wing"][i]; p.y += rise.call(p.x); p.x += maxf(0.0, 19.7 - p.x) * ferme; p.y = lerpf(p.y, seam.call(p.x) - 0.2, ferme); courbe[at + 48 + i] = p
	for n in 3:
		for i in 5: p = P["t%d" % n][i]; p.y += rise.call(p.x) - (0.5 * i * aside if n < 2 else 0.0); p.y = lerpf(p.y, seam.call(p.x) + (1.0 + 0.5 * i if n < 2 else 1.7 - 0.4 * i), ferme); courbe[at + 75 + n * 5 + i] = p
	for i in 8: p = P["crease"][i]; p.y += rise.call(p.x) - 10.0 * ferme * (1.0 - arch); courbe[at + 90 + i] = p
	for i in 12:
		var t := i / 11.0; p = P["brow"][i]; p.y += _e("bi") * (1.0 - t) * (1.0 - t) + _e("bm") * 2.0 * t * (1.0 - t) + _e("bo") * t * t - 1.2 * ferme; p.x -= _e("bx") * (1.0 - t); courbe[at + 98 + i] = p

func _bouche(ouvert: float) -> void:
	var s := _e("smile"); var w := _e("wide"); var rond := _e("round")
	for i in 8:
		var t := i / 7.0; var p: Vector2 = traces["mouth"][i]; p.x = p.x * w + 1.2 * s * t; p.y += s * (2.6 * t * t - 0.5); courbe[228 + i] = p
	var large := 11.5 * w; var coin := bouche + 2.4 * s; var haut := bouche + 0.3 + 0.32 * ouvert * rond; var bas := haut - ouvert * lerpf(1.0, 1.25, rond)
	# Round it is an oval. Otherwise the upper lip runs from corner to corner and all the opening hangs below it; angry, its corners fall.
	for i in 12:
		var x := -1.0 + 2.0 * i / 11.0; var a := PI * (1.0 - i / 11.0); var o := Vector2(large * cos(a), lerpf(bas, haut, 0.5) + (haut - bas) * 0.5 * sin(a))
		courbe[236 + i] = Vector2(large * x, lerpf(haut, coin, x * x)).lerp(o, rond)
		x = -x; a = -PI * i / 11.0; o = Vector2(large * cos(a), lerpf(bas, haut, 0.5) + (haut - bas) * 0.5 * sin(a))
		courbe[248 + i] = Vector2(large * x, lerpf(bas, minf(coin, bouche + 0.3 + 2.4 * s), pow(absf(x), 2.4 if s >= 0.0 else 3.2))).lerp(o, rond)

func _process_modification_with_delta(dt: float) -> void:
	var k := get_skeleton(); var cam := get_viewport().get_camera_3d(); if tete < 0 or cam == null: return
	heure += dt; var monde := k.global_transform; var pose := k.get_bone_global_pose(tete)
	# Head first: part of the way to the target, softly, and never further than a neck goes.
	var voulu := Vector2.ZERO; var ou: Variant = cible.global_position if cible is Node3D and is_instance_valid(cible) else (cible if cible is Vector3 else null)
	if ou != null:
		var d: Vector3 = (pose.basis.orthonormalized() * repos.inverse()).inverse() * ((monde.affine_inverse() * (ou as Vector3)) - pose.origin)
		voulu = Vector2(atan2(d.x, d.z), atan2(d.y, Vector2(d.x, d.z).length()))
		if absf(voulu.x) > 2.2: voulu = Vector2.ZERO # behind her: she gives up
	var limite := deg_to_rad(tour_max); var tete_v := Vector2(clampf(voulu.x * 0.75, -limite, limite), clampf(voulu.y * 0.6, -0.45, 0.45))
	var clip := pose.basis.get_rotation_quaternion(); incline = Quaternion.IDENTITY
	tourne = tourne.lerp(tete_v, 1.0 - exp(-dt * 7.0))
	if tourne.length_squared() > 1.0e-6:
		for paire: Array in [[cou, 0.4], [tete, 0.6]]:
			if paire[0] < 0: continue
			var g := k.get_bone_global_pose(paire[0]); var axe := (g.basis.orthonormalized() * k.get_bone_global_rest(paire[0]).basis.orthonormalized().inverse())
			var q := Quaternion(axe.y.normalized(), tourne.x * paire[1]) * Quaternion(axe.x.normalized(), -tourne.y * paire[1])
			k.set_bone_global_pose(paire[0], Transform3D(Basis(q) * g.basis, g.origin))
		pose = k.get_bone_global_pose(tete)
		incline = Quaternion(Vector3.UP, (pose.basis.get_rotation_quaternion() * clip.inverse()) * Vector3.UP)
	# Far away nothing of this is seen.
	var plat := cam.projection == Camera3D.PROJECTION_ORTHOGONAL; var tete_m := monde * pose.origin; var vers := cam.global_basis.z if plat else (cam.global_position - tete_m)
	var pres := plat or vers.length() < portee
	if maille: maille.set_surface_override_material(surface, proche if pres else loin)
	# Eyes are quicker than the head, and never quite still.
	prochain_saut -= dt
	if prochain_saut < 0.0: prochain_saut = 0.7 + randf() * 2.2; saut = Vector2(randf_range(-0.9, 0.9), randf_range(-0.4, 0.4)) if randf() < 0.75 else Vector2.ZERO
	var reste := voulu - tourne; regard = regard.lerp(Vector2(clampf(reste.x * 9.0, -4.6, 4.6), clampf(reste.y * 8.0, -3.4, 3.0)) + saut, 1.0 - exp(-dt * 28.0))
	for i in etat.size(): etat[i] = lerpf(etat[i], but[i], 1.0 - exp(-dt * 3.0 / maxf(duree, 0.01)))
	# A blink: down fast, a moment's rest, up a little slower. Every few seconds, now and then twice.
	var clin := 0.0
	if depuis >= 0.0:
		depuis += dt; clin = clampf(depuis / 0.075 if depuis < 0.075 else (1.0 if depuis < 0.175 else 1.0 - (depuis - 0.175) / 0.18), 0.0, 1.0); clin = clin * clin * (3.0 - 2.0 * clin)
		if depuis > 0.355: depuis = -1.0; suivant = 0.10 if randf() < 0.18 and not double else 1.7 + randf() * 2.6; double = suivant < 1.0
	elif clignements:
		suivant -= dt
		if suivant <= 0.0: depuis = 0.0
	# Syllables: about five a second, uneven, with rests.
	voix = lerpf(voix, 1.0 if parle else 0.0, 1.0 - exp(-dt * 12.0))
	var syllabe := voix * maxf(0.0, sin(heure * 31.0) * 0.55 + 0.45 * sin(heure * 19.0 + 1.0) + 0.25) * (0.35 + 0.65 * smoothstep(-0.75, -0.3, sin(heure * 2.3)))
	var ouvert := maxf(_e("open") * lerpf(1.0, 0.35, voix), 6.5 * syllabe)
	if not pres: return
	var tour := pose.basis.orthonormalized() * repos.inverse(); var w := (tour.inverse() * (monde.basis.inverse() * vers)).normalized(); var angle := rad_to_deg(absf(atan2(w.x, w.z)))
	var cote := signf(w.x) * smoothstep(18.0, 90.0, angle) * (1.0 - smoothstep(116.0, 168.0, angle)); var devant := maxf(0.45, w.z); var aside := absf(cote)
	var fd := maxf(clin, _e("shut")); var fg := maxf(fd, _e("wink"))
	_oeil(0, fg, 1.0, aside); _oeil(110, fd, -1.0, aside); _bouche(ouvert)
	var u := {"uCurve": courbe, "uShut": Vector2(fg, fd), "uSlant": Vector2(clampf(w.x / devant, -1.2, 1.2), clampf(w.y / devant, -1.0, 1.0)), "uBehind": smoothstep(122.0, 132.0, angle), "uMouth": clampf(ouvert / 6.0, 0.0, 1.0),
		"uGaze": (regard + Vector2(_e("gx"), _e("gy"))) * (1.0 - 0.4 * aside), "uIris": _e("iris"), "uBlush": _e("blush"), "uTeeth": _e("teeth")}
	for n in u: peaux[0].set_shader_parameter(n, u[n])
	peaux[2].set_shader_parameter("uCurve", courbe); peaux[2].set_shader_parameter("uBehind", u["uBehind"])
	peaux[1].set_shader_parameter("uTurned", smoothstep(36.0, 76.0, angle))
	var avance := tour * Vector3(0, 0, 0.001 * pose.basis.get_scale().x); var oeil := monde.affine_inverse() * (tete_m + vers.normalized() * (50.0 if plat else vers.length()))
	for m in peaux: m.set_shader_parameter("uSide", cote); m.set_shader_parameter("uAhead", avance); m.set_shader_parameter("uMiddle", pose.origin); m.set_shader_parameter("oeil", oeil)
