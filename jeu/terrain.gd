class_name Terrain extends Node3D
## Builds the place from terrain.json (schema atelier-terrain/1) and maison.glb, in her drawn style, with everything she can use in it.
## Layers: 1 what stands still, 2 what moves, 8 the hulls round what moves, which only she feels.
var donnees: Dictionary; var bancs: Array[Node3D] = []; var caisses: Array[RigidBody3D] = []; var ballon: RigidBody3D; var sac: Node3D; var portes: Array[Dictionary] = []; var poutre := AABB()
var sac_a := Vector2.ZERO; var sac_v := Vector2.ZERO; var pres := Vector3(1e6, 0, 0); var marge := 0.30; var sac_l := 1.0; var sac_r := 0.2; var coques := {}; var _mats := {}
static var DECOR: Shader = preload("decor.gdshader")

func v(a: Array) -> Vector3: return Vector3(a[0], a[1], a[2])
func matiere(nom: String, e: float, fixe := 1.0, teinte := Color.WHITE) -> ShaderMaterial:
	if nom == "metal": return uni(Color("71808c"))
	var cle := "%s %s %s %s" % [nom, e, fixe, teinte]
	if not _mats.has(cle):
		var m := ShaderMaterial.new(); m.shader = DECOR; m.set_shader_parameter("paint", load("res://tex/%s_diff.jpg" % nom)); m.set_shader_parameter("echelle", e); m.set_shader_parameter("fixe", fixe); m.set_shader_parameter("teinte", teinte); _mats[cle] = m
	return _mats[cle]
func uni(c: Color) -> ShaderMaterial:
	var cle := str(c)
	if not _mats.has(cle):
		var im := Image.create(2, 2, false, Image.FORMAT_RGB8); im.fill(Color.WHITE); var m := ShaderMaterial.new(); m.shader = DECOR; m.set_shader_parameter("paint", ImageTexture.create_from_image(im)); m.set_shader_parameter("teinte", c); m.set_shader_parameter("plat", 0.0); _mats[cle] = m
	return _mats[cle]
func forme(sur: Node3D, mesh: Mesh, at: Vector3, m: Material) -> MeshInstance3D: var i := MeshInstance3D.new(); i.mesh = mesh; i.position = at; i.material_override = m; sur.add_child(i); return i
func boite(sur: Node3D, t: Vector3, at: Vector3, m: Material) -> MeshInstance3D: var b := BoxMesh.new(); b.size = t; return forme(sur, b, at + Vector3(0, t.y / 2, 0), m)
func bloque(sur: Node3D, t: Vector3, at: Vector3) -> void: var c := CollisionShape3D.new(); c.shape = BoxShape3D.new(); c.shape.size = t; c.position = at + Vector3(0, t.y / 2, 0); sur.add_child(c)
func corps(at: Vector3, ry := 0.0) -> StaticBody3D: var b := StaticBody3D.new(); b.position = at; b.rotation_degrees.y = ry; add_child(b); return b
## A wedge, high at +z.
func taille_coin(l: float, h: float, p: float) -> ConvexPolygonShape3D: var f := ConvexPolygonShape3D.new(); f.points = PackedVector3Array([Vector3(-l / 2, 0, -p / 2), Vector3(l / 2, 0, -p / 2), Vector3(-l / 2, 0, p / 2), Vector3(l / 2, 0, p / 2), Vector3(-l / 2, h, p / 2), Vector3(l / 2, h, p / 2)]); return f
func coque(sur: PhysicsBody3D, forme_: Shape3D, at: Vector3) -> void: var b := AnimatableBody3D.new(); b.sync_to_physics = false; b.collision_layer = 8; b.collision_mask = 0; var c := CollisionShape3D.new(); c.shape = forme_; c.position = at; b.add_child(c); add_child(b); coques[sur] = b

