(function(root){'use strict';
const skills=['Nghe','Đọc','Viết','Từ vựng','Ngữ pháp'];
const scenes={book:'Người đọc sách',water:'Người uống nước',rice:'Người ăn cơm',sleep:'Người ngủ',doctor:'Bác sĩ',bike:'Người đi xe đạp'};
function optionText(q,value){return q.images?(scenes[value]||String(value||'')):String(value||'');}
function answer(q,value){if(q.tokens&&Array.isArray(value))return value.map(i=>q.tokens[i]||'').join('');if(q.options&&Number.isInteger(value))return optionText(q,q.options[value]);return typeof value==='object'?String(value?.text||''):String(value??'');}
function sample(q,value,correct,meta={}){return {id:String(meta.id||q.id),hsk:Number(meta.hsk||q.level),lesson:meta.lesson||'',learnerTitle:typeof value==='object'?String(value?.title||'').slice(0,200):'',sourceTitle:String(q.title||'').slice(0,200),skill:skills.includes(meta.skill||q.skill)?meta.skill||q.skill:'Ngữ pháp',prompt:String(q.prompt||'').slice(0,1200),source:String(q.passage||q.audio||'').slice(0,2500),answer:answer(q,value).slice(0,3000),expected:String(q.tokens?q.accepted?.[0]:q.options?q.options[q.answer]:q.answer||'').slice(0,1200),explanation:String(q.explanation||'').slice(0,1000),keywords:(q.keywords||[]).slice(0,8),pattern:q.pattern||'',rubric:(q.rubric||[]).slice(0,6),points:(q.points||[]).slice(0,8),model:String(q.model||q.models?.join(' ')||'').slice(0,2500),target:q.target||null,scene:q.scene||null,correct:typeof correct==='boolean'?correct:null,writing:q.format==='writing'||meta.writing===true,time:Date.now()};}
function stats(samples){return skills.map(skill=>{const rows=samples.filter(s=>s.skill===skill&&!s.writing&&typeof s.correct==='boolean');return {skill,attempts:rows.length,correct:rows.filter(s=>s.correct).length,distinct:new Set(rows.map(s=>s.id)).size};}).filter(x=>x.attempts);}
const VISUAL_SUMMARY_KEY='hsk-question-visual-summary-v1'; function readVisualSummary(id){if(!id||typeof localStorage==='undefined')return '';try{const store=JSON.parse(localStorage.getItem(VISUAL_SUMMARY_KEY)||'{}');return typeof store[id]==='string'?store[id].slice(0,900):'';}catch{return '';}} function saveVisualSummary(id,text){if(!id||!text||typeof localStorage==='undefined')return false;try{const store=JSON.parse(localStorage.getItem(VISUAL_SUMMARY_KEY)||'{}');store[String(id)]=String(text).slice(0,900);localStorage.setItem(VISUAL_SUMMARY_KEY,JSON.stringify(store));return true;}catch{return false;}}
function normalizedQuote(value){return String(value??'').normalize('NFKC').replace(/[\s"“”'‘’「」『』]/gu,'').replace(/[，]/g,',').replace(/[。]/g,'.').replace(/[！]/g,'!').replace(/[？]/g,'?').replace(/[；]/g,';').replace(/[：]/g,':').replace(/[（）]/gu,m=>m==='（'?'(' : ')');}
function verifyAndExtractOriginalQuote(userSubmission,aiQuotedSnippet){const source=String(userSubmission??''),quote=String(aiQuotedSnippet??'').trim();if(!source||!quote)return null;if(source.includes(quote))return quote;const normalizedSource=normalizedQuote(source),normalizedQuoteText=normalizedQuote(quote);if(normalizedQuoteText.length<2)return null;const index=normalizedSource.indexOf(normalizedQuoteText);if(index<0)return null;let rawIndex=0,start=-1,end=-1;for(let i=0;i<source.length;i++){if(/[\s"“”'‘’「」]/u.test(source[i]))continue;if(rawIndex===index)start=i;if(rawIndex===index+normalizedQuoteText.length-1){end=i;break;}rawIndex++;}return start>=0&&end>=start?source.slice(start,end+1):null;}
function normalizeNewlines(s){return typeof s==='string'?s.replace(/\\\\|\\r\\n|\\n|\\r|\\t/g,m=>m==='\\\\'?'\\\\':m==='\\t'?' ':m==='\\r'?'':'\n').replace(/\r\n?/g,'\n'):'';}
function parse(text,samples){
 if(typeof text!=='string'||!text.trim()||text.length>5000)throw Error('AI chưa trả nhận xét đầy đủ. Hãy thử lại.');
 const cleaned=text.trim().replace(/^```(?:json)?\s*/,'').replace(/\s*```$/,'');let r;
 const candidates=[cleaned],fence=text.match(/```(?:json)?\s*([\s\S]*?)```/i);if(fence)candidates.push(fence[1]);const first=cleaned.indexOf('{'),last=cleaned.lastIndexOf('}');if(first>=0&&last>first)candidates.push(cleaned.slice(first,last+1));
 for(const candidate of candidates){try{r=JSON.parse(candidate);break;}catch{}}
 if(typeof r==='string')return parse(r,samples);
 if(r&&typeof r.answer==='string'&&!r.summary)return parse(r.answer,samples);
 if(r===undefined){if(/^[{\[]/.test(cleaned)||/"summary"\s*:/.test(cleaned))throw Error('AI chưa trả nhận xét đúng định dạng. Hãy thử lại.');return {summary:normalizeNewlines(cleaned),score:null,weaknesses:[],corrections:[],format:'text'};}
 if(r&&typeof r==='object'&&!Array.isArray(r))r={score:null,weaknesses:[],corrections:[],...r};
const str=(v,n)=>typeof v==='string'&&v.trim()&&v.length<=n,ids=new Map(samples.map(s=>[s.id,s]));
if(!r||!str(r.summary,900)||!Array.isArray(r.weaknesses)||r.weaknesses.length>3||!Array.isArray(r.corrections)||r.corrections.length>3||!(r.score===null||Number.isFinite(r.score)&&r.score>=0&&r.score<=10))throw Error('Nhận xét AI chưa hợp lệ. Hãy thử lại.');
for(const w of r.weaknesses)if(!skills.includes(w.skill)||!ids.has(w.id)||!str(w.evidence,400)||!str(w.advice,500))throw Error('AI chưa dẫn chứng được điểm cần cải thiện. Hãy thử lại.');
for(const c of r.corrections){if(!ids.has(c.id)||!str(c.original,500)||!verifyAndExtractOriginalQuote(ids.get(c.id).answer,c.original)||!str(c.corrected,700)||!str(c.why,500))throw Error('AI chưa trích đúng câu trả lời để sửa. Hãy thử lại.');}
if(!samples.some(s=>s.writing))r.score=null;
return {summary:normalizeNewlines(r.summary),score:r.score,weaknesses:r.weaknesses.map(w=>({...w,evidence:normalizeNewlines(w.evidence),advice:normalizeNewlines(w.advice)})),corrections:r.corrections.map(c=>({...c,why:normalizeNewlines(c.why)}))};}
function contextualSample(q,value,correct,meta){const row=sample(q,value,correct,meta);row.type=q.type||q.format||'';row.imageOnly=q.imageOnly===true;row.visualContext=String(q.visualSummary||q.imageCaption||q.imageAlt||readVisualSummary(q.id)).slice(0,900)||null;row.sourceRef=q.sourceRef?{code:q.sourceRef.code,number:q.sourceRef.number}:undefined;if(q.images){row.expected=optionText(q,q.options[q.answer]);row.options=q.options.map(v=>optionText(q,v));}return row;}
function buildWrongAnswerPrompt(spec={}){
 const rawHsk=Number(spec.hsk),hsk=Number.isFinite(rawHsk)&&rawHsk>=1&&rawHsk<=6?Math.round(rawHsk):3;
 const skill=String(spec.skill||'Đọc').slice(0,60);
 const allOptions=(Array.isArray(spec.options)?spec.options:[]).slice(0,8).map((o,idx)=>({
  option:String(o?.label||o?.value||String.fromCharCode(65+idx)).slice(0,20),
  text:String(o?.text||'').slice(0,500),
  status:o?.isCorrect?'Đáp án đúng':(o?.isUserChoice||o?.isSelected?'Bạn đã chọn (sai)':'Phương án khác'),
  ...(o?.note?{note:String(o.note).slice(0,300)}:{})
 }));
 const words=(Array.isArray(spec.words)?spec.words:[]).slice(0,12).map(w=>({han:String(w?.han||'').slice(0,40),pin:String(w?.pin||'').slice(0,80),mean:String(w?.mean||'').slice(0,160)})).filter(w=>w.han);
 const images=(Array.isArray(spec.images)?spec.images:[]).slice(0,10).map((image,i)=>({label:String(image?.label||'Hình '+(i+1)).slice(0,90),...(image?.src?{src:String(image.src)}:{}),...(image?.mimeType&&image?.data?{mimeType:image.mimeType,data:image.data}:{}),...(typeof image?.load==='function'?{load:image.load}:{}),...(image?.svg?{svg:image.svg}:{})}));
 const lesson={id:'wrong-explain-'+String(spec.id||'q').replace(/^(?:placement-|open-dictionary)/,'q-').slice(0,80),title:String(spec.sourceName||spec.title||('Giải thích câu sai HSK '+hsk)).slice(0,160),hsk,words,content:{mode:'wrong-answer-explanation',skill,question:String(spec.questionPrompt||spec.prompt||'').slice(0,1200),context:String(spec.contextText||spec.context||'').slice(0,1800),transcript:String(spec.transcriptText||spec.transcript||'').slice(0,1800),userWrongAnswer:String(spec.userAnswer||'Chưa chọn đáp án').slice(0,500),correctAnswer:String(spec.correctAnswer||'').slice(0,500),allOptions,referenceExplanation:String(spec.explanation||'').slice(0,800),imageLabels:images.map(x=>x.label)} };
 // The Worker owns one authoritative explanation rubric. A listening question
 // changes only the source material (provided transcript, never audio/ASR).
 const initialQuestion='Giải thích câu sai: dùng đề bài hoặc transcript đã có, dịch nghĩa, nêu đáp án đúng, phân tích từng phương án A, B, C, D (hay mọi phương án thực tế), rồi chỉ ra mấu chốt. Phân tích hình gốc nếu được gửi. Không tự nghe lại audio hay bịa phương án.';
 return {hsk,lesson,images,initialQuestion};
}

const api={skills,answer,sample:contextualSample,stats,parse,normalizeNewlines,verifyAndExtractOriginalQuote,buildWrongAnswerPrompt,readVisualSummary,saveVisualSummary};root.HSKAICoachCore=api;if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
