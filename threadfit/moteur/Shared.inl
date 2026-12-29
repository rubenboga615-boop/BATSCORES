// Share read-only buffers only. A full byte comparison prevents false
// matches. Entries are weak and cleaned on the next open of that type.
// Opening/cooking can lock. No lookup, reference counting or lock in step.
#if !defined(__wasm__)
#include <memory>
#include <mutex>
template<class T>struct SharedBlock {
    std::shared_ptr<const vector<T>> owner;
    const T* data()const{return owner->data();}
    void copy(const void* src,size_t n){
        static std::mutex mx;
        static vector<std::weak_ptr<const vector<T>>> store;
        std::lock_guard<std::mutex> lock(mx);
        for(size_t j=0;j<store.size();){
            auto other=store[j].lock();
            if(!other){store[j]=store.back();store.pop_back();continue;}
            if(other->size()==n&&!memcmp(src,other->data(),n*sizeof(T))){
                owner=std::move(other);return;
            }
            ++j;
        }
        auto tmp=std::make_shared<vector<T>>(n);
        memcpy(tmp->data(),src,n*sizeof(T));
        owner=tmp;store.emplace_back(owner);
    }
};
#else
template<class T>struct SharedBlock {
    vector<T> owner;
    const T* data()const{return owner.data();}
    void copy(const void*src,size_t n){
        owner.resize(n);memcpy(owner.data(),src,n*sizeof(T));
    }
};
#endif
