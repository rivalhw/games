# 前线 · 波次生存

**中文** | [English](#english)

**[▶ 在线试玩](https://rivalhw.github.io/games/fps/)**

## 中文

一款第一人称射击游戏：守住阵地，击退一波又一波的敌人。九张战场，昼夜雨雪轮换，房子能炸塌，车能开走；最后一站是按真实村庄 1:1 复原的乡村老家。电脑和手机浏览器都能玩，不用安装，在电脑上不联网也能玩。

![夜战街区](https://rivalhw.github.io/games/fps/screenshots/night-street.jpg)

*夜战街区：路灯昏黄，手电照出迎面冲来的敌兵，曳光弹从身边擦过。*

## 精彩画面

![炸塌房屋](https://rivalhw.github.io/games/fps/screenshots/house-blast.jpg)

*一颗手雷把木屋炸得四分五裂，屋顶和墙板翻飞出去。*

![水柱冲天](https://rivalhw.github.io/games/fps/screenshots/water-blast.jpg)

*手雷落进海里，炸起十几米高的水柱。*

![雨中交火](https://rivalhw.github.io/games/fps/screenshots/rain-street.jpg)

*雨天的街区：路面湿亮反光，雨雾里枪口火光一闪，爆头。*

![雪林狙击](https://rivalhw.github.io/games/fps/screenshots/snow-scope.jpg)

*雪地树林：3 倍镜套住林间的敌人。*

![草原黄昏](https://rivalhw.github.io/games/fps/screenshots/grassland-dusk.jpg)

*草原黄昏：迎着夕阳正面对射。*

![南巷门口](https://rivalhw.github.io/games/fps/screenshots/village-gate.jpg)

*乡村老家：晌午的南巷 99 号门口，乡亲们打牌、乘凉、拉家常。*

![农家小院](https://rivalhw.github.io/games/fps/screenshots/courtyard.jpg)

*走进院子：白瓷砖厢房、红砖地、葡萄架，孩子在院里玩，屋里有人坐着歇息。*

![驾车追击](https://rivalhw.github.io/games/fps/screenshots/boss-chase.jpg)

*决战匪首：他跳上货车逃跑，您开车在村里追，驾驶员视角，方向盘和仪表都会动。*

![夜袭炮位](https://rivalhw.github.io/games/fps/screenshots/night-raid.jpg)

*夜袭炮位：半夜的村巷亮着窗灯，顺着标记去炸掉敌人的迫击炮。*

（以上都是游戏内的实际画面，用“极致”画质截取；为了取景，人物站位和场景作了安排。）

## 特色

- **九张战场，五种环境**：城市与乡野交替，白天、黄昏、夜晚、雨天、雪地轮换。
- **什么都能打坏**：墙能打穿，房子会整栋倒塌，树和路灯能打断，油桶和汽车会起火爆炸。
- **真实的中弹与倒地**：按中弹部位有不同反应，倒地姿态由物理计算，不是固定动作。
- **1:1 的乡村老家**：1.7 公里见方，350 座院子，约 480 位乡亲按早、中、傍晚、夜里、凌晨出门活动。
- **车都能开**：电动车、三轮车、小汽车、小货车，共约 107 辆。
- **合成音效**：枪声、爆炸、脚步、雨声、虫鸣都由程序合成，没有音频文件。
- **老少平安**：孩子和乡亲不会受伤，车也撞不到他们。

## 开始游戏

### 电脑

双击 `index.html`，用新版 Edge 或 Chrome 打开。首次载入要等一会儿，按钮亮起后点“开始作战”。建议用有独立显卡的电脑。

要换电脑玩，请复制**整个 `fps` 文件夹**（约 40 MB），只复制 `index.html` 打不开。

### 手机

手机要通过电脑来访问，两者连同一个 Wi-Fi，建议横屏：

1. 在电脑上右键 `启动手机服务.bat`，选“以管理员身份运行”；
2. 窗口里会显示类似 `Phone: http://192.168.x.x:8892/` 的地址；
3. 在手机浏览器里输入这个地址；
4. 玩的时候不要关掉电脑上的窗口，玩完按 `Ctrl+C` 停止。

服务开着时，同一个网络里的人都能打开这个地址，玩完请关掉。脚本会给 8892 端口加一条防火墙放行规则（名为 `FpsGame8892`）。没有用管理员身份运行时，只有本机能访问。

提示端口被占用时，可以在 `fps` 文件夹里换一个端口启动：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\serve.ps1 -Port 8902
```

## 操作

### 步行

| 操作 | 电脑 | 手机 |
|---|---|---|
| 移动 | W A S D | 左半屏按住拖动 |
| 瞄准 | 鼠标 | 右半屏滑动 |
| 开火 | 左键 | “开火”，按住可边打边转 |
| 开镜（3 倍） | 右键 | “开镜” |
| 跑步 | Shift，或连按两下 W | 摇杆推到底 |
| 跳 / 蹲 | 空格 / C 切换，或按住 Ctrl | “跳” / “蹲” |
| 滑铲 | 跑步中下蹲 | 跑步中点“蹲” |
| 换弹 | R | “换弹” |
| 手雷 / 烟雾弹 | G / Q | “手雷” / “烟雾” |
| 手电 | F | “手电” |
| 上车、互动 | E | “开车” |
| 掉头 | 转动鼠标 | “转身” |
| 暂停 | Esc | ☰ |

### 开车

| 操作 | 电脑 | 手机 |
|---|---|---|
| 打方向 | 鼠标，看向哪就往哪拐 | 左摇杆，或右半屏滑动 |
| 加速 | W | 摇杆往前推 |
| 刹车、倒车 | S，空格也能刹车 | “刹车”；摇杆拉到身后是倒车 |
| 喇叭 | H 或左键 | “喇叭” |
| 驾驶员 / 车后视角 | V | “视角” |
| 只看不拐 | 按住右键 | — |
| 下车 | E | “下车” |

## 玩法

### 波次

第 n 波有 3 + 2n 个敌人，最多 26 个。前几波敌人枪法差、反应慢，之后越来越准。每肃清一波，补满弹药和生命，8 秒后转到下一个战场。主菜单可以选从哪个战场开始。

战场顺序：工业堆场 → 村庄 → 公路 → 海边 → 街景 → 河边 → 树林 → 草原 → 乡村老家，然后循环。

| 敌人 | 出现 | 特点 |
|---|---|---|
| 步枪兵 | 第 1 波起 | 中距离对射 |
| 突击手 | 第 3 波起 | 跑得快，贴近冲锋 |
| 重装兵 | 第 5 波起 | 血厚，头盔能减伤 |

### 武器

| 装备 | 数量 | 说明 |
|---|---|---|
| K-17 突击步枪 | 弹匣 3000 发，备弹 9000 发 | 腰射有散布，开镜几乎没有 |
| 手雷 | 无限 | 2.4 秒后爆炸；躲在掩体后就安全，小心炸到自己 |
| 烟雾弹 | 2 颗，每波补满 | 烟幕约 16 秒，敌人看不穿 |

4 秒没有中弹就会快速回血。红色弧线指出子弹来的方向，小地图上闪红点的是正在开火的敌人。

### 老家保卫战

乡村老家有专门的六阶段任务，跟着屏幕上的圆形标记走。阵亡后可以从当前阶段继续。

| 阶段 | 时辰 | 目标 |
|---|---|---|
| 1 守村口 | 早晨 | 击退从村西摸进来的敌军 |
| 2 抢收粮食 | 中午 | 把散落的粮袋运回晒谷场，三轮车和小货车一趟能装 6 袋 |
| 3 死守老槐树 | 傍晚 | 守在广场的圈里，等援军信号 |
| 4 夜袭炮位 | 晚上 | 炸掉 3 门迫击炮；听到炮弹啸叫，马上跑出红圈 |
| 5 护粮 | 凌晨 | 拦住纵火队；粮垛着火了，去水缸提水泼灭 |
| 6 决战匪首 | 早晨 | 击毙匪首；他坐车逃跑就开车追 |

打仗之外还可以：

- 收集藏在各处的 10 样土特产，加分并回满血；
- 帮乡亲找羊、送货、摘果；
- 走进院门敞开的人家，看堂屋、卧室和灶房；
- 去南巷 99 号做客，叔叔阿姨见您来会招手、说话。

## 常见问题

**画面卡**：在主菜单把画质调到“流畅”。

**一直停在“正在生成材质…”**：先多等一会儿。还不行，就检查 `vendor` 文件夹是否和 `index.html` 放在一起。

**更新后没有变化**：电脑按 Ctrl+F5，手机刷新页面。

**对着人开不了枪**：这是有意的。准星对着孩子时打不响；对着乡亲时，附近没有敌人也打不响。

**过不了河、下不了海**：只能走桥和栈桥，隔着水可以互相射击。

**设置存在哪里**：画质、灵敏度、音效、开车视角、起始战场和最佳波次存在浏览器里，清除浏览器数据后会恢复默认。对局不会保存，刷新页面就没了。

## 文件说明

| 文件 | 用途 |
|---|---|
| `index.html` | 游戏本体，画面、规则、敌人和音效都在里面 |
| `vendor/three.bundle.js` | Three.js r186 图形库 |
| `vendor/assets.js` | 士兵模型、贴图、天空和扫描模型 |
| `vendor/folk.js` | 乡亲和孩子的人物模型与动作 |
| `serve.ps1`、`启动手机服务.bat` | 供手机访问的本地服务 |
| `screenshots/` | 本说明的配图 |

## 素材与许可

- [Three.js](https://threejs.org)：MIT 许可。
- 贴图、天空和扫描模型：来自 [Poly Haven](https://polyhaven.com)，CC0。
- 乡亲和孩子：来自 [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox)，MIT 许可，许可全文在 `vendor/folk.js` 开头，必须保留。人物都是通用模型，不是真人相貌。
- 士兵模型：Three.js 官方示例的 `Soldier.glb`，来源为 Mixamo。**只可随游戏使用，不可把模型单独拿出来再分发。**

## 作者

联系邮箱：<rivalhw@gmail.com>

---

## English

**Frontline · Wave Survival**

[中文](#中文) | **English**

**[▶ Play online](https://rivalhw.github.io/games/fps/)**

A first-person shooter: hold your ground against wave after wave of enemies. Nine battlefields, rotating day, night, rain and snow, houses you can bring down and vehicles you can drive. The last map is a real village rebuilt at 1:1 scale. It runs in desktop and mobile browsers, needs no installation, and works offline on a computer.

**The game's interface is in Chinese only.** Where it helps, this guide gives the Chinese label next to the English name.

![Night street fight](https://rivalhw.github.io/games/fps/screenshots/night-street.jpg)

*Night in the city: dim street lamps, your flashlight picks out the soldiers charging at you, and tracers zip past.*

## Highlights in pictures

![House blown apart](https://rivalhw.github.io/games/fps/screenshots/house-blast.jpg)

*One grenade tears a wooden house apart, sending the roof and wall panels flying.*

![Water column](https://rivalhw.github.io/games/fps/screenshots/water-blast.jpg)

*A grenade lands in the sea and throws up a column of water more than ten metres high.*

![Firefight in the rain](https://rivalhw.github.io/games/fps/screenshots/rain-street.jpg)

*A rainy street: glossy wet asphalt, a muzzle flash in the mist, a headshot.*

![Scope in the snow](https://rivalhw.github.io/games/fps/screenshots/snow-scope.jpg)

*Snowy woods: an enemy between the trees in the 3x scope.*

![Grassland at dusk](https://rivalhw.github.io/games/fps/screenshots/grassland-dusk.jpg)

*Grassland at dusk: a head-on exchange of fire against the evening sun.*

![South Lane gate](https://rivalhw.github.io/games/fps/screenshots/village-gate.jpg)

*The home village: at noon, neighbours play games, rest and chat outside No. 99, South Lane.*

![Farmhouse courtyard](https://rivalhw.github.io/games/fps/screenshots/courtyard.jpg)

*Inside the courtyard: a white-tiled wing, red brick paving and a grape trellis, with children playing and someone resting indoors.*

![Car chase](https://rivalhw.github.io/games/fps/screenshots/boss-chase.jpg)

*The final showdown: the bandit chief flees in a truck and you chase him through the village from the driver's seat, with a moving steering wheel and gauges.*

![Night raid](https://rivalhw.github.io/games/fps/screenshots/night-raid.jpg)

*Night raid: window lights glow along the village lane as you follow the markers to destroy the enemy mortars.*

(All pictures are in-game, captured at the highest quality setting. Characters and scenes were arranged for the shots.)

## Features

- **Nine battlefields, five conditions:** city and countryside alternate; day, dusk, night, rain and snow rotate.
- **Everything breaks:** shoot through walls, collapse whole houses, snap trees and lamp posts, blow up oil drums and cars.
- **Physical hits and falls:** reactions depend on where an enemy is hit, and bodies fall by simulation rather than canned animation.
- **A 1:1 home village:** 1.7 km square, 350 courtyards and about 480 villagers who come out in the morning, at noon, in the evening, at night or before dawn.
- **Drive anything:** e-bikes, cargo tricycles, cars and small trucks, about 107 in all.
- **Synthesised sound:** gunfire, explosions, footsteps, rain and insects are generated by code; there are no audio files.
- **Nobody innocent gets hurt:** children and villagers cannot be injured or run over.

## Getting started

### On a computer

Double-click `index.html` and open it in a recent Edge or Chrome. The first load takes a while; click "开始作战" (Start) once the button lights up. A dedicated graphics card is recommended.

To move the game to another computer, copy **the whole `fps` folder** (about 40 MB). `index.html` alone will not run.

### On a phone

The phone connects through your computer, with both on the same Wi-Fi. Landscape is recommended.

1. On the computer, right-click `启动手机服务.bat` and choose "Run as administrator".
2. The window shows an address such as `Phone: http://192.168.x.x:8892/`.
3. Type that address into the phone's browser.
4. Keep the window open while playing, and press `Ctrl+C` to stop.

While the server is running, anyone on the same network can open that address, so close it when you are done. The script adds a firewall rule for port 8892 (named `FpsGame8892`). Without administrator rights, only the computer itself can connect.

If the port is already in use, start on another one from the `fps` folder:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\serve.ps1 -Port 8902
```

## Controls

### On foot

| Action | Computer | Phone |
|---|---|---|
| Move | W A S D | Hold and drag on the left half |
| Look and aim | Mouse | Swipe on the right half |
| Fire | Left button | "开火"; hold it and drag to turn while firing |
| Scope (3x) | Right button | "开镜" |
| Sprint | Shift, or double-tap W | Push the stick all the way |
| Jump / crouch | Space / C to toggle, or hold Ctrl | "跳" / "蹲" |
| Slide | Crouch while sprinting | Tap "蹲" while sprinting |
| Reload | R | "换弹" |
| Grenade / smoke | G / Q | "手雷" / "烟雾" |
| Flashlight | F | "手电" |
| Get in, interact | E | "开车" |
| Turn around | Move the mouse | "转身" |
| Pause | Esc | ☰ |

### Driving

| Action | Computer | Phone |
|---|---|---|
| Steer | Mouse: the vehicle turns where you look | Left stick, or swipe on the right |
| Accelerate | W | Push the stick forward |
| Brake, reverse | S (Space also brakes) | "刹车"; pull the stick back to reverse |
| Horn | H or left button | "喇叭" |
| Driver / chase view | V | "视角" |
| Look without steering | Hold the right button | — |
| Get out | E | "下车" |

## How to play

### Waves

Wave n has 3 + 2n enemies, up to 26. Early enemies are poor shots and slow to react; they get sharper later. Clearing a wave refills ammo and health, and 8 seconds later you move to the next battlefield. You can pick the starting battlefield in the main menu.

Order: industrial yard → village → highway → seaside → city street → riverside → forest → grassland → home village, then repeat.

| Enemy | Appears | Behaviour |
|---|---|---|
| Rifleman (步枪兵) | Wave 1 | Fights at medium range |
| Assault trooper (突击手) | Wave 3 | Fast, charges in close |
| Heavy (重装兵) | Wave 5 | Tough, helmet reduces damage |

### Weapons

| Item | Amount | Notes |
|---|---|---|
| K-17 assault rifle | 3000-round magazine, 9000 in reserve | Spreads when fired from the hip, very accurate when scoped |
| Grenades | Unlimited | 2.4-second fuse; cover protects you, and your own grenades can hurt you |
| Smoke grenades | 2, refilled each wave | Lasts about 16 seconds; enemies cannot see through it |

Health regenerates quickly after 4 seconds without being hit. Red arcs show where fire is coming from, and flashing red dots on the minimap are enemies currently shooting.

### Defending the home village

The home village has its own six-stage mission. Follow the round markers on screen. If you die, you can continue from the current stage.

| Stage | Time | Goal |
|---|---|---|
| 1 Hold the village entrance | Morning | Drive off the enemies sneaking in from the west |
| 2 Rush the harvest | Noon | Carry scattered grain sacks back to the threshing ground; a tricycle or truck takes 6 at a time |
| 3 Hold the old locust tree | Evening | Stay inside the circle on the square until the reinforcement signal |
| 4 Raid the mortars | Night | Destroy 3 mortars; when you hear a shell whistle, get out of the red circle |
| 5 Guard the grain | Before dawn | Stop the arsonists; if a stack catches fire, fetch water from the vat |
| 6 Take down the chief | Morning | Kill the bandit chief; if he drives off, chase him |

Besides fighting, you can:

- find 10 local specialities hidden around the village, for points and full health;
- help villagers find a lost sheep, deliver goods and pick fruit;
- walk into homes with open gates and see the main room, bedroom and kitchen;
- visit No. 99, South Lane, where the uncle and aunt wave and talk to you.

## FAQ

**The game is choppy:** set the quality in the main menu to "流畅" (Smooth).

**Stuck on "正在生成材质…" (building materials):** wait a little longer. If it stays, check that the `vendor` folder sits next to `index.html`.

**Nothing changed after an update:** press Ctrl+F5 on a computer, or reload the page on a phone.

**I can't shoot at someone:** this is deliberate. The gun will not fire when aimed at a child, or at a villager when no enemy is nearby.

**I can't cross the river or enter the sea:** use bridges and piers. You can still shoot across water.

**Where are settings stored:** quality, sensitivity, sound, driving view, starting battlefield and best wave are stored in the browser and reset if you clear its data. Matches are not saved.

## Files

| File | Purpose |
|---|---|
| `index.html` | The game: graphics, rules, enemies and sound |
| `vendor/three.bundle.js` | Three.js r186 graphics library |
| `vendor/assets.js` | Soldier model, textures, skies and scanned models |
| `vendor/folk.js` | Villager and child models and animations |
| `serve.ps1`, `启动手机服务.bat` | Local server for phones |
| `screenshots/` | Pictures in this guide |

## Assets and licences

- [Three.js](https://threejs.org): MIT licence.
- Textures, skies and scanned models: [Poly Haven](https://polyhaven.com), CC0.
- Villagers and children: [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), MIT licence. The full licence text at the top of `vendor/folk.js` must be kept. These are generic models, not real people's likenesses.
- Soldier model: `Soldier.glb` from the official Three.js examples, originally from Mixamo. **Use it only as part of the game; do not extract and redistribute the model.**

## Author

Contact: <rivalhw@gmail.com>
