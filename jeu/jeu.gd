extends Node3D
## Suzu in the place: stick and buttons in, what she does out.
var terrain: Terrain; var suzu: Personnage; var corps: CharacterBody3D; var pilote: Pilote; var ui: Interface; var cam: Camera3D
var lacet := PI; var tangage := -0.16; var dist := 3.3; var long := 3.3; var vise := Vector3.ZERO; var portrait := false; var immobile := 0.0; var reste := Vector2.ZERO # of a swipe, still to be turned
var etat := "libre"; var t := 0.0; var banc: Node3D; var frappe := 0; var touche := false; var humeur := ""; var humeur_t := 0.0; var rang: Array; var de := Vector3.ZERO; var haut := 0.0; var cap := Vector3.FORWARD; var pousse := 0.0; var parle := 0.0; var elan := Vector3.ZERO; var clips := {}

func _ready() -> void:
	terrain = Terrain.new(); add_child(terrain)
	corps = CharacterBody3D.new(); var f := CollisionShape3D.new(); f.shape = CapsuleShape3D.new(); f.shape.radius = 0.2; f.shape.height = 1.62; f.position.y = 0.81; corps.add_child(f); corps.floor_max_angle = 0.95; corps.collision_mask = 1 | 8; corps.collision_layer = 16
	incarner("astre"); pilote = Pilote.new(); corps.add_child(pilote); corps.position = terrain.v(terrain.donnees.depart); add_child(corps); suzu.allure.masque = MASQUE
	cam = Camera3D.new(); cam.near = 0.06; cam.far = 160.0; cam.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF; add_child(cam); vise = corps.position + Vector3(0, 1.3, 0); Vent.souffle = Vector3(0.7, 0, 0.35)
	var c := CanvasLayer.new(); add_child(c); ui = Interface.new(); c.add_child(ui); ui.heros = heros; ui.appui.connect(appui)

## Who is played: `suzu` or `astre`. The one before goes, the other stands in the same place.
const MASQUE := 1 | 2 | 4
var heros := ""; var armes := false; var enchaine := 0
func incarner(nom: String) -> void:
	if heros == nom: return
	if suzu: suzu.visible = false; suzu.queue_free()
	heros = nom; var f := "res://%s.glb" % nom; armes = false; enchaine = 0; humeur = ""
	suzu = Personnage.new(); suzu.fichier = load(f); suzu.vivante = true; corps.add_child(suzu)
	if ui: suzu.allure.masque = MASQUE; ui.heros = nom; ui.queue_redraw()
func montrer(nom: String, secondes: float) -> void: humeur = nom; humeur_t = secondes; suzu.visage.exprimer(nom)
func devant() -> Vector3: return corps.global_basis.z
func rayon(a: Vector3, b: Vector3, masque := 3) -> Dictionary: var q := PhysicsRayQueryParameters3D.create(a, b, masque); q.exclude = [corps.get_rid()]; return get_world_3d().direct_space_state.intersect_ray(q)

## A ledge before her that she can get onto: where it is, which way it faces, how high.
func rebord() -> Dictionary:
	var p := corps.global_position; var d := devant(); var mur := {}
	for y in [0.25, 0.6, 0.95]:
		mur = rayon(p + Vector3(0, y, 0), p + Vector3(0, y, 0) + d * 0.95)
		if mur and absf(mur.normal.y) < 0.3: break
		mur = {}
	if not mur: return {}
	var n := Vector3(mur.normal.x, 0, mur.normal.z).normalized(); if n.dot(d) > -0.5: return {}
	var dessus := rayon(Vector3(mur.position.x, p.y + 1.75, mur.position.z) - n * 0.14, Vector3(mur.position.x, p.y + 0.2, mur.position.z) - n * 0.14); if not dessus or dessus.normal.y < 0.9: return {}
	var h: float = dessus.position.y - p.y; if h < 0.3 or h > 1.62: return {}
	if rayon(dessus.position + Vector3(0, 0.1, 0), dessus.position + Vector3(0, 1.6, 0)): return {}
	return {"mur": Vector3(mur.position.x, p.y, mur.position.z), "n": n, "h": h}
func banc_proche() -> Node3D:
	for b in terrain.bancs:
		if b.global_position.distance_to(corps.global_position) < 1.9: return b
	return null
