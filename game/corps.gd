class_name Corps extends SkeletonModifier3D
## What no clip can know: she leans when she starts, stops and turns, gives when she lands, and her feet stay planted where they are, on whatever ground.

var allure: Allure
## 0 switches the leaning off, 1 is natural, more is theatrical.
@export_range(0.0, 2.0) var souplesse := 1.0
@export var pieds_au_sol := true
@export var portee := 30.0

class Pied:
	var cote: String; var cuisse: int; var tibia: int; var pied: int; var orteil: int; var genou: int; var creux: int
	var a: float; var b: float; var orteil_local: Vector3; var fond: Vector3; var haut_repos: float; var repos_tibia: Quaternion
	var pose := false; var ancre := Vector3.ZERO; var cap := 0.0; var ecart := Vector3.ZERO; var tour := 0.0; var avant := Vector3.ZERO; var sol := 0.0; var sol_y := 0.0; var pente := Vector3.UP; var pas := -1.0; var de := Vector3.ZERO; var de_tour := 0.0; var libre := 0.0; var bout := Vector3.ZERO
var pieds: Array[Pied] = []
var bassin: int; var dos: int; var torse: int; var cou: int
var penche := Vector2.ZERO; var penche_v := Vector2.ZERO; var vire := 0.0; var flechi := 0.0; var flechi_v := 0.0; var descente := 0.0; var heure := randf() * 50.0; var frais := true

func _ready() -> void:
	var k := get_skeleton(); bassin = k.find_bone("pelvis"); dos = k.find_bone("spine_01"); torse = k.find_bone("spine_03"); cou = k.find_bone("neck_01")
	for c: String in ["l", "r"]:
		var p := Pied.new(); p.cote = c; p.cuisse = k.find_bone("thigh_" + c); p.tibia = k.find_bone("calf_" + c); p.pied = k.find_bone("foot_" + c); p.orteil = k.find_bone("ball_" + c); p.genou = k.find_bone("knee_%s_0" % c); p.creux = k.find_bone("knee_%s_1" % c)
		p.a = k.get_bone_rest(p.tibia).origin.length(); p.b = k.get_bone_rest(p.pied).origin.length(); p.orteil_local = k.get_bone_rest(p.orteil).origin; p.haut_repos = k.get_bone_global_rest(p.orteil).origin.y; p.repos_tibia = k.get_bone_rest(p.tibia).basis.get_rotation_quaternion().inverse()
		if p.creux >= 0: p.fond = k.get_bone_rest(p.creux).origin
		pieds.append(p)

## The game carries her: her feet go free, and find the ground afresh afterwards.
func lacher(oui: bool) -> void:
	pieds_au_sol = not oui
	for p in pieds: p.pose = false; p.pas = -1.0; p.ecart = Vector3.ZERO; p.tour = 0.0; p.libre = 0.0; p.sol_y = get_skeleton().global_position.y

func _tourner(k: Skeleton3D, os: int, q: Quaternion) -> void:
	var g := k.get_bone_global_pose(os); k.set_bone_global_pose(os, Transform3D(Basis(q) * g.basis, g.origin))

