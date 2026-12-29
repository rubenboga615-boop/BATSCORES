class_name Vent extends SkeletonModifier3D
## Live wind for hair, skirt, sleeves and bow; the tail has queue.gd. The clips already hold how all of it moves with the body; this adds the wind and every start, stop
## and turn on top. In still air it adds next to nothing.

## Where the wind blows to, in metres per second. Everyone shares it unless `propre` is set.
static var souffle := Vector3.ZERO
@export var propre := Vector3.ZERO
## How strongly gusts come and go, 0 to 1.
@export_range(0.0, 1.0) var rafales := 0.6
## Beyond this distance from the camera it rests, to spare the phone.
@export var portee := 25.0

# stiff at the root and at the tip, damping, how much the air pushes, the furthest turn, how much of a start or stop it feels
const GENRES := {
	"skirt": [15.0, 10.0, 0.50, 3.2, 0.55, 0.35], "hair": [16.0, 12.0, 0.6, 2.4, 0.18, 0.22],
	"bow": [26.0, 20.0, 0.35, 3.0, 0.35, 0.3], "bowtail": [16.0, 10.0, 0.40, 3.4, 0.70, 0.35], "cord": [18.0, 13.0, 0.35, 2.4, 0.60, 0.35], "ear": [32.0, 26.0, 0.45, 2.5, 0.16, 0.1] }
class Brin:
	var os: PackedInt32Array; var parent: int; var g: Array; var hors: PackedVector3Array; var x: PackedVector3Array; var v: PackedVector3Array; var phase: float; var pend := 0.0; var tissu: Jupe; var jupe := false
var brins: Array[Brin] = []
var pret := false; var pose := 0; var avant := Vector3.ZERO; var allure := Vector3.ZERO; var heure := 0.0
var duree_us := 0; var tissus: Array[Jupe] = [] # it sees to the skirt itself when near
var etoffes: Array[SkeletonModifier3D] = [] # skirt and sleeves of ThreadFit's engine
var cousu := false; var visage: Visage = null

func _ready() -> void:
	var k := get_skeleton(); if k == null: return
	var nom := RegEx.create_from_string("^([a-z]+?)(_[lr])?(\\d*)_0$")
	var bassin := k.get_bone_global_rest(k.find_bone("pelvis")).origin if k.find_bone("pelvis") >= 0 else Vector3.ZERO
	for i in k.get_bone_count():
		var m := nom.search(k.get_bone_name(i))
		if m == null or not GENRES.has(m.get_string(1)): continue
		var b := Brin.new(); b.parent = k.get_bone_parent(i); b.g = GENRES[m.get_string(1)]; if m.get_string(1) == "hair" and m.get_string(3) in ["7", "8"]: b.g = [24.0, 17.0, 0.7, 1.6, 0.12, 0.15] # the locks before her ears stay by her face
		for c in tissus:
			if k.get_bone_name(i).begins_with(c.nom): b.tissu = c
		if m.get_string(1) == "hair": b.pend = 0.6 if m.get_string(3) in ["7", "8"] else 0.8
		b.jupe = m.get_string(1) == "skirt"
		b.phase = randf() * 0.6 + i * 0.13
		var j := i; while true:
			b.os.append(j); var fils := k.get_bone_children(j); if fils.is_empty(): break
			j = fils[0]
		if b.os.size() < 2: continue
		# The way out of the body at each joint, seen from the bone it hangs on: the wind may lift it that way, never press it in.
		var haut := k.get_bone_global_rest(b.parent); var inverse := haut.basis.orthonormalized().inverse()
		for q in range(1, b.os.size()):
			var p := k.get_bone_global_rest(b.os[q]).origin; var o := Vector3.ZERO
			match m.get_string(1):
				"skirt": o = p - bassin; o.y = 0.0
				"hair", "bow", "bowtail": o = p - Vector3(haut.origin.x, p.y, haut.origin.z + 0.02)
				"cord": o = Vector3(0, 0, 1)
			b.hors.append(inverse * o.normalized() if o.length() > 0.001 else Vector3.ZERO)
			b.x.append(Vector3.ZERO); b.v.append(Vector3.ZERO);
		brins.append(b)

func _process_modification() -> void:
	var t := Time.get_ticks_usec()
	pas(minf(get_process_delta_time(), 0.05))
	duree_us = Time.get_ticks_usec() - t

