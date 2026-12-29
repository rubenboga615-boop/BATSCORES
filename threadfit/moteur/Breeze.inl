// A reproducible, time-correlated velocity field at the source, prior to
// occlusion, area projection and the cloth's own velocity. No positions enter
// this calculation. A slot retains its vertical/side exposure function.
// Spatially coherent over a single garment. Reuse the output for every actor.
// Sample three length scales advected through the observation position.
namespace breeze {
inline float value(unsigned key){
    key^=key>>16;key*=0x7feb352du;key^=key>>15;key*=0x846ca68bu;key^=key>>16;
    return (float(key>>8)*(2.f/16777216.f)-1.f)*1.73205081f;
}
inline float band(float x,unsigned key){
    // Centered, C2 continuous cubic B-spline filter, variance normalized.
    unsigned k=unsigned(x);
    float s=x-float(k),t=1.f-s,a=t*t*t,b=s*s*s;
    float f=a*value(key+k)+(4.f-6.f*s*s+3.f*b)*value(key+k+1)+
            (4.f-6.f*t*t+3.f*a)*value(key+k+2)+b*value(key+k+3);
    return f*.24075f;
}
inline float air(float travel,unsigned key){
    return .805f*band(travel*.58f,key)+.515f*band(travel*1.82f,key+0x06cfa2a1u)+
           .293f*band(travel*5.36f,key+0x71738b89u);
}
}
API(fit_sample_wind) int fit_sample_wind(const WindSource*source,int n,float seconds,float intensity,unsigned seed,WindSource*dest){
    if(!source||!dest||n<1||n>4||!(intensity>=0.f&&intensity<=.4f)||!(seconds>=0.f&&seconds<=86400.f))return -1;
    for(int j=0;j<n;j++){
        WindSource r=source[j];
        if(!good(r.velocity)||!good(r.gradient)||!good(r.bias)||dot(r.velocity,r.velocity)>324.01f)return -2;
        if(intensity>0.f&&r.active()){
            V v=r.velocity;
            const float U=length(v);
            const unsigned key=seed+unsigned(j)*0x08d12e07u;
            const float distance=seconds*U;
            const float along=clamp(breeze::air(distance,key),-2.1f,2.1f);
            const float lateral=clamp(breeze::air(distance,key+0x34398aa1u),-2.2f,2.2f);
            const float up=clamp(breeze::air(distance,key+0x5d935925u),-2.2f,2.2f);
            const float mean=hi(.1f,1.f+intensity*along);
            const float crosswind=.68f*intensity*lateral;
            const V dir={v.x-crosswind*v.y,v.y+crosswind*v.x,v.z+.32f*U*intensity*up};
            r.velocity=dir*(lo(18.f,U*mean)/length(dir));
        }
        dest[j]=r;
    }
    return 0;
}