func _process_modification_with_delta(dt: float) -> void:
	var k := get_skeleton(); if allure == null or dt <= 0.0: return
	var monde := k.global_transform; var cam := get_viewport().get_camera_3d()
	if cam and cam.global_position.distance_to(monde.origin) > portee: frais = true; return
	dt = minf(dt, 0.05); heure += dt
	var droit := monde.basis.orthonormalized(); var ici := droit.inverse(); var taille := monde.basis.get_scale().x
	var v := ici * allure.vitesse; var e := (ici * allure.elan).limit_length(9.0); var s := Vector2(v.x, v.z).length(); var au_sol := allure.etat in ["sol", "reception"]
	# Where the clip has her feet, before anything is bent.
	var anime: Array[Transform3D] = []
	for p in pieds: anime.append(k.get_bone_global_pose(p.pied))
	# She leans into a start and back into a stop, and into the curve, on two soft springs. The upper body follows a little later than the hips.
	var but := Vector2(clampf(e.z / 9.8 * 0.42, -0.20, 0.24), clampf(-s * allure.rotation_s / 9.8 * 0.55, -0.24, 0.24) - clampf(e.x / 9.8 * 0.12, -0.05, 0.05)) * souplesse if au_sol else Vector2(clampf(v.z * 0.012, -0.05, 0.08), 0.0)
	penche_v += ((but - penche) * 60.0 - penche_v * 11.0) * dt; penche += penche_v * dt
	vire = lerpf(vire, clampf(allure.rotation_s * 0.16, -0.55, 0.55) * souplesse, 1.0 - exp(-dt * 7.0))
	# Landing: her knees give and she comes up again.
	if allure.choc > 0.0: flechi_v -= allure.choc * (1.1 if allure.etat == "reception" else 2.2); allure.choc = 0.0
	flechi_v += (-flechi * 130.0 - flechi_v * 13.0) * dt; flechi = clampf(flechi + flechi_v * dt, -0.22, 0.03)
	# Small slow drifts that share no beat with her steps, so that no two steps are the same.
	var n := func(a: float, b: float) -> float: return (sin(heure * a + b) + 0.6 * sin(heure * a * 1.73 + b * 2.1)) * 0.6
	var vie := (0.55 + 0.45 * allure.marche) * souplesse
	var g := k.get_bone_global_pose(bassin); var bouge := Quaternion(Vector3.RIGHT, penche.x * 0.55) * Quaternion(Vector3.BACK, penche.y * 0.6 + n.call(0.71, 1.0) * 0.008 * vie)
	var pivot := Vector3(g.origin.x, 0.0, g.origin.z); var place := pivot + bouge * (g.origin - pivot); place.y += flechi
	# The ground under each foot.
	var bas := 0.0
	if pieds_au_sol:
		var plus_bas := INF
		for i in 2:
			var p := pieds[i]; var o := monde * anime[i].origin + p.ecart; o.y = monde.origin.y; var r := allure.sonder(o, 0.55 * taille, 0.7 * taille) if au_sol else {}
			# Kept as a height in the world: she climbs, the ground under a standing foot does not.
			var y: float = r.position.y if r else (monde.origin.y if not au_sol else p.sol_y); var pente: Vector3 = r.normal if r and r.normal.y > 0.6 else Vector3.UP
			var vite := 1.0 if frais or not au_sol else 1.0 - exp(-dt * (26.0 if y > p.sol_y else 18.0)); p.sol_y = lerpf(p.sol_y, y, vite); p.sol = clampf((p.sol_y - monde.origin.y) / taille, -0.5, 0.45); p.pente = p.pente.lerp(pente, vite).normalized(); plus_bas = minf(plus_bas, p.sol)
		bas = clampf(plus_bas, -0.40, 0.25)
	descente = bas if frais else lerpf(descente, bas, 1.0 - exp(-dt * 11.0)); place.y += descente
	k.set_bone_global_pose(bassin, Transform3D(Basis(bouge) * g.basis, place))
	_tourner(k, dos, Quaternion(Vector3.RIGHT, penche.x * 0.35 + n.call(0.53, 3.0) * 0.008 * vie) * Quaternion(Vector3.BACK, penche.y * 0.25))
	_tourner(k, torse, Quaternion(Vector3.UP, vire * 0.35 + n.call(0.43, 5.0) * 0.018 * vie) * Quaternion(Vector3.RIGHT, -flechi * 0.9))
	# Her head goes first into a turn and stays level.
	_tourner(k, cou, Quaternion(Vector3.UP, vire * 0.65 + n.call(0.37, 8.0) * 0.030 * vie) * Quaternion(Vector3.RIGHT, -penche.x * 0.55 + flechi * 0.5 + n.call(0.61, 2.0) * 0.014 * vie) * Quaternion(Vector3.BACK, -penche.y * 0.6))
	if not pieds_au_sol: frais = false; return
	# Feet: while one stands it stays where it is in the world. When it lifts, what it was off fades out in the air.
	var buts: Array[Transform3D] = []; var manque := 0.0
	for i in 2:
		var p := pieds[i]; var t := anime[i]; var balle := t * p.orteil_local; var w := monde * balle; var cap0 := monde.basis.get_euler().y
		var file := Vector3(w.x - p.avant.x, 0, w.z - p.avant.z) / dt; p.avant = w; p.libre = maxf(0.0, p.libre - dt)
		var haut := balle.y - p.haut_repos; var debout := allure.marche < 0.35
		var touche := au_sol and p.libre <= 0.0 and not frais and haut < 0.030 and (debout or file.length() < 0.45 + 0.22 * s)
		if touche:
			if not p.pose: p.pose = true; p.ancre = w + p.ecart; p.cap = cap0 + p.tour; p.pas = -1.0
			if p.pas < 0.0:
				p.ecart = p.ancre - w; p.ecart.y = 0.0; p.tour = wrapf(p.cap - cap0, -PI, PI); var autre := pieds[1 - i]
				var loin := p.ecart.length() / taille
				if debout: # Standing she puts a foot right only when it is well out of place, one after the other.
					if (loin > 0.075 or absf(p.tour) > 0.42 or (autre.pas > 0.75 and loin > 0.03)) and autre.pas < 0.0 or loin > 0.26: p.pas = 0.0; p.de = p.ecart; p.de_tour = p.tour
				elif loin > 0.15 or absf(p.tour) > 0.6: p.pose = false; p.libre = 0.18
		else: p.pose = false; p.pas = -1.0
		var leve := 0.0
		if p.pas >= 0.0:
			p.pas += dt / 0.30; var u := clampf(p.pas, 0.0, 1.0); var f := u * u * u * (u * (u * 6.0 - 15.0) + 10.0); p.ecart = p.de * (1.0 - f); p.tour = p.de_tour * (1.0 - f); leve = sin(PI * pow(u, 0.85)) * (0.030 + 0.12 * minf(0.4, p.de.length()) + 0.03 * absf(p.de_tour))
			if p.pas >= 1.0: p.pas = -1.0; p.ancre = w; p.cap = cap0
		elif not p.pose: var fond := exp(-dt * 11.0); p.ecart *= fond; p.tour *= fond
		var q := Quaternion(Vector3.UP, p.tour); var plat := clampf(1.0 - haut / 0.16, 0.0, 1.0); var pente := ici * p.pente
		if pente.y < 0.9999: q = Quaternion(Vector3.UP.cross(pente).normalized(), Vector3.UP.angle_to(pente) * plat) * q
		if leve > 0.0: q = q * Quaternion(Vector3.RIGHT, leve * 2.2)
		var base := Basis(q) * t.basis; var cible := balle + ici * p.ecart / taille + Vector3.UP * (p.sol + leve)
		var cheville := cible - base * p.orteil_local; buts.append(Transform3D(base, cheville))
		# How far her hips must come down for this leg to reach.
		var hanche := k.get_bone_global_pose(p.cuisse).origin; var d := cheville - hanche; var long := (p.a + p.b) * 0.997; var plan := Vector2(d.x, d.z).length()
		if plan < long: manque = maxf(manque, hanche.y - cheville.y - sqrt(long * long - plan * plan))
	if manque > 0.0:
		var h := k.get_bone_global_pose(bassin); h.origin.y -= minf(manque, 0.16); k.set_bone_global_pose(bassin, h)
	for i in 2: _jambe(k, pieds[i], buts[i]); pieds[i].bout = monde * (k.get_bone_global_pose(pieds[i].pied) * pieds[i].orteil_local)
	frais = false

