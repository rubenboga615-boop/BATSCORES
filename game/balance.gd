class_name Balance
## Coat tails, tassels, earrings and loose locks swing by themselves: Godot's own spring bones, with his legs in the way of the coat.

# stiffness, drag, gravity, radius, whether his body holds it off
const GENRES := {"pan": [1.5, 0.55, 0.9, 0.022, true], "gland": [0.25, 0.35, 2.2, 0.012, true], "boucle": [0.35, 0.30, 1.6, 0.004, false], "meche": [3.2, 0.45, 0.15, 0.01, false]}
# bone, from, to (along it, metres), radius
const CORPS := [["thigh_l", 0.02, 0.46, 0.088], ["thigh_r", 0.02, 0.46, 0.088], ["calf_l", 0.0, 0.40, 0.068], ["calf_r", 0.0, 0.40, 0.068]]

static func monter(k: Skeleton3D) -> SpringBoneSimulator3D:
	var s := SpringBoneSimulator3D.new(); s.name = "Balance"; var chaines := []
	for i in k.get_bone_count():
		var n := k.get_bone_name(i); if not n.ends_with("_0"): continue
		for g in GENRES:
			if n.begins_with(g):
				var fin := i
				while k.get_bone_children(fin).size() > 0: fin = k.get_bone_children(fin)[0]
				chaines.append([i, fin, GENRES[g]])
	s.setting_count = chaines.size()
	for i in chaines.size():
		var c: Array = chaines[i]; var g: Array = c[2]
		s.set_root_bone(i, c[0]); s.set_end_bone(i, c[1]); s.set_stiffness(i, g[0]); s.set_drag(i, g[1]); s.set_gravity(i, g[2]); s.set_radius(i, g[3]); s.set_enable_all_child_collisions(i, g[4])
	k.add_child(s)
	for c: Array in CORPS:
		var os := k.find_bone(c[0]); if os < 0: continue
		var b := SpringBoneCollisionCapsule3D.new(); b.radius = c[3]; b.height = c[2] - c[1] + 2.0 * c[3]; b.bone = os; s.add_child(b); b.bone = os
		# A capsule lies along its own Y, as these bones do.
		b.position_offset = Vector3(0, (c[1] + c[2]) * 0.5, 0)
	return s

## A seat under him (height, front edge, back, as for the cloth): the coat slides off it to the front or falls behind, not through. ZERO takes it away.
static func siege(k: Skeleton3D, ou: Vector3) -> void:
	var s := k.get_node_or_null("Balance"); if s == null: return
	for c in s.get_children(): if c.name.begins_with("Siege"): s.remove_child(c); c.queue_free()
	if ou == Vector3.ZERO: return
	for i in 3:
		var b := SpringBoneCollisionCapsule3D.new(); b.name = "Siege%d" % i; b.radius = 0.09; b.height = 1.7; b.transform = Transform3D(Basis(Vector3.BACK, PI / 2), Vector3(0, ou.x - 0.09, lerpf(ou.y - 0.07, ou.z + 0.07, i / 2.0))); s.add_child(b)
