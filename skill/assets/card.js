// Fills a card page from window.PAYLOAD and window.PHOTO, which render_card.mjs sets. Shared by every design.
addEventListener("error",e=>window.CARD_ERROR=e.message);
const P=window.PAYLOAD,$=(i,t)=>{const e=document.getElementById(i);if(e)e.textContent=t},inr=n=>Math.round(n).toLocaleString("en-IN");
$("year",P.year);$("chip","WRAPPED / "+String(P.year).slice(2));$("persona",P.tag.name);$("total",inr(P.total_spent));
$("orders",P.order_count+" "+(P.order_count===1?"order":"orders"));$("pace",P.days_covered<60?(P.days_covered?P.days_covered+(P.days_covered===1?" day":" days")+", first to last":"all in one day"):P.orders_per_week+" a week"+(P.days_covered>300?", all year long":""));
const t=P.most_repeated,f=P.fastest_order,bm=P.monthly[P.busiest_month-1],n=(k,w)=>k===1?w:w+"s";
const S=t?["YOUR MOST ORDERED",t.name,t.orders+"×","orders"]:f?["YOUR FASTEST DELIVERY",f.product,f.minutes,n(f.minutes,"minute")]
 :["YOUR BUSIEST MONTH",new Date(2000,bm.m-1).toLocaleString("en",{month:"long"}),bm.orders,n(bm.orders,"order")];
["sk","sn","sc","su"].forEach((id,i)=>$(id,S[i]));
const ph=document.getElementById("photo");
if(t&&window.PHOTO){const i=new Image;i.src=window.PHOTO;ph.append(i)}else ph.textContent=S[1][0];
$("big","₹"+inr(P.biggest_order.amount));$("streak",P.longest_streak_days);$("sd",P.longest_streak_days===1?"day":"days");$("med",P.median_delivery??"—");
$("avg","₹"+inr(P.avg_order));$("late",P.late_night_orders);$("of","of "+P.order_count);$("day",P.busiest_weekday.slice(0,3));$("weekday",P.busiest_weekday);$("ipo",P.items_per_order);
if(P.late_night_orders==null){ // earlier years come without a time of day
 const l=document.getElementById("latelabel");l.innerText=l.dataset.alt;$("late",P.max_orders_one_day);$("of",n(P.max_orders_one_day,"order"));document.getElementById("moon")?.remove()}
else $("hour",(P.busiest_hour%12||12)+(P.busiest_hour<12?" am":" pm")+" · busiest hour");
const max=Math.max(...P.monthly.map(m=>m.spend));
P.monthly.forEach((m,i)=>{const d=document.createElement("div"),on=m.m===P.busiest_month;d.className="m"+(on?" on":"");
 if(on){const u=document.createElement("u");u.textContent="₹"+inr(m.spend);d.append(u)}
 const b=document.createElement("i");b.style.height=Math.max(6,Math.round((window.BAR_HEIGHT||94)*m.spend/max))+"px";const e=document.createElement("em");e.textContent="JFMAMJJASOND"[i];d.append(b,e);document.getElementById("bars").append(d)});
$("foot",P.year+" · "+P.order_count+(P.order_count===1?" ORDER":" ORDERS")+" LOGGED");
const art=(window.ART||[]).map(k=>{const i=new Image;i.src="art/"+k+".webp";return i.decode().catch(()=>window.CARD_ERROR="missing artwork: "+k)});
Promise.all([...art,document.fonts.ready,...[...document.images].map(i=>i.decode().catch(()=>0))]).then(()=>{
 for(const b of document.querySelectorAll(".fit")){const full=parseFloat(getComputedStyle(b).fontSize);let z=full;while(b.scrollWidth>b.clientWidth&&z>30){b.style.fontSize=--z+"px";b.style.height=full+"px";b.style.paddingTop=(full-z)*.8+"px"}} // long amounts shrink to fit
 window.CARD_READY=true});
