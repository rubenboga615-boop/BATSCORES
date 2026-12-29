class_name Personnage extends Node3D
## Puts a character of the workshop into the game: the drawn look, looping clips and live wind.
##   var suzu := Personnage.new(); suzu.fichier = preload("res://suzu.glb"); add_child(suzu); suzu.jouer("Run")
@export var fichier: PackedScene
@export var contour := true
var anim: AnimationPlayer; var os: Skeleton3D; var vent: Vent
static var _manga: Shader = preload("manga.gdshader"); static var _trait: Shader = preload("contour.gdshader")

func _ready() -> void:
	var corps := fichier.instantiate(); add_child(corps)
	anim = corps.find_child("AnimationPlayer", true, false); os = corps.find_children("*", "Skeleton3D", true, false)[0]
	for a in anim.get_animation_list(): anim.get_animation(a).loop_mode = Animation.LOOP_LINEAR
	anim.playback_default_blend_time = 0.2
	for m: MeshInstance3D in corps.find_children("*", "MeshInstance3D", true, false):
		for i in m.mesh.get_surface_count():
			var d := m.mesh.surface_get_material(i) as BaseMaterial3D; var s := ShaderMaterial.new(); s.shader = _manga; var visage := d.resource_name.ends_with("_Face")
			s.set_shader_parameter("paint", d.albedo_texture); s.set_shader_parameter("face", 1.0 if visage else 0.0); s.set_shader_parameter("skin", 1.0 if d.resource_name.ends_with("_Torso") else 0.0)
			if contour: var c := ShaderMaterial.new(); c.shader = _trait; c.set_shader_parameter("paint", d.albedo_texture); c.set_shader_parameter("width", 1.1 if visage else 1.7); s.next_pass = c
			m.set_surface_override_material(i, s)
	vent = Vent.new(); os.add_child(vent)

func jouer(nom: String) -> void: anim.play(nom)