func porte_proche() -> Dictionary:
	for p in terrain.portes:
		if (p.noeud.global_transform * p.centre).distance_to(corps.global_position + Vector3(0, 1.1, 0)) < 1.6: return p
	return {}

func appui(q: String) -> void:
	if q.begins_with("humeur:"): montrer(q.substr(7), 1e9 if q != "humeur:neutre" else 0.0); return
	if q == "heros":
		if etat in ["libre", "geste", "danse"] and corps.is_on_floor(): portrait = false; etat = "libre"; incarner("suzu" if heros == "astre" else "astre"); suzu.visage.regarder(null)
		return
	if q == "armes": armes = not armes; ui.armes = armes; ui.queue_redraw(); montrer("determination", 1.6); return
	if q == "portrait": portrait = not portrait; if portrait: lacet = atan2(devant().x, devant().z); tangage = -0.02; suzu.visage.regarder(cam)
	if q == "portrait":
		if not portrait: lacet = atan2(-devant().x, -devant().z); tangage = -0.16; suzu.visage.regarder(null)
		return
	if etat == "assise":
		if q in ["action", "saut"]: lever()
		return
	if etat == "danse" and q != "geste:Dance": etat = "libre"; suzu.allure.fin_geste(0.3)
	if etat not in ["libre", "geste"] or not corps.is_on_floor() and q != "coup": return
	match q:
		"saut":
			var r := rebord()
			if r: grimper(r)
			else: etat = "libre"; suzu.allure.fin_geste(0.1); pilote.sauter()
		"coup" when heros == "astre":
			# Cut after cut: right, left, then both.
			armes = true; ui.armes = true; ui.queue_redraw(); enchaine = enchaine % 3 + 1 if t < 1.4 or etat == "geste" else 1; geste("Slash_%d" % enchaine, 0.06, 0.2, 1.15); montrer("determination", 1.8)
		"coup": frappe = 1 - frappe; geste(["Punch_Left", "Punch_Right"][frappe], 0.10, 0.25, 1.2); montrer("determination", 1.6)
		"pied": geste("Kick", 0.12, 0.28, 1.25); montrer("determination", 1.3)
		"esquive": geste("Dash", 0.05, 0.25); etat = "esquive"; var v := voulu(); if v.length() > 0.2: corps.rotation.y = atan2(v.x, v.z)
		"action": agir()
		"geste:parler": parle = 5.0; montrer("sourire", 5.0)
		"geste:Dance":
			if etat == "danse": etat = "libre"; suzu.allure.fin_geste(0.3); return
			geste("Dance", 0.3, 0.3); etat = "danse"; montrer("joie", 1e9)
		"geste:Wave": geste("Wave", 0.2, 0.3); montrer("joie", 2.6)
		"geste:Bow": geste("Bow", 0.2, 0.3); montrer("sourire", 3.0)
		"geste:Cheer": geste("Cheer", 0.12, 0.3); montrer("rire", 2.4)
		"geste:Idle_Look": geste("Idle_Look", 0.3, 0.4)
func geste(nom: String, a: float, b: float, vite := 1.0) -> void: etat = "geste"; t = 0.0; touche = false; suzu.allure.geste(nom, a, b, vite); clips = {"nom": nom, "long": suzu.allure.geste_long}
func agir() -> void:
	banc = banc_proche(); if banc: asseoir(); return
	var p := porte_proche(); if p: var d: Vector3 = p.noeud.global_transform * p.centre - corps.global_position; corps.rotation.y = atan2(d.x, d.z); geste("Reach", 0.12, 0.3); clips.porte = p

func porter(oui: bool) -> void: suzu.allure.portee = oui; suzu.corps_vif.lacher(oui); pilote.set_physics_process(not oui); pilote.vite = 0.0; pilote.tourne = 0.0; corps.velocity = Vector3.ZERO
func grimper(r: Dictionary) -> void:
	etat = "approche"; t = 0.0; haut = r.h; cap = -r.n; de = r.mur + r.n * Geste.RECUL; rang = ["Climb_Low" if haut < 0.80 else "Climb_High"]; montrer("determination", 1.4); pilote.set_physics_process(false)
func asseoir() -> void:
	var l := banc.to_local(corps.global_position); etat = "vers_banc"; t = 0.0; cap = banc.global_basis.z; de = banc.to_global(Vector3(clampf(l.x, -0.55, 0.55), 0, 0.075 + 0.365)); de.y = corps.global_position.y; pilote.set_physics_process(false)
