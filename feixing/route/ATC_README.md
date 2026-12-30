# 管制指令模块 atc.js

经典脚本，不碰 DOM、不用计时器。浏览器里是 `window.ATC`，Node 里 `require('./atc.js')`。状态是纯 JSON；同一种子、同样输入，结果逐字相同。

## 最小接法

```js
const st = ATC.atcNew({ route:'ZGGG-ZGSD', origin:{lat,lon}, terrain:(x,z)=>海拔米,
  wind:{dirT:60,mps:5,gust:0}, qnh:1012, qnhArr:1011, standDep:'A108', standArr:'12', seed:1 });
// 每帧（或每 0.1 秒）
for (const e of ATC.atcStep(st, plane, dt)) { /* 见“事件” */ }
const v = ATC.atcView(st);          // 界面要的全部内容
ATC.atcReply(st, 'ok');             // 一键：复诵 / 当前该说的话
```

`dt` 是游戏秒（倍速时就是放大后的秒），单步最多按 5 秒算；`dt=0` 表示暂停，时钟不走。

## 坐标与单位

- `x` 东、`z` 南，米。`origin` 是 (0,0) 的经纬度，缺省用出发机场基准点；换算用 `ATC.proj(origin,lat,lon)`。**游戏的地图投影要与它一致**，否则请给跑道直接写 `x,z,x2,z2`（米）。
- 高度米，速度节，航向度，升降率米/秒。磁差 `magVar` 东正，缺省 −3（估计值）。

## atcNew 参数（除 route 外都可缺）

| 字段 | 说明 | 缺省 |
|---|---|---|
| route | `ZGGG-ZGSZ` / `ZGGG-ZGSD` | 前者 |
| dep / arr | 机场代码，或对象（见“接真实数据包”） | 按 route |
| runwayDep / runwayArr | 跑道号，如 `'20L'` | 按风从 `pref` 里选逆风大的 |
| callsign | 字符串或 `{text,say}` | 云上123 |
| wind / windArr | `{dirT 真风向, mps, gust}` | 静风 |
| qnh / qnhArr | hPa | 1013 / 同 qnh |
| standDep / standArr / exit | 机位、脱离道口名 | 不说名字 |
| sid | 离场程序名 | 说“雷达引导离场” |
| info / infoArr | 通播字母 | 按种子 |
| wx | `{dep:{visM,tempC},arr:{…}}`，给了才播 | 不播 |
| taxiRoute | `{dep:{names,hold,cross},arr:{names,cross}}`；`cross` 是要穿越的跑道号，按先后 | 只说“滑到跑道××等待点” |
| depSide / arrSide | 离场转弯侧 `L/R`；到达三边在 `W/E` 侧 | 远离航站楼；W（海侧） |
| mode | `real` / `easy` | real |
| autoReadback / autoRequest / autoTune | 自动复诵 / 自动请求和报告 / 复诵后自动换频 | easy 全开；real 只开 autoTune |
| traffic | 其他航班背景通话量 0～1（航班虚构，不提跑道和高度） | 0.15 |
| terrain | `(x,z)→海拔米`，未知返回 null（按 unknownTerrainM 处理） | 全部未知 |
| plan | `initM 900, cruiseM, interceptM 900, transAltM 2700, transLevelM 3300, msaMarginM 300, unknownTerrainM 900, handoffFrac .42, via:[{lat,lon}或{x,z}], holdShort, lateLanding` | 如左 |

## plane 字段（每步传入）

`x z`｜`gsKt iasKt`｜`pressAltM` 1013.25 基准的气压高度｜`aglM`｜`vsMps`｜`hdgTrue`（可另给 `hdgMag`）｜`trkTrue`｜`onGround`｜`engines` `[bool,bool]`｜`parkBrake`｜`gear` 0～1｜`squawk`｜`rwyOcc` 占用跑道，`'02R'` 或 `'02R/20L'`，没有给 null；不传则按坐标算｜`holdDist` 到下一个等待点的米数，越过为负；不传则按“离跑道中线 90 米”估算｜`standDist` 到指定机位的米数｜`taxiSeg` 当前滑行道名。

- 游戏只有海拔高度时用 `ATC.pressAltFromMsl(海拔, qnh)`，qnh 用当前区域的值（转到到达进近后用 qnhArr）。
- 缺项或 NaN 时沿用上一次的好值。襟翼、灯光目前不参与判断，传了会被忽略。
- **到位判定**：停机刹车 + 静止 +（`standDist` 小于 30 或没传）。

## 事件

