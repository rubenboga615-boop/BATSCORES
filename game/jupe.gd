class_name Jupe extends SkeletonModifier3D
## A closed piece of cloth, live: a skirt, or with `manche()` a sleeve. A skirt hangs from the hips, swings, lies on the thighs that lift it, lags behind a turn and lifts in the wind or a fall.
## Beyond `portee` the clips' own skirt is played instead.

@export var nom := "skirt"
@export var portee := 12.0
## How firmly it returns to its cut (1/s²), how soon it comes to rest, how much air moves it, how far the hem may swing by itself (m).
@export var tenue := 62.0
@export var amorti := 3.4
@export var prise_air := 1.5
@export var ampleur := 0.15
## Radius of the leg under it from hip to knee to ankle, and how far the cloth stays off it.
@export var jambe := Vector3(0.094, 0.068, 0.056)
@export var ecart := 0.014
## The bone it is sewn to, its own weight (m/s²; a skirt's cut already holds it), and how far down it hangs upright whatever that bone does.
@export var racine := "pelvis"
@export var poids := 0.0
@export var aplomb := 0.65
var corps: Array = [] # what lies inside: [bone, bone, radius, radius]

## The sleeve of one side, "l" or "r".
static func manche(c: String) -> Jupe:
	var s := Jupe.new(); s.nom = "sleeve_" + c; s.racine = "lowerarm_" + c; s.poids = 9.8; s.aplomb = 0.0; s.tenue = 46.0; s.amorti = 4.5; s.prise_air = 1.3; s.ampleur = 0.13; s.ecart = 0.008; s.portee = 9.0
	s.corps = [["lowerarm_" + c, "hand_" + c, 0.040, 0.030], ["hand_" + c, "middle_02_" + c, 0.034, 0.024]]; return s
var n := 0; var m := 0; var os: PackedInt32Array; var fait: PackedVector3Array; var x: PackedVector3Array; var etait: PackedVector3Array; var but: PackedVector3Array; var but_av: PackedVector3Array; var long: PackedFloat32Array; var large: PackedFloat32Array
var cadre: Array[Basis] = []; var pret := false; var axe := Vector3.ZERO; var bassin: int; var membres: PackedInt32Array; var repos: Transform3D; var duree_us := 0; var vive := false; var bassin_v := Vector3.ZERO; var bassin_av := Vector3.ZERO; var hanches_av: PackedVector3Array

func _ready() -> void:
	var k := get_skeleton(); bassin = k.find_bone(racine); repos = k.get_bone_global_rest(bassin)
	while k.find_bone("%s%d_0" % [nom, n]) >= 0: n += 1
	while n > 0 and k.find_bone("%s0_%d" % [nom, m]) >= 0: m += 1
	for i in n:
		for j in m: var b := k.find_bone("%s%d_%d" % [nom, i, j]); os.append(b); fait.append(repos.affine_inverse() * k.get_bone_global_rest(b).origin); x.append(k.get_bone_global_rest(b).origin)
	for i in n:
		for j in m: long.append(x[i * m + j].distance_to(x[i * m + j - 1]) if j > 0 else 0.0); large.append(x[i * m + j].distance_to(x[(i + 1) % n * m + j]))
	for i in n:
		for j in m: cadre.append(_cadre(i, j).inverse() * k.get_bone_global_rest(os[i * m + j]).basis.orthonormalized())
	etait = x.duplicate(); but = x.duplicate()
	if corps.is_empty():
		for c: String in ["l", "r"]: corps.append(["thigh_" + c, "calf_" + c, jambe.x, lerpf(jambe.x, jambe.y, 1.0)]); corps.append(["calf_" + c, "foot_" + c, jambe.y, jambe.z])
	for c: Array in corps: membres.append(k.find_bone(c[0])); membres.append(k.find_bone(c[1]))
	# The way from its hem to where it is sewn on, seen from that bone.
	for i in n: axe += (fait[i * m] - fait[i * m + m - 1]) * 1000.0
	axe = axe.normalized()

## How the net lies at a joint: round to its neighbours, and down along the chain.
func _cadre(i: int, j: int) -> Basis:
	var q := mini(j, m - 2); var bas := (x[i * m + q + 1] - x[i * m + q]).normalized(); var tour := x[(i + 1) % n * m + j] - x[(i + n - 1) % n * m + j]; tour = (tour - bas * tour.dot(bas)).normalized()
	return Basis(tour, bas, tour.cross(bas))