## The seat of the bench as she has it under her: height, front edge, back rest.
func siege(oui: bool) -> void:
	for e in suzu.vent.etoffes: e.set("siege", Vector3(0.50, 0.14, -0.30) if oui else Vector3.ZERO)
	Balance.siege(suzu.os, Vector3(0.50, 0.14, -0.30) if oui else Vector3.ZERO)
func lever() -> void:
	if t < 1.6: return
	etat = "se_leve"; t = 0.0; suzu.allure.geste("Sit_Up", 0.15, 0.2)

func voulu() -> Vector3:
	var m := ui.manche; var k := Vector2(float(Input.is_physical_key_pressed(KEY_D) or Input.is_physical_key_pressed(KEY_RIGHT)) - float(Input.is_physical_key_pressed(KEY_A) or Input.is_physical_key_pressed(KEY_LEFT)), float(Input.is_physical_key_pressed(KEY_S) or Input.is_physical_key_pressed(KEY_DOWN)) - float(Input.is_physical_key_pressed(KEY_W) or Input.is_physical_key_pressed(KEY_UP)))
	if k != Vector2.ZERO: m = k.normalized()
	if m.length() < 0.12: return Vector3.ZERO
	return Vector3(m.x, 0, m.y).rotated(Vector3.UP, lacet)
func _unhandled_key_input(e: InputEvent) -> void:
	if not e.pressed or e.echo: return
	match e.physical_keycode:
		KEY_SPACE: appui("saut")
		KEY_F: appui("coup")
		KEY_G: appui("pied")
		KEY_R: appui("esquive")
		KEY_E: appui("action")
		KEY_C: appui("heros")
		KEY_T when heros == "astre": appui("armes")
		KEY_V: appui("portrait")
		KEY_SHIFT: ui.courir = not ui.courir; ui.queue_redraw()

