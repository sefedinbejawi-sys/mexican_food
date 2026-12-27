import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Check, ChefHat, CircleCheck, Clock3, LogOut, RefreshCw, ScanLine, Volume2, VolumeX, UserRound, Utensils } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { PWAInstallButton } from '../components/common/PWAInstallButton';

type OrderStatus = 'new' | 'waiter_notified' | 'taken' | 'preparing' | 'served' | 'cancelled';
type OrderRow = {
  id: string; order_number: number; table_id: string; waiter_id: string | null;
  status: OrderStatus; total: number; customer_note: string | null; created_at: string;
};
type ItemRow = { id: string; order_id: string; product_id?: string | null; product_name: Record<string,string>; quantity: number; line_total: number; note: string | null; imageUrl?: string | null };
type WaiterOrder = OrderRow & { items: ItemRow[]; tableCode: string };

const statusText: Record<OrderStatus,string> = {
  new: 'جديد', waiter_notified: 'جديد', taken: 'مستلم',
  preparing: 'قيد التحضير', served: 'مُقدَّم', cancelled: 'ملغى',
};

function orderNumberFromQr(raw: string): number | null {
  const value = raw.trim();
  const direct = value.match(/^MF39-ORDER:(\d+)$/i);
  if (direct) return Number(direct[1]);
  if (/^\d+$/.test(value)) return Number(value);
  try {
    const url = new URL(value);
    const fromQuery = url.searchParams.get('order');
    if (fromQuery && /^\d+$/.test(fromQuery)) return Number(fromQuery);
  } catch { /* not a URL */ }
  return null;
}