func _ready() -> void:
	donnees = JSON.parse_string(FileAccess.get_file_as_string("res://terrain.json"))
	var ciel := WorldEnvironment.new(); var e := Environment.new(); e.background_mode = Environment.BG_SKY; e.sky = Sky.new(); e.sky.sky_material = ShaderMaterial.new(); e.sky.sky_material.shader = preload("ciel.gdshader"); e.sky.radiance_size = Sky.RADIANCE_SIZE_32; e.sky.process_mode = Sky.PROCESS_MODE_QUALITY; e.ambient_light_source = Environment.AMBIENT_SOURCE_DISABLED; e.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED; ciel.environment = e; add_child(ciel)
	var s := DirectionalLight3D.new(); s.look_at_from_position(Vector3(-0.45, 0.72, 0.64), Vector3.ZERO); s.shadow_enabled = true; s.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL; s.directional_shadow_max_distance = 18.0; s.shadow_blur = 0.7; s.shadow_normal_bias = 1.2; add_child(s)
	var sol := corps(Vector3.ZERO); bloque(sol, Vector3(200, 1, 200), Vector3(0, -1, 0)); var pre := PlaneMesh.new(); pre.size = Vector2(240, 240); var h := matiere("herbe", 3.0).duplicate() as ShaderMaterial; h.set_shader_parameter("herbe", 1.0); forme(sol, pre, Vector3.ZERO, h)
	for b: Dictionary in donnees.blocs:
		var c := corps(v(b.p)); boite(c, v(b.t), Vector3.ZERO, matiere(b.mat, b.e)); bloque(c, v(b.t), Vector3.ZERO)
		if b.nom == "Poutre": poutre = AABB(v(b.p) - Vector3(b.t[0] / 2, 0, b.t[2] / 2), v(b.t))
	for q: Dictionary in donnees.escaliers:
		var c := corps(v(q.p)); var n: int = q.marches
		for i in n: boite(c, Vector3(q.l, q.h * (i + 1), q.g), Vector3(0, 0, -q.g * (i + 0.5)), matiere(q.mat, q.e)); var pas := CollisionShape3D.new(); pas.shape = BoxShape3D.new(); pas.shape.size = Vector3(q.l, q.h * (i + 1), q.g); pas.position = Vector3(0, q.h * (i + 1) / 2.0, -q.g * (i + 0.5)); c.add_child(pas)
		# She walks up a smooth slope; her feet find the steps (which only rays feel).
		var pente := StaticBody3D.new(); pente.collision_layer = 8; pente.position = Vector3(0, 0, -q.g * n / 2.0 + 0.10); pente.rotation.y = PI; var f := CollisionShape3D.new(); f.shape = taille_coin(q.l, q.h * n, q.g * n + 0.2); pente.add_child(f); c.add_child(pente); c.collision_layer = 4
	for r: Dictionary in donnees.rampes:
		var c := corps(v(r.p)); var f := CollisionShape3D.new(); f.shape = taille_coin(r.t[0], r.t[1], r.t[2]); c.add_child(f); var pm := PrismMesh.new(); pm.left_to_right = 1.0; pm.size = Vector3(r.t[2], r.t[1], r.t[0]); var i := forme(c, pm, Vector3(0, r.t[1] / 2, 0), matiere(r.mat, r.e)); i.rotation.y = -PI / 2
	for b: Dictionary in donnees.bancs:
		var c := corps(v(b.p), b.ry); var bo := matiere("bois", 1.0, 0.0); var me := uni(Color("3b4a55"))
		for z in [0.15, 0.0, -0.15]: boite(c, Vector3(1.8, 0.05, 0.13), Vector3(0, 0.45, z), bo)
		for y in [0.62, 0.8]: boite(c, Vector3(1.8, 0.13, 0.04), Vector3(0, y, -0.27), bo)
		for x in [-0.75, 0.75]: boite(c, Vector3(0.06, 0.45, 0.4), Vector3(x, 0, 0), me); boite(c, Vector3(0.06, 0.95, 0.05), Vector3(x, 0, -0.225), me)
		bloque(c, Vector3(1.8, 0.5, 0.46), Vector3.ZERO); bloque(c, Vector3(1.8, 0.95, 0.06), Vector3(0, 0, -0.26)); bancs.append(c)
	for p: Array in donnees.lampadaires:
		var c := corps(v(p)); var me := uni(Color("2f3d46")); var cy := func(a: float, b: float, l: float, y: float) -> void: var q := CylinderMesh.new(); q.top_radius = a; q.bottom_radius = b; q.height = l; q.radial_segments = 14; forme(c, q, Vector3(0, y, 0), me)
		cy.call(0.035, 0.05, 3.6, 1.8); cy.call(0.09, 0.11, 0.25, 0.12); cy.call(0.05, 0.16, 0.1, 3.72); var g := SphereMesh.new(); g.radius = 0.15; g.height = 0.3; g.radial_segments = 16; g.rings = 8; forme(c, g, Vector3(0, 3.52, 0), uni(Color("fff0c8"))); bloque(c, Vector3(0.2, 3.6, 0.2), Vector3.ZERO)
	for q: Dictionary in donnees.caisses:
		var k: float = q.c; var c := RigidBody3D.new(); c.position = v(q.p) + Vector3(0, k / 2, 0); c.rotation_degrees.y = q.ry; c.collision_layer = 2; c.collision_mask = 1 | 2 | 4; c.mass = 12.0 * k; c.linear_damp = 1.5; c.angular_damp = 3.0; c.axis_lock_angular_x = true; c.axis_lock_angular_z = true; add_child(c); bloque(c, Vector3.ONE * k, Vector3(0, -k / 2, 0)); var bo := matiere("bois", 0.9, 0.0); var cl := matiere("bois", 0.7, 0.0, Color(0.80, 0.72, 0.66)); var bas := Vector3(0, -k / 2, 0)
		boite(c, Vector3.ONE * k * 0.94, bas + Vector3(0, k * 0.03, 0), bo)
		for x in [-1, 1]:
			for z in [-1, 1]: boite(c, Vector3(0.08, k, 0.08), bas + Vector3(x * (k / 2 - 0.04), 0, z * (k / 2 - 0.04)), cl)
			for y in [0.0, k - 0.08]: boite(c, Vector3(k, 0.08, 0.05), bas + Vector3(0, y, x * (k / 2 - 0.025)), cl); boite(c, Vector3(0.05, 0.08, k), bas + Vector3(x * (k / 2 - 0.025), y, 0), cl)
		var f := BoxShape3D.new(); f.size = Vector3(k + 0.34, k, k + 0.34); coque(c, f, Vector3.ZERO); caisses.append(c)
	var b0: Dictionary = donnees.ballons[0]; ballon = RigidBody3D.new(); ballon.position = v(b0.p); ballon.collision_layer = 2; ballon.collision_mask = 1 | 2 | 4 | 8; ballon.mass = 0.45; ballon.continuous_cd = true; ballon.linear_damp = 0.35; ballon.angular_damp = 0.8; ballon.physics_material_override = PhysicsMaterial.new(); ballon.physics_material_override.bounce = 0.62; add_child(ballon)
	var bs := CollisionShape3D.new(); bs.shape = SphereShape3D.new(); bs.shape.radius = b0.r; ballon.add_child(bs); var sm := SphereMesh.new(); sm.radius = b0.r; sm.height = b0.r * 2; sm.radial_segments = 28; sm.rings = 14; forme(ballon, sm, Vector3.ZERO, uni(Color("d9483b")))
	for a in [Vector3.ZERO, Vector3(PI / 2, 0, 0), Vector3(0, 0, PI / 2)]: var t := TorusMesh.new(); t.inner_radius = b0.r - 0.007; t.outer_radius = b0.r + 0.004; t.rings = 40; t.ring_segments = 6; forme(ballon, t, Vector3.ZERO, uni(Color("fff4e2"))).rotation = a
	var k0: Dictionary = donnees.sacs[0]; sac = Node3D.new(); sac.position = Vector3(k0.p[0], k0.attache, k0.p[2]); add_child(sac); var bout: float = k0.attache - k0.p[1]; var cyl := func(r: float, l: float, y: float, m: Material) -> void: var q := CylinderMesh.new(); q.top_radius = r; q.bottom_radius = r; q.height = l; q.radial_segments = 24; forme(sac, q, Vector3(0, y, 0), m)
	cyl.call(k0.r, k0.h, -bout + k0.h / 2, matiere("tissu", 1.0, 0.0, Color("3a9a94"))); cyl.call(0.012, bout - k0.h, -(bout - k0.h) / 2, uni(Color("2f3d46")))
	for y in [0.1, k0.h - 0.1]: cyl.call(k0.r + 0.006, 0.07, -bout + y, uni(Color("e8c06a")))
	sac_l = bout - k0.h / 2.0; sac_r = k0.r; var cs := AnimatableBody3D.new(); cs.sync_to_physics = false; cs.collision_layer = 8 | 2; var cc := CollisionShape3D.new(); cc.shape = CylinderShape3D.new(); cc.shape.radius = k0.r; cc.shape.height = k0.h; cc.position.y = -bout + k0.h / 2; cs.add_child(cc); sac.add_child(cs)
	_maison()
	# The edge of the place.
	var l: float = donnees.limite
	for q in [[Vector3(l * 2, 6, 1), Vector3(0, 0, 10 - l - 0.5)], [Vector3(l * 2, 6, 1), Vector3(0, 0, 10 + l + 0.5)], [Vector3(1, 6, l * 2), Vector3(-l - 0.5, 0, 10)], [Vector3(1, 6, l * 2), Vector3(l + 0.5, 0, 10)]]: bloque(corps(q[1]), q[0], Vector3.ZERO)
	_nature(l); _fondre()