func _physics_process(dt: float) -> void:
	terrain.pres = corps.global_position; terrain.marge = 0.62 if etat == "geste" and clips.nom == "Kick" and t < 0.9 else 0.30; t += dt; var m := voulu(); var al := suzu.allure; var p := corps.global_position
	match etat:
		"libre", "geste", "danse":
			if etat == "danse" and m != Vector3.ZERO: etat = "libre"; al.fin_geste(0.25); montrer("sourire", 1.5)
			if etat == "geste":
				if not touche and t > {"Kick": 0.54, "Slash_1": 0.25, "Slash_2": 0.25, "Slash_3": 0.27, "Punch_Left": 0.33, "Punch_Right": 0.35}.get(clips.nom, 0.21): touche = true; impact()
				if t > clips.long - 0.2 or (m != Vector3.ZERO and t > clips.long * 0.6): etat = "libre"; al.fin_geste(0.25)
			pilote.vers = m if etat == "libre" else Vector3.ZERO
			var f := m.length(); pilote.allure = (5.0 if ui.courir else 3.4) if f > 0.72 else 1.6 / maxf(f, 0.35) * (0.55 + 0.6 * f)
			# On the beam she balances; against a crate she pushes.
			var b := terrain.poutre.grow(0.02); var sur := b.position.x < p.x and p.x < b.end.x and absf(p.z - b.get_center().z) < 0.3 and absf(p.y - b.end.y) < 0.12
			pousse = maxf(0.0, pousse - dt)
			if m != Vector3.ZERO and corps.is_on_floor():
				for i in corps.get_slide_collision_count():
					var c := corps.get_slide_collision(i); var q: Variant = terrain.coques.find_key(c.get_collider())
					if q is RigidBody3D and absf(c.get_normal().y) < 0.4 and c.get_normal().dot(m) < -0.55 * m.length(): pousse = 0.25; clips.caisse = q
			if pousse > 0.0 and clips.get("caisse"): var q: RigidBody3D = clips.caisse; var d := devant() * 0.78; q.sleeping = false; q.linear_velocity = Vector3(d.x, q.linear_velocity.y, d.z); q.angular_velocity.y *= 0.9
			if sur or pousse > 0.0: pilote.allure = 0.75
			al.facon = "Balance" if sur else ("Push" if pousse > 0.0 else "")
			# She sees to it that the ball rolls on before her feet.
			var bl := terrain.ballon; var vb := bl.global_position - p; if absf(vb.y - 0.15) < 0.35: vb.y = 0.0; if vb.length() < 0.42 and corps.velocity.dot(vb) > 0.15: bl.apply_central_impulse((vb.normalized() * 0.4 + devant() * 0.6) * (corps.velocity.length() * 0.35 + 0.3))
			if corps.is_on_floor(): elan = Vector3.ZERO
		"esquive":
			pilote.vers = Vector3.ZERO; pilote.vite = 0.0; var v := devant() * 7.5 * (1.0 - smoothstep(0.18, 0.46, t)); corps.velocity = Vector3(v.x, corps.velocity.y, v.z); corps.move_and_slide()
			if t > 0.5: etat = "libre"; pilote.vite = 2.0 if m != Vector3.ZERO else 0.0; al.fin_geste(0.2)
		"approche", "vers_banc":
			var u := smoothstep(0.0, 1.0, clampf(t / 0.32, 0.0, 1.0)); corps.global_position = p.lerp(Vector3(de.x, p.y, de.z), clampf(u * 0.5, 0.0, 1.0) if t < 0.32 else 1.0); corps.rotation.y = lerp_angle(corps.rotation.y, atan2(cap.x, cap.z), 1.0 - exp(-dt * 12.0))
			if t > 0.34: corps.rotation.y = atan2(cap.x, cap.z); porter(true); de = corps.global_position; t = 0.0; if etat == "approche": etat = "grimpe"; al.geste(rang[0], 0.06, 0.2)
			if t == 0.0 and etat == "vers_banc": etat = "assise"; al.geste("Sit_Down", 0.15, 0.1); siege(true); clips.boucle = false; montrer("sourire", 3.0)
		"grimpe":
			var tb: Array = Geste.MONTEES[rang[0]]; var o := Geste.chemin(tb, t); var fin: float = tb[-1][0]; corps.global_position = de + cap * o.z + Vector3(0, maxf(0.0, o.y + (haut - tb[-1][1]) * smoothstep(tb[1][0] - 0.04, tb[2][0], t)), 0) # a higher ledge: she leaps higher to reach it
			if t > fin - 0.12: porter(false); etat = "libre"; al.fin_geste(0.15)
		"assise":
			# The clip begins as far ahead as she stood: both change places in the same time, so that nothing is seen of it.
			corps.global_position = de - cap * 0.365 * clampf(t / 0.15, 0.0, 1.0)
			if t > 1.15 and not clips.boucle: clips.boucle = true; al.geste("Sit", 0.40, 0.15)
			if t > 1.7 and m.length() > 0.5: lever()
		"se_leve":
			if t > 0.85: al.fin_geste(0.15) if al.geste_nom != "" else null; corps.global_position = de - cap * 0.365 * (1.0 - clampf((t - 0.85) / 0.15, 0.0, 1.0))
			if t > 1.02: porter(false); siege(false); etat = "libre"
	if corps.velocity.y < -8.5 and humeur != "surprise": montrer("surprise", 1.2)
	humeur_t -= dt; if humeur_t < 0.0 and humeur != "neutre": montrer("neutre", 1e9); ui.choisi = ""
	if suzu.epees: suzu.epees.tirees = armes and (etat in ["libre", "approche"] or etat == "geste" and (clips.nom == "Kick" or clips.nom.begins_with("Slash"))) and (not ui.courir or corps.velocity.length() < 3.8) and pousse <= 0.0
	parle -= dt; suzu.visage.parle = parle > 0.0
	if Engine.get_physics_frames() % 6 == 0:
		ui.contexte = "Se lever" if etat == "assise" else ("" if etat != "libre" else ("S'asseoir" if banc_proche() else (("Fermer" if porte_proche().ouverte else "Ouvrir") if porte_proche() else ""))); ui.saut_dit = "Grimper" if etat == "libre" and corps.is_on_floor() and rebord() else "Sauter"