func _process_modification_with_delta(dt: float) -> void:
	if n < 3 or dt <= 0.0: return
	var t0 := Time.get_ticks_usec(); var k := get_skeleton(); var monde := k.global_transform; var cam := get_viewport().get_camera_3d(); vive = cam == null or cam.global_position.distance_to(monde.origin) < portee
	if not vive: pret = false; return
	dt = minf(dt, 0.034); var taille := monde.basis.get_scale().x; var U := Transform3D(monde.basis.orthonormalized(), monde.origin / taille)
	var P := U * k.get_bone_global_pose(bassin); var debout := repos.basis.inverse(); var droit := P.basis * debout # turn of the hips from how she was made
	# Lower down it hangs more by its weight than by the tilt of the hips.
	var cap := Basis(Vector3.UP, atan2(droit.z.x, droit.z.z)); var pend := Transform3D(cap * repos.basis, P.origin)
	if pret and P.origin.distance_to(bassin_av) > 1.5: pret = false
	for i in n * m: var f := float(i % m) / (m - 1); but[i] = (P * fait[i]).lerp(pend * fait[i], f * aplomb)
	var os_a := PackedVector3Array(); for b in membres: os_a.append(U * k.get_bone_global_pose(b).origin)
	if not pret: x = but.duplicate(); etait = but.duplicate(); bassin_av = P.origin; hanches_av = os_a.duplicate(); but_av = but.duplicate(); bassin_v = Vector3.ZERO
	var vb := (P.origin - bassin_av) / dt; bassin_v = bassin_v.lerp(vb, 0.5); bassin_av = P.origin
	var air := Vent.souffle; var h_t := Time.get_ticks_msec() * 0.001; var haut := P.basis * axe; var centre := Vector3.ZERO
	for i in n: centre += but[i * m] / n
	var dehors := PackedVector3Array(); for i in n: var o := but[i * m] - centre; o = (o - haut * o.dot(haut)).normalized(); dehors.append((o + haut * 0.2).normalized())
	var pas := 2 if dt > 0.012 else 1; var h := dt / pas; var garde := exp(-amorti * h); var P1 := PackedVector3Array(); P1.resize(membres.size())
	var arrive := but
	for s in pas:
		# Running she covers centimetres in one picture: everything moves on evenly within it.
		var u := float(s + 1) / pas; but = arrive.duplicate()
		if u < 1.0:
			for a in n * m: but[a] = but_av[a].lerp(arrive[a], u)
		for q in membres.size(): P1[q] = hanches_av[q].lerp(os_a[q], u)
		for i in n:
			var i0 := i * m; x[i0] = but[i0]; etait[i0] = but[i0]
			# In gusts that run round her.
			var bouffee := 0.72 + 0.28 * sin(h_t * 5.3 + i * 0.9) + 0.18 * sin(h_t * 11.7 + i * 1.7)
			for j in range(1, m):
				var a := i0 + j; var f := float(j) / (m - 1); var y := x[a]; var v := (y - etait[a]) / h; etait[a] = y
				v = bassin_v + (v - bassin_v) * garde
				var souffle := air * bouffee - v; var face := souffle.dot(dehors[i])
				v += ((but[a] - y) * tenue * (1.6 - f) + (souffle * 0.35 + dehors[i] * face * 0.65) * prise_air * f) * h
				v.y -= poids * h; y += v * h; var d := y - but[a]; var l := d.length(); var max_l := ampleur * f
				if l > max_l: y -= d * ((l - max_l) * 0.6 / l)
				x[a] = y
		var avant := x.duplicate()
		for tour in 3:
			for i in n:
				var i0 := i * m; var d0 := (i + 1) % n * m; var g0 := (i + n - 1) % n * m
				for j in range(1, m):
					var a := i0 + j; var b := d0 + j; var c := g0 + j
					# Lifted places draw their neighbours along, so that it lies in broad folds.
					var y := x[a]; y += ((x[c] - but[c] + x[b] - but[b]) * 0.5 - (y - but[a])) * 0.14
					# And it does not kink on its way down.
					if j < m - 1: y += ((x[a - 1] - but[a - 1] + x[a + 1] - but[a + 1]) * 0.5 - (y - but[a])) * 0.35
					var e := x[b] - y; var l := e.length(); var r := large[a]; var w := clampf(l, r * 0.70, r * 1.14)
					if w != l: e *= (l - w) / l * 0.5; y += e; x[b] -= e
					y = _hors(y, dehors[i], P1); x[a] = x[a - 1] + (y - x[a - 1]).normalized() * long[a]
			if tour > 0: # and between the chains, where the cloth has no joint of its own
				for i in n:
					var o := (dehors[i] + dehors[(i + 1) % n]).normalized(); for j in range(2, m): var a := i * m + j; var b := (i + 1) % n * m + j; var mi := (x[a] + x[b]) * 0.5; var y := _hors(mi, o, P1); if y != mi: x[a] += y - mi; x[b] += y - mi
		# What a leg moved gains no speed by it, or the cloth would be kicked away.
		for a in n * m: etait[a] += (x[a] - avant[a]) * 0.88
	hanches_av = os_a; but = arrive; but_av = arrive.duplicate(); pret = true
	# Bones where the net lies.
	var inv := U.affine_inverse(); var racine := k.get_bone_global_pose(bassin); for a in n * m: x[a] = inv * x[a]
	for i in n:
		var dessus := racine
		for j in m: var a := i * m + j; var T := Transform3D(_cadre(i, j) * cadre[a], x[a]); var L := dessus.affine_inverse() * T; k.set_bone_pose_position(os[a], L.origin); k.set_bone_pose_rotation(os[a], L.basis.get_rotation_quaternion()); dessus = T
	for a in n * m: x[a] = U * x[a]
	duree_us = Time.get_ticks_usec() - t0

## `p`, moved out of whatever leg it is in; outward, never through to the other side.
func _hors(p: Vector3, o: Vector3, L: PackedVector3Array) -> Vector3:
	for c in corps.size():
		var A := L[c * 2]; var ab := L[c * 2 + 1] - A; var ap := p - A; var t := clampf(ap.dot(ab) / ab.length_squared(), 0.0, 1.0); var d := ap - ab * t
		var r: float = lerpf(corps[c][2], corps[c][3], t) + ecart; var l2 := d.length_squared()
		if l2 >= r * r: continue
		var l := sqrt(l2); var e := d / maxf(l, 1e-5); e = (e + o * (0.35 + 1.4 * maxf(0.0, 0.6 - e.dot(o)))).normalized(); var al := d.dot(e); p += e * (-al + sqrt(maxf(0.0, al * al + r * r - l2)))
	return p