## Bends a leg so that the foot comes to `but`; the knee keeps pointing where the clip has it.
func _jambe(k: Skeleton3D, p: Pied, but: Transform3D) -> void:
	var c := k.get_bone_global_pose(p.cuisse); var t := k.get_bone_global_pose(p.tibia); var f := k.get_bone_global_pose(p.pied)
	var d := but.origin - c.origin; var r := clampf(d.length(), absf(p.a - p.b) + 0.02, (p.a + p.b) * 0.9985); var vers := d.normalized()
	var axe := (f.origin - c.origin).normalized(); var plie := t.origin - c.origin; plie -= axe * plie.dot(axe)
	# Knees bend forward, whatever the numbers say of a leg that is all but straight.
	var devant := f.basis.get_rotation_quaternion() * (p.orteil_local.normalized()); devant.y = 0.0
	var pole := plie + devant.normalized() * 0.012; pole = (Quaternion(axe, vers) * pole); pole = (pole - vers * pole.dot(vers)).normalized()
	var x := (p.a * p.a - p.b * p.b + r * r) / (2.0 * r); var y := sqrt(maxf(0.0, p.a * p.a - x * x)); var genou := c.origin + vers * x + pole * y; var bout := c.origin + vers * r
	k.set_bone_global_pose(p.cuisse, Transform3D(Basis(Quaternion((t.origin - c.origin).normalized(), (genou - c.origin).normalized())) * c.basis, c.origin))
	t = k.get_bone_global_pose(p.tibia); f = k.get_bone_global_pose(p.pied)
	k.set_bone_global_pose(p.tibia, Transform3D(Basis(Quaternion((f.origin - t.origin).normalized(), (bout - t.origin).normalized())) * t.basis, t.origin))
	k.set_bone_global_pose(p.pied, Transform3D(but.basis, k.get_bone_global_pose(p.pied).origin))
	# The flesh of the knee goes with the bend, as in models/rig.ts (knees.ts of anime-pilot, (c) 2026 Andrew DiZenzo, MIT License).
	if p.genou < 0 or p.creux < 0: return
	var q := k.get_bone_pose_rotation(p.tibia) * p.repos_tibia; if q.w < 0.0: q = -q
	k.set_bone_pose_rotation(p.genou, Quaternion.IDENTITY.slerp(q, 0.5)); var w := minf(1.0, q.w); var fond := p.fond.length()
	k.set_bone_pose_position(p.creux, p.fond.normalized() * (fond + minf(0.042, 0.092 * (1.0 - w * w)))); k.set_bone_pose_scale(p.creux, Vector3(1, maxf(0.12, w - 1.1 * sqrt(1.0 - w * w)), 1))