func impact() -> void:
	if clips.has("porte"): clips.porte.ouverte = not clips.porte.ouverte; clips.erase("porte"); return
	if clips.nom not in ["Kick", "Punch_Left", "Punch_Right", "Slash_1", "Slash_2", "Slash_3"]: return
	var d := devant(); var p := corps.global_position; var lame: bool = clips.nom.begins_with("Slash"); var c := p + d * (1.0 if lame else 0.6); var s: Vector3 = terrain.sac.global_position
	if Vector2(s.x - c.x, s.z - c.z).length() < (1.0 if lame else 0.65): terrain.frapper_sac(d * (1.25 if clips.nom == "Kick" else 1.0))
	var b := terrain.ballon; if clips.nom == "Kick" and Vector2(b.global_position.x - c.x, b.global_position.z - c.z).length() < 0.75 and absf(b.global_position.y - p.y) < 0.9: b.linear_velocity = d * 9.0 + Vector3(0, 3.4, 0); b.angular_velocity = Vector3(d.z, 0, -d.x) * 12.0; montrer("joie", 2.0)
	for q in terrain.caisses:
		if q.global_position.distance_to(c + Vector3(0, 0.5, 0)) < (1.2 if lame else 0.9): q.apply_central_impulse((d + Vector3(0, 0.25, 0)) * q.mass * 2.2)

## The view. A swipe is spread over a few pictures, because fingers are not read as often as pictures are drawn; slow swipes aim, quick ones turn far.
func _process(dt: float) -> void:
	dt = minf(dt, 0.05); var p := corps.get_global_transform_interpolated().origin; var g := ui.vue; ui.vue = Vector2.ZERO
	var vif := clampf(g.length() / maxf(dt, 0.004) / 1400.0, 0.0, 1.0); g *= lerpf(0.75, 1.2, vif) * (0.6 if portrait else 1.0)
	# A thumb sweeps in an arc: what little goes up or down in a level swipe is not meant.
	if absf(g.y) < absf(g.x) * 0.35: g.y *= 0.4
	reste += Vector2(g.x * 0.0050, g.y * 0.0036); var part := reste * (1.0 - exp(-dt * 28.0)); reste -= part
	lacet = wrapf(lacet - part.x, -PI, PI); tangage = clampf(tangage - part.y, -1.05, 0.40)
	immobile = 0.0 if ui.regarde or reste.length() > 0.002 else immobile + dt
	var v := corps.velocity; var s := Vector2(v.x, v.z).length()
	# Only when the view has been let go for a while does it come round behind her as she runs, and it sets off gently.
	if immobile > 2.0 and s > 1.0 and not portrait and etat == "libre":
		var ecart := wrapf(atan2(-v.x, -v.z) - lacet, -PI, PI); var doux := smoothstep(2.0, 3.5, immobile); lacet += clampf(ecart, -1.0, 1.0) * dt * 0.6 * doux * absf(sin(ecart)); tangage = lerpf(tangage, -0.16, 1.0 - exp(-dt * 0.35 * doux))
	var tete := suzu.os.global_transform * suzu.os.get_bone_global_pose(suzu.os.find_bone("Head")).origin; var but := tete + Vector3(0, 0.03, 0) if portrait else p + Vector3(0, (0.95 if etat == "assise" else 1.28) * (1.09 if heros == "astre" else 1.0), 0)
	# Close on her heels over the ground, or she would slide across the picture when the view turns; softer up and down, for steps and jumps.
	var suit := 1.0 - exp(-dt * (14.0 if portrait else 22.0)); vise = Vector3(lerpf(vise.x, but.x, suit), lerpf(vise.y, but.y, 1.0 - exp(-dt * (14.0 if portrait else 9.0))), lerpf(vise.z, but.z, suit))
	# Seen from below there is less room behind her: it comes nearer by itself before the ground is met.
	var voulue := 1.15 if portrait else (3.3 + 0.05 * s) * (1.0 - 0.45 * smoothstep(0.0, 0.40, tangage)); long = lerpf(long, voulue, 1.0 - exp(-dt * 5.0))
	var b := Basis.from_euler(Vector3(tangage, lacet, 0)); var d := b.z; var libre := long; var net := long
	for o: Vector3 in [Vector3.ZERO, b.x * 0.2, -b.x * 0.2, b.y * 0.15, -b.y * 0.15]:
		var r := rayon(vise, vise + o + d * (long + 0.2), 1); if r: var l := vise.distance_to(r.position) - 0.2; libre = minf(libre, l); if o == Vector3.ZERO: net = minf(net, l)
	# In quickly before a wall, out again slowly.
	dist = minf(net, lerpf(dist, libre, 1.0 - exp(-dt * (18.0 if libre < dist else 3.5))))
	suzu.visible = portrait or dist > 0.5
	cam.fov = lerpf(cam.fov, 34.0 if portrait else 48.0 + 0.7 * s, 1.0 - exp(-dt * 3.0)); cam.global_transform = Transform3D(b, vise + d * maxf(0.35, dist))
