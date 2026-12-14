// 비식별 가상 핵심지표 엑셀(본사 양식과 같은 머리행·시트 이름 구조). 실제 매장 실적이 아닌 계산용 숫자만 넣는다.
import X from './xlsx.mjs';
const CODES=['MBL019','MCL034','MBL024','MCL047','MCL052','MBM021','MCM029','MCM035','MCM018','MCM020','MBM030'];
export const plus=(d,n)=>{const t=new Date(d+'T00:00:00Z');t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10);};
// 시트 이름: 'M월D일주(회계연도)'. 2025-12-29 시작 주는 회계연도 2026으로 적는 경우를 흉내 낸다.
export function sheetName(week,fiscal){const [y,m,d]=week.split('-').map(Number);return m+'월'+d+'일주('+(fiscal||y)+')';}
// value(code,week,i) => {actual,units,transactions[,code,name]} | 배열(같은 매장 여러 행) | null(행 없음) ; 셀에 '' 를 넣으면 공란
export function workbook(weeks,value,{extra=[],monthly=true,fiscal={}}={}){const wb=X.utils.book_new();
 const sheet=(week,i)=>{const rows=[['매장코드','매장명','구분','판매'],['','','','판매수량','판매금액','구매건수']];const list=[];for(const code of [...CODES,'ZZZ999'])  {const v=code==='ZZZ999'?{actual:1000,units:10,transactions:5}:value(code,week,i);if(v)for(const x of [].concat(v))list.push(['code' in x?x.code:code,x.name||code+' 가상',null,x.units,x.actual,x.transactions]);}
  const sum=k=>list.reduce((a,r)=>a+(typeof r[k]==='number'?r[k]:0),0);rows.push(['합계','',null,sum(3),sum(4),sum(5)]);rows.push(...list);return X.utils.aoa_to_sheet(rows);};
 weeks.forEach((w,i)=>X.utils.book_append_sheet(wb,sheet(w,i),sheetName(w,fiscal[w])));
 for(const [name,w,i] of extra)X.utils.book_append_sheet(wb,sheet(w,i),name);
 if(monthly){const last=weeks.at(-1);X.utils.book_append_sheet(wb,sheet(last,0),(+last.slice(5,7))+'월('+last.slice(0,4)+')');}
 return new Uint8Array(X.write(wb,{type:'array',bookType:'xlsx'}));}
export {CODES,X};
