class_name Allure extends Node
## Picks and times her clips by how she really moves through the world. The game only moves her; steps, starts, stops and falls follow.
## Steps are as long as the ground she covers, so that no foot slides.

# clip, metres a second, seconds for two steps
const PAS := [["Stroll", 1.13, 1.208], ["Walk", 1.72, 0.90], ["Trot", 2.82, 0.783], ["Jog", 3.89, 0.667], ["Run", 4.04, 0.683]]
var taille := 1.0; const JAMBE := 0.78575649857521 # longer legs, longer steps
var corps: Node3D; var arbre: AnimationTree
## True or false if the game knows whether she stands on the ground; null: she feels for it herself.
var au_sol: Variant = null
@export_flags_3d_physics var masque := 1
var vitesse := Vector3.ZERO; var elan := Vector3.ZERO; var rotation_s := 0.0  # world, per second; smoothed
var marche := 0.0  # 0 standing, 1 walking or faster
var phase := 0.0; var etat := "sol"; var chute := 0.0; var choc := 0.0; var depuis := 0.0; var calme := 0.0; var prochain_regard := 9.0
var avant := Transform3D(); var pret := false

func monter(sur: Node3D, anim: AnimationPlayer) -> void:
	var k: Skeleton3D = sur.os; taille = (k.get_bone_rest(k.find_bone("calf_l")).origin.length() + k.get_bone_rest(k.find_bone("foot_l")).origin.length()) / JAMBE
	corps = sur; var b := AnimationNodeBlendTree.new(); var pas := AnimationNodeBlendSpace1D.new(); pas.min_space = 0; pas.max_space = PAS.size() - 1; pas.snap = 0.001
	for i in PAS.size():
		var t := AnimationNodeBlendTree.new(); var a := AnimationNodeAnimation.new(); a.animation = PAS[i][0]
		t.add_node("clip", a); t.add_node("temps", AnimationNodeTimeSeek.new()); t.connect_node("temps", 0, "clip"); t.connect_node("output", 0, "temps"); pas.add_blend_point(t, i)
	b.add_node("pas", pas); b.add_node("marche", AnimationNodeBlend2.new()); b.add_node("regard", AnimationNodeOneShot.new()); b.add_node("mode", AnimationNodeTransition.new())
	for n: Array in [["repos", "Idle"], ["ailleurs", "Idle_Look"], ["saut", "Jump_Start"], ["vol", "Jump"], ["reception", "Jump_Land"]]:
		var a := AnimationNodeAnimation.new(); a.animation = n[1] if anim.has_animation(n[1]) else "Idle"; b.add_node(n[0], a)
	var r := b.get_node("regard") as AnimationNodeOneShot; r.fadein_time = 0.5; r.fadeout_time = 0.6
	b.connect_node("regard", 0, "repos"); b.connect_node("regard", 1, "ailleurs"); b.connect_node("marche", 0, "regard"); b.connect_node("marche", 1, "pas")
	var m := b.get_node("mode") as AnimationNodeTransition; m.input_count = 4
	for i in 4: m.set_input_name(i, ["sol", "saut", "vol", "reception"][i]); b.connect_node("mode", i, ["marche", "saut", "vol", "reception"][i])
	# Beside her paces: the slow walk with something in her hands or on a narrow way, and two layers of gestures that take turns.
	var tp := AnimationNodeAnimation.new(); tp.animation = "Push" if anim.has_animation("Push") else "Stroll"; b.add_node("port_clip", tp); b.add_node("port_temps", AnimationNodeTimeSeek.new()); b.add_node("port", AnimationNodeBlend2.new())
	b.disconnect_node("marche", 1); b.connect_node("port_temps", 0, "port_clip"); b.connect_node("port", 0, "pas"); b.connect_node("port", 1, "port_temps"); b.connect_node("marche", 1, "port")
	var dessous := "mode"
	for q in ["a", "b"]:
		var a := AnimationNodeAnimation.new(); a.animation = "Idle"; b.add_node("clip_" + q, a); b.add_node("vite_" + q, AnimationNodeTimeScale.new()); b.add_node("geste_" + q, AnimationNodeOneShot.new())
		b.connect_node("vite_" + q, 0, "clip_" + q); b.connect_node("geste_" + q, 0, dessous); b.connect_node("geste_" + q, 1, "vite_" + q); dessous = "geste_" + q
	b.connect_node("output", 0, dessous); lecteur = anim
	arbre = AnimationTree.new(); arbre.tree_root = b; anim.get_parent().add_child(arbre); arbre.anim_player = arbre.get_path_to(anim); arbre.active = true

