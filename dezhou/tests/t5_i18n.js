// T5 三语：键集合一致、占位符一致、英文无中日韩字符、繁体无简体专用字、语言探测用例、代码里用到的键都存在
// （含三语同时缺的 msg() 键）、界面代码不写死中文、繁体文案没有留成英文。
// 阳性对照: node tests/t5_i18n.js --mutate=simp | cjk | key | detect | twen | msgkey | msgnewkey | hardcjk | htmlcjk
const fs = require('fs');
const { loadI18n, mutation, ok, eq, done, HTML } = require('./load');
/* 改界面代码（不在 I18N 段里）的阳性对照 */
const PAGE_MUT = {
  msgkey: ["msg('bubble.fold')", "msg('bubble.folded')"],
  msgnewkey: ["msg('bubble.check')", "msg('nosuch.check')"],
  hardcjk: ["setText($('#idleText'), text);", "setText($('#idleText'), text || '请稍候');"],
  htmlcjk: ['<span id="idleText"></span>', '<span id="idleText">请稍候</span>'],
};
const pageMut = PAGE_MUT[mutation()];
const I18N = loadI18n(pageMut ? { [mutation()]: ['', ''] } : {
  simp: ["'act.fold': '蓋牌'", "'act.fold': '盖牌'"],
  cjk: ["'act.fold': 'Fold'", "'act.fold': 'Fold 弃'"],
  key: ["'act.check': 'Check', ", ''],
  detect: ["p === 'hk' || ", ''],
  twen: ["'act.fold': '蓋牌'", "'act.fold': 'Fold'"],
});
const { dict, detectLang, langs } = I18N;

const keys = Object.fromEntries(langs.map(l => [l, Object.keys(dict[l]).sort()]));
console.log('键数: ' + langs.map(l => l + '=' + keys[l].length).join('  '));
for (const l of langs) {
  const missing = keys['zh-CN'].filter(k => !(k in dict[l])), extra = keys[l].filter(k => !(k in dict['zh-CN']));
  eq([missing, extra], [[], []], l + ' 键集合与 zh-CN 一致');
  eq(keys[l].filter(k => !String(dict[l][k]).trim()), [], l + ' 无空文案');
}
const holders = s => (String(s).match(/\{\w+\}/g) || []).sort().join();
eq(keys['zh-CN'].filter(k => langs.some(l => dict[l][k] != null && holders(dict[l][k]) !== holders(dict['zh-CN'][k]))), [], '占位符一致');

const CJK = /[　-〿㐀-鿿豈-﫿＀-￯]/;
eq(Object.entries(dict.en).filter(([, v]) => CJK.test(v)).map(([k, v]) => k + '=' + v), [], 'en 无中日韩字符');