## What never moves is melted into one mesh for each paint: a phone minds three hundred small things far more than one large one.
func _fondre() -> void:
	var tas := {}; var vieux: Array[MeshInstance3D] = []; var mobiles: Array = portes.map(func(p: Dictionary) -> Node: return p.noeud)
	for i: MeshInstance3D in find_children("*", "MeshInstance3D", true, false):
		if i.mesh == null or not i.is_visible_in_tree() or mobiles.any(func(p: Node) -> bool: return p == i or p.is_ancestor_of(i)): continue
		var n: Node = i.get_parent(); var bouge := false; var socle: Node3D = self
		while n != self: bouge = bouge or n is RigidBody3D or n == sac; socle = n if n is StaticBody3D and n.get_parent() == self else socle; n = n.get_parent()
		if bouge: continue
		var pris := true
		for q in i.mesh.get_surface_count():
			var m := i.material_override if i.material_override else i.get_active_material(q)
			if not m is ShaderMaterial or (i.mesh is ArrayMesh and (i.mesh as ArrayMesh).surface_get_primitive_type(q) != Mesh.PRIMITIVE_TRIANGLES): pris = false
		if not pris: continue
		var loin := i.has_meta("loin")
		for q in i.mesh.get_surface_count():
			var m := i.material_override if i.material_override else i.get_active_material(q)
			# Paint that goes with the thing itself stays in that thing's own space.
			var sur: Node3D = socle if m.get_shader_parameter("fixe") == 0.0 else self; var cle := [m, sur, loin]
			if not tas.has(cle): var neuf := SurfaceTool.new(); neuf.begin(Mesh.PRIMITIVE_TRIANGLES); tas[cle] = neuf
			(tas[cle] as SurfaceTool).append_from(i.mesh, q, sur.global_transform.affine_inverse() * i.global_transform)
		vieux.append(i)
	for cle: Array in tas:
		var i := forme(cle[1], (tas[cle] as SurfaceTool).commit(), Vector3.ZERO, cle[0]); if cle[2]: i.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	for i in vieux: i.mesh = null; i.visible = i.get_child_count() > 0