var lecteur: AnimationPlayer; var geste_nom := ""; var geste_t := 0.0; var geste_long := 0.0; var geste_vite := 1.0; var _rang := ""; var _oublier := 0.0
## While true the game carries her (up a wall, onto a bench): her paces do not try to read that.
var portee := false
## "" or the clip of a slow walk of its own: "Push", "Balance". Her pace is then about 0.75 m/s.
var facon := ""; var _facon := 0.0

func _noeud(n: String) -> AnimationNode: return (arbre.tree_root as AnimationNodeBlendTree).get_node(n)
## Plays a clip over everything, once, or on and on if it is a loop. Gives its length in seconds.
func geste(nom: String, fondu := 0.18, sortie := 0.25, vite := 1.0) -> float:
	if not lecteur.has_animation(nom): return 0.0
	var avant_ := _rang; _rang = "b" if _rang == "a" and geste_nom != "" else "a"
	(_noeud("clip_" + _rang) as AnimationNodeAnimation).animation = nom; arbre["parameters/vite_%s/scale" % _rang] = vite
	var o := _noeud("geste_" + _rang) as AnimationNodeOneShot; o.fadeout_time = sortie; o.fadein_time = fondu
	if avant_ == "b" and geste_nom != "" and _rang == "a": o.fadein_time = 0.0; (_noeud("geste_b") as AnimationNodeOneShot).fadeout_time = fondu; arbre["parameters/geste_b/request"] = AnimationNodeOneShot.ONE_SHOT_REQUEST_FADE_OUT
	_oublier = fondu if _rang == "b" else 0.0
	arbre["parameters/geste_%s/request" % _rang] = AnimationNodeOneShot.ONE_SHOT_REQUEST_FIRE
	geste_nom = nom; geste_t = 0.0; geste_vite = vite; geste_long = lecteur.get_animation(nom).length / vite; return geste_long
func fin_geste(fondu := 0.25) -> void:
	if geste_nom == "": return
	(_noeud("geste_" + _rang) as AnimationNodeOneShot).fadeout_time = fondu; arbre["parameters/geste_%s/request" % _rang] = AnimationNodeOneShot.ONE_SHOT_REQUEST_FADE_OUT; geste_nom = ""

func _mode(nom: String, fondu: float) -> void:
	if nom == etat: return
	((arbre.tree_root as AnimationNodeBlendTree).get_node("mode") as AnimationNodeTransition).xfade_time = fondu
	arbre["parameters/mode/transition_request"] = nom; etat = nom; depuis = 0.0

