struct BandTeam {
       bool regular=true;
       struct Local{ vector<Wall> walls;Envelope shape; };
       Local local[16];
       void open(const ReturnBand&b,const Carrier*m,const Wall*w,int nc,int n){
           for(auto&l:local)l.walls.clear();
           int stride=b.period*b.folds;
           regular=true;
           for(int i=0;i<b.rows*stride;i++)if(m[i].a/b.folds!=i/stride||m[i].b/b.folds!=i/stride){regular=false;return;}
           for(int j=0;j<nc;j++){
              int v=w[j].vertex-b.first;
              if(w[j].support!=-1||v<0||v>=b.rows*stride)continue;
              local[((v/stride+1)*n-1)/b.rows].walls.push_back(w[j]);
           }
       }
       void carry(const ReturnBand&b,V*x,const V*base,V*tmp,const Carrier*map,SubTeam&team,int lane){
         int n=team.size;
         auto&ws=local[lane].walls;
         int first=b.first,rows=b.rows,folds=b.folds,period=b.period,start=b.start,end=b.end;
         float couple=b.couple,blend=b.blend;
         int lower=rows*lane/n,upper=rows*(lane+1)/n;
         auto walls=ws.data();int count=int(ws.size());
        const int stride=folds*period,capacity=rows*folds;
        V*mean=tmp;V*mid=tmp+capacity;
        for(int r=lower;r<upper;r++){
            int offset=first+r*stride,k0=r*folds;
            for(int j=0;j<folds;j++){
                V d={};
                for(int k=start;k<=end;k++){
                    int n=j*period+k;if(n<0)n+=stride;else if(n>=stride)n-=stride;n+=offset;
                    d+=x[n]-base[n];
                }
                mean[k0+j]=d*(1.f/(end-start+1));
            }
            for(int j=0;j<folds;j++){
                int v=k0+j;
                mid[v]=mean[v]*(1.f-2.f*blend)+(mean[j?v-1:v+folds-1]+mean[(j==folds-1)?v-folds+1:v+1])*blend;
            }
        }
        // Distribute non-penetration to neighbouring folds instead of projecting one
        // vertex across a return. Map follows spatial proximity, not the UV distance.
        for(int j=0;j<count;j++){
            const Wall&c=walls[j]; int i=c.vertex-first;
            if(c.support!=-1 || i<0 || i>=rows*stride)continue;
            Carrier q=map[i]; V d=mix(mid[q.a],mid[q.b],q.t);
            float g=dot(d,c.n)+c.gap;
            if(g<0.f){
                float w=1.f-q.t;
                V n=c.n*(-g/(w*w+q.t*q.t));
                mid[q.a]+=n*w;mid[q.b]+=n*q.t;
            }
        }
        // Short hem rings have nonuniform spacing. Respect the local rest length
        // along the warp, including the much more closely spaced hem turns.
        team.sync();if(!lane)for(int j=folds;j<capacity;j++){
            int i=first+j*period;
            float step=length(base[i]-base[i-stride]);
            if(step<.0125f)mid[j]=mid[j-folds]+cap(mid[j]-mid[j-folds],step*.48f);
        }
        team.sync();for(int i=lower*stride;i<upper*stride;i++){
            Carrier q=map[i];V d=mix(mid[q.a],mid[q.b],q.t);
            int v=i+first;
            x[v]=mix(x[v],base[v]+d,couple);
        }

       }
       void enclose(Envelope&dst,const V*pts,const ReturnBand&g,SubTeam&team,int lane){
        auto&buf=local[lane].shape;constexpr int H=Envelope::H;
        auto&bound=buf.bound;float bottom,step;
        int n=g.period*g.folds;
        pts+=g.first;
        float top=pts[0].z;
        bottom=pts[n*(g.rows-1)].z;
        for(int i=0;i<n;i++){
            top=hi(top,pts[i].z);
            bottom=lo(bottom,pts[i+(g.rows-1)*n].z);
        }
        step=(H-1.f)/hi(.01f,top-bottom);
        for(auto&r:bound)for(float&v:r.d)v=-1.e6f;
        for(int i=n*lane/team.size;i<n*(lane+1)/team.size;i++){
            int a=0;
            V q=pts[i+(g.rows-1)*n];
            for(int j=g.rows-2;j>=-1;j--){
                V u=j<0?q:pts[i+n*j];
                int last=j<0?H:min(H,int((u.z-bottom)*step)+1);
                if(a>=last)continue;
                V v=(u-q)*(1.f/hi(.000001f,u.z-q.z));
                if(j<0)v={};
                for(;a<last;a++){
                    V x=q+v*hi(0.f,bottom+a/step-q.z);
                    Envelope::include(bound[a],x);
                }
                q=u;
            }
        }

        team.sync();
        if(!lane){dst.step=step;dst.bottom=bottom;}
        for(int r=H*lane/team.size;r<H*(lane+1)/team.size;r++){
           auto&row=dst.bound[r];
           row=local[0].shape.bound[r];
           for(int l=1;l<team.size;l++){
              auto &t=local[l].shape.bound[r];for(int i=0;i<Envelope::N;i++)row.d[i]=hi(row.d[i],t.d[i]);
           }
        }
        team.sync();
       }
    };
    std::unique_ptr<BandTeam> bandTeam;

    struct alignas(64) Ready {std::atomic<unsigned> signal{0};
      inline void wait(unsigned k=1){while(signal.load(std::memory_order_acquire)<k)FitSquad::pause();}
      inline void send(unsigned k=1){signal.store(k,std::memory_order_release);}
    };
    Ready neutralReady,finished,complete;
    SubTeam team;
    TilePlan plan;
    struct alignas(64) PartStat {float pc,pk,oc,ok;};
    PartStat sums[16]={};
    struct Comp {int a,b;V dir,minimum;};
    struct LineSpan {int row,len; const int*ids;float k;};
    struct LaneOp{
      vector<Wall> walls;
      vector<Outside> outside;
      vector<Comp> compress;
      vector<StretchSet::Rod> rope;
    };
    vector<StretchSet::Rod> joins;
    void multiClip(int j,V*x){
        for(auto &op:ops[j].compress){
           V d=x[op.b]-x[op.a]-op.minimum;float q=d.x*op.dir.x+d.y*op.dir.y;
           if(q<0)x[op.a]+=op.dir*(q/hi(1.e-10f,dot(op.dir,op.dir)));
        }
    }
    void gatherClips(int n){
        vector<int> map(h.m,-1);
        vector<LineSpan> rows;
        vector<int> unit;
        auto root=[&](int i){while(unit[i]!=i)i=unit[i];return i;};
        for(auto &sp:spans)for(int r=0;r<sp.rows;r++){
            const int*ids=sp.ids+r*sp.cols;int t=int(rows.size());
            rows.push_back({t,sp.cols,ids,sp.minSpan});unit.push_back(t);
            for(int k=0;k<sp.cols;k++){
                auto&last=map[ids[k]];if(last>=0)unit[root(t)]=root(last);last=t;
            }
        }
        for(auto&op:ops){op.rope.clear();op.compress.clear();}
        joins.clear();
        for(auto&a:rows){
           auto&v=ops[root(a.row)%n].compress;
           for(int j=a.len-2;j>=0;j--){
               int left=a.ids[j],right=a.ids[j+1];
               V t=bind[a.ids[min(a.len-1,j+4)]]-bind[a.ids[max(0,j-3)]];t.z=0;
               v.push_back({left,right,t,(bind[right]-bind[left])*a.k});
           }
        }
        for(auto&ed:stretch.edges){
            int a=ed.i*n/h.m,b=ed.j*n/h.m;
            if(a==b)ops[a].rope.push_back(ed);else joins.push_back(ed);
        }
    }
    // Advance physically disjoint vents together. Any shared vertex,
    // including a falloff-zero vertex, requires the original serial order.
    struct VentPass {vector<int> ids;vector<Correction> tmp;};
    VentPass ventPass[16];
    void assignVents(int count){
        for(auto&q:ventPass)q.ids.clear();
        if(vents.empty())return;
        bool overlap=count<=1;
        if(!overlap){
          vector<int> owner(h.m,-1);
          for(int z=0;z<int(vents.size())&&!overlap;z++){
              const auto&v=vents[z];
              int size=v.rows*v.cols;
              for(int i=0;i<size;i++){
                  int&f=owner[v.front[i]],&b=owner[v.back[i]];
                  if((f>=0&&f!=z)||(b>=0&&b!=z)){overlap=true;break;}
                  f=z;b=z;
              }
          }
        }
        for(int z=0;z<int(vents.size());z++){
           auto&q=ventPass[overlap?0:z%count];
           q.ids.push_back(z);
           if(int(q.tmp.size())<vents[z].rows)q.tmp.resize(vents[z].rows);
        }
    }
    LaneOp ops[16];
    void initTile(int count){
        if(count==plan.n)return;
        team.size=count;gatherClips(count);assignVents(count);
        if(band){bandTeam=std::make_unique<BandTeam>();bandTeam->open(*band,carriers,walls,h.contacts,count);}
        plan.init(metric,h.m,count,range);
        for(auto&l:ops){l.walls.clear();l.outside.clear();}
        auto which=[&](int i){return ((i+1)*count-1)/h.m;};
        for(int i=0;i<h.contacts;i++){
            auto w=walls[i];if(range&&w.support>=0&&parent&&parent->band)continue;
            if(range&&w.support<0&&w.gap>=range[w.vertex]*length(w.n)+.0001f)continue;
            ops[which(w.vertex)].walls.push_back(w);
        }
        // Support rows can cover just a hem. Equal vertex ranges leave
        // most lanes idle. All rows for one vertex belong to a single lane.
        if(!outside.empty()){
          vector<int>loads(h.m,0);
          for(auto w:outside)loads[w.i]++;
          int offset=0;
          for(int&v:loads){
              int c=v;v=std::min(count-1,int((offset+c/2)*int64_t(count)/outside.size()));
              offset+=c;
          }
          for(auto w:outside)ops[loads[w.i]].outside.push_back(w);
        }
    }
    vector<V> previous,forecast,saved,coatShape;
    Envelope supportShape;
    vector<float> allow;
    size_t contactSize=0;
    bool isFeed=false;
    bool parallel=false;
    bool keepCoat=false,validForecast=false;
    void setupJob(){
       neutralReady.send(0);finished.send(0);complete.send(0);
       allow.resize(h.m);parallel=true;
       if(keepCoat)coatShape.resize(h.m);
       if(isFeed){
           if(previous.empty()||!prepared||!validForecast){
             forecast.assign(h.m,{});previous.assign(h.m,{});saved.assign(h.m,{});
           }
       }
    }

    // A serial fallback may be followed by a pooled frame. Reuse the
    // latest neutral displacement before composing onto the moving guide.
    void seedForecast(){
        if(!isFeed||int(forecast.size())!=h.m)return;
        for(int i=0;i<h.m;i++)forecast[i]=previous[i]=disp[i];
        validForecast=true;
    }
    ParallelMotion solver;
    void startPool(int limit,bool columns){
        if(limit<=1||team.size<=2||self.cfg)return;
        solver.init(*kernel,std::min(limit,team.size-1),columns);solver.pulse.flag.store(0,std::memory_order_relaxed);
        kernel->assistant=&solver;
    }
