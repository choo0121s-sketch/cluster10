// 인건비 시험용 가짜 엑셀 만들기. 실제 MWS와 칸 배치·계산 방식만 같고, 이름·금액·매장 수치는 모두 지어낸 값이다.
import vm from 'node:vm';import {readFile} from 'node:fs/promises';
const ctx={Buffer,Uint8Array,ArrayBuffer,TextDecoder,TextEncoder,console,Intl,Date,structuredClone};vm.createContext(ctx);
for(const f of ['vendor/xlsx.full.min.js','src/domain.js','src/labor.js','src/labor-import.js'])vm.runInContext(await readFile(new URL('../'+f,import.meta.url),'utf8'),ctx);
export const X=ctx.XLSX,D=ctx.ClusterDomain,L=ctx.ClusterLabor,I=ctx.ClusterLaborImport;
const C=s=>[...s].reduce((a,c)=>a*26+c.charCodeAt(0)-64,0)-1,serial=d=>Math.round((Date.parse(d+'T00:00:00Z')-Date.UTC(1899,11,30))/864e5);
// staff: {role,pay,join,leave,blank:[일],mark:{일:표시},off:요일0-6} / ar: {hours:{일:시간}|fn,join,leave}
export function sheet({code='',name='',month,budget,rate,target,sales,staff=[],ar=[],shut=[],c10,year,error,empty,p22,ends}){
 const ws={},set=(a,v,t)=>{if(v===undefined||v===null)return;ws[a]=t?{t,v}:{t:typeof v==='number'?'n':'s',v};},at=(c,r,v)=>set(X.utils.encode_col(c)+r,v);const n=D.days(month),ds=D.dates(month),dd=d=>serial((year||month.slice(0,4))+d.slice(4));
 set('H4',code||'매장코드');set('H5',name);set('M5','지역');set('Q4','월 시작일');set('R4',dd(ds[0]));set('Q5','월 마감일');set('R5',ends?serial(ends):dd(ds.at(-1)));set('Q6','매출 목표');set('R6',target);set('H8','월');set('I8','일자');set('H10',+month.slice(5));
 set('A8','인건비 월 목표 ');for(const [a,v]of [['A9','구분 '],['B9','목표'],['C9','계획'],['D9','차이'],['E9','비고'],['A10','인건비'],['A11','인건비율']])set(a,v);
 for(const [a,v]of [['H13','구분'],['I13','신성'],['L13','소계'],['M13','도급'],['Q13','소계'],['R13','합계'],['I14','점장'],['J14','부점장'],['K14','파트너'],['M14','점장'],['N14','부점장'],['O14','스태프'],['P14','AR'],['H15','인원'],['H16','인건비']])set(a,v);
 for(const [a,v]of [['H20','날짜'],['I20','요일'],['J20','판매액'],['M20','가용'],['O20','인건비'],['R20','인건비율'],['J21','목표'],['K21','실적'],['L21','달성율'],['M21','인원 '],['N21','인시'],['O21','목표'],['P21','실적'],['Q21','차이'],['R21','실적'],['S21','차이'],['H22','총합']])set(a,v);
 for(const r of [4,38]){for(const [a,v]of [['AA','이름'],['AB','소속'],['AC','직책'],['AD','직급'],['AE','입사일'],['AF','퇴사일'],['AG','日 인시'],['AH','근무일수'],['AK','급여'],['AU','인건비 총계']])set(a+r,v);ds.forEach((d,i)=>at(C('AZ')+i,r,dd(d)));}
 const cost=ds.map(()=>0),hours=ds.map(()=>0),avail=ds.map(()=>0);let sum=0;const count={own:0,contract:0};
 staff.forEach((p,i)=>{const r=7+i,join=p.join||'2024-03-04',a=ds.filter(d=>d>=join&&(!p.leave||d<=p.leave)).length,total=p.total??Math.round(p.pay*a/n);sum+=total;/점장|파트너/.test(p.role)?count.own++:count.contract++;
  set('AA'+r,'가짜직원'+(i+1));set('AB'+r,'가상');set('AC'+r,p.role);set('AE'+r,serial(join));if(p.leave)set('AF'+r,serial(p.leave));set('AH'+r,a);set('AU'+r,total);
  ds.forEach((d,j)=>{const day=j+1,w=new Date(d+'T00:00:00Z').getUTCDay();if(shut.includes(day)||(p.blank||[]).includes(day)||d<join&&!p.early)return;if(p.leave&&d>p.leave&&!p.over)return;const m=p.mark?.[day]||([p.off??(i%5)+1,((p.off??(i%5)+1)+3)%7].includes(w)?'개인휴무':['오전','중간','오후'][i%3]);at(C('AZ')+j,r,m);cost[j]+=a?total/a:0;avail[j]++;if(!/휴무/.test(m))hours[j]+=8;});});
 let arN=0;ar.forEach((p,i)=>{const r=41+i,h=ds.map((d,j)=>typeof p.hours==='function'?p.hours(j+1,d):p.hours?.[j+1]);const H=h.filter(x=>x!==undefined&&x!==null),total=H.reduce((a,x)=>a+(typeof x==='number'?x:0),0)*(p.wage||12000);sum+=total;arN++;set('AA'+r,'가짜알바'+(i+1));set('AC'+r,'아르바이트');set('AE'+r,serial(p.join||'2026-01-05'));if(p.leave)set('AF'+r,serial(p.leave));set('AH'+r,H.length);set('AU'+r,total);h.forEach((x,j)=>{if(x===undefined||x===null)return;at(C('AZ')+j,r,x);cost[j]+=H.length?total/H.length:0;avail[j]++;hours[j]+=typeof x==='number'?x:0;});});
 set('L15',count.own);set('M15',0);set('N15',0);set('O15',count.contract);set('P15',arN);set('Q15',count.contract+arN);set('R15',count.own+count.contract+arN);
 const plan=c10??sum;set('B10',Math.round(budget));set('C10',plan);set('B11',rate);set('C11',target?plan/(target/1.1):0);
 ds.forEach((d,j)=>{const r=23+j;set('H'+r,dd(d));set('J'+r,sales?sales[j]:j<n-1?Math.round(target/n):target-Math.round(target/n)*(n-1));set('M'+r,avail[j]);set('N'+r,hours[j]);set('O'+r,budget/n);if(empty?.includes(j+1))return;if(error?.includes(j+1)){ws['P'+r]={t:'e',v:42};return;}set('P'+r,cost[j]);});
 // 짧은 달은 아래 줄이 다음 달 날짜로 이어진다(원본 양식과 같음)
 for(let j=n;j<31;j++){const r=23+j;set('H'+r,dd(ds.at(-1))+j-n+1);set('P'+r,0);ws['M'+r]={t:'e',v:42};}
 set('J22',target);set('N22',hours.reduce((a,b)=>a+b,0));set('P22',p22??cost.reduce((a,b)=>a+b,0));ws['!ref']='A1:GG120';return {ws,cost,hours,sum:cost.reduce((a,b)=>a+b,0),plan};}