- `say`：`who`（管制 / 机组 / 其他航班 / 通播）、`unit`、`text` 字幕、`say` 逐字读音、`freq`（缺为 null）、`freqText`（缺为“缺”）、`readback` 是否要复诵、`target`、`tone`（normal / warn / urgent / background，用来选提示音）、`key` 关键许可（简化模式可只突出这些）、`dur` 预计播报秒数。上一句的 `dur` 没过完，不会发下一句。
- `phase`：阶段变化；`vio`：扣分（type, pts, sev, text）；`done`：结束，带评分。

`dur` 按游戏秒算。倍速大于 1 时真实语音来不及播，请按 `atcView(st).maxRate`（1 / 4 / 16）限制倍速，或只显示字幕。

## 玩家操作 atcReply(st, 选项)

`'ok'` 执行首选项；或 `atcOptions(st)` 里的 id。常用：`rb` 复诵、`again` 请重复、`unable` 无法执行、`tune` 换频、`ga` 复飞、`req.clr / req.push / req.taxi / call.twr / rep.est / req.in / rep.park`、`rto.again / rto.back`（中断起飞后）。要让玩家自己填数：`{id:'rb',values:{alt:900}}`，键见 `atcView(st).pending.values`，填错管制员会说“不对”并重发。

## 界面 atcView(st)

`phText, unit, freqText, squawk, active[{k,label,val,ok}], perm, next（下一步一句话）, options, pending, score, violations, maxRate`。评分明细用 `atcScore(st)`。

## 存档与中途开局

- `atcSave(st)` 得字符串；`atcLoad(字符串, {terrain})` 恢复（地形函数不进存档，必须重新给）。
- `atcJump(st, 'gate'|'hold'|'air'|'descent'|'final', plane)`：“跳到下降处”用 `descent`，先把飞机摆好再调。

## 阶段图

```
GATE 等放行 → PUSH 等推出 → START 推出开车 → TAXI 滑行(可含穿越跑道) → HOLD 跑道外等待
 → LINEUP 进跑道等待 → TKOF 可以起飞 → DEP 离场 → VEC 雷达引导 → APP 切入盲降 → FIN 五边
 → ROLL 着陆滑跑/脱离 → TXIN 滑向机位 → DONE
TKOF → RTO 中断起飞 → LINEUP 或 TAXI        APP/FIN → GA 复飞 → VEC
APP 错过航向道 → 重新切入，两次不成或余地不够 → VEC      落在跑道外 → LOST
```

单位移交：放行 → 地面 → 塔台 → 广州进近 → 珠海进近 → 深圳 / 金湾塔台 → 深圳地面（金湾由塔台兼）。

## 判定

| 项 | 容差 | 反应时间 |
|---|---|---|
| 高度 | ±60 米（到位后超过 75 米且持续 8 秒才提醒） | 45 秒没有明显进展才提醒；提醒后再给 35 秒 |
| 航向 | ±10°（超过 12° 且持续 9 秒） | 16 秒没有进展才提醒；再给 28 秒 |
| 速度 | ±10 节（超过 14 节且持续 15 秒） | 45 秒没有进展才提醒；再给 40 秒 |

简化模式时间放宽到 1.5 倍、通话类不扣分；未获许可起飞 / 落地 / 进跑道两种模式都照罚。同类违规最多扣三次分（没有复诵除外，每次都扣）。严重违规给指令（停止起飞、立即复飞、立即停止滑行），不结束游戏。

**复诵才生效**：放行、推出、滑行、穿越、进跑道、起飞、落地这几类许可，管制说完并不生效，玩家复诵（`rb`）的那一刻才生效。没复诵时先追问两次，再判“没有复诵”扣分，之后每隔约 40 秒重说一次“许可无效，请复诵”；什么时候补一次复诵都能接着走。中断起飞停下后，先前的滑行、进跑道许可作废，要重新请求并复诵。落地许可到离地 65 米仍未复诵，管制命令复飞。航向、高度、速度和移交仍按原来的办法。

**复飞**：`atcReply(st,'ga')` 当即换到 GA 阶段并撤下进近，通话在后面说；飞行员自己复飞时轮子擦到跑道不算落地。

**按实际位置改路线**：游戏排好滑行路线后调 `atcRoute(st,'dep'|'arr',{names,cross,exit,uturn})`；每步传 `exit`（现在该走的道口名，没有名字给空串）、`uturn`、`vacated`（真的脱离了跑道）、`offRoute`（偏离指定路线多少米）。偏离超过 30 米约 3 秒即叫停、扣分并置 `fl.needRoute`，等游戏给出新路线后重新发滑行许可。脱离跑道之后才移交地面。

