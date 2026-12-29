// Reduced order, two outlets per height band. This is not a volume CFD solver.
// For orifices in series with equal flow, Pi / P0 = Ain^2 / (Ain^2 + Aout^2).
// Band height cancels from this ratio. A finite exchange time prevents pressure
// from switching discontinuously or behaving as a positional animation channel.
struct Inlet {
    int plus,minus,stridePlus,strideMinus,columns;
    float porosity, discharge, multiplier;
};
struct Pocket { float p[2]; };
struct Pressure {
    const Inlet* rows=nullptr;
    int count=0;
    float enable=1,normalScale=1,edgeScale=1,ventScale=1;
    vector<Pocket> values;
    float maxPressure=0,avg[2]={0,0},flux=0,aperture=0;
    void link(const Inlet*ports,int n){rows=ports;count=n;values.resize(n);clear();}
    void clear(){
        for(auto&v:values)v={};
        maxPressure=flux=aperture=avg[0]=avg[1]=0;
    }
    template<class Pos> void evaluate(const Pos*x,const V*base,const V*vel,const State*st,
        const Plane* contact,const Params*material,const Rim*axes,V wind,float dt,V*acc,const WindStep* field){
        if(!count)return;
        if(enable<=0.f){clear();return;}
        maxPressure=flux=aperture=avg[0]=avg[1]=0;
        for(int i=0;i<count;i++){
            const Inlet &a=rows[i];
            int l=a.plus,r=a.minus;
            V span=unit(base[l]-base[r]);
            int j=i+1<count?i+1:i, k=i?i-1:i;
            V spine=(base[rows[j].plus]+base[rows[j].minus])-(base[rows[k].plus]+base[rows[k].minus]);
            V inlet=unit(cross(span,spine));
            float dz=.5f*length(spine)/(float)(j-k);
            // Opening width as seen by incoming air, between the two moving lips.
            float open=hi(0.f,dot(V(x[l])-V(x[r]),span));
            aperture+=open*dz;
            V relative=wind-(vel[l]+vel[r])*.5f;
            float head=hi(0.f,dot(inlet,relative));
            float side=dot(relative,span);
            float w=.5f*open;
            for(int m=0;m<2;m++){
                int first=m?r:l, step=m?a.strideMinus:a.stridePlus;
                V turn=span*(m?-1.f:1.f);
                
                // Mouth gap includes wall contact, fabric clearance and occlusion.
                float g=contact[first].gap+dot(V(x[first])-base[first],contact[first].normal);
                float mouth=clamp(g+.0075f,0.f,.145f);
                // A locally flattened lip can still receive air through the
                // surrounding gap. Approximate that parallel path by part of
                // the free opening, capped by the unstrained mouth width.
                const float freeWidth=lo(w,.5f*length(base[l]-base[r]));
                float throat=mouth+0.32f*hi(0.f,freeWidth-mouth);
                float hgate=throat/(throat+.007f);
                float into=hi(0.f,head+side*(m?-.56f:.56f));
                into*=head/(head+.19f+.22f*fabsf(side));
                if(field)into=field->inletSpeed(x[first],(vel[l]+vel[r])*.5f,inlet,span,m);
                float spread=hi(0.f,dot(V(x[first])-base[first],turn));
                float capture=lo(freeWidth,.95f*throat+.19f*freeWidth)*hgate*a.discharge;
                // Once the lip clears the torso, that part becomes an outlet instead of a scoop.
                float exhaust=(a.porosity+.37f*mouth+spread)*(0.74f*ventScale);
                // A growing air pocket diverts some of the incident flux to
                // fill new volume. Continuity per unit height is
                // Ain sqrt(1-r) - Aout sqrt(r) = dV/dt / U, r = Pi/P0.
                // A contracting pocket supplies flow. Use the root in [0,1].
                float denom=capture*capture+exhaust*exhaust+1.e-10f;
                float ratio=capture*capture/denom;
                if(into>.001f){
                    int near=first+(a.columns-1)*step;
                    float radius=length(base[near]-base[first]);
                    V moving=(st[first].v+st[first+((a.columns-1)/2)*step].v)*.5f;
                    float growth=dot(moving,contact[first].normal)*radius*0.4f;
                    float shift=clamp(growth/into,-exhaust,capture);
                    float root=(capture*sqrtf(hi(0.f,denom-shift*shift))-exhaust*shift)/denom;
                    ratio=sat(root*root);
                }
                float target=lo(190.f,.60f*into*into*ratio)*enable;
                float &stored=values[i].p[m];
                float tau=clamp(.25f*mouth/(.14f+.20f*into)+.024f,.020f,.105f);
                stored+=(target-stored)*dt/(dt+tau);
                if(open<.0005f)stored*=1.f/(1.f+dt*82.f);
                maxPressure=hi(maxPressure,stored);avg[m]+=stored/count;
                flux+=capture*sqrtf(hi(0.f,into*into-stored/0.60f))*dz;
                if(stored<.00001f)continue;
                V jet=unit(turn+inlet*.54f);
                for(int u=0,id=first;u<a.columns;u++,id+=step){
                    const Params &q=material[id]; if(!q.invm)continue;
                    Rim b=axes[id];
                    V out=unit(cross(V(x[b.r])-V(x[b.l]),V(x[b.d])-V(x[b.u])))*q.cover;
                    V along=jet-out*dot(jet,out);
                    float alongLen=length(along);
                    along=along*(1.f/hi(alongLen,.33f));
                    float v=(float)u/a.columns;
                    float pressure=stored*(1.f-v*v)*(1.f-v*.76f);
                    float dose=q.air*a.multiplier/q.rho;
                    // Form drag inside the flap and momentum transfer in the turned stream.
                    float slip=clamp(1.f-dot(st[id].v,along)/hi(into,1.f),0.f,1.5f);
                    V force=out*(normalScale*0.93f)+along*(edgeScale*0.94f*(.62f-.35f*v)*slip);
                    acc[id]+=cap(force*(pressure*dose),126.f);
                }
            }
        }
    }
};