export const WaiterPage: React.FC = () => {
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [user,setUser]=useState<any>(null);
  const [authReady,setAuthReady]=useState(false);
  const [loading,setLoading]=useState(false);
  const [orders,setOrders]=useState<WaiterOrder[]>([]);
  const [error,setError]=useState<string|null>(null);
  const [busyOrder,setBusyOrder]=useState<string|null>(null);
  const [scannerOpen,setScannerOpen]=useState(false);
  const [manualCode,setManualCode]=useState('');
  const [focusedOrder,setFocusedOrder]=useState<number|null>(null);
  const [soundEnabled,setSoundEnabled]=useState(false);
  const videoRef=useRef<HTMLVideoElement|null>(null);
  const audioRef=useRef<AudioContext|null>(null);
  const streamRef=useRef<MediaStream|null>(null);
  const knownOrders=useRef<Set<string>>(new Set());
  const firstLoad=useRef(true);

  useEffect(()=>{
    let mounted=true;
    const apply=(next:any)=>{if(!mounted)return;setUser(next);setAuthReady(true);};
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>apply(session?.user||null));
    void supabase.auth.getSession().then(({data})=>apply(data.session?.user||null));
    return ()=>{mounted=false;subscription.unsubscribe();};
  },[]);

  const alertNewOrder=useCallback(()=>{
    if(soundEnabled && audioRef.current){
      const ctx=audioRef.current;
      const play=(frequency:number,at:number)=>{
        const oscillator=ctx.createOscillator();
        const gain=ctx.createGain();
        oscillator.type='sine'; oscillator.frequency.value=frequency;
        gain.gain.setValueAtTime(0.0001,at);
        gain.gain.exponentialRampToValueAtTime(0.18,at+0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001,at+0.22);
        oscillator.connect(gain);gain.connect(ctx.destination);
        oscillator.start(at);oscillator.stop(at+0.24);
      };
      const now=ctx.currentTime;play(880,now);play(1175,now+0.18);
    }
    if(typeof navigator!=='undefined' && 'vibrate' in navigator) navigator.vibrate?.([220,100,220]);
    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted' &&
      'serviceWorker' in navigator
    ) {
      void navigator.serviceWorker.ready
        .then((registration) =>
          registration.showNotification('MEXICAN FOOD 39 · طلب جديد', {
            body: 'اكتمل طلب زبون جديد. افتح لوحة النادل لاستلامه.',
            tag: 'mf39-new-order',
            icon: '/pwa-192x192.png',
            badge: '/pwa-192x192.png',
            dir: 'rtl',
            lang: 'ar',
          }),
        )
        .catch((notificationError) => {
          console.error('تعذر عرض إشعار الطلب الجديد:', notificationError);
        });
    }
  },[soundEnabled]);

  const refresh=useCallback(async()=>{
    if(!user || user.app_metadata?.role!=='waiter') return;
    setLoading(true);setError(null);
    try{
      const {data:orderRows,error:orderError}=await supabase.from('orders').select('*')
        .in('status',['new','waiter_notified','taken','preparing']).order('created_at',{ascending:false}).limit(100);
      if(orderError) throw orderError;
      const ids=(orderRows||[]).map((o:any)=>o.id);
      const tableIds=[...new Set((orderRows||[]).map((o:any)=>o.table_id))];
      const [{data:itemRows,error:itemError},{data:tableRows,error:tableError}]=await Promise.all([
        ids.length?supabase.from('order_items').select('*').in('order_id',ids):Promise.resolve({data:[],error:null} as any),
        tableIds.length?supabase.from('restaurant_tables').select('id,code,table_number').in('id',tableIds):Promise.resolve({data:[],error:null} as any),
      ]);
      if(itemError)throw itemError;if(tableError)throw tableError;
      const productIds=[...new Set((itemRows||[]).map((it:any)=>it.product_id).filter(Boolean))];
      const {data:productRows,error:productError}=productIds.length?await supabase.from('products').select('id,image_url').in('id',productIds):{data:[],error:null} as any;
      if(productError)throw productError;
      const imageMap=new Map((productRows||[]).map((p:any)=>[p.id,p.image_url]));
      const tableMap=new Map((tableRows||[]).map((t:any)=>[t.id,t.code||String(t.table_number)]));
      const mapped=(orderRows||[]).map((o:any)=>({...o,items:(itemRows||[]).filter((it:any)=>it.order_id===o.id).map((it:any)=>({...it,imageUrl:it.product_id?imageMap.get(it.product_id)||null:null})),tableCode:(tableMap.get(o.table_id)==='WALKIN' ? 'بدون طاولة' : tableMap.get(o.table_id))||'—'}));
      const nextIds=new Set(mapped.map((o:any)=>o.id));
      if(firstLoad.current){knownOrders.current=nextIds;firstLoad.current=false;}
      else{
        const incoming=mapped.filter((o:any)=>(o.status==='waiter_notified'||o.status==='new')&&!knownOrders.current.has(o.id));
        if(incoming.length) alertNewOrder();
        knownOrders.current=nextIds;
      }
      setOrders(mapped);
    }catch(e){setError(e instanceof Error?e.message:'تعذر تحميل الطلبات.');}
    finally{setLoading(false);}
  },[user,alertNewOrder]);

  useEffect(()=>{
    if(!user || user.app_metadata?.role!=='waiter')return;
    void refresh();
    const channel=supabase.channel('waiter-live-orders')
      .on('postgres_changes',{event:'*',schema:'public',table:'orders'},()=>void refresh())
      .on('postgres_changes',{event:'*',schema:'public',table:'notifications'},()=>void refresh())
      .subscribe();
    return ()=>{void supabase.removeChannel(channel);};
  },[user,refresh]);

  useEffect(()=>{
    if(!scannerOpen)return;
    let active=true;
    let frame=0;
    const start=async()=>{
      try{
        if(!navigator.mediaDevices?.getUserMedia) throw new Error('المتصفح لا يدعم الكاميرا.');
        const Detector=(window as any).BarcodeDetector;
        if(!Detector) throw new Error('ميزة قراءة QR غير مدعومة في هذا المتصفح. استخدم الإدخال اليدوي.');
        const detector=new Detector({formats:['qr_code']});
        const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
        if(!active){stream.getTracks().forEach(track=>track.stop());return;}
        streamRef.current=stream;
        const video=videoRef.current;
        if(!video)return;
        video.srcObject=stream;await video.play();
        const scan=async()=>{
          if(!active || !videoRef.current)return;
          try{
            const codes=await detector.detect(videoRef.current);
            if(codes.length){
              const number=orderNumberFromQr(codes[0].rawValue||'');
              if(number){setFocusedOrder(number);setManualCode(String(number));setScannerOpen(false);return;}
              setError('رمز QR لا يحتوي على رقم طلب صالح.');
            }
          }catch{/* frame may not be ready yet */}
          frame=window.requestAnimationFrame(()=>void scan());
        };
        frame=window.requestAnimationFrame(()=>void scan());
      }catch(e){setError(e instanceof Error?e.message:'تعذر تشغيل الكاميرا.');}
    };
    void start();
    return ()=>{
      active=false;window.cancelAnimationFrame(frame);
      streamRef.current?.getTracks().forEach(track=>track.stop());streamRef.current=null;
    };
  },[scannerOpen]);

  const signIn=async(e:React.FormEvent)=>{
    e.preventDefault();setError(null);setLoading(true);
    try{
      const {data,error}=await supabase.auth.signInWithPassword({email:email.trim(),password});
      if(error)throw error;
      if(data.user?.app_metadata?.role!=='waiter'){await supabase.auth.signOut();throw new Error('هذا الحساب غير مخصص للنادل.');}
      setUser(data.user);
    }catch(e){setError(e instanceof Error?e.message:'تعذر تسجيل الدخول.');}
    finally{setLoading(false);}
  };

  const act=async(orderId:string)=>{
    setBusyOrder(orderId);setError(null);
    const rpc='waiter_take_order';
    try{
      const {data,error}=await supabase.rpc(rpc,{p_order_id:orderId});
      if(error)throw error;
      if(data!==true)throw new Error('تعذر تحديث الطلب؛ ربما استلمه نادل آخر أو تغيرت حالته.');
      await refresh();
    }catch(e){setError(e instanceof Error?e.message:'تعذر تحديث الطلب.');}
    finally{setBusyOrder(null);}
  };

  const enableSound=async()=>{
    try{
      if('Notification' in window && Notification.permission==='default') await Notification.requestPermission();
      const Ctx=window.AudioContext||(window as any).webkitAudioContext;
      if(!Ctx)throw new Error('الصوت غير مدعوم في هذا المتصفح.');
      const ctx=new Ctx();await ctx.resume();audioRef.current=ctx;setSoundEnabled(true);
      const oscillator=ctx.createOscillator();const gain=ctx.createGain();
      gain.gain.value=0.04;oscillator.frequency.value=660;oscillator.connect(gain);gain.connect(ctx.destination);
      oscillator.start();oscillator.stop(ctx.currentTime+0.12);
    }catch(e){setError(e instanceof Error?e.message:'تعذر تفعيل الصوت.');}
  };

  const openScannedOrder=()=>{
    const number=orderNumberFromQr(manualCode);
    if(!number){setError('أدخل رقم الطلب أو امسح QR صالحاً.');return;}
    setFocusedOrder(number);setError('');
    const found=orders.some(o=>o.order_number===number);
    if(!found)setError('لم يظهر الطلب بعد. تأكد من مسح رمز الطلب الصحيح وتحديث القائمة.');
  };

  if(!authReady)return <div className="min-h-dvh bg-[#101010] text-white grid place-items-center">جارٍ التحقق…</div>;
  if(!user || user.app_metadata?.role!=='waiter')return(
    <main className="min-h-dvh bg-[#101010] text-white grid place-items-center p-4">
      <form onSubmit={signIn} className="w-full max-w-sm rounded-3xl border border-white/10 bg-[#1C1C1C] p-6 space-y-4">
        <div className="flex items-center gap-3"><UserRound className="h-7 w-7 text-[#D4AF37]"/><div><h1 className="text-xl font-black">دخول النادل</h1><p className="text-xs text-white/50">MEXICAN FOOD 39</p></div></div>
        <label className="block text-sm">البريد الإلكتروني<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 p-3"/></label>
        <label className="block text-sm">كلمة المرور<input type="password" required value={password} onChange={e=>setPassword(e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 p-3"/></label>
        {error&&<p role="alert" className="text-sm text-red-300">{error}</p>}
        <button disabled={loading} className="min-h-12 w-full rounded-xl bg-[#E84A27] font-bold disabled:opacity-50">{loading?'جارٍ الدخول…':'تسجيل الدخول'}</button>
      </form>
    </main>
  );

  const pending=orders.filter(o=>o.status==='waiter_notified'||o.status==='new');
  const mine=orders.filter(o=>o.status==='taken');
  const focused=focusedOrder===null?null:orders.find(o=>o.order_number===focusedOrder)||null;
  const card=(o:WaiterOrder)=>(
    <article id={`order-${o.order_number}`} key={o.id} className={`rounded-2xl border bg-[#1C1C1C] p-4 space-y-3 ${focusedOrder===o.order_number?'border-[#E84A27] ring-2 ring-[#E84A27]/20':'border-white/10'}`}>
      <div className="flex items-start justify-between gap-3">
        <div><p className="font-mono-num text-2xl font-black">#{o.order_number}</p><p className={`text-sm ${o.tableCode==='بدون طاولة'?'text-emerald-300':'text-[#D4AF37]'}`}>{o.tableCode==='بدون طاولة'?'طلب حضوري · بدون طاولة':`الطاولة ${o.tableCode}`}</p><span className="mt-2 inline-flex rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold text-white/80">{statusText[o.status]}</span></div>
        <p className="font-mono-num font-bold text-[#E84A27]">{Number(o.total).toLocaleString('fr-DZ')} دج</p>
      </div>
      <div className="space-y-3 border-t border-white/[.08] pt-4">
        {o.items.map(it=><div key={it.id} className="flex gap-3 rounded-2xl border border-white/[.06] bg-black/20 p-2.5">
          <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-[#2b211b]">{it.imageUrl?<img src={it.imageUrl} alt={it.product_name?.ar||'صورة الوجبة'} loading="lazy" className="h-full w-full object-cover"/>:<div className="grid h-full place-items-center text-[#D4AF37]/50"><ChefHat className="h-6 w-6"/></div>}</div>
          <div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="font-bold leading-6">{it.product_name?.ar||it.product_name?.fr||it.product_name?.en||'طبق'}</p><p className="mt-1 text-xs text-[#D4AF37]">الكمية: {it.quantity}</p></div><span className="shrink-0 text-sm font-bold text-white">{Number(it.line_total).toLocaleString('fr-DZ')} دج</span></div>{it.note&&<p className="mt-2 rounded-lg bg-white/[.05] px-2.5 py-2 text-xs leading-5 text-white/65">ملاحظات وتعديلات: {it.note}</p>}</div>
        </div>)}
      </div>
      {o.customer_note&&<p className="text-xs text-white/60">ملاحظة: {o.customer_note}</p>}
      <div className="grid grid-cols-2 gap-2">
        {(o.status==='waiter_notified'||o.status==='new')&&<button disabled={busyOrder===o.id} onClick={()=>void act(o.id)} className="col-span-2 min-h-11 rounded-xl bg-[#E84A27] font-bold disabled:opacity-50">{busyOrder===o.id?'جارٍ الاستلام…':'استلام الطلب'}</button>}
        {o.status==='taken'&&<p className="rounded-xl bg-emerald-500/10 px-3 py-2 text-center text-sm font-bold text-emerald-300">تم استلام الطلب — لا توجد إجراءات إضافية للنادل.</p>}
      </div>
    </article>
  );

  return(
    <main className="min-h-dvh bg-[radial-gradient(ellipse_at_top,rgba(232,74,39,.10),transparent_38%),#0d0c0b] p-3 text-white sm:p-6">
      <header className="mx-auto mb-6 flex max-w-6xl items-center justify-between gap-3 rounded-3xl border border-white/[.07] bg-[#171412]/90 p-4 shadow-2xl shadow-black/20 backdrop-blur-xl">
        <div className="flex items-center gap-3"><img src="/mf39-waiter-icon.svg" alt="شعار تطبيق النادل" className="h-14 w-14 rounded-2xl border border-[#D4AF37]/30 bg-[#17120F] p-1.5 shadow-lg"/><div><p className="text-[10px] font-bold tracking-[.22em] text-[#D4AF37]">MF39 · SERVICE</p><h1 className="text-xl font-black">مركز خدمة النادل</h1><p className="text-xs text-white/50">إدارة الطلبات داخل المطعم</p></div></div>
        <div className="flex flex-wrap items-center justify-end gap-2"><PWAInstallButton app="waiter" /><button onClick={()=>void refresh()} className="grid min-h-11 min-w-11 place-items-center rounded-xl bg-white/10" aria-label="تحديث"><RefreshCw className="h-4 w-4"/></button><button onClick={()=>void supabase.auth.signOut()} className="grid min-h-11 min-w-11 place-items-center rounded-xl bg-white/10" aria-label="خروج"><LogOut className="h-4 w-4"/></button></div>
      </header>
      <section className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap gap-2">
          <button onClick={()=>void enableSound()} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-bold">{soundEnabled?<Volume2 className="h-4 w-4 text-[#E84A27]"/>:<VolumeX className="h-4 w-4"/>}{soundEnabled?'التنبيهات مفعّلة':'تفعيل التنبيهات الفورية'}</button>
          <button onClick={()=>setScannerOpen(v=>!v)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-bold"><ScanLine className="h-4 w-4"/>مسح QR الطلب</button>
        </div>
        {scannerOpen&&<div className="grid gap-3 rounded-2xl border border-[#D4AF37]/30 bg-[#1C1C1C] p-4 sm:grid-cols-2">
          <div className="overflow-hidden rounded-xl bg-black"><video ref={videoRef} muted playsInline className="aspect-video w-full object-cover"/><div className="p-2 text-center text-[11px] text-white/50"><Camera className="me-1 inline h-3.5 w-3.5"/>وجّه الكاميرا نحو QR الطلب</div></div>
          <div className="flex flex-col justify-center gap-2"><label className="text-xs text-white/70">أو أدخل رقم الطلب يدوياً<input value={manualCode} onChange={e=>setManualCode(e.target.value)} placeholder="مثال: 1042" className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-black/30 p-3 text-white"/></label><button onClick={openScannedOrder} className="min-h-11 rounded-xl bg-[#E84A27] font-bold text-black">فتح الطلب</button></div>
        </div>}
        {error&&<p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
        {focusedOrder!==null&&<div className="flex items-center justify-between rounded-xl border border-[#E84A27]/25 bg-[#E84A27]/10 p-3 text-sm"><span>الطلب المحدد: <strong>#{focusedOrder}</strong></span><button onClick={()=>setFocusedOrder(null)} className="text-xs text-[#E84A27]">إلغاء التحديد</button></div>}
        <div><h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><Clock3 className="h-5 w-5 text-[#D4AF37]"/>طلبات جديدة <span className="text-[#D4AF37]">({pending.length})</span></h2>{pending.length===0?<p className="rounded-xl border border-dashed border-white/10 p-5 text-sm text-white/45">لا توجد طلبات جديدة حالياً.</p>:<div className="grid gap-4 md:grid-cols-2">{pending.map(card)}</div>}</div>
        <div><h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><Utensils className="h-5 w-5 text-[#D4AF37]"/>طلبات تم استلامها <span className="text-[#D4AF37]">({mine.length})</span></h2>{mine.length===0?<p className="rounded-xl border border-dashed border-white/10 p-5 text-sm text-white/45">لا توجد طلبات مستلمة حالياً.</p>:<div className="grid gap-4 md:grid-cols-2">{mine.map(card)}</div>}</div>
        <div className="flex items-center gap-2 text-[11px] text-white/35"><CircleCheck className="h-4 w-4"/>تحديث مباشر عبر Supabase Realtime · {loading?'جارٍ التحديث…':'متصل'}</div>
      </section>
    </main>
  );
};
