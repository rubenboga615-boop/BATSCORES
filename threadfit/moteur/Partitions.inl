struct TilePlan{
    using Lane=MetricQueue::Span;
    MetricQueue queue;
    vector<Lane> stripe;
    vector<GuideMetric::Link> edges;
    int n=0,bulk=0;
    vector<int> mark;
    void init(const GuideMetric&metric,int size,int nsplit,const float* range=nullptr){
       if(n==nsplit)return;
       n=nsplit;
       mark.assign(size,0);
       vector<char>join(size,0);
       vector<int>offset(size+1);
       for(auto&e:metric.edges){
         if(e.j-e.i==1)join[e.j]=1;
         offset[e.i+1]++;offset[e.j+1]++;
       }
       int start=0;
       for(int j=1;j<=size;j++)if(j==size||!join[j]){
          int len=j-start;
          for(int i=start;i<j;i++)mark[i]=std::min(n-1,((i-start)*2+1)*n/(len*2));
          start=j;
       }
       // Rings are efficient for closed regular panels. Ragged rows with
       // multiple openings often have shorter cross-sections in index order.
       // Estimate the number of edges any serial stitching would touch.
       auto contiguous=[&](int i){return int((2LL*i+1)*n/(2LL*size));};
       int ring=0,rows=0;
       for(const auto&e:metric.edges){
           ring+=mark[e.i]!=mark[e.j];rows+=contiguous(e.i)!=contiguous(e.j);
       }
       if(rows<ring)for(int i=0;i<size;i++)mark[i]=contiguous(i);
       for(int i=0;i<size;i++)offset[i+1]+=offset[i];
       auto add=offset;vector<int>adj(offset.back());
       for(auto&e:metric.edges)adj[add[e.i]++]=e.j,adj[add[e.j]++]=e.i;
       // Move ragged corners to the side with more incident material edges.
       for(int t=0;t<4;t++)for(int j=0;j<size;j++){
          int i=t&1?size-1-j:j;
          int win=mark[i];int hist[16]={};
          for(int k=offset[i];k<offset[i+1];k++)hist[mark[adj[k]]]++;
          for(int k=0;k<n;k++)if(hist[k]>hist[win])win=k;
          mark[i]=win;
       }
       // Keep the original set of boundary edges. Within each old stripe,
       // components that have no common vertices are independent in either
       // sweep direction. Longer free travel typically requires more work.
       vector<int> owner=mark;
       if(range&&n>1){
          vector<int> components(size,-1),queue;
          vector<float> weight;
          for(int s=0;s<size;s++)if(components[s]<0){
             int tag=int(weight.size());
             components[s]=tag;queue.clear();queue.push_back(s);
             float cost=0.f;
             for(int i=0;i<int(queue.size());i++){
                int v=queue[i];cost+=.006f+min(.10f,range[v]);
                for(int k=offset[v];k<offset[v+1];k++){
                   int j=adj[k];if(components[j]<0&&mark[j]==mark[v]){
                      components[j]=tag;queue.push_back(j);
                   }
                }
             }
             weight.push_back(cost);
          }
          if(int(weight.size())>n){
             vector<int> ids(weight.size()),dest(weight.size());
             for(int k=0;k<int(ids.size());k++)ids[k]=k;
             std::stable_sort(ids.begin(),ids.end(),[&](int a,int b){return weight[a]>weight[b];});
             vector<float> load(n,0.f);
             for(int k:ids){
                int r=int(std::min_element(load.begin(),load.end())-load.begin());
                dest[k]=r;load[r]+=weight[k];
             }
             for(int i=0;i<size;i++)owner[i]=dest[components[i]];
          }
       }
       stripe.resize(n);
       edges.clear();edges.reserve(metric.edges.size());
       for(int k=0;k<n;k++){
          int begin=(int)edges.size();
          for(const auto&e:metric.edges)if(owner[e.i]==k&&mark[e.i]==mark[e.j])edges.push_back(e);
          stripe[k]={begin,int(edges.size())};
       }
       bulk=(int)edges.size();
       for(auto&e:metric.edges)if(mark[e.i]!=mark[e.j])edges.push_back(e);
       queue.init(edges,size,stripe.data(),n);
    }
    inline void forward(V*d,int b,int e){for(int k=b;k<e;k++)queue.solve(edges[k],d);}
    inline void reverse(V*d,int b,int e){for(int k=e;k>b;)queue.solve(edges[--k],d);}
    template<bool first,bool reverse>inline void sweep(V*d,const Lane&lane){
        queue.run<first,reverse>(edges.data(),lane,d);
    }
};