/* 简体专用字表（台港正体里不会出现的字形） */
const SIMP = new Set(('万与专业丛东丝两严丧个丰临为丽举么义乌乐乔习乡书买乱争亏亚产亩亲亵亿仅从仑仓仪们价众优伙会伞伟传伤伦伪伫体佣侠侣侥侦侧侨俩俪俭债倾偿储儿兑党兰关兴兹养兽冈册写军农冯决况冻净凉减凑凛凤凭凯击凿刍划刘则刚创删别刭刹刽刿剀剂剐剑剥剧劝办务动励劲劳势勋匀匮区医华协单卖卢卤卫却厂厅历厉压厌厕厢厦厨厩县参双发变叙叠叶号叹叽吓吕吗吨听启吴呕呖员呛呜咏咙咛咝响哑哒哓哔哕哗哙哜哝哟唛唠唢唤啧啬啭啮啴啸喷喽喾嗫嗳嘘嘤嘱噜嚣团园囱围囵国图圆圣圹场坏块坚坛坜坝坞坟坠垄垅垆垒垦垫垭垱垲埘埙埚堑堕墙壮声壳壶处备复够头夸夹夺奁奂奋奖奥妆妇妈妩妪妫姗娄娅娆娇娈娱娲娴婴婵婶媪嫒嫔嫱嬷孙学孪宁宝实宠审宪宫宽宾寝对寻导寿将尔尘尝尧尴尸尽层屃屉届属屡屦屿岁岂岖岗岘岙岚岛岭岿峄峡峣峤峥峦崂崃崄崭嵘嵝巅巩巯币帅师帏帐帘帜带帧帮帱帻帼幂并广庄庆庐庑库应庙庞废廪开异弃张弥弯弹强归当录彦彻径徕忆忏忧忾怀态怂怃怄怅怆怜总怼怿恋恳恶恸恹恺恻恼恽悦悫悬悭悯惊惧惨惩惫惬惭惮惯愠愤愦愿慑懑懒懔戆戋戏戗战戬户扑执扩扪扫扬扰抚抛抟抠抡抢护报担拟拢拣拥拦拧拨择挂挚挛挝挞挟挠挡挣挤挥捞损捡换捣据掳掴掷掸掺掼揽揿搀搁搂搅携摄摅摆摇摈摊撄撑撵撷撸撺擞攒敌敛数斋斓斩断无旧时旷旸昙昼显晋晒晓晔晕晖暂暧术机杀杂权条来杨杩杰极构枞枢枣枥枧枨枪枫枭柜柠栅标栈栉栊栋栌栎栏树栖样栾桠桡桢档桤桥桦桧桨桩梦梼梾检棂椁椟椠椤椭楼榄榇榈榉槚槛槟槠横樯樱橥橱橹橼檩欢欤欧歼殁殇残殒殓殚殡殴毁毂毕毙毡毵氇气氢氩氲汇汉污汤汹沟没沣沤沥沦沧沨沩沪泞泪泶泷泸泺泻泼泽泾洁洒洼浃浅浆浇浈浊测浍济浏浐浑浒浓浔涂涌涛涝涞涟涠涡涢涣涤润涧涨涩渊渌渍渎渐渑渔渖渗温湾湿溃溅溆滗滚滞滟滠满滢滤滥滦滨滩滪漤潆潇潋潍潜潴澜濑濒灏灭灯灵灾灿炀炉炖炜炝点炼炽烁烂烃烛烟烦烧烨烩烫烬热焕焖焘煅煳熘爱爷牍牦牵牺犊状犷犸犹狈狍狝狞独狭狮狯狰狱狲猃猎猕猡猪猫猬献獭玑玙玚玛玮环现玱玺珏珐珑珰珲琏琐琼瑶瑷璇璎瓒瓮瓯电画畅畴疖疗疟疠疡疬疮疯疱疴痈痉痒痖痨痪痫痴瘅瘆瘗瘘瘪瘫瘾瘿癞癣癫皑皱皲盏盐监盖盗盘眍眦眬睁睐睑瞆瞒瞩矫矶矾矿砀码砖砗砚砜砺砻砾础硁硅硕硖硗硙硚确硷碍碛碜碱碹磙礼祃祎祢祯祷祸禀禄禅离秃秆种积称秽秾稆税稣稳穑穷窃窍窑窜窝窥窦窭竖竞笃笋笔笕笺笼笾筑筚筛筜筝筹签简箓箦箧箨箩箪箫篑篓篮篱簖籁籴类籼粜粝粤粪粮糁糇紧絷纟纠纡红纣纤纥约级纨纩纪纫纬纭纮纯纰纱纲纳纴纵纶纷纸纹纺纻纼纽纾线绀绁绂练组绅细织终绉绊绋绌绍绎经绐绑绒结绔绕绖绗绘给绚绛络绝绞统绠绡绢绣绤绥绦继绨绩绪绫绬续绮绯绰绱绲绳维绵绶绷绸绹绺绻综绽绾绿缀缁缂缃缄缅缆缇缈缉缊缋缌缍缎缏缐缑缒缓缔缕编缗缘缙缚缛缜缝缞缟缠缡缢缣缤缥缦缧缨缩缪缫缬缭缮缯缰缱缲缳缴缵罂网罗罚罢罴羁羟羡翘翙翚耢耧耸耻聂聋职聍联聩聪肃肠肤肮肴肾肿胀胁胆胜胧胨胪胫胶脉脍脏脐脑脓脔脚脱脶脸腊腌腘腭腻腼腽腾膑臜舆舣舰舱舻艰艳艺节芈芗芜芦苁苇苈苋苌苍苎苏苘苹茎茏茑茔茕茧荆荐荙荚荛荜荞荟荠荡荣荤荥荦荧荨荩荪荫荬荭荮药莅莱莲莳莴莶获莸莹莺莼萚萝萤营萦萧萨葱蒇蒉蒋蒌蓝蓟蓠蓣蓥蓦蔷蔹蔺蔼蕲蕴薮藁藓虏虑虚虫虬虮虽虾虿蚀蚁蚂蚕蚝蚬蛊蛎蛏蛮蛰蛱蛲蛳蛴蜕蜗蜡蝇蝈蝉蝎蝼蝾螀螨蟏衅衔补衬衮袄袅袆袜袭袯装裆裈裢裣裤裥褛褴襁襕见观觃规觅视觇览觉觊觋觌觍觎觏觐觑觞触觯詟誉誊讠计订讣认讥讦讧讨让讪讫训议讯记讱讲讳讴讵讶讷许讹论讻讼讽设访诀证诂诃评诅识诇诈诉诊诋诌词诎诏诐译诒诓诔试诖诗诘诙诚诛诜话诞诟诠诡询诣诤该详诧诨诩诪诫诬语诮误诰诱诲诳说诵诶请诸诹诺读诼诽课诿谀谁谂调谄谅谆谇谈谊谋谌谍谎谏谐谑谒谓谔谕谖谗谘谙谚谛谜谝谞谟谠谡谢谣谤谥谦谧谨谩谪谫谬谭谮谯谰谱谲谳谴谵谶贝贞负贠贡财责贤败账货质贩贪贫贬购贮贯贰贱贲贳贴贵贶贷贸费贺贻贼贽贾贿赀赁赂赃资赅赆赇赈赉赊赋赌赍赎赏赐赑赒赓赔赕赖赗赘赙赚赛赜赝赞赟赠赡赢赣赪赵赶趋趱趸跃跄跞践跶跷跸跹跻踊踌踪踬踯蹑蹒蹰蹿躏躜躯车轧轨轩轪轫转轭轮软轰轱轲轳轴轵轶轷轸轹轺轻轼载轾轿辀辁辂较辄辅辆辇辈辉辊辋辌辍辎辏辐辑辒输辔辕辖辗辘辙辚辞辩辫边辽达迁过迈运还这进远违连迟迩迳迹适选逊递逦逻遗遥邓邝邬邮邹邺邻郏郐郑郓郦郧郸酝酦酱酽酾酿释鉴銮錾钆钇针钉钊钋钌钍钎钏钐钑钒钓钔钕钖钗钘钙钚钛钜钝钞钟钠钡钢钣钤钥钦钧钨钩钪钫钬钭钮钯钰钱钲钳钴钵钶钷钸钹钺钻钼钽钾钿铀铁铂铃铄铅铆铈铉铊铋铌铍铎铏铐铑铒铕铗铘铙铚铛铜铝铞铟铠铡铢铣铤铥铦铧铨铩铪铫铬铭铮铯铰铱铲铳铴铵银铷铸铹铺铻铼铽链铿销锁锂锃锄锅锆锇锈锉锊锋锌锍锎锏锐锑锒锓锔锕锖锗错锚锛锜锝锞锟锡锢锣锤锥锦锨锩锫锬锭键锯锰锱锲锳锴锵锶锷锸锹锺锻锼锽锾锿镀镁镂镃镄镅镆镇镈镉镊镋镌镍镎镏镐镑镒镓镔镕镖镗镘镙镚镛镜镝镞镟镠镡镢镣镤镥镦镧镨镩镪镫镬镭镮镯镰镱镲镳镴镵镶长门闩闪闫闬闭问闯闰闱闲闳间闵闶闷闸闹闺闻闼闽闾闿阀阁阂阃阄阅阆阇阈阉阊阋阌阍阎阏阐阑阒阓阔阕阖阗阘阙阚阛队阳阴阵阶际陆陇陈陉陕陧陨险随隐隶隽难雏雠雳雾霁霉霭靓静靥鞑鞒鞯鞲韦韧韨韩韪韫韬韵页顶顷顸项顺须顼顽顾顿颀颁颂颃预颅领颇颈颉颊颋颌颍颎颏颐频颒颓颔颕颖颗题颙颚颛颜额颞颟颠颡颢颤颥颦颧风飏飐飑飒飓飔飕飖飗飘飙飚飞飨餍饣饤饥饦饧饨饩饪饫饬饭饮饯饰饱饲饳饴饵饶饷饸饹饺饻饼饽饾饿馀馁馂馃馄馅馆馇馈馉馊馋馌馍馎馏馐馑馒馓馔馕马驭驮驯驰驱驲驳驴驵驶驷驸驹驺驻驼驽驾驿骀骁骂骃骄骅骆骇骈骉骊骋验骍骎骏骐骑骒骓骔骕骖骗骘骙骚骛骜骝骞骟骠骡骢骣骤骥骦骧髅髋髌鬓魇魉鱼鱿鲁鲂鲅鲆鲇鲈鲊鲋鲍鲎鲐鲑鲒鲔鲕鲖鲗鲘鲙鲚鲛鲜鲞鲟鲠鲡鲢鲣鲤鲥鲦鲧鲨鲩鲫鲭鲮鲰鲱鲲鲳鲵鲶鲷鲸鲻鲼鲽鳀鳃鳄鳅鳆鳇鳊鳋鳌鳍鳎鳏鳐鳓鳔鳕鳖鳗鳙鳛鳜鳝鳞鳟鳢鳣鸟鸠鸡鸢鸣鸥鸦鸨鸩鸪鸫鸬鸭鸮鸯鸰鸱鸲鸳鸵鸶鸷鸸鸹鸺鸽鸾鸿鹁鹂鹃鹄鹅鹆鹇鹈鹉鹊鹌鹎鹏鹑鹕鹗鹘鹚鹛鹜鹞鹣鹤鹦鹧鹨鹩鹪鹫鹬鹭鹰鹱鹳鹾麦麸黄黉黡黩黪黾鼋鼍鼗鼹齐齑齿龀龃龄龅龆龇龈龉龊龋龌龙龚龛龟着赢盖弃对机动战历画边赖钟').split(''));
const bad = [];
for (const [k, v] of Object.entries(dict['zh-TW'])) for (const ch of v) if (SIMP.has(ch)) bad.push(k + ':' + ch);
eq(bad, [], 'zh-TW 无简体专用字');
const tw = Object.values(dict['zh-TW']).join();
for (const w of ['葫蘆', '鐵支', '同花順', '皇家同花順', '三條', '兩對', '蓋牌', '過牌', '跟注', '加注', '全下', '籌碼', '底池', '邊池', '盲注', '莊家']) ok(tw.includes(w), 'zh-TW 应使用台港用词 ' + w);

