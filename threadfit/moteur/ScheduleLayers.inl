FitAssignment tasks;
    bool runPool(V air,V ext,const float*input,const WindStep*field){
        auto&group=*tasks.pool;
        tasks.last=-1;
        if(!secondary||input[9]<=.5f)return false;
        for(int i=0;i<count;i++){
           auto&p=*items[i];
           if((!body.active&&!p.budgetReady)||p.animated||p.stretch.sweeps||!p.metric.ready||!p.kernel->cut||p.sparse||p.detail>.00001f||
              p.sub!=p.originalSub||p.self.cfg||p.outside.size()!=p.contactSize)return false;
           if(p.coat)p.coat->keepCoat=true;
           if(p.parent)p.parent->isFeed=true;
        }
        std::unique_lock<std::mutex> claim(group.use,std::try_to_lock);
        if(!claim.owns_lock()){tasks.last=-2;return false;}
        // Set up all optional scratch buffers before waking the group.
        try{
          for(int i=0;i<count;i++){
            auto&slot=tasks.layer[i];auto&p=*items[i];
            p.initTile(slot.total);
            p.setupJob();p.startPool(slot.control,slot.columns!=0);
          }
        }catch(...){
           for(int i=0;i<count;i++){items[i]->parallel=false;items[i]->kernel->assistant=nullptr;}
           tasks.last=-3;return false;
        }
        group.run([&](int lane){
           int layer=tasks.index[lane];auto&p=*items[layer];int n=p.h.m;
           int j=lane-tasks.layer[layer].start;
           int workers=p.team.size;
           int s=n*j/workers,t=n*(j+1)/workers;
           auto sync=[&](){p.team.sync();};
           const V*ref=p.posed.data(),*rest=p.poseRef();
           V*x=p.current.data(),*d=p.disp.data();
           auto&plan=p.plan;auto&op=p.ops[j];auto&counter=p.sums[j];
           counter={};
           if(!j){
              p.solve(air,ext,clamp(input[6],0,2),clamp(input[7],.05f,5.f),clamp(input[8],0,3),nullptr,nullptr,0,true,field);
              p.complete.send();
              auto&st=p.kernel->states;
              for(int i=0;i<p.h.n;i++)p.smooth[i]=st[i].delta;
              for(int z=0;z<p.h.smooths;z++){
                 auto r=p.areas[z];float a=r.gaussU,b=r.gaussV;
                 for(int i=r.start;i<r.end;i++){
                    auto h=p.rim[i];
                    p.tmp[i]=p.smooth[i]*(1.f-2.f*a)+(p.smooth[h.l]+p.smooth[h.r])*a;
                 }
                 for(int i=r.start;i<r.end;i++){
                    auto h=p.rim[i];
                    p.smooth[i]=p.props[i].invm>0?p.tmp[i]*(1.f-2.f*b)+(p.tmp[h.u]+p.tmp[h.d])*b:V{};
                 }
              }
           }
           int coop=p.kernel->assistant?p.solver.parties:1;
           if(j>0&&j<coop)p.solver.work(*p.kernel,j,p.sub);
           if(j>=coop||workers==1){
              int index=j?j-coop:0,m=max(1,workers-coop);
              int lo=n*index/m,amount=n*(index+1)/m-lo;
              if(body.active)body.allowances(ref+lo,p.allow.data()+lo,amount);
              else memcpy(p.allow.data()+lo,p.budget.data()+lo,sizeof(float)*amount);
              int total=int(plan.edges.size());
              for(int k=total*index/m;k<total*(index+1)/m;k++){
                 auto&e=plan.edges[k];V diff=ref[e.i]-ref[e.j];e.limit=dot(diff,diff)*.011025f+1.e-9f;
              }
           }
           sync();
           if(t>s){
              bindTransfer(x+s,rest+s,p.smooth.data(),p.skin+s,t-s-1,nullptr);
              x[t-1]=rest[t-1]+gather(p.smooth.data(),p.skin[t-1]);
           }
           if(p.range)for(int i=s;i<t;i++){
              V delta=x[i]-rest[i];float r=p.range[i];
              if(dot(delta,delta)>r*r)x[i]=rest[i]+cap(delta,r);
           }
           if(p.parent&&(!p.range||!p.parent->band))p.parent->neutralReady.wait();
           for(const auto&c:op.walls){
               int i=c.vertex;V rel=x[i]-rest[i];if(c.support>=0)rel-=p.parent->saved[c.support];
               float gap=dot(rel,c.n)+c.gap;
               if(gap<0){x[i]-=c.n*gap;counter.pc++;counter.pk=hi(counter.pk,-gap);}
           }
           sync();
           for(int k=0;k<p.ntrans;k++){
               auto v=p.transitions[k];
               V*xyz=x+v.offset;V*delta=d+v.offset;const V*base=rest+v.offset;
               int sz=v.rows*v.cols;
               int a=v.rows*j/workers*v.cols,b=v.rows*(j+1)/workers*v.cols;
               for(int i=a;i<b;i++)delta[i]=xyz[i]-base[i];
               for(int r=0;r<v.passes;r++){
                  for(int y=a;y<b;y+=v.cols)for(int c=0;c<v.cols;c++){
                     int i=y+c;
                     V l=delta[c?i-1:y+v.cols-1],u=delta[c+1<v.cols?i+1:y];
                     xyz[i]=delta[i]*.6f+(l+u)*.2f;
                  }
                  sync();
                  for(int i=a;i<b;i++){
                     int l=i<v.cols?i:i-v.cols,h=i+v.cols<sz?i+v.cols:i;
                     delta[i]=xyz[i]*.46f+(xyz[l]+xyz[h])*.27f;
                  }
                  sync();
               }
               for(int i=a;i<b;i++)xyz[i]=base[i]+(p.range?cap(delta[i],p.range[v.offset+i]):delta[i]);
               sync();
           }
           if(p.band){
              if(p.bandTeam->regular){p.bandTeam->carry(*p.band,x,rest,p.mean.data(),p.carriers,p.team,j);}
              else if(!j)p.band->carry(x,rest,p.mean.data(),p.carriers,p.walls,p.h.contacts);
              sync();
           }
           if(!p.spans.empty()){p.multiClip(j,x);sync();}
           if(!j){
              if(p.ribbons){
                 if(p.coat)p.coat->neutralReady.wait();
                 p.ribbons->solve(x,rest,p.ribbonWork.data(),p.coat?p.coat->coatShape.data():nullptr,p.edgesLip,p.lips);
                 p.ribbons->regularize(x,rest,p.centreline.data());
              }
           }
           if(p.band){sync();p.bandTeam->enclose(p.supportShape,x,*p.band,p.team,j);}
           if(p.ribbons&&!p.band&&!p.vents.empty())sync();
           auto&vp=p.ventPass[j];auto*work=vp.tmp.data();
           for(int id:vp.ids){
              const auto&v=p.vents[id];
              shareLap(x,rest,v,work);frictionLap(x,rest,v);
           }
           sync();
           if(p.parent)p.parent->neutralReady.wait();
           for(auto&q:op.outside){
               int i=q.i;V normal;float gap=p.parent->supportShape.separation(x[i],normal,q.margin);
               float dp=q.margin-gap;
               if(dp>0.f){x[i]+=normal*(dp+.00001f);counter.oc++;counter.ok=hi(counter.ok,dp);}
           }
           sync();
           if(!j){
              auto r=p.stats.a;
              for(int i=0;i<workers;i++){
                 auto v=p.sums[i];r[6]+=v.pc;r[7]=hi(r[7],v.pk);r[9]+=v.oc;r[10]=hi(r[10],v.ok);
              }
           }
           if(!p.spans.empty()){
              sync();
              if(p.stats.a[9]>0)p.multiClip(j,x);
              sync();
           }
           if(p.stretch.h){
             for(int step=0;step<p.stretch.h->cycles;step++){
                if(step&1){
                  if(!j)for(int q=int(p.joins.size())-1;q>=0;q--)StretchSet::apply(p.joins[q],x);
                  sync();
                  for(int q=int(op.rope.size())-1;q>=0;q--)StretchSet::apply(op.rope[q],x);
                }else{
                  for(const auto&o:op.rope)StretchSet::apply(o,x);
                  sync();
                  if(!j)for(const auto&o:p.joins)StretchSet::apply(o,x);
                }
                sync();
             }
           }
           for(int id:vp.ids){
              auto&v=p.vents[id];
              if(p.lapGuard>0)orderLap(x,rest,v,p.lapGuard);
              for(int k=0;k<3;k++)if(!drape::project(x,v,work))break;
              liftLap(x,rest,v,work);
           }
           sync();
           if(p.keepCoat&&t>s)memcpy(p.coatShape.data()+s,x+s,(t-s)*sizeof(V));
           for(int i=s;i<t;i++){
              V v=x[i]-rest[i];if(p.isFeed)p.saved[i]=v;
              d[i]=(dot(v,v)>1.e-12f)?cap(v,p.allow[i]):v;
           }
           sync();if(!j)p.neutralReady.send();
           auto zone=plan.stripe[j];int end=int(plan.edges.size());
           plan.sweep<true,false>(d,zone);sync();
           if(!j){plan.forward(d,plan.bulk,end);plan.reverse(d,plan.bulk,end);}
           sync();plan.sweep<false,true>(d,zone);plan.sweep<false,false>(d,zone);sync();
           if(!j){plan.forward(d,plan.bulk,end);plan.reverse(d,plan.bulk,end);}
           sync();plan.sweep<false,true>(d,zone);sync();
           const Guard*g=&p.guard;
           for(int i=s;i<t;i++){
               x[i]=ref[i]+d[i];
               if(g->filled&&x[i].z>=g->cage.bottom-.006f&&x[i].z<=g->top+.009f&&dot(d[i],d[i])>=1.e-7f){
                 V dummy;float gap=g->cage.separation(ref[i],dummy,.006f);
                 Guard::separate(g->cage,ref[i],x[i],d[i],lo(gap,.006f));
               }
           }
           if(p.parent)p.parent->finished.wait();
           if(!p.outside.empty())sync();
           for(auto&q:op.outside)Guard::separate(p.parent->envelope,ref[q.i],x[q.i],d[q.i],lo(q.margin,.005f));
           sync();
           if(p.band)p.bandTeam->enclose(p.envelope,x,*p.band,p.team,j);
           if(!j){
               bindTransfer(x+n,ref+n,d,p.extra,p.h.extras,d+n);
               p.finished.send();
           }
           if(p.isFeed){
             for(int k=0;k<count;k++)items[k]->complete.wait();
             for(int i=s;i<t;i++){
              V v=p.saved[i];
              p.forecast[i]=v+::cap((v-p.previous[i])*.85f,.025f);p.previous[i]=v;
             }
           }
           
        });
        for(int i=0;i<count;i++){items[i]->parallel=false;items[i]->kernel->assistant=nullptr;items[i]->validForecast=true;}
        tasks.last=1;
        return true;
    }
