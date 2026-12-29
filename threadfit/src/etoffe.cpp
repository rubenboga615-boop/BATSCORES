// Puts ThreadFit's cloth engine (../moteur, MIT, see ../LICENSE-ThreadFit) on a character of the workshop, inside Godot.
// The engine solves the cloth; this file gives it the pose of the moment, the body to stay out of, and lays the cloth's bones where it says.
#include <godot_cpp/classes/skeleton3d.hpp>
#include <godot_cpp/classes/skeleton_modifier3d.hpp>
#include <godot_cpp/core/class_db.hpp>
#include <godot_cpp/godot.hpp>
#include <vector>
#include <cmath>
#include "../moteur/ThreadFit.h"
using namespace godot;

static float lisse(float a, float b, float x) { float t = CLAMP((x - a) / (b - a), 0.f, 1.f); return t * t * (3 - 2 * t); }
static FitPoint haut(const Vector3 &v) { return { (float)v.x, (float)-v.z, (float)v.y }; } // the engine's Z is up
static Vector3 bas(const FitPoint &p) { return Vector3(p.x, p.z, -p.y); }
// Steps a second. Half as many cost half, but the skirt then goes into her thighs as she runs.
static const int CADENCE = 60;
struct Os { Vector3 a, b; float ra, rb; };

