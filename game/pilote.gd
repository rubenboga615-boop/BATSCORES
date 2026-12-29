class_name Pilote extends Node
## Moves someone the way a person moves: nobody starts, stops or turns at once. Put it under a CharacterBody3D and say where to:
##   pilote.vers = Vector3(x, 0, z)   # direction, up to length 1      pilote.allure = 1.45   # metres a second      pilote.sauter()
var vers := Vector3.ZERO; var allure := 1.45
@export var acceleration := 3.2
@export var freinage := 4.2
## Radians a second she turns at most when slow; when fast, less.
@export var virage := 5.0
@export var saut := 4.2
var vite := 0.0; var tourne := 0.0; var bond := false

func sauter() -> void: bond = true
func _physics_process(dt: float) -> void:
	var c := get_parent() as CharacterBody3D; if c == null: return
	var veut := vers.length() > 0.05; var cap := c.global_rotation.y; var faute := wrapf(atan2(vers.x, vers.z) - cap, -PI, PI) if veut else 0.0
	# A critically soft turn: it begins and ends gently. At a run the circle is wider.
	var max_t := virage / (1.0 + 0.16 * vite); tourne = move_toward(tourne, clampf(faute * 5.0, -max_t, max_t), dt * 22.0); c.global_rotation.y = cap + tourne * dt
	# Before a sharp turn she slows down; from standing she first turns to where she goes.
	var but := allure * minf(1.0, vers.length()) * clampf(1.15 - absf(faute) / 1.7, 0.0, 1.0) if veut else 0.0
	vite = move_toward(vite, but, (acceleration * (1.0 + 0.35 * allure / 1.45) if but > vite else freinage * (1.0 + 0.10 * vite)) * dt)
	var y := c.velocity.y - 9.8 * 1.15 * dt
	if c.is_on_floor(): y = saut if bond else -0.5
	bond = false; var d := c.global_basis.z; c.velocity = Vector3(d.x * vite, y, d.z * vite); c.floor_snap_length = 0.0 if y > 0.0 else 0.3; c.move_and_slide()
