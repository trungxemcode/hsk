const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'..'),file=path.join(root,'src/modules/practice/hsk3-examples.js');
const selector=require(file);
const read=name=>JSON.parse(fs.readFileSync(path.join(root,'content/data',name+'.js'),'utf8').split(/=(.*)/s)[1].trim().replace(/;$/,''));
const freq=new Map(),levels=new Map();
read('wordFrequency').tiers.forEach((s,i)=>s.split(' ').forEach(t=>freq.set(t,i+1)));
for(const {han,hsk} of read('words')){
 const t=han.split(/[ （(…]/)[0];
 if(t)levels.set(t,Math.min(levels.get(t)||9,+hsk));
}
for(const t of '一二三四五六七八九十年月日号点分个天里上下中前后到得地的了着过吗吧呢啊呀很真太不没在是有和也都又还就再才让给把被对从向比跟离为去要能会想来好大小多少长新老看听说读写吃喝做买玩坐开走跑回家人谁我你他她它们每这那儿子男女爸妈哥姐弟妹小王李张明白红可爱高快几岁块钱次只本条件杯张位双头门学校车水饭菜店路外边早晚间半小时候今天气热冷雨雪风花狗猫坏忙错累饿渴病笑问叫找住穿用带洗打完懂见起床进出站等送到课第哪么样')
 if(!levels.has(t))levels.set(t,2);
// Everyday compounds missing from the frequency table. Count against the new-word budget.
const familiar=new Set('小狗 外套 填写 课文 戒烟 花香 跨过 快点 利弊 眨眼 两倍 大风 停车 高楼 健身房 铃声 青色 店员 退后 穿着 闻到 轻轻 睡 步 报警 过马路 上车 下车 下班 上班 回家 早餐 晚餐 手机号 走路 眼睛 家人 进门 关门 开门 窗户'.split(' '));
const advancedCommon=new Set('税金 水滴 堆满 划船 飘动 障碍物 人事部门 升职 逃离 退还 小鸟 闯入 喷嚏 洗手 奖项 花丛 记忆力 沙哑 梳理 无条件 亲吻 请勿 专业性 硬币 整夜 草药 火势 染上 店主 店家 举起 小偷 样本 工作量 穿衣 进水 药片 散落 把门 研究者 金融市场 致谢 小包 小桥 连锁店 清白 花草 接种 逼真 废水 譬如说 弱小 树梢 午餐 水利工程 强壮 画画 即兴 心胸 晚霞 沿海地区 鸟儿 揭穿 大笔 品味 税款 求生 有志 住宅区 坠落'.split(' '));
const grammar=[
 [3,/虽然.*但是|不但.*而且|只有.*才|被.+[了过]|把.+[了好完]/],
 [4,/即使.*也|尽管.*还|既然.*就|无论.*都|之所以|竟然|如此/],
 [5,/与其.*不如|宁可.*也|除非.*否则|非.+不可|以便|以免|由此可见/],
 [6,/尚且|何况|岂能|倘若|莫非|毋庸|无非|不言而喻/]
];
function grade(key,cn){
 const [id,h]=key.split('|'),l=+id,target=h.split(/[ （(…]/)[0];
 const runs=cn.match(/[一-龥0-9]+/g)||[],size=runs.join('').length;
 const why=[],novel=new Set();
 if(!size||size>[0,9,11,12,15,18,21][l]||runs.length>3)why.push('length');
 for(const [min,re] of grammar)if(l<min&&re.test(cn))why.push('grammar:'+min);
 for(const run of runs)for(let i=0;i<run.length;){
  if(target&&run.startsWith(target,i)){i+=target.length;continue;}
  const next=run.indexOf(target,i+1);
  let j=Math.min(next<0?run.length:next,i+8);
  while(j>i+1&&!levels.has(run.slice(i,j))&&!freq.has(run.slice(i,j))&&!familiar.has(run.slice(i,j)))j--;
  const t=run.slice(i,j);i=j;
  if(t===target||/^\d+$/.test(t))continue;
  const rank=levels.get(t),tier=freq.get(t)||0;
  if(/璀璨|绚烂|斑斓|缤纷|熠熠/.test(t)||rank>l+1||(!rank&&!(l>=4&&familiar.has(t))&&!(l>=5&&advancedCommon.has(t))&&tier<(l>=5?5:10)))why.push('rare:'+t);
  if(rank<=l||(!rank&&tier>=17&&l>=4))continue;
  if(!rank||rank>l)novel.add(t);
  if(rank>l&&tier&&tier<4)why.push('frequency:'+t);
 }
 if(novel.size>[0,0,1,1,2,2,3][l])why.push('new:'+Array.from(novel).join('/'));
 return {why,score:novel.size*30+size};
}
function audit(write=false,report=false){
 const graded={},rows=[],entries=read('checkedPracticeExamples').entries;
 for(const [key,{examples}] of Object.entries(entries)){
  const manual=selector.added[key]||[],fixed=selector.approved[key]||[];
  const candidates=[...manual,...examples].map(e=>({e,...grade(key,e.cn)}));
  const chosen=candidates.filter(({e,why})=>!manual.includes(e)&&!why.length&&!selector.approved[key]&&!key.startsWith('3|')).sort((a,b)=>a.score-b.score);
  if(chosen.length)graded[key]=chosen.map(x=>x.e.cn);
  for(const x of candidates){
   const {e,why}=x,curated=manual.includes(e)||fixed.includes(e.cn);
   const active=curated||chosen.includes(x);
   if(active)assert.ok(e.vi&&e.pin&&e.cn,key);
   if(report)rows.push({key,cn:e.cn,pin:e.pin,vi:e.vi,active,curated,flags:why,aiReview:'pending'});
  }
 }
 if(report)fs.writeFileSync(report,rows.map(x=>JSON.stringify(x)).join('\n')+'\n');
 if(write){
  const data=JSON.stringify(graded).replaceAll('],"','],\n"');
  fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace(/const graded=.*?;\n function createSelector/s,()=> 'const graded='+data+';\n function createSelector'));
 }else assert.deepEqual(JSON.stringify(selector.graded),JSON.stringify(graded),'Run node tools/audit-study.cjs --write and review changes');
}
if(require.main===module)audit(process.argv.includes('--write'),process.argv.find(x=>x.endsWith('.jsonl')));
module.exports={grade,audit};
