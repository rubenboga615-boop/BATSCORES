// Optional scheduling for a whole material part, checked in dependency order.
// A repeated state of the full tick is the certificate. Unchanged pose, zero
// wind or a small screen projection alone cannot put a part to sleep.
struct LocalSleep {
    int delay=0, quiet=0, guard=0;
    bool skipped=false;
    State* previous=nullptr;
    float last[12]={};
    LocalSleep()=default;
    LocalSleep(const LocalSleep&)=delete;
    LocalSleep& operator=(const LocalSleep&)=delete;
    ~LocalSleep(){free(previous);}
    bool reserve(size_t n){
        if(previous)return true;
        if(!n || n>size_t(-1)/sizeof(State))return false;
        previous=static_cast<State*>(malloc(n*sizeof(State)));
        return previous!=nullptr;
    }
    // Let interpolation, velocity and acceleration history drain in full.
    void wake(){quiet=0;guard=3;skipped=false;}
    void configure(int n){
        delay=n;wake();
        if(!delay){free(previous);previous=nullptr;}
    }
    bool begin(const System&s,V air,V force,const float*input,bool eligible){
        skipped=false;
        if(!delay)return false;
        if(!eligible){wake();return false;}
        const float key[]={air.x,air.y,air.z,force.x,force.y,force.z,
          input[6],input[7],input[8],input[9],s.incidence,s.h};
        if(memcmp(key,last,sizeof(key))!=0){
            wake();
            memcpy(last,key,sizeof(key));
        }
        if(guard)return false;
        if(quiet>=delay){skipped=true;return true;}
        memcpy(previous,s.states.data(),s.states.size()*sizeof(State));
        return false;
    }
    void end(const System&s,bool eligible){
        if(!eligible||!delay)return;
        if(guard){--guard;return;}
        quiet=memcmp(previous,s.states.data(),s.states.size()*sizeof(State))?0:quiet+1;
    }
};