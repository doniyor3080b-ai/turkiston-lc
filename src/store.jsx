import {createContext,useContext,useEffect,useRef,useState} from 'react'
import {t,MONTHS,formatMoney} from './uz'
const KEY='markaz-db-v1',UKEY='markaz-user-v1'
export const uid=()=>Math.random().toString(36).slice(2,9)
export const ym=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`
export const iso=(d=new Date())=>`${ym(d)}-${String(d.getDate()).padStart(2,'0')}`
export const monthLabel=m=>{const [y,n]=m.split('-');return `${MONTHS[n-1]} ${y}`}
export const monthOptions=()=>Array.from({length:12},(_,i)=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-i);return ym(d)})
// DEMO kirish ma’lumotlari. Haqiqiy foydalanishda serverga o‘tkazing.
export const ADMIN_LOGIN='Turkiston'
const ADMIN={login:ADMIN_LOGIN,password:'Turkistonlc808',role:'admin',name:'Administrator'}
const seed=()=>({center:'Turkiston LC',
 subjects:[{id:'s1',name:'Matematika',price:300000},{id:'s2',name:'Ingliz tili',price:350000}],
 teachers:[{id:'t1',name:'Aziz Karimov',phone:'+998901234567',subjectId:'s1'},{id:'t2',name:'Dilnoza Yusupova',phone:'+998931112233',subjectId:'s2'}],
 groups:[{id:'g1',name:'Matematika-1',subjectId:'s1',teacherId:'t1',schedule:'Du-Chor-Ju 16:00'},{id:'g2',name:'Ingliz tili-A',subjectId:'s2',teacherId:'t2',schedule:'Se-Pa-Sh 14:00'}],
 discounts:[{id:'d1',name:'Aka-uka chegirmasi',percent:10},{id:'d2',name:'A’lochi o‘quvchi',percent:20}],
 students:[{id:'o1',name:'Jasur Abdullayev',phone:'+998901112233',groupId:'g1',discountId:''},{id:'o2',name:'Madina Rahimova',phone:'+998944445566',groupId:'g1',discountId:'d1'},{id:'o3',name:'Sardor Tursunov',phone:'+998977778899',groupId:'g2',discountId:'d2'}],
 payments:[{id:'p1',studentId:'o1',month:ym(),amount:300000,date:iso()},{id:'p2',studentId:'o2',month:ym(),amount:100000,date:iso()}],attendance:{},expenses:[],audit:[]})
export const monthsFrom=(a,b=ym())=>{const r=[];let [y,m]=a.split('-').map(Number);const [ey,em]=b.split('-').map(Number);while(y<ey||(y===ey&&m<=em)){r.push(`${y}-${String(m).padStart(2,'0')}`);if(++m>12){m=1;y++}}return r}
export const shiftMonth=n=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()+n);return ym(d)}
const calc=(db,s,month)=>{
 const g=db.groups.find(x=>x.id===s.groupId),sub=db.subjects.find(x=>x.id===g?.subjectId),dc=db.discounts.find(x=>x.id===s.discountId)
 const price=sub?.price||0,pct=dc?.percent||0,due=Math.round(price*(1-pct/100))
 const paid=db.payments.filter(p=>p.studentId===s.id&&p.month===month).reduce((a,p)=>a+p.amount,0)
 return {s,g,pct,due,paid,disc:price-due,debt:Math.max(0,due-paid),status:due>0&&paid>=due?'paid':paid>0?'partial':'unpaid'}}
const inactive=s=>s.status&&s.status!=='active'&&s.statusDate
export const endMonth=s=>inactive(s)?s.statusDate.slice(0,7):ym()
export const debtRows=(db,month)=>db.students.filter(s=>endMonth(s)>=month).map(s=>calc(db,s,month))
// O‘quvchining qo‘shilgan oyidan hozirgi oygacha bo‘lgan barcha qarzlari
export function totalDebts(db,s){const list=monthsFrom(s.joined||ym(),endMonth(s)).map(m=>({m,...calc(db,s,m)})).filter(x=>x.debt>0);return {list,total:list.reduce((a,x)=>a+x.debt,0)}}
const Ctx=createContext()
export const useDB=()=>useContext(Ctx)
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))||f}catch{return f}}
const LBL={students:'O‘quvchi',teachers:'Ustoz',subjects:'Fan',groups:'Guruh',discounts:'Chegirma',payments:'To‘lov',expenses:'Xarajat'}
const desc=(d,k,r)=>k==='payments'?`${d.students.find(s=>s.id===r.studentId)?.name||'—'}, ${monthLabel(r.month)}, ${formatMoney(r.amount)}`:k==='expenses'?`${r.category}, ${monthLabel(r.month)}, ${formatMoney(r.amount)}`:(r.name||'—')
const API=import.meta.env.VITE_SUPABASE_URL||'https://onzagsuhjwgionxfmzec.supabase.co',AKEY=import.meta.env.VITE_SUPABASE_ANON_KEY||'sb_publishable_wDokicp1CA-9GtxMX25JAQ_qkRyCaTr',remote=!!(API&&AKEY)
// Yangi (sb_publishable_...) kalit faqat apikey sarlavhasida yuboriladi; eski (eyJ...) kalit Authorization’da ham
const HDR={apikey:AKEY,...(String(AKEY).startsWith('eyJ')?{Authorization:`Bearer ${AKEY}`}:{}),'Content-Type':'application/json'}
const pull=async()=>{const r=await fetch(`${API}/rest/v1/app_data?id=eq.1&select=data`,{headers:HDR});if(!r.ok)throw new Error('pull');const j=await r.json();return j[0]?.data||null}
const push=async data=>{const r=await fetch(`${API}/rest/v1/app_data`,{method:'POST',headers:{...HDR,Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({id:1,data})});if(!r.ok)throw new Error('push')}
const fill=d=>({expenses:[],audit:[],...d})
export function Provider({children}){
 const [db,setDb]=useState(()=>fill(read(KEY,seed()))),[ready,setReady]=useState(!remote),[user,setUser]=useState(()=>read(UKEY,null)),[toast,setToast]=useState(''),[offline,setOffline]=useState(false)
 const busy=useRef(false)
 const notify=m=>{setToast(m);setTimeout(()=>setToast(''),2500)}
 useEffect(()=>{try{localStorage.setItem(KEY,JSON.stringify(db))}catch{}},[db])
 // Server bilan sinxronlash: har 8 soniyada va oynaga qaytganda
 useEffect(()=>{if(!remote)return;let dead=false
  const sync=async first=>{if(busy.current)return;try{const r=await pull();if(dead)return
   if(r){const n=fill(r);setDb(o=>JSON.stringify(o)===JSON.stringify(n)?o:n)}else if(first){await push(fill(read(KEY,seed())))}
   setOffline(false);setReady(true)}catch{if(!dead){setOffline(true);setReady(true)}}}
  sync(true);const iv=setInterval(()=>sync(false),8000),f=()=>sync(false);window.addEventListener('focus',f)
  return()=>{dead=true;clearInterval(iv);window.removeEventListener('focus',f)}},[])
 // Har bir o‘zgarish: avval ekranda, so‘ng eng yangi ma’lumot ustiga qo‘llanib, serverga yoziladi
 const mutate=async(fn,msg)=>{busy.current=true
  try{setDb(o=>fn(o));const cur=remote?fill((await pull())||db):db;const next=fn(cur);setDb(next);if(remote)await push(next);msg&&notify(msg)}
  catch{notify('Server bilan aloqa yo‘q. O‘zgarish saqlanmadi, qayta urinib ko‘ring')}
  finally{busy.current=false}}
 const log=(d,action,k,text)=>[{id:uid(),time:new Date().toISOString(),user:user?.name||'—',action,entity:LBL[k]||k,text},...(d.audit||[])].slice(0,1000)
 const save=(k,row)=>mutate(d=>{const old=d[k].find(x=>x.id===row.id);const saved=old?row:{...row,id:uid()}
  return {...d,[k]:old?d[k].map(x=>x.id===row.id?row:x):[...d[k],saved],audit:log(d,old?'O‘zgartirildi':'Qo‘shildi',k,old?`${desc(d,k,old)} → ${desc(d,k,row)}`:desc(d,k,row))}},t.messages.saved)
 const remove=(k,id)=>mutate(d=>{const old=d[k].find(x=>x.id===id);return {...d,[k]:d[k].filter(x=>x.id!==id),audit:log(d,'O‘chirildi',k,old?desc(d,k,old):'—')}},t.messages.deleted)
 const update=(fn,msg)=>mutate(fn,msg)
 const login=async(l,p)=>{const n=l.trim().toLowerCase();let d=db;if(remote){try{d=fill((await pull())||db)}catch{}}
  let u=null
  if(n===ADMIN.login.toLowerCase()&&p===(d.adminPassword||ADMIN.password)){const {password,...a}=ADMIN;u=a}
  else{const tc=d.teachers.find(x=>x.login&&x.login.toLowerCase()===n&&x.password===p);if(tc)u={role:'teacher',teacherId:tc.id,name:tc.name,login:tc.login}}
  if(!u)return false;setDb(d);localStorage.setItem(UKEY,JSON.stringify(u));setUser(u);return true}
 const logout=()=>{localStorage.removeItem(UKEY);setUser(null)}
 const changePassword=(oldP,newP)=>{
  if(user.role==='admin'){if(oldP!==(db.adminPassword||ADMIN.password))return false;mutate(d=>({...d,adminPassword:newP}),t.messages.updated)}
  else{const tc=db.teachers.find(x=>x.id===user.teacherId);if(!tc||tc.password!==oldP)return false;mutate(d=>({...d,teachers:d.teachers.map(x=>x.id===tc.id?{...x,password:newP}:x)}),t.messages.updated)}
  return true}
 const reset=()=>mutate(()=>fill(seed()),t.messages.updated)
 const isT=user?.role==='teacher'
 const groups=isT?db.groups.filter(g=>g.teacherId===user.teacherId):db.groups
 const students=isT?db.students.filter(s=>groups.some(g=>g.id===s.groupId)):db.students
 return <Ctx.Provider value={{db,user,save,remove,update,login,logout,reset,changePassword,groups,students}}>{ready?children:<div className="login"><p>{t.app.loading}</p></div>}{toast&&<div className="toast">{toast}</div>}{offline&&<div className="toast" style={{left:22,right:'auto',background:'#ef4444',color:'#fff'}}>Server bilan aloqa yo‘q</div>}</Ctx.Provider>}
