extends Node3D
## À poser sur la scène d'un personnage dans Godot : fait boucler ses allures et lance l'attente.
@export var depart := "Idle"
func _ready() -> void:
	var p: AnimationPlayer = find_child("AnimationPlayer", true, false)
	for n in p.get_animation_list():
		p.get_animation(n).loop_mode = Animation.LOOP_LINEAR
	p.play(depart)
## aller("Run") : passe d'une allure à l'autre en douceur.
func aller(allure: String) -> void:
	(find_child("AnimationPlayer", true, false) as AnimationPlayer).play(allure, 0.2)