func _maison() -> void:
	var m := (load("res://maison.glb") as PackedScene).instantiate(); add_child(m)
	for i: MeshInstance3D in m.find_children("*", "MeshInstance3D", true, false):
		for q in i.mesh.get_surface_count():
			var o := i.mesh.surface_get_material(q) as BaseMaterial3D; if o == null: continue
			if o.resource_name == "Vitre": var g := StandardMaterial3D.new(); g.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED; g.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA; g.albedo_color = Color(0.72, 0.88, 0.96, 0.35); i.set_surface_override_material(q, g); continue
			var s: ShaderMaterial = _mats.get(o)
			if s == null:
				s = uni(o.albedo_color).duplicate(); if o.albedo_texture: s.set_shader_parameter("paint", o.albedo_texture); s.set_shader_parameter("plat", 0.45)
				_mats[o] = s
			i.set_surface_override_material(q, s)
	for b: StaticBody3D in m.find_children("*", "StaticBody3D", true, false): b.collision_layer = 1
	for nom in ["Porte_Entree", "Porte_Interieure"]:
		var o := m.find_child(nom, true, false) as Node3D; if o == null: continue
		var boite_ := AABB(); var un := true
		for i: MeshInstance3D in ([o] if o is MeshInstance3D else []) + o.find_children("*", "MeshInstance3D", true, false): var a: AABB = o.global_transform.affine_inverse() * i.global_transform * i.get_aabb(); boite_ = a if un else boite_.merge(a); un = false
		var c := AnimatableBody3D.new(); c.sync_to_physics = false; c.collision_layer = 1; var f := CollisionShape3D.new(); f.shape = BoxShape3D.new(); f.shape.size = boite_.size; f.position = boite_.get_center(); c.add_child(f); o.add_child(c); portes.append({"noeud": o, "base": o.rotation.y, "ouverte": false, "centre": boite_.get_center()})

