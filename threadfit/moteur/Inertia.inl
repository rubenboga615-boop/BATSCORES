// Co-moving frame. SI units. Velocities are expressed in the CURRENT
// right-handed local basis. Spin is the rotation vector over this tick / dt.
// A disabled channel still advances its history. No trajectory or fabric IDs.
struct FrameLoad {
    V linear{},omega{},alpha{},pivot{};
    float angularGain=0, bound=0;
    bool rotating=false,active=false;
    inline V acceleration(V x,V v)const{
        if(!rotating)return linear;
        V r=x-pivot;
        V inertial=cross(alpha,r)+cross(omega,cross(omega,r))+cross(omega,v)*2.f;
        return cap(linear-inertial*angularGain,bound);
    }
};
struct FrameMotion {
    V lastVelocity{},lastSpin{},spin{},pivot{};
    float linearGain=1.f,angularGain=1.f;
    bool valid=false;
    void clear(){valid=false;spin=pivot=lastVelocity=lastSpin=V{};}
    // Transport a vector into the current axes before finite differencing.
    // A turn with constant *world* velocity must not introduce braking.
    static V transport(V v,V w,float dt){
        float sq=dot(w,w);
        if(sq<1.e-14f)return v;
        float l=sqrtf(sq);V axis=w*(1.f/l);
        float a=dt*l,c=cosf(a);
        return v*c-cross(axis,v)*sinf(a)+axis*((1.f-c)*dot(axis,v));
    }
    FrameLoad sample(V velocity,int hz){
        FrameLoad f;
        V prev=valid?transport(lastVelocity,spin,1.f/hz):velocity;
        V w=valid?transport(lastSpin,spin,1.f/hz):spin;
        lastVelocity=velocity;lastSpin=spin;valid=true;
        f.bound=6.f*hz; // bounded change in relative speed in a simulation tick
        f.linear=cap((prev-velocity)*(hz*linearGain),f.bound);
        f.omega=spin;
        f.alpha=(spin-w)*float(hz);
        f.pivot=pivot;f.angularGain=angularGain;
        f.rotating=angularGain!=0.f && (dot(spin,spin)>0.f || dot(f.alpha,f.alpha)>0.f);
        f.active=f.rotating || dot(f.linear,f.linear)>0.f;
        return f;
    }
};
