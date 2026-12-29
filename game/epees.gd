class_name Epees extends SkeletonModifier3D
## Two swords in his fists: they come when drawn and go when put away. Fingers close on them, and while he walks or stands the blades point down and ahead.
var tirees := false; var main := 0.0; var gestes: Allure; var lames: Array[MeshInstance3D] = []
var _doigts := {}; # bone -> closed, as in a fist

func monter(k: Skeleton3D, anim: AnimationPlayer, habiller: Callable) -> void:
	var a := anim.get_animation("Punch_Right")
	for i in a.get_track_count():
		if a.track_get_type(i) != Animation.TYPE_ROTATION_3D: continue
		var n := String(a.track_get_path(i).get_concatenated_subnames())
		for d in ["index_", "middle_", "ring_", "pinky_", "thumb_"]:
			if n.begins_with(d): _doigts[k.find_bone(n)] = a.rotation_track_interpolate(i, 0.0)
	var s: Node = load("res://epees.glb").instantiate(); var j := 0
	for m: MeshInstance3D in s.find_children("*", "MeshInstance3D", true, false):
		var b := BoneAttachment3D.new(); b.bone_name = ["arme_r", "arme_l"][j]; k.add_child(b); m.get_parent().remove_child(m); m.owner = null; b.add_child(m); m.transform = Transform3D(); m.visible = false; habiller.call(m); lames.append(m); j += 1
	s.free()

func _process_modification_with_delta(dt: float) -> void:
	var k := get_skeleton(); main = move_toward(main, 1.0 if tirees else 0.0, dt / 0.16); var p := main * main * (3.0 - 2.0 * main)
	for m in lames: m.visible = main > 0.01; m.scale = Vector3(minf(1.0, p * 1.6), maxf(p, 0.001), minf(1.0, p * 1.6))
	# At rest his hands are a little closed too, not spread.
	for d: int in _doigts: k.set_bone_pose_rotation(d, k.get_bone_pose_rotation(d).slerp(_doigts[d], lerpf(0.30, 1.0, p)))
	var libre := 1.0
	if gestes and gestes.geste_nom != "": libre = 0.0
	elif not gestes and _coup(): libre = 0.0
	_doux = move_toward(_doux, libre, dt / 0.15)
	if p * _doux < 0.01: return
	for c in [["hand_l", "arme_l", 1.0], ["hand_r", "arme_r", -1.0]]:
		var h := k.find_bone(c[0]); var a := k.find_bone(c[1]); var g := k.get_bone_global_pose(h); var lame := -(g.basis * k.get_bone_rest(a).basis.y).normalized(); var but := Vector3(0.22 * c[2], -0.62, 0.75).normalized()
		var axe := lame.cross(but); if axe.length() < 0.001: continue
		var t := Quaternion(axe.normalized(), minf(lame.angle_to(but), 1.25) * p * _doux); g.basis = Basis(t) * g.basis; k.set_bone_global_pose(h, g)
## The trace a cut leaves in the air, for a tenth of a second.
var _traces := [[], []]; var _voile: MeshInstance3D; const TEINTES := [Color(0.45, 0.70, 1.0), Color(0.66, 0.42, 1.0)]
func _process(dt: float) -> void:
	if _voile == null:
		_voile = MeshInstance3D.new(); _voile.top_level = true; _voile.mesh = ImmediateMesh.new(); _voile.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; _voile.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
		var m := StandardMaterial3D.new(); m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED; m.vertex_color_use_as_albedo = true; m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA; m.cull_mode = BaseMaterial3D.CULL_DISABLED; _voile.material_override = m; add_child(_voile)
	_voile.global_transform = Transform3D(); var im: ImmediateMesh = _voile.mesh; im.clear_surfaces(); var coupe := main > 0.5 and _coup()
	for i in lames.size():
		var l: Array = _traces[i]
		for q: Array in l: q[2] += dt
		while l and l[0][2] > 0.11: l.pop_front()
		var g := get_skeleton().global_transform * get_skeleton().get_bone_global_pose(get_skeleton().find_bone("arme_r" if i == 0 else "arme_l")); var bout := g * Vector3(0, -1.0, 0)
		# Only a quick blade leaves one.
		if coupe and (l.is_empty() or l[-1][1].distance_to(bout) > 3.5 * dt): l.append([g * Vector3(0, -0.42, 0), bout, 0.0])
		if l.size() < 3 or (l[-1][1] as Vector3).distance_to(l[0][1]) < 0.35: continue
		im.surface_begin(Mesh.PRIMITIVE_TRIANGLE_STRIP)
		for j in l.size(): var a: float = (1.0 - l[j][2] / 0.11) * float(j) / l.size(); im.surface_set_color(Color(TEINTES[i], 0.0)); im.surface_add_vertex(l[j][0]); im.surface_set_color(Color(TEINTES[i].lightened(0.35), 0.75 * a)); im.surface_add_vertex(l[j][1])
		im.surface_end()

var _doux := 1.0; var joueur: AnimationPlayer
func _coup() -> bool: return gestes.geste_nom.begins_with("Slash") if gestes else joueur.current_animation.begins_with("Slash")