class Etoffe : public SkeletonModifier3D {
	GDCLASS(Etoffe, SkeletonModifier3D)
	Fit *f = nullptr; int H = 0, W = 0; bool pret = false, manche = false; double reste = 0; String cote = "l";
	PackedByteArray donnees; Vector3 vent; Vector3 siege; bool repose = false; int64_t pas_faits = 0;
	std::vector<int> os, parent; std::vector<Vector3> fait, but, avant, x, vu, plan_n; std::vector<float> plan_g, bras; std::vector<Basis> cadre; std::vector<Os> corps, corps_av;
	int b0 = -1, b1 = -1, b2 = -1, b3 = -1, tronc = -1, bassin = -1, jl[6]; Transform3D r0, r1, monde_av; float UP = 0, LOW = 0;
	Vector3 &at(std::vector<Vector3> &v, int k, int i) { return v[k * W + (i + W) % W]; }
	// How the net lies at a knot: round to its neighbours, and down.
	Basis lie(std::vector<Vector3> &v, int k, int i) {
		int q0 = MAX(k - 1, 0), q1 = MIN(k + 1, H - 1);
		Vector3 d = (at(v, q1, i) - at(v, q0, i)).normalized(), t = at(v, k, i + 1) - at(v, k, i - 1); t = (t - d * t.dot(d)).normalized();
		return Basis(t, d, t.cross(d));
	}
	void fermer() { if (f) { fit_close(f); f = nullptr; } }
	bool ouvrir(Skeleton3D *k) {
		os.clear(); parent.clear(); fait.clear(); cadre.clear(); H = W = 0; pret = false;
		auto nom = [&](int r, int i) { return manche ? "net_" + cote + "_" + itos(r) + "_" + itos(i) + "_0" : "skirt" + itos(i) + "_" + itos(r); };
		while (k->find_bone(nom(0, W)) >= 0) { W++; }
		while (W && k->find_bone(nom(H, 0)) >= 0) { H++; }
		if (W < 3 || H < 3 || donnees.is_empty()) { return false; }
		for (int r = 0; r < H; r++) { for (int i = 0; i < W; i++) { int b = k->find_bone(nom(r, i)); os.push_back(b); parent.push_back(k->get_bone_parent(b)); fait.push_back(k->get_bone_global_rest(b).origin); } }
		for (int r = 0; r < H; r++) { for (int i = 0; i < W; i++) { cadre.push_back(lie(fait, r, i).inverse() * k->get_bone_global_rest(os[r * W + i]).basis.orthonormalized()); } }
		bassin = k->find_bone("pelvis"); tronc = k->find_bone("spine_03"); int n = 0;
		for (const char *c : { "l", "r" }) { for (const char *b : { "thigh_", "calf_", "foot_" }) { jl[n++] = k->find_bone(String(b) + c); } }
		if (manche) {
			b0 = k->find_bone("upperarm_" + cote); b1 = k->find_bone("lowerarm_" + cote); b2 = k->find_bone("hand_" + cote); b3 = k->find_bone("middle_02_" + cote);
			r0 = k->get_bone_global_rest(b0); r1 = k->get_bone_global_rest(b1); UP = r0.origin.distance_to(r1.origin); LOW = r1.origin.distance_to(k->get_bone_global_rest(b2).origin);
			Vector3 d0 = (r1.origin - r0.origin).normalized(), d1 = (k->get_bone_global_rest(b2).origin - r1.origin).normalized(); bras.clear();
			for (int r = 0; r < H; r++) { Vector3 c; for (int i = 0; i < W; i++) { c += at(fait, r, i) / W; } float a = (c - r0.origin).dot(d0); bras.push_back(a < UP - 0.004f ? a : UP + (c - r1.origin).dot(d1)); }
		} else { r0 = k->get_bone_global_rest(bassin); }
		fermer(); f = fit_open(donnees.ptr(), donnees.size(), 4, 0, CADENCE); if (f) { fit_max_substeps(f, 4); }
		if (!f || fit_nodes(f, 0) != H * W || fit_count(f, 0) != H * W) { ERR_PRINT("cloth and net do not agree"); fermer(); return false; }
		// A sleeve keeps its cut. A pleated skirt opens its pleats, so its measure round is that of the guide.
		if (manche) { fit_lock_cut(f, 0, 1); fit_capsule_limits(f, 0, 16, 1.03f, 3.f); }
		but.resize(H * W); aise.assign(H * W, 0.018f);
		if (!manche) { for (int s = 0; s < 6; s += 3) { Vector3 A = k->get_bone_global_rest(jl[s]).origin, B = k->get_bone_global_rest(jl[s + 1]).origin; Os c = { A.lerp(B, 0.08f), B, 0.088f, 0.062f }; for (int i = 0; i < H * W; i++) { aise[i] = MIN(aise[i], vide(fait[i], c) - 0.006f); } } }
		x = but; plan_n = but; plan_g.assign(H * W, 0.f);
		return true;
	}
	// A seat under her, in her own space: how high it is, how far forward it goes, how far back. All 0: none.
	float assise(Skeleton3D *k) { return siege.x > 0 ? 1.f - lisse(siege.x + 0.16f, siege.x + 0.32f, (float)k->get_bone_global_pose(bassin).origin.y) : 0.f; }
	// Cloth does not hang through the seat: where it meets it, it goes on along it, outward.
	void poser_siege(Skeleton3D *k) {
		float w = assise(k); if (w <= 0) { return; } const float y = siege.x + 0.008f;
		for (int i = 0; i < W; i++) { std::vector<Vector3> neuf(H); neuf[0] = at(but, 0, i);
			for (int r = 1; r < H; r++) {
				Vector3 d = at(but, r, i) - at(but, r - 1, i), q = neuf[r - 1] + d; float l = d.length();
				if (q.y < y + 0.0008f * r && q.z < siege.y && neuf[r - 1].z < siege.y) {
					Vector3 h = plan_n[r * W + i]; h.y = 0; h = h.length() > 0.05f ? h.normalized() : Vector3(0, 0, -1); float bas_ = CLAMP((float)neuf[r - 1].y - y, 0.f, l);
					q = neuf[r - 1] + h * std::sqrt(MAX(0.f, l * l - bas_ * bas_)); q.y = neuf[r - 1].y - bas_; q.y = MAX((float)q.y, y + 0.0008f * r); q.z = MAX(q.z, siege.z);
				}
				neuf[r] = q;
			}
			for (int r = 1; r < H; r++) { at(but, r, i) = at(but, r, i).lerp(neuf[r], w); } }
	}
	// The body of this moment, in her own space.
	void corps_du_moment(Skeleton3D *k) {
		auto p = [&](int b) { return k->get_bone_global_pose(b).origin; }; corps.clear();
		if (manche) {
			Vector3 A = p(b0), B = p(b1), C = p(b2);
			corps.push_back({ A, B, 0.036f, 0.034f }); corps.push_back({ B, C, 0.034f, 0.026f }); corps.push_back({ C, p(b3), 0.032f, 0.022f });
		} else {
			for (int s = 0; s < 6; s += 3) { Vector3 A = p(jl[s]), B = p(jl[s + 1]); corps.push_back({ A.lerp(B, 0.08f), B, 0.088f, 0.062f }); corps.push_back({ B, p(jl[s + 2]), 0.062f, 0.056f }); }
		}
	}
	// How much of `plus` each knot has when she stands: the cloth may lie closer than that near the waist.
	std::vector<float> aise, leve_av;
	static float vide(const Vector3 &p, const Os &c) { Vector3 ab = c.b - c.a; float t = CLAMP((p - c.a).dot(ab) / MAX(ab.length_squared(), 1e-9f), 0.f, 1.f); return (p - c.a - ab * t).length() - c.ra - (c.rb - c.ra) * t; }
	// Where the skirt would lie if it had no life of its own: with her hips, hanging more and more by its weight, and turned up by whatever leg is under it.
	void guide_jupe(Skeleton3D *k) {
		Transform3D P = k->get_bone_global_pose(bassin); P.basis.orthonormalize(); Basis R = P.basis * r0.basis.orthonormalized().inverse();
		Basis cap(Vector3(0, 1, 0), std::atan2(R.rows[0][2], R.rows[2][2])); Vector3 mid; std::vector<float> leve(W, 0.f), tour(W); std::vector<Vector3> axe(W), hors(W);
		std::vector<Os> jambes = corps; for (int c = 0; c < 4; c += 2) { Os &o = jambes[c]; o.a = o.a.lerp(o.b, 0.2f); o.ra += (o.rb - o.ra) * 0.2f; }
		for (int r = 0; r < H; r++) { for (int i = 0; i < W; i++) { float a = float(r) / (H - 1); Vector3 o = at(fait, r, i) - r0.origin; at(but, r, i) = P.origin + (R.xform(o)).lerp(cap.xform(o), a * 0.65f); } }
		for (int i = 0; i < W; i++) { mid += at(but, 0, i) / W; }
		for (int i = 0; i < W; i++) {
			hors[i] = at(but, 0, i) - mid; hors[i] = (hors[i] - R.get_column(1) * hors[i].dot(R.get_column(1))).normalized(); axe[i] = hors[i].cross(Vector3(R.get_column(1))).normalized();
			// Let down from above until it lies on a leg, so that a raised thigh always carries it and never comes out in front of it.
			float th = 0;
			float d0 = pret && (int)leve_av.size() == W ? MIN(1.9f, 0.04f * std::ceil((leve_av[i] + 0.45f) / 0.04f)) : 1.9f; // a leg does not get further than this in one picture
			for (float a = d0; a > 0; a -= 0.04f) {
				bool pose = false; Basis T(axe[i], a);
				for (int r = 2; r < H && !pose; r++) { for (float u : { 0.5f, 1.f }) { Vector3 q = at(but, r - 1, i).lerp(at(but, r, i), u); q = at(but, 0, i) + T.xform(q - at(but, 0, i)); float jeu = MIN(0.012f, u < 1 ? MIN(aise[(r - 1) * W + i], aise[r * W + i]) : aise[r * W + i]) - 0.004f; for (auto &c : jambes) { if (vide(q, c) < jeu) { pose = true; break; } } } }
				if (pose) { th = a; break; }
			}
			leve[i] = th;
		}
		if (pret && (int)leve_av.size() == W) { for (int i = 0; i < W; i++) { leve[i] = leve_av[i] + (leve[i] - leve_av[i]) * (leve[i] > leve_av[i] ? 0.65f : 0.3f); } }
		leve_av = leve;
		// What is lifted draws its neighbours along.
		for (int i = 0; i < W; i++) { float m = 0; for (int j = -5; j <= 5; j++) { m = MAX(m, leve[(i + j + W) % W] * std::exp(-j * j / 8.f)); } tour[i] = m; }
		for (int i = 0; i < W; i++) { float th = (tour[(i + W - 2) % W] + 2 * tour[(i + W - 1) % W] + 3 * tour[i] + 2 * tour[(i + 1) % W] + tour[(i + 2) % W]) / 9; th = MAX(th, leve[i]);
			Basis T(axe[i], th); Vector3 o = at(but, 0, i);
			for (int r = 0; r < H; r++) { Vector3 &q = at(but, r, i); q = o + T.xform(q - o); plan_n[r * W + i] = T.xform(hors[i]); plan_g[r * W + i] = 0.006f + 0.05f * r / (H - 1); } }
	}
	// Where a sleeve would lie: round the arm, in one bow about the elbow, its slack hanging below the forearm.
	void guide_manche(Skeleton3D *k) {
		Transform3D U = k->get_bone_global_pose(b0), L = k->get_bone_global_pose(b1); Vector3 A = U.origin, B = L.origin, C = k->get_bone_global_pose(b2).origin;
		Quaternion qu = Quaternion(U.basis.orthonormalized() * r0.basis.orthonormalized().inverse()), ql = Quaternion(L.basis.orthonormalized() * r1.basis.orthonormalized().inverse());
		Vector3 du = (B - A).normalized(), dl = (C - B).normalized(), n = (du + dl).normalized(), g = Vector3(0, -1, 0); const float h = 0.040f;
		Vector3 e0 = (r1.origin - r0.origin).normalized(), e1 = (k->get_bone_global_rest(b2).origin - r1.origin).normalized(), gp = g - dl * g.dot(dl);
		for (int r = 0; r < H; r++) {
			float d = bras[r]; Vector3 c = d < UP ? A + du * d : B + dl * (d - UP), c0 = d < UP ? r0.origin + e0 * d : r1.origin + e1 * (d - UP);
			if (std::abs(d - UP) < h) { float t = (d - UP + h) / (2 * h); Vector3 a = B - du * h, b = B + dl * h; c = c.lerp(a.lerp(B, t).lerp(B.lerp(b, t), t), 0.5f); }
			Basis R(qu.slerp(ql, lisse(UP - 0.055f, UP + 0.055f, d))); float rb = d < UP ? 0.036f : 0.034f - 0.008f * CLAMP((d - UP) / LOW, 0.f, 1.f), libre = lisse(UP + 0.02f, UP + 0.12f, d);
			for (int i = 0; i < W; i++) {
				Vector3 o = R.xform(at(fait, r, i) - c0), q = c + o; float lache = MAX(0.f, (float)o.length() - rb - 0.010f);
				q += gp * lache * 0.75f * libre;
				if (r > 0) { // each side of the bend keeps to its own side
					float s = (q - B).dot(n), m = (d - UP) * 0.35f * (float)dl.dot(n); if (d < UP && s > m) { q -= n * (s - m); } if (d >= UP && s < m) { q += n * (m - s); } }
				Vector3 axe = d < UP ? A + du * (q - A).dot(du) : B + dl * MAX(0.f, (float)(q - B).dot(dl)), w = q - axe; float l = w.length(); w = l > 1e-5f ? w / l : o.normalized();
				if (l < rb + 0.007f) { q = axe + w * (rb + 0.007f); l = rb + 0.007f; }
				at(but, r, i) = q; plan_n[r * W + i] = w; plan_g[r * W + i] = l - rb - 0.006f;
			}
		}
	}
protected:
	static void _bind_methods() {
		ClassDB::bind_method(D_METHOD("set_donnees", "v"), &Etoffe::set_donnees); ClassDB::bind_method(D_METHOD("get_donnees"), &Etoffe::get_donnees); ADD_PROPERTY(PropertyInfo(Variant::PACKED_BYTE_ARRAY, "donnees"), "set_donnees", "get_donnees");
		ClassDB::bind_method(D_METHOD("set_manche", "v"), &Etoffe::set_manche); ClassDB::bind_method(D_METHOD("get_manche"), &Etoffe::get_manche); ADD_PROPERTY(PropertyInfo(Variant::BOOL, "manche"), "set_manche", "get_manche");
		ClassDB::bind_method(D_METHOD("set_cote", "v"), &Etoffe::set_cote); ClassDB::bind_method(D_METHOD("get_cote"), &Etoffe::get_cote); ADD_PROPERTY(PropertyInfo(Variant::STRING, "cote"), "set_cote", "get_cote");
		ClassDB::bind_method(D_METHOD("set_vent", "v"), &Etoffe::set_vent); ClassDB::bind_method(D_METHOD("get_vent"), &Etoffe::get_vent); ADD_PROPERTY(PropertyInfo(Variant::VECTOR3, "vent"), "set_vent", "get_vent");
		ClassDB::bind_method(D_METHOD("set_repose", "v"), &Etoffe::set_repose); ClassDB::bind_method(D_METHOD("get_repose"), &Etoffe::get_repose); ADD_PROPERTY(PropertyInfo(Variant::BOOL, "repose"), "set_repose", "get_repose");
		ClassDB::bind_method(D_METHOD("set_siege", "v"), &Etoffe::set_siege); ClassDB::bind_method(D_METHOD("get_siege"), &Etoffe::get_siege); ADD_PROPERTY(PropertyInfo(Variant::VECTOR3, "siege"), "set_siege", "get_siege");
		ClassDB::bind_method(D_METHOD("mesure"), &Etoffe::mesure);
	}
public:
	void set_donnees(const PackedByteArray &v) { donnees = v; fermer(); } PackedByteArray get_donnees() const { return donnees; }
	void set_manche(bool v) { manche = v; } bool get_manche() const { return manche; }
	void set_cote(const String &v) { cote = v; } String get_cote() const { return cote; }
	void set_vent(const Vector3 &v) { vent = v; } Vector3 get_vent() const { return vent; }
	void set_siege(const Vector3 &v) { siege = v; } Vector3 get_siege() const { return siege; }
	void set_repose(bool v) { repose = v; if (v) { pret = false; } } bool get_repose() const { return repose; }
	// How deep the worst knot, or middle between two knots, lies inside the body (m, 0 if none), how much the cloth is stretched at worst, and the steps done.
	Vector3 mesure() {
		float fond = 0, tire = 0; if (!pret) { return Vector3(); }
		for (int r = 1; r < H; r++) { for (int i = 0; i < W; i++) { for (Vector3 q : { at(vu, r, i), (at(vu, r, i) + at(vu, r, i + 1)) * 0.5f, (at(vu, r, i) + at(vu, r - 1, i)) * 0.5f }) {
			for (auto &c : corps) { Vector3 ab = c.b - c.a; float t = CLAMP((q - c.a).dot(ab) / MAX(ab.length_squared(), 1e-9f), 0.f, 1.f); fond = MAX(fond, c.ra + (c.rb - c.ra) * t - (q - c.a - ab * t).length()); } }
			tire = MAX(tire, at(vu, r, i).distance_to(at(vu, r - 1, i)) / MAX(1e-4f, at(fait, r, i).distance_to(at(fait, r - 1, i)))); } }
		return Vector3(fond, tire, pas_faits);
	}
	void _process_modification_with_delta(double dt) override {
		Skeleton3D *k = get_skeleton(); if (!k || repose) { return; }
		if (!f && !ouvrir(k)) { return; }
		corps_du_moment(k); if (manche) { guide_manche(k); } else { guide_jupe(k); poser_siege(k); }
		Transform3D M = k->get_global_transform(); Basis tour = M.basis.orthonormalized();
		if (pret && M.origin.distance_to(monde_av.origin) > 1.5f) { pret = false; }
		const int n = H * W; std::vector<FitPoint> pose(n); std::vector<FitPlane> murs(n); std::vector<FitCapsule> caps(corps.size());
		int pas = 0; if (!pret) { fit_reset(f); avant = but; corps_av = corps; monde_av = M; reste = 0; pas = 1; } else { reste += MIN(dt, 0.07) * CADENCE; pas = int(reste + 0.02); reste = MAX(0.0, reste - pas); pas = MIN(pas, 2); /* few pictures: the cloth goes a little slower, or it would take the time of the next ones */ }
		Vector3 v = pret && dt > 1e-5 ? tour.xform_inv(M.origin - monde_av.origin) / dt : Vector3(), w; if (pret && dt > 1e-5) { Quaternion q = Quaternion(monde_av.basis.orthonormalized().inverse() * tour).normalized(); if (q.w < 0) { q = -q; } w = q.get_axis() * q.get_angle() / dt; if (q.get_angle() < 1e-5) { w = Vector3(); } }
		v = v.limit_length(12.f); w = w.limit_length(14.f); FitPoint fv = haut(v), fw = haut(w), fa = haut(tour.xform_inv(vent)); fit_set_root_velocity(f, fv.x, fv.y, fv.z); fit_set_frame_spin(f, fw.x, fw.y, fw.z, 0, 0, 0);
		const float entree[10] = { fa.x, fa.y, fa.z, 0, 0, 0, 1, 1, 1, 1 };
		for (int s = 0; s < pas; s++) {
			float u = float(s + 1) / pas; // what she did in one picture is spread over the steps in it
			for (int i = 0; i < n; i++) { pose[i] = haut(avant[i].lerp(but[i], u)); murs[i] = { haut(plan_n[i]), plan_g[i] }; }
			for (size_t c = 0; c < corps.size(); c++) { caps[c] = { haut(corps_av[c].a.lerp(corps[c].a, u)), corps[c].ra, haut(corps_av[c].b.lerp(corps[c].b, u)), corps[c].rb }; }
			if (fit_pose(f, 0, pose.data(), n, murs.data()) || fit_step(f, entree, caps.data(), (int)caps.size())) { ERR_PRINT_ONCE("the cloth engine refuses this pose"); break; }
			pas_faits++;
		}
		if (pas > 0) { std::vector<FitPoint> sorti(n); fit_control_xyz(f, 0, sorti.data(), n); for (int i = 0; i < n; i++) { x[i] = bas(sorti[i]) - but[i]; } avant = but; corps_av = corps; }
		monde_av = M; pret = true; vu.resize(n); for (int i = 0; i < n; i++) { vu[i] = but[i] + x[i]; }
		if (float w = assise(k); w > 0) { for (int i = manche ? 0 : W; i < n; i++) { Vector3 &q = vu[i]; if (q.z < siege.y && q.z > siege.z - 0.10f) { if (q.y < siege.x + 0.006f) { q.y += (siege.x + 0.006f - q.y) * w; } if (q.z < siege.z) { q.z += (siege.z - q.z) * w; } } } }
		std::vector<Transform3D> T(n);
		for (int r = 0; r < H; r++) { for (int i = 0; i < W; i++) { int a = r * W + i; T[a] = Transform3D(lie(vu, r, i) * cadre[a], vu[a]); } }
		std::vector<Transform3D> dessus(n); for (int a = 0; a < n; a++) { if (manche || a < W) { dessus[a] = a > 0 && parent[a] == parent[a - 1] ? dessus[a - 1] : k->get_bone_global_pose(parent[a]); } }
		for (int a = 0; a < n; a++) { Transform3D P = !manche && a >= W ? T[a - W] : dessus[a]; Transform3D q = P.affine_inverse() * T[a]; k->set_bone_pose_position(os[a], q.origin); k->set_bone_pose_rotation(os[a], q.basis.get_rotation_quaternion()); }
	}
	~Etoffe() { fermer(); }
};

static void debut(ModuleInitializationLevel l) { if (l == MODULE_INITIALIZATION_LEVEL_SCENE) { GDREGISTER_CLASS(Etoffe); } }
static void fin(ModuleInitializationLevel) {}
extern "C" GDExtensionBool GDE_EXPORT etoffe_init(GDExtensionInterfaceGetProcAddress a, const GDExtensionClassLibraryPtr b, GDExtensionInitialization *c) {
	GDExtensionBinding::InitObject o(a, b, c); o.register_initializer(debut); o.register_terminator(fin); o.set_minimum_library_initialization_level(MODULE_INITIALIZATION_LEVEL_SCENE); return o.init();
}
