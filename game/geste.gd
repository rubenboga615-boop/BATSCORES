class_name Geste extends RefCounted
## Where the game carries her while she climbs: seconds, up, ahead. The same numbers as the clips in suzu/models/moves.ts, which are drawn for a ledge as high as the last `up`.
const MONTEES := {
	"Climb_High": [[0.0, 0.0, 0.0], [0.20, 0.0, 0.0], [0.42, 0.20, 0.04], [0.66, 0.56, 0.12], [0.86, 0.80, 0.26], [1.06, 0.98, 0.44], [1.26, 1.0, 0.50], [1.45, 1.0, 0.50]],
	"Climb_Low": [[0.0, 0.0, 0.0], [0.18, 0.0, 0.02], [0.36, 0.12, 0.14], [0.54, 0.40, 0.34], [0.70, 0.55, 0.48], [0.95, 0.55, 0.50]],
}
## How far before the ledge she must stand.
const RECUL := 0.36

## Up and ahead at `t`, on a curve through the rows.
static func chemin(rangs: Array, t: float) -> Vector3:
	var i := 0; while i < rangs.size() - 2 and t > rangs[i + 1][0]: i += 1
	var a: Array = rangs[i]; var b: Array = rangs[i + 1]; var h: float = b[0] - a[0]; var u := clampf((t - a[0]) / h, 0.0, 1.0); var o := Vector3.ZERO
	for c in [1, 2]:
		var pente := func(k: int) -> float: # never beyond a row: rests where two agree
			if k <= 0 or k >= rangs.size() - 1: return 0.0
			var d0: float = (rangs[k][c] - rangs[k - 1][c]) / (rangs[k][0] - rangs[k - 1][0]); var d1: float = (rangs[k + 1][c] - rangs[k][c]) / (rangs[k + 1][0] - rangs[k][0]); return 0.0 if d0 * d1 <= 0.0 else 2.0 * d0 * d1 / (d0 + d1)
		var y := cubic_interpolate_hermite(a[c], b[c], pente.call(i) * h, pente.call(i + 1) * h, u)
		if c == 1: o.y = y
		else: o.z = y
	return o
static func cubic_interpolate_hermite(p: float, q: float, m: float, n: float, u: float) -> float:
	var v := u * u; var w := v * u; return (2.0 * w - 3.0 * v + 1.0) * p + (w - 2.0 * v + u) * m + (3.0 * v - 2.0 * w) * q + (w - v) * n