## A few round trees and bushes beyond the edge, so that the place lies somewhere.
func _nature(l: float) -> void:
	var r := RandomNumberGenerator.new(); r.seed = 7; var tronc := uni(Color("8a5a3c")); var verts := [uni(Color("5f9a4e")), uni(Color("74ad55")), uni(Color("4f8a55"))]
	var boule := SphereMesh.new(); boule.radial_segments = 14; boule.rings = 8; boule.radius = 1.0; boule.height = 2.0; var fut := CylinderMesh.new(); fut.top_radius = 0.16; fut.bottom_radius = 0.26; fut.height = 2.6; fut.radial_segments = 8
	for i in 30:
		var a := TAU * i / 30.0 + r.randf() * 0.15; var d := l * r.randf_range(1.30, 1.75); var g := Node3D.new(); g.position = Vector3(sin(a) * d, 0, 10 + cos(a) * d); g.scale = Vector3.ONE * r.randf_range(0.9, 1.7); add_child(g); var m: Material = verts[i % 3]
		if i % 4: forme(g, fut, Vector3(0, 1.3, 0), tronc).set_meta("loin", true)
		var y := 3.0 if i % 4 else 0.4
		for q in 4:
			var f := forme(g, boule, Vector3(r.randf_range(-0.9, 0.9), y + r.randf_range(-0.2, 1.1), r.randf_range(-0.9, 0.9)), m); f.set_meta("loin", true); f.scale = Vector3.ONE * r.randf_range(0.8, 1.25)

func frapper_sac(d: Vector3) -> void: sac_v += Vector2(d.x, d.z) * 2.2
func _physics_process(dt: float) -> void:
	for c: Node3D in coques: coques[c].global_transform = Transform3D(Basis(Vector3.UP, c.global_rotation.y) if absf(c.global_basis.y.y) > 0.9 else c.global_basis.orthonormalized(), c.global_position)
	sac_v += (-sac_a * 5.5 - sac_v * 0.9) * dt; sac_a += sac_v * dt; sac_a = sac_a.limit_length(1.1)
	# Swinging back it bumps against her and does not go through.
	var au := sac_a.normalized() * sin(sac_a.length()) * sac_l; var ecart := Vector2(sac.position.x - pres.x, sac.position.z - pres.z) + au; var manque := sac_r + marge - ecart.length()
	if manque > 0.0 and absf(pres.y + 1.0 - (sac.position.y - sac_l)) < 1.2: var n := ecart.normalized(); sac_a += n * manque / sac_l; sac_v -= n * minf(0.0, sac_v.dot(n)) * 1.25
	sac.basis = Basis(Vector3(-sac_a.y, 0, sac_a.x).normalized(), sac_a.length()) if sac_a.length() > 0.0005 else Basis()
	for p in portes: p.noeud.rotation.y = lerp_angle(p.noeud.rotation.y, p.base + (deg_to_rad(100.0) if p.ouverte else 0.0), 1.0 - exp(-dt * 5.0))