/* 语言探测 */
const cases = [
  [['zh-CN'], 'zh-CN'], [['zh'], 'zh-CN'], [['zh-SG'], 'zh-CN'], [['zh-Hans-CN'], 'zh-CN'],
  [['zh-TW'], 'zh-TW'], [['zh-HK'], 'zh-TW'], [['zh-MO'], 'zh-TW'], [['zh-Hant'], 'zh-TW'], [['zh-Hant-CN'], 'zh-TW'], [['ZH_tw'], 'zh-TW'],
  [['en-US'], 'en'], [['en'], 'en'], [['ja-JP'], 'en'], [['fr', 'de'], 'en'], [[], 'en'], [[undefined, ''], 'en'],
  [['ja', 'zh-HK', 'en'], 'zh-TW'], [['en-GB', 'zh-CN'], 'en'], [['de', 'zh-CN', 'en'], 'zh-CN'],
];
for (const [inp, want] of cases) eq(detectLang(inp), want, '探测 ' + JSON.stringify(inp));
console.log('语言探测用例 ' + cases.length + ' 条');

/* 繁体（和简体）文案不能整条留成英文：有拉丁单词的条目必须同时有中文 */
for (const l of ['zh-CN', 'zh-TW']) eq(Object.entries(dict[l]).filter(([, v]) => /[A-Za-z]{2,}/.test(v.replace(/\{\w+\}/g, '')) && !/[㐀-鿿]/.test(v)).map(([k, v]) => k + '=' + v), [], l + ' 没有留成英文的条目');