// 12개월 시트가 모두 있는 통합 문서. months에 넣은 달만 자세히 채우고 나머지는 빈 양식으로 둔다.
export function workbook(list,{active}={}){const wb=X.utils.book_new(),by=new Map(list.map(o=>[+o.month.slice(5),o])),y=list[0].month.slice(0,4);X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet([['연간 계획(가짜)']]),'연간 ');
 for(let m=1;m<=12;m++){const o=by.get(m)||{month:y+'-'+String(m).padStart(2,'0'),budget:1,rate:.1,target:0,code:'',name:list[0].name};X.utils.book_append_sheet(wb,sheet(o).ws,m+'월');X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet([['AR']]),'AR'+m+'월');}
 X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet([['작성가이드']]),'작성가이드');if(active)wb.Workbook={Views:[{activeTab:active}]};return new Uint8Array(X.write(wb,{type:'array',bookType:'xlsx',compression:true}));}
export function hqFile(rows,{title='공지',shift=0,extra=20,name='본사 가용인건비'}={}){const pad=Array(shift).fill(null),a=[[...pad,null,name],[],[...pad,null,'매장코드','매장명','가용인건비','인건비율'],...rows.map(r=>[...pad,null,r.code,r.name,r.budget,r.rate])];for(let i=0;i<extra;i++)a.push([...pad,null,'MZX'+String(100+i),'다른 매장'+i,30000000+i,0.15]);const wb=X.utils.book_new();X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet(a),title);return new Uint8Array(X.write(wb,{type:'array',bookType:'xlsx'}));}
export const team=(k=1)=>[{role:'점장',pay:3600000*k},{role:'부점장',pay:3000000*k},{role:'파트너',pay:2800000*k},{role:'스태프',pay:2600000*k},{role:'스태프',pay:2600000*k}];
export const part=(n=2,h=5)=>Array.from({length:n},()=>({hours:(d,s)=>[0,6].includes(new Date(s+'T00:00:00Z').getUTCDay())?h:undefined}));