## One step of `dt` seconds.
func pas(dt: float) -> void:
	var k := get_skeleton(); if k == null or brins.is_empty(): return
	var monde := k.global_transform; var tour := monde.basis.orthonormalized(); var taille := monde.basis.get_scale().x
	var cam := get_viewport().get_camera_3d()
	var loin := cam != null and cam.global_position.distance_to(monde.origin) > portee; cousu = not etoffes.is_empty() and not loin
	for e in etoffes: e.set("repose", loin)
	if loin: pret = false; pose = 0; return
	# A jump to another place is no gust: it starts afresh there.
	if monde.origin.distance_to(avant) > 2.0: pret = false; allure = Vector3.ZERO
	heure += dt; var pousse := Vector3.ZERO
	if pret and dt > 0.0: var a := (monde.origin - avant) / dt; pousse = (a - allure).limit_length(6.0); pousse.y *= 0.35; allure = a
	avant = monde.origin
	var air := propre if propre != Vector3.ZERO else souffle
	# In gusts that travel with the wind.
	var ici := heure * 1.3 - monde.origin.dot(air.normalized()) * 0.35
	var n := maxi(1, ceili(dt / 0.0125)); var h := dt / n
	for e in etoffes: e.set("vent", air * (1.0 - rafales * 0.5 + rafales * (0.32 * sin(ici) + 0.24 * sin(ici * 2.7) + 0.14 * sin(ici * 6.1))))
	for b in brins:
		if (b.tissu and b.tissu.vive) or (b.jupe and cousu): continue
		var haut := k.get_bone_global_pose(b.parent); var droit := haut.basis.orthonormalized()
		var tenu := tour * droit; var libre := tenu; var pied := tour * (haut * k.get_bone_pose_position(b.os[0])) * taille # all of it beside her, so that running is no gale
		var bouffee := 1.0 - rafales * 0.5 + rafales * (0.32 * sin(ici + b.phase * 0.7) + 0.24 * sin(ici * 2.7 + b.phase * 2.0) + 0.14 * sin(ici * 6.1 + b.phase * 5.0))
		var force: Vector3 = air * bouffee * b.g[3]; var m := b.os.size() - 1; var gros := haut.basis.get_scale().x * taille
		# A head bent by a mood takes her hair along at the root only: lower down it hangs.
		var pend := Basis(Quaternion.IDENTITY.slerp((monde.basis.get_rotation_quaternion() * visage.incline * monde.basis.get_rotation_quaternion().inverse()).inverse(), b.pend / m)) if visage and b.pend > 0.0 else Basis.IDENTITY
		for i in m:
			var local := Basis(k.get_bone_pose_rotation(b.os[i])); var f := 1.0 if m == 1 else float(i) / (m - 1); var raide: float = lerpf(b.g[0], b.g[1], f)
			var parent_tenu := tenu; tenu = pend * tenu * local; libre = libre * local
			var va := tenu * k.get_bone_pose_position(b.os[i + 1]) * gros; var r := va.length(); if r < 1e-5: continue
			# x is only what the air and her starts and stops put on top of the clip: in still air it dies away, and the clip is seen as it is.
			var dir := va / r; var x := b.x[i]; var v := b.v[i]
			if not pret: x = Vector3.ZERO; v = Vector3.ZERO
			v -= pousse * b.g[5] * (0.35 + 0.65 * f)
			var sorti: Vector3 = tour * droit * b.hors[i]
			for s in n:
				v += (-x * raide * raide - v * 2.0 * b.g[2] * raide + force * (0.35 + 0.65 * f)) * h; x += v * h
			var y := (dir * r + x).normalized(); var rentre := (y - dir).dot(sorti)
			if rentre < 0.0: y = (y - sorti * rentre).normalized()
			var angle := acos(clampf(y.dot(dir), -1.0, 1.0)); if angle > b.g[4]: y = dir.slerp(y, b.g[4] / angle)
			b.x[i] = x.limit_length(r * 1.5); b.v[i] = v
			tenu = Basis(Quaternion(dir, y)) * tenu
			k.set_bone_pose_rotation(b.os[i], (parent_tenu.inverse() * tenu).get_rotation_quaternion())
			pied += y * r
	# The first pictures still show the pose she was built in.
	pose += 1; pret = pose > 2