/* 页面里用到的键都要存在 */
let html = fs.readFileSync(HTML, 'utf8').replace(/\r\n/g, '\n');
if (pageMut) {
  if (!html.includes(pageMut[0])) throw new Error('mutation target not found: ' + pageMut[0]);
  html = html.replace(pageMut[0], () => pageMut[1]);
  console.log('[阳性对照] 故意改坏页面: ' + mutation());
}

/* 取出 JS 里的字符串字面量（跳过注释与正则），带上它在源码里的位置 */
function literals(js) {
  const out = [];
  let i = 0, prev = '';
  while (i < js.length) {
    const c = js[i], d = js[i + 1];
    if (c === '/' && d === '/') { while (i < js.length && js[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { i = js.indexOf('*/', i + 2) + 2; continue; }
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      for (; j < js.length && js[j] !== c; j++) if (js[j] === '\\') j++;
      out.push({ q: c, s: js.slice(i + 1, j), at: i, end: j + 1 });
      i = j + 1; prev = c; continue;
    }
    if (c === '/' && (prev === '' || '(,=:[!&|?{};+-*%<>~^'.includes(prev))) {
      let j = i + 1, cls = false;
      for (; j < js.length && js[j] !== '\n'; j++) { const e = js[j]; if (e === '\\') { j++; continue; } if (e === '[') cls = true; else if (e === ']') cls = false; else if (e === '/' && !cls) break; }
      i = j + 1; prev = '/'; continue;
    }
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  return out;
}
const uiJs = html.slice(html.indexOf('/*==END I18N==*/'), html.lastIndexOf('</script>'));
const logicJs = html.slice(html.indexOf('/*==LOGIC==*/'), html.indexOf('/*==END LOGIC==*/'));
const uiLit = literals(uiJs), logicLit = literals(logicJs);
ok(uiLit.length > 600 && !uiLit.some(x => x.q !== '`' && x.s.includes('\n')), '字面量扫描正常 (' + uiLit.length + ')');

/* msg() / t() 的第一个参数里写到的键，三种语言里都要有（三语同时缺时“键集合一致”查不出来） */
const called = new Set();
for (const m of uiJs.matchAll(/(?<![\w.$])(?:msg|t)\(/g)) {
  let j = m.index + m[0].length, depth = 0;
  for (; j < uiJs.length; j++) {
    const c = uiJs[j];
    if (c === "'" || c === '"') { for (j++; j < uiJs.length && uiJs[j] !== c; j++) if (uiJs[j] === '\\') j++; continue; }
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) { if (!depth) break; depth--; }
    else if (c === ',' && !depth) break;
  }
  const arg = uiJs.slice(m.index + m[0].length, j);
  // 跳过比较值（=== 'x'）、拼接前缀（'rules.r' + i）和被取下标的字串（'shcd'[i]）
  for (const x of arg.matchAll(/(===?|!==?)?\s*'([^']*)'(?!\s*[+[])/g)) if (!x[1] && /^[a-zA-Z]\w*(\.\w+)*$/.test(x[2])) called.add(x[2]);
}
ok(called.size > 40, '应扫描到 msg()/t() 调用 (' + called.size + ')');
eq([...called].filter(k => !(k in dict['zh-CN'])), [], 'msg()/t() 写到的键三语里都有');
/* 经变量传给 t() 的键（如 askConfirm / 战绩格子）：凡是带字典前缀的字面量也要能查到 */
const prefixes = new Set(Object.keys(dict['zh-CN']).filter(k => k.includes('.')).map(k => k.split('.')[0]));
eq(uiLit.filter(x => !/^\s*\+/.test(uiJs.slice(x.end))).map(x => x.s).filter(s => /^[a-z]+\.\w+$/i.test(s) && prefixes.has(s.split('.')[0]) && !(s in dict['zh-CN'])), [], '带字典前缀的字面量都在字典里');

/* 界面代码不写死中文（语言按钮上的“简 / 繁”是各语言自己的写法，例外） */
const ANY_CJK = /[　-〿㐀-鿿豈-﫿＀-￯]/;
eq([...uiLit, ...logicLit].map(x => x.s).filter(s => ANY_CJK.test(s) && !['简', '繁'].includes(s)), [], '脚本里没有写死的中文');
const body = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
const fixed = [];
for (const m of body.matchAll(/<([a-zA-Z][\w-]*)([^<>]*)>([^<]*)/g)) {
  const [, tag, attrs, text] = m;
  if (tag === 'title' || /\bdata-lang=/.test(attrs)) continue; // 标题由脚本改写；语言按钮用本语言文字
  if (ANY_CJK.test(text) && !/\bdata-i18n=/.test(attrs)) fixed.push(tag + ': ' + text.trim().slice(0, 20));
  if (ANY_CJK.test(attrs) && !/\bdata-i18n-(aria|title)=/.test(attrs)) fixed.push(tag + ' 属性: ' + attrs.trim().slice(0, 40));
}
eq(fixed, [], '页面标记里没有写死的中文');
const used = new Set();
for (const m of html.matchAll(/data-i18n(?:-aria|-title)?="([^"]+)"/g)) used.add(m[1]);
for (const m of html.matchAll(/\bt\(\s*'([\w.]+)'\s*[,)]/g)) used.add(m[1]);
const unknown = [...used].filter(k => !(k in dict['zh-CN']));
console.log('页面里静态引用的键 ' + used.size + ' 个');
ok(used.size > 40, '应扫描到静态引用');
eq(unknown, [], '静态引用的键都在字典里');
/* 动态拼出来的键族 */
const fam = { 'hand.': ['hc', 'pair', 'twopair', 'trips', 'straight', 'flush', 'full', 'quads', 'sf', 'royal'], 'persona.': ['tag', 'lag', 'station', 'rock', 'bluff'], 'name.': ['tag', 'lag', 'station', 'rock', 'bluff'], 'street.': ['preflop', 'flop', 'turn', 'river', 'showdown'], 'diff.': ['easy', 'mid', 'hard'], 'bubble.': ['fold', 'check', 'call', 'bet', 'raise', 'allin', 'sb', 'bb'], 'suit.': ['s', 'h', 'c', 'd'], 'rules.r': ['1', '2', '3', '4', '5', '6', '7', '8'] };
eq(Object.entries(fam).flatMap(([p, l]) => l.map(x => p + x)).filter(k => !(k in dict['zh-CN'])), [], '动态键族齐全');
done('T5 三语');
