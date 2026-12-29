class_name Queue extends SkeletonModifier3D
## Her tail, live. It does not beat by itself: it hangs from her hips and follows them late and softly, joint after joint, lies back as she runs and lags in a turn.
## It speaks only when there is something to say: a few slow sweeps when she is glad, low when she is sad or afraid, and now and then, when she has long stood still, one calm move.

var allure: Allure; var visage: Visage
## 0: it only hangs. 1: natural.
@export_range(0.0, 1.5) var vie := 1.0

# mood: root, tip (radians a joint, up is more), sweeps (radians a joint), how many seconds they last
const HUMEURS := {
	"joie": [0.06, 0.05, 0.050, 2.6], "rire": [0.06, 0.05, 0.055, 2.6], "sourire": [0.03, 0.0, 0.0, 0.0], "clin": [0.03, 0.0, 0.030, 1.2],
	"tristesse": [-0.14, -0.16, 0.0, 0.0], "peur": [-0.22, -0.12, 0.0, 0.0], "timidite": [-0.10, -0.06, 0.0, 0.0], "sommeil": [-0.12, -0.14, 0.0, 0.0],
	"colere": [0.12, -0.10, 0.0, 0.0], "surprise": [0.18, 0.06, 0.0, 0.0], "determination": [0.05, -0.05, 0.0, 0.0] }
var os: PackedInt32Array; var bassin := -1; var repos: Array[Transform3D] = []; var bassin_repos: Transform3D
var cote: PackedFloat32Array; var cote_v: PackedFloat32Array; var haut: PackedFloat32Array; var haut_v: PackedFloat32Array; var axe: PackedVector3Array
## Radians a joint aside when she sits, so that it lies along the seat and not through the back of it.
const ASSISE := [0.75, 0.55, 0.25, 0.08, 0.0, -0.05]
var assise := 0.0
var suivi := Quaternion.IDENTITY; var pret := false; var heure := 0.0; var humeur := ""; var humeur_t := 0.0; var calme := 0.0; var prochain := 6.0; var geste_t := -1.0; var geste_long := 3.0; var sens := 1.0

func _ready() -> void:
	var k := get_skeleton(); bassin = k.find_bone("pelvis"); var i := 0
	while k.find_bone("tail_%d" % i) >= 0: os.append(k.find_bone("tail_%d" % i)); i += 1
	bassin_repos = k.get_bone_global_rest(bassin)
	for j in os.size(): repos.append(k.get_bone_global_rest(os[j]))
	for j in os.size():
		var a := repos[mini(j, os.size() - 2)].origin; var b := repos[mini(j + 1, os.size() - 1)].origin; axe.append((b - a).normalized().cross(Vector3.RIGHT).normalized()) # about this it goes aside, whichever way it points there
	cote.resize(os.size()); cote_v.resize(os.size()); haut.resize(os.size()); haut_v.resize(os.size())

func _process_modification_with_delta(dt: float) -> void:
	var k := get_skeleton(); if os.is_empty() or dt <= 0.0: return
	dt = minf(dt, 0.05); heure += dt; var n := os.size()
	var p := k.get_bone_global_pose(bassin); var q := (p.basis.orthonormalized() * bassin_repos.basis.orthonormalized().inverse()).get_rotation_quaternion()
	# Steps rock her hips; of that little reaches the tail. A bow or a kick it follows, a moment later.
	if not pret: suivi = q; pret = true
	suivi = suivi.slerp(q, 1.0 - exp(-dt * 3.5)); var loin := suivi.angle_to(q); if loin > 0.45: suivi = q.slerp(suivi, 0.45 / loin)
	var v := 0.0; var tourne := 0.0; var chute := 0.0; var pas := 0.0; var phase := 0.0; var pousse := 0.0; var seule := false
	if allure:
		var ici := allure.vitesse; v = Vector2(ici.x, ici.z).length(); tourne = allure.rotation_s; chute = 0.0 if allure.etat == "sol" else ici.y; pas = allure.marche; phase = allure.phase
		pousse = allure.elan.dot(allure.corps.global_basis.z) if allure.corps else 0.0; seule = pas < 0.05 and allure.etat == "sol" and allure.geste_nom == ""
	var court := smoothstep(1.2, 4.6, v)
	var nom: String = visage.humeur if visage else ""; if nom != humeur: humeur = nom; humeur_t = 0.0
	humeur_t += dt; var h: Array = HUMEURS.get(humeur, [0.0, 0.0, 0.0, 0.0]); var joie: float = h[2] * smoothstep(0.0, 0.4, humeur_t) * (1.0 - smoothstep(h[3] - 0.9, maxf(h[3], 0.01), humeur_t)) if h[3] > 0.0 else 0.0
	# Now and then one slow move to one side and back, never twice alike.
	calme = calme + dt if seule else 0.0
	if geste_t >= 0.0: geste_t += dt; if geste_t > geste_long or not seule: geste_t = -1.0; prochain = randf_range(7.0, 16.0); calme = 0.0
	elif calme > prochain: geste_t = 0.0; geste_long = randf_range(2.8, 4.2); sens = -sens if randf() < 0.7 else sens
	assise = move_toward(assise, 1.0 if allure and allure.geste_nom in ["Sit_Down", "Sit"] else 0.0, dt / 0.45); var pose_ := smoothstep(0.0, 1.0, assise)
	for i in n:
		var f := float(i) / (n - 1); var c := 0.0; var y := lerpf(h[0], h[1], f)
		c += sin(TAU * (phase - f * 0.22)) * 0.016 * pas; y += sin(TAU * 2.0 * (phase - f * 0.12)) * 0.008 * pas
		c += clampf(tourne * 0.035, -0.10, 0.10) * (0.5 + f)
		y += (0.10 if i < 2 else -0.24 * f) * court - 0.07 * f + clampf(-chute * 0.022, -0.05, 0.09) - clampf(pousse * 0.006, -0.03, 0.03)
		c += sin(TAU * (humeur_t * 0.95 - f * 0.18)) * joie * (0.5 + 0.7 * f)
		if geste_t >= 0.0: var u := clampf(geste_t / geste_long * 1.25 - f * 0.25, 0.0, 1.0); c += sens * 0.085 * f * pow(sin(PI * u), 2.0)
		c += sin(heure * 0.61 + f) * 0.004 # it breathes with her
		c = c * (1.0 - 0.6 * pose_) + pose_ * float(ASSISE[mini(i, 5)]) / maxf(vie, 0.01); y -= pose_ * (0.10 if i < 2 else 0.14)
		# Each joint answers later than the one before.
		var w := lerpf(11.0, 5.5, f)
		cote_v[i] += ((c * vie - cote[i]) * w * w - 2.0 * w * cote_v[i]) * dt; cote[i] += cote_v[i] * dt
		haut_v[i] += ((y * vie - haut[i]) * w * w - 2.0 * w * haut_v[i]) * dt; haut[i] += haut_v[i] * dt
	var tour := suivi; var ou := p * (bassin_repos.affine_inverse() * repos[0]).origin
	for i in n:
		if i > 0: ou += tour * (repos[i].origin - repos[i - 1].origin)
		tour = (tour * Quaternion(axe[i], cote[i]) * Quaternion(Vector3.RIGHT, haut[i])).normalized()
		k.set_bone_global_pose(os[i], Transform3D(Basis(tour) * repos[i].basis, ou))