func _process(dt: float) -> void:
	if dt <= 0.0: return
	if geste_nom != "":
		geste_t += dt
		if _oublier > 0.0 and geste_t > _oublier: _oublier = 0.0; arbre["parameters/geste_a/request"] = AnimationNodeOneShot.ONE_SHOT_REQUEST_ABORT
		if geste_t > geste_long and lecteur.get_animation(geste_nom).loop_mode == Animation.LOOP_NONE: geste_nom = ""
	var ici := corps.global_transform
	if portee: avant = ici; vitesse = Vector3.ZERO; elan = Vector3.ZERO; rotation_s = 0.0; chute = 0.0; marche = 0.0; arbre["parameters/marche/blend_amount"] = 0.0; if etat != "sol": _mode("sol", 0.1)
	if portee: return
	if not pret or ici.origin.distance_to(avant.origin) > 2.0: avant = ici; pret = true; vitesse = Vector3.ZERO; elan = Vector3.ZERO; rotation_s = 0.0
	var v := (ici.origin - avant.origin) / dt; var w := wrapf(ici.basis.get_euler().y - avant.basis.get_euler().y, -PI, PI) / dt; avant = ici
	var k := 1.0 - exp(-dt * 18.0); var ancienne := vitesse; vitesse = vitesse.lerp(v, k); rotation_s = lerpf(rotation_s, w, k * 0.7)
	elan = elan.lerp((vitesse - ancienne) / dt, 1.0 - exp(-dt * 10.0))
	depuis += dt; var plan := Vector3(vitesse.x, 0, vitesse.z); var s := plan.length(); var recule := plan.dot(ici.basis.z) < -0.2 * s
	# On the ground or not.
	var sous := distance_au_sol(ici.origin); var pose: bool = au_sol if au_sol != null else (sous < (0.10 if etat in ["saut", "vol"] else 0.28) and vitesse.y < 1.6)
	if not pose:
		chute = minf(chute, vitesse.y)
		if etat in ["sol", "reception"]:
			if vitesse.y > 1.2: _mode("saut", 0.08)
			elif depuis > 0.05: _mode("vol", 0.28)
		elif etat == "saut" and depuis > 1.2: _mode("vol", 0.2)
	elif etat in ["saut", "vol"]:
		choc = clampf(-chute / 7.0, 0.15, 1.3); chute = 0.0; _mode("reception" if s < 0.8 else "sol", 0.07 if s < 0.8 else 0.16)
	elif etat == "reception" and (depuis > 1.0 or s > 0.5): _mode("sol", 0.25)
	# Which two paces lie either side of her speed, and how long their steps are.
	var i := 0
	while i < PAS.size() - 2 and s / taille > PAS[i + 1][1]: i += 1
	var f := clampf((s / taille - PAS[i][1]) / (PAS[i + 1][1] - PAS[i][1]), 0.0, 1.0); var long: float = taille * lerpf(PAS[i][1] * PAS[i][2], PAS[i + 1][1] * PAS[i + 1][2], f)
	var voulu := smoothstep(0.06, 0.62, s)
	if marche < 0.02 and voulu > 0.02: phase = 0.02  # she sets off with the foot that is free
	marche = lerpf(marche, voulu, 1.0 - exp(-dt * 14.0))
	phase = fposmod(phase + clampf(s / (long * maxf(0.3, voulu)), 0.75, 1.9) * dt * (-1.0 if recule else 1.0), 1.0)
	arbre["parameters/pas/blend_position"] = i + f; arbre["parameters/marche/blend_amount"] = marche
	for q in [i, i + 1]: arbre["parameters/pas/%d/temps/seek_request" % q] = phase * PAS[q][2]
	if facon != "": (_noeud("port_clip") as AnimationNodeAnimation).animation = facon
	_facon = move_toward(_facon, 1.0 if facon != "" else 0.0, dt * 4.0); arbre["parameters/port/blend_amount"] = smoothstep(0.0, 1.0, _facon); arbre["parameters/port_temps/seek_request"] = phase * (lecteur.get_animation(facon).length if facon != "" else 1.24)
	# Standing long enough she looks round.
	calme = calme + dt if marche < 0.05 and etat == "sol" and geste_nom == "" else 0.0
	if calme > prochain_regard: calme = 0.0; prochain_regard = 11.0 + randf() * 10.0; arbre["parameters/regard/request"] = AnimationNodeOneShot.ONE_SHOT_REQUEST_FIRE
	elif marche > 0.1 and arbre["parameters/regard/active"]: arbre["parameters/regard/request"] = AnimationNodeOneShot.ONE_SHOT_REQUEST_FADE_OUT

func sonder(de: Vector3, haut: float, bas: float) -> Dictionary:
	var q := PhysicsRayQueryParameters3D.create(de + Vector3.UP * haut, de - Vector3.UP * bas, masque); var n: Node = corps; var a_moi: Array[RID] = []
	while n:
		if n is CollisionObject3D: a_moi.append(n.get_rid())
		n = n.get_parent()
	q.exclude = a_moi; return corps.get_world_3d().direct_space_state.intersect_ray(q)
func distance_au_sol(p: Vector3) -> float:
	var r := sonder(p, 0.5, 3.0); return p.y - r.position.y if r else (0.0 if corps.get_world_3d().direct_space_state and not _un_sol() else 9.0)
var _vu_sol := false
func _un_sol() -> bool: # a scene without any ground to stand on: she stands on nothing
	if not _vu_sol: _vu_sol = not sonder(corps.global_position, 60.0, 400.0).is_empty()
	return _vu_sol
