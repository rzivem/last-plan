// Independent database. No upgrade or write transaction touches lpoc-chess.
export async function storage(){
  const db=await new Promise((ok,fail)=>{
    const req=indexedDB.open('last-plan-repertoires',1);
    req.onupgradeneeded=()=>{
      req.result.createObjectStore('books',{keyPath:'id'});
      req.result.createObjectStore('history',{autoIncrement:true}).createIndex('book','book');
    };
    req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
  });
  const run=(names,write,fn)=>new Promise((ok,fail)=>{
    const tx=db.transaction(names,write?'readwrite':'readonly');
    let value,error;
    tx.oncomplete=()=>ok(value);
    tx.onabort=()=>fail(error||tx.error||Error('Не удалось записать данные'));
    fn(tx,x=>value=x,msg=>{error=Error(msg);tx.abort()});
  });
  return {
    close:()=>db.close(),
    list:()=>run(['books'],false,(tx,done)=>{
      tx.objectStore('books').getAll().onsuccess=e=>done(e.target.result);
    }),
    history:id=>run(['history'],false,(tx,done)=>{
      tx.objectStore('history').index('book').getAll(id).onsuccess=e=>done(e.target.result.reverse());
    }),
    // Keep only recall data in memory when the user is not viewing game history.
    attempts:(id,color)=>run(['history'],false,(tx,done)=>{
      const rows=[];
      const request=tx.objectStore('history').index('book').openCursor(id);
      request.onsuccess=e=>{
        const cursor=e.target.result;
        if(!cursor)return done(rows);
        const h=cursor.value;
        if(h.color===color&&h.tested){
          const {date,tested,decisions,hits,start,path,events}=h;
          rows.push(decisions?{date,color,tested,decisions}:{date,color,tested,hits,start,path,events});
        }
        cursor.continue();
      };
    }),
    record:h=>run(['history'],true,tx=>tx.objectStore('history').add(h)),
    save:(book,history=[])=>run(['books','history'],true,(tx,done,abort)=>{
      const books=tx.objectStore('books'),id=book.id||crypto.randomUUID();
      books.get(id).onsuccess=e=>{
        if((e.target.result?.revision||0)!==book.revision)return abort('Репертуар изменён в другой вкладке. Открой раздел заново.');
        const updated={...book,id,revision:book.revision+1};
        books.put(updated);
        for(const h of [...history].reverse())tx.objectStore('history').add({...h,book:id});
        done(updated);
      };
    })
  };
}
