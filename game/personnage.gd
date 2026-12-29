class_name Personnage extends Node3D
## Puts a character of the workshop into the game: the drawn look, looping clips and live wind.
##   var suzu := Personnage.new(); suzu.fichier = preload("res://suzu.glb"); add_child(suzu); suzu.jouer("Run")
@export var fichier: PackedScene
@export var contour := true
const UNE_FOIS := ["Jump_Start", "Jump_Land", "Idle_Look", "Dash", "Sit_Down", "Sit_Up", "Climb_High", "Climb_Low", "Punch_Left", "Punch_Right", "Kick", "Wave", "Bow", "Cheer", "Reach", "Slash_1", "Slash_2", "Slash_3"]
var anim: AnimationPlayer; var os: Skeleton3D; var vent: Vent; var visage: Visage; var allure: Allure; var corps_vif: Corps; var jupe: Jupe; var epees: Epees
## True: she walks, runs, stops, turns, jumps and lands by how the game moves her. False: she plays what `jouer` says.
@export var vivante := false
static var _manga: Shader = preload("manga.gdshader"); static var _trait: Shader = preload("contour.gdshader"); static var _visage: Shader = preload("visage.gdshader"); static var _trait_visage: Shader = preload("visage_contour.gdshader"); static var _sourcils: Shader = preload("visage_sourcils.gdshader")

func _ready() -> void:
	var corps := fichier.instantiate(); add_child(corps)
	anim = corps.find_child("AnimationPlayer", true, false); os = corps.find_children("*", "Skeleton3D", true, false)[0]
	for a in anim.get_animation_list(): anim.get_animation(a).loop_mode = Animation.LOOP_NONE if a in UNE_FOIS else Animation.LOOP_LINEAR
	anim.playback_default_blend_time = 0.2
	if vivante:
		allure = Allure.new(); add_child(allure); allure.monter(self, anim); corps_vif = Corps.new(); corps_vif.allure = allure; os.add_child(corps_vif)
	visage = Visage.new(); visage.homme = fichier.resource_path.get_file().begins_with("astre"); var cedent: Array[ShaderMaterial] = []
	for m: MeshInstance3D in corps.find_children("*", "MeshInstance3D", true, false):
		for i in m.mesh.get_surface_count():
			var d := m.mesh.surface_get_material(i) as BaseMaterial3D; var s := ShaderMaterial.new(); s.shader = _manga; var au_visage := d.resource_name.ends_with("_Face")
			s.set_shader_parameter("paint", d.albedo_texture); var retrait := 0.04 if d.resource_name.ends_with("_Legs") else 0.0; s.set_shader_parameter("retrait", retrait); s.set_shader_parameter("face", 1.0 if au_visage else 0.0); s.set_shader_parameter("skin", 1.0 if d.resource_name.ends_with("_Torso") or d.resource_name.begins_with("Astre") else 0.0)
			if contour: var c := ShaderMaterial.new(); c.shader = _trait; c.set_shader_parameter("paint", d.albedo_texture); c.set_shader_parameter("recul", 0.014 if d.resource_name.ends_with("_Coat") else 0.012 if d.resource_name.ends_with("_Hair") else 0.005); c.set_shader_parameter("retrait", retrait); c.set_shader_parameter("width", 1.1 if au_visage else (1.25 if d.resource_name.ends_with("_Hair") else 1.7)); s.next_pass = c
			m.set_surface_override_material(i, s)
			if au_visage: m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF # her hair throws it
			if d.resource_name.ends_with("_Hair"): for h: ShaderMaterial in ([s, s.next_pass] if contour else [s]): h.set_shader_parameter("cheveux", 1.0); cedent.append(h)
			if au_visage and m.mesh.surface_get_format(i) & Mesh.ARRAY_FORMAT_CUSTOM0:
				var v := ShaderMaterial.new(); v.shader = _visage; var t := ShaderMaterial.new(); t.shader = _trait_visage; var b := ShaderMaterial.new(); b.shader = _sourcils; b.render_priority = 1; v.next_pass = b; if contour: b.next_pass = t
				visage.maille = m; visage.surface = i; visage.proche = v; visage.loin = s; visage.peaux = [v, t, b]
	if visage.maille: visage.peaux.append_array(cedent); os.add_child(visage)
	else: visage.free(); visage = null
	if os.find_bone("tail_0") >= 0: var queue := Queue.new(); queue.allure = allure; queue.visage = visage; queue.name = "Queue"; os.add_child(queue)
	vent = Vent.new(); vent.visage = visage
	# Skirt and sleeves are solved by ThreadFit's engine (threadfit/) where its extension is there; without it by the plainer skirt, and the sleeves lie on her arms.
	if ClassDB.class_exists("Etoffe") and FileAccess.file_exists("res://jupe.bytes") and os.find_bone("skirt0_0") >= 0:
		for q: Array in [["jupe", false, "l"], ["manche_l", true, "l"], ["manche_r", true, "r"]]:
			var e: SkeletonModifier3D = ClassDB.instantiate("Etoffe"); e.set("donnees", FileAccess.get_file_as_bytes("res://%s.bytes" % q[0])); e.set("manche", q[1]); e.set("cote", q[2]); e.name = String(q[0]).to_pascal_case(); os.add_child(e); vent.etoffes.append(e)
	elif os.find_bone("skirt0_0") >= 0: jupe = Jupe.new(); os.add_child(jupe); vent.tissus.append(jupe)
	if os.find_bone("arme_r") >= 0 and ResourceLoader.exists("res://epees.glb"): epees = Epees.new(); epees.gestes = allure; epees.joueur = anim; os.add_child(epees); epees.monter(os, anim, _nu)
	os.add_child(vent)
	if os.find_bone("pan0_0") >= 0: Balance.monter(os)

## The drawn look on something plain that he holds.
func _nu(m: MeshInstance3D) -> void:
	for i in m.mesh.get_surface_count():
		var d := m.mesh.surface_get_material(i) as BaseMaterial3D; var s := ShaderMaterial.new(); s.shader = _manga; s.set_shader_parameter("paint", d.albedo_texture); s.set_shader_parameter("skin", 1.0)
		if contour: var c := ShaderMaterial.new(); c.shader = _trait; c.set_shader_parameter("paint", d.albedo_texture); c.set_shader_parameter("recul", 0.004); c.set_shader_parameter("width", 1.4); s.next_pass = c
		m.set_surface_override_material(i, s)

func jouer(nom: String) -> void: anim.play(nom)

func _notification(quoi: int) -> void:
	if quoi != NOTIFICATION_PREDELETE: return
	# The meshes let go of the materials before these are freed.
	for m in find_children("*", "MeshInstance3D", true, false):
		for i in m.get_surface_override_material_count(): m.set_surface_override_material(i, null)