**一处算、四处用**：飞机在哪个机场、占哪条跑道、在不在铺装面、下一个必须停的点，都由游戏的 `rtSitu`（rt_taxi.js）算一次，管制、引导线、自动滑行、提示共用。传给本模块的字段：`apt` 所在机场代码（不在任何机场给空串）、`paved` 在不在铺装面、`over` 是否冲出跑道头、`holdDist` 到下一个停住点的距离、`holdKind`（`cross` 穿越点 / `hold` 等待点 / 空串没有）、`holdId` 跑道号、`holdKey` 这一次穿越的唯一标记、`standOver` 越过停机线多少米。给了 `holdKind`，要穿哪条跑道就以它为准。

**备降 / 返航（DIV）**：给了 `apt` 且落在非目的地机场（含起飞机场）时，如实说明落在哪里、哪条跑道，要求脱离后原地等待，不给滑行路线，只记“未获许可落地”。**冲出跑道、偏出道面**各记一次并要求停住；**反方向、别的跑道、滑行道上起飞滑跑**叫停并记 `badTakeoff`；**到位偏差**超过 3 米按偏差扣分；建立盲降后又飞离五边，会叫复飞重新引导。剩余跑道不到 2300 米不给“请求重新起飞”。

指定高度 ≥ 前方 9 公里、两侧各 4 公里内最高地形 + 300 米，向上取整到 300 米一档；切入角 ≤30°，截获点在下滑道截获点之外。

## 接真实数据包

`dep` / `arr` 传对象，写了 `icao` 就在内置数据上覆盖：

```js
arr:{ icao:'ZGSD', units:{ gnd:{n:'金湾地面',f:121.8} },          // 有出处才填；示例数字不是真实频率
  rwys:[{id:'05/23', x,z,x2,z2, widFt:148, e1Ft:23, e2Ft:23}], pref:['05','23'], side:'W' }
```

`rwys` 端点也可用 `la,lo,la2,lo2`；第一个号对应第一个端点。滑行路线给 `taxiRoute`，并每步传 `holdDist`、`taxiSeg`、`standDist`。航线走廊给 `plan.via`。

## 数据出处

- 频率、跑道、标高：geo_raw 里的 OurAirports csv，未与现行航图核对。珠海金湾没有频率：`f:null`，只说“联系金湾塔台”。`珠海进近 120.35` 来自 csv 中深圳条目 “ZHUHAI APP”。csv 没有独立的“广州离场”，离场也用广州进近 120.4。
- **估计值，待核**：磁差 3°W、过渡高度 2700 / 过渡高度层 3300、起始高度 900、巡航 2700（深圳）/ 3900（珠海）、截获高度 900、到达三边在西侧、金湾没有独立地面席位。

## 用语出处

核到原文（ref_raw/rt.txt）：数字与 600～14900 米高度读法、“标准气压 / 修正海压”加高度、修正海压 / 航向 / 速度 / 风 / 频率 / 跑道左中右 / 应答机读法、放行许可结构、“请求推出开车”“同意推出开车”、“沿滑行道 A，A7，Y 和 Z1 滑到……等待点”、“风，跑道，可以起飞”、“雷达看到”、“原地等待，取消起飞，重复一遍，取消起飞”、“能立即起飞吗”、“立即复飞”、“不对，……”、“复诵正确”、“请重复”、“无法执行”、“你听我几个”、“上升到 / 下降到……保持”、“联系××频率”。“进跑道”“如果不行，通知我”见于规则说明。

惯例，未核到原文：“进跑道等待”“可以落地”“可以盲降进近”“建立报告”“盲降跑道××已建立”“左转 / 右转航向”“减速到”“速度自己掌握”“继续进近”“雷达引导离场”“穿过航向道，重新切入”“取消进近”“保持一边”“可以穿越跑道”“从前方道口脱离跑道”“高度低”“检查高度 / 航向 / 速度 / 起落架”“停止起飞”“脱离后联系”“预计雷达引导盲降进近”“再见”。教材样章只有第 1 章，这些在后续章节才讲。

## 简化之处

- 没有真实进离场程序、报告点、香港 / 澳门空域限制和间隔排序；“五边有落地飞机”只是话术，场上没有真飞机。
- 指令不预报英制高度层；教材规定中文高度不带“米”，字幕里另附米 / 英尺。
- 通讯失联时：空中叫两次不应，按已联系处理并扣分（真实做法是 121.5 等程序）；五边失联不给落地许可，叫复飞。
- 不检查高度表拨正、襟翼、灯光、滑行速度。

## 测试

```
node test.js                 全部检查
node test.js 复飞            只跑名字含“复飞”的
node test.js --mutate [起 止]  反例
node test.js --transcript    生成两份文字稿
```

`sim.js` 是测试用点质量飞机和自动飞行员；`test_dem.json` 是由哥白尼 30 米高程抽稀的测试地形（约 600 米一格取最大值），由 `tools/mkdem.py` 生成，都不进游戏。
