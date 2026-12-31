# 斗地主 · 两副牌 · Dou Dizhu (Fight the Landlord)

**[▶ 在线试玩](https://rivalhw.github.io/games/doudizhu/)** · **[打开游戏大厅](https://rivalhw.github.io/games/)**

一个单机可玩的斗地主：两副牌 108 张，1 个地主对 3 个电脑农民，你固定坐在下方。游戏本体是 `index.html`，粤语报牌录音在 `voice.js`，整个 `doudizhu` 文件夹拷到任何地方都能离线玩；界面支持简体、繁体、English。

**Dou Dizhu (Fight the Landlord)** is the classic Chinese card game, played here with two decks: you and three computer players, one Landlord against three Peasants. It works offline (`index.html`, plus recorded Cantonese calls in `voice.js`), in English, 简体 and 繁體. The whole `doudizhu` folder is self-contained.

## 画面

![斗地主主菜单：绿色牌桌、金色标题和扑克牌插画](https://rivalhw.github.io/games/doudizhu/screenshots/menu-cn.jpg)

*斗地主主菜单：简体、繁體、English 三种界面入口。*

<table align="center">
  <tr>
    <td align="center"><a href="https://rivalhw.github.io/games/doudizhu/"><img src="https://rivalhw.github.io/games/doudizhu/screenshots/cn-1-deal.jpg" width="280" alt="斗地主简体版发牌画面"></a><br><sub>斗地主 · 简体版：发牌</sub></td>
    <td align="center"><a href="https://rivalhw.github.io/games/doudizhu/"><img src="https://rivalhw.github.io/games/doudizhu/screenshots/cn-2-landlord.jpg" width="280" alt="斗地主简体版叫地主画面"></a><br><sub>斗地主 · 简体版：叫地主</sub></td>
    <td align="center"><a href="https://rivalhw.github.io/games/doudizhu/"><img src="https://rivalhw.github.io/games/doudizhu/screenshots/cn-3-bomb.jpg" width="280" alt="斗地主简体版炸弹特效画面"></a><br><sub>斗地主 · 简体版：炸弹特效</sub></td>
  </tr>
  <tr>
    <td align="center"><a href="https://rivalhw.github.io/games/doudizhu/"><img src="https://rivalhw.github.io/games/doudizhu/screenshots/cn-4-rocket.jpg" width="280" alt="斗地主简体版天王炸画面"></a><br><sub>斗地主 · 简体版：天王炸</sub></td>
    <td align="center"><a href="https://rivalhw.github.io/games/doudizhu/"><img src="https://rivalhw.github.io/games/doudizhu/screenshots/tw-4-rocket.jpg" width="280" alt="斗地主繁体版天王炸与粤语报牌画面"></a><br><sub>斗地主 · 繁體版：天王炸与粤语报牌</sub></td>
    <td align="center"><a href="https://rivalhw.github.io/games/doudizhu/"><img src="https://rivalhw.github.io/games/doudizhu/screenshots/en-3-bomb.jpg" width="280" alt="斗地主英文版炸弹特效画面"></a><br><sub>斗地主 · English：炸弹特效</sub></td>
  </tr>
</table>

## 亮点

- **两副牌，四个人**：108 张牌，1 个地主对 3 个农民，单机对战，不和网络上的其他玩家组局。
- **三种界面**：简体、繁體、English 随时切换，对局中也能换。
- **电脑各有打法**：三家电脑随机采用稳健、激进或爱炸的打法，只根据自己的手牌和公开信息出牌，不偷看别人的牌。
- **记牌器与提示**：记牌器显示每个点数还剩几张没露面；“提示”会列出可出的牌，连按可以换下一种出法。
- **托管与三语**：可以让电脑替你叫分和出牌，也可以随时在简体、繁體和 English 之间切换。
- **粤语报牌录音**：繁体界面自带 62 句粤语报牌录音（`voice.js`），不用等系统安装粤语语音；录音不可用时自动退回语音合成。
- **离线可玩**：电脑双击打开即可，手机可以发送单个文件或通过局域网访问。
- **完整的规则与特效**：支持顺子、连对、飞机、炸弹和天王炸，有发牌、炸弹、火箭、结算等动画与合成音效。

## 开始游戏

### 在线玩

用浏览器打开 **[斗地主在线版](https://rivalhw.github.io/games/doudizhu/)** 即可直接玩，电脑和手机都能打开。

### 电脑离线玩

双击 `index.html`，用任意现代浏览器（Edge / Chrome / Firefox）打开即可。整个 `doudizhu` 文件夹是完整独立的：拷到别的电脑时请把 `index.html` 和 `voice.js` 一起拷走（`voice.js` 提供粤语报牌录音；只拷 `index.html` 也能玩，但没有粤语录音）。

### 手机离线玩

**方式一（最简单）：** 把 `index.html` 通过微信 / QQ / 邮件发送到手机，用浏览器打开该文件即可，完全离线。如果打开后页面上没有文字、按钮没反应（有些手机的文件预览不运行网页脚本），请用方式二。只发这一个文件时没有粤语录音，繁体界面改用语音合成。

**方式二（局域网访问）：** 手机和电脑连同一个 Wi-Fi：

1. 双击 `启动手机服务.bat`（请右键“以管理员身份运行”，否则手机可能无法访问）；
2. 窗口中会显示类似 `Phone: http://192.168.x.x:8896/` 的地址；
3. 在手机浏览器中输入该地址即可开始游戏。

也可以在 PowerShell 里进入本文件夹后运行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\serve.ps1
```

如果窗口里出现红字，说明服务没有启动，常见原因是 8896 端口被占用（比如上一个服务窗口还开着）。关掉旧窗口，或换一个端口：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\serve.ps1 -Port 8897
```

关掉服务窗口即停止服务。服务开着时，同一网络里的设备都能访问本文件夹里的文件，玩完请关掉。以管理员身份启动时，脚本**每次**都会添加一条名为 `DoudizhuGame8896` 的防火墙入站规则（换端口则名字里的数字跟着变），停止服务后规则仍在，启动几次就有几条同名的；不需要时在管理员 PowerShell 里运行下面的命令，可一次删净：

```powershell
netsh advfirewall firewall delete rule name=DoudizhuGame8896
```

## 发牌与叫分

- 两副牌共 108 张，4 人各 25 张，留 8 张底牌。
- 随机一家先叫，之后按逆时针（你 → 右家 → 对家 → 左家）轮流，每家只有一次机会：叫 1 / 2 / 3 分或不叫，叫的分必须比前面的高。
- 叫 3 分立即当地主；否则四家都表态后，叫分最高的当地主。所叫的分就是本局底分。
- 四家都不叫则重新发牌（对手也会换一批）。
- 8 张底牌亮给大家看，然后归地主（地主共 33 张），地主先出牌。

## 出牌

- 按逆时针轮流。跟牌要用同一牌型、同样张数且更大的牌，炸弹和天王炸例外；也可以“不出”。
- 一手牌出过之后，另外三家都不出，就又轮到出这手牌的人，可以出任意牌型。轮到自由出牌时不能“不出”。
- 单张大小：3 < 4 < 5 < 6 < 7 < 8 < 9 < 10 < J < Q < K < A < 2 < 小王 < 大王。

| 牌型 | 组成 | 怎么比大小 |
| --- | --- | --- |
| 单张 | 任意一张 | 比点数 |
| 对子 | 两张同点。王只能同色成对（两张小王或两张大王），小王加大王不算对子 | 比点数 |
| 三张 | 三张同点 | 比点数 |
| 三带一对 | 三张同点加一个对子 | 只比三张的点数 |
| 顺子 | 5 张及以上点数连续的单张，最大到 A（不含 2 和王） | 张数相同，比最大的一张 |
| 连对 | 3 对及以上连续的对子，最大到 A（不含 2 和王） | 张数相同，比最大的一对 |
| 飞机 | 2 组及以上连续的三张，最大到 A（不含 2） | 组数相同，比最大的一组 |
| 飞机带翅膀 | 飞机的每组三张再配一个对子，几组三张就带几对；对子不要求连续 | 组数相同，比最大的一组三张 |
| 炸弹 | 4～8 张同点（王不能组普通炸弹） | 张数多的大，张数相同比点数 |
| 天王炸 | 全部 4 张王 | 最大，任何牌都压不过 |

- 炸弹能压任何非炸弹的牌型。
- **没有**三带一（带单张），也**没有**四带二。

## 胜负与计分

- 任意一家先出完手里的牌，他所在的一方获胜。
- 倍数从 ×1 开始，每出一个炸弹或天王炸就翻倍（不论炸弹有几张）；春天或反春天再翻一倍。
- **春天**：地主赢，并且三个农民一次牌都没出过。**反春天**：农民赢，并且地主只出过开局那一手牌。
- 每个农民输赢“底分 × 倍数”分，地主输赢的是它的 3 倍。
- 顶栏的“积分”是你个人的累计分，保存在本浏览器里；中途回主菜单放弃的对局不计分。

## 操作

- **选牌**：点牌选中或取消；按住在手牌上划过，可以连续选中或连续取消。
- **取消全部选择**：点空白处、右键，或按 Esc。
- **叫分**：点“不叫 / 1分 / 2分 / 3分”按钮。
- **出牌**：点“出牌”“不出”“提示”。连按“提示”会换下一种出法。没有牌能大过上家时，只剩“不出”按钮。
- **键盘**：Enter 出牌，空格 不出，H 提示，Esc 取消选择。
- **跳过发牌**：发牌时点任意空白处，或按空格 / Enter。

## 顶栏按钮

| 按钮 | 作用 |
| --- | --- |
| 简 / 繁 / EN | 切换语言，对局中也能换；第一次打开按浏览器语言自动选择 |
| 音效 | 出牌、炸弹等声音和语音报牌。简体、英文界面用本机自带的语音，没有对应语言时就只有音效。繁体界面念粤语、用港式叫法，放游戏自带的录音（见下面“粤语报牌录音”） |
| 音乐 | 背景音乐，和音效分开控制 |
| 特效 | 粒子、震屏、闪光等效果，默认开 |
| 记牌器 | 显示从大王到 3 每个点数还有几张没露面（不在你手里，也没打出来），默认开 |
| 托管 | 让电脑替你叫分和出牌，再点一次收回；每局开始时自动关闭 |
| 规则 | 查看游戏内规则，打开时牌局暂停（正在播的发牌动画会播完） |
| 主菜单 | 回主菜单；一局没打完时会先问一次 |

## 粤语报牌录音

繁体界面报牌优先放 `voice.js` 里的录音：62 句、三个声音（曉曼、雲龍、曉佳），按座位分配。用录音时不依赖系统装没装粤语语音，报牌也不用联网。`voice.js` 约 2.8 MB，只在繁体界面加载。

录音用不上时（`voice.js` 不在、还没载完、某句解不了或 2 秒还没解出来，或浏览器的声音出口没启动）才用语音合成：电脑版 Edge 联网时用它的粤语自然语音，Chrome 联网时用 Google 粤語（这时报牌的文字会发给微软或 Google）；别的浏览器（如 Firefox）要系统装了粤语语音才有，否则念普通话。

`voice.js` 由 edge-tts 生成，是游戏自带的资源，随游戏一起提供。

## 对手

- 三家电脑各自随机一种打法：稳健、激进、爱炸（可能有两家相同）。它们只根据自己的手牌和公开信息做决定，不偷看别人的牌。
- 名字和头像取自文学作品，一局三人同出一部，书名显示在牌桌上。中文界面是明清小说等，英文界面是西方经典。
- 每家头像处带牌背图标的数字是剩余张数；谁只剩 1 张或 2 张时会响提示，数字闪红。
- 一局结束时会亮出各家剩下的牌，再结算。

## 文件说明

| 文件 | 说明 |
| --- | --- |
| `index.html` | 游戏本体：界面、规则、AI、音效和背景音乐都在里面 |
| `voice.js` | 繁体界面的粤语报牌录音（62 句 × 3 个声音，约 2.8 MB），只在繁体界面加载 |
| `serve.ps1`、`启动手机服务.bat` | 供手机通过局域网访问的本机服务（默认端口 8896） |
| `screenshots/` | 本说明使用的实机截图 |

整个 `doudizhu` 文件夹可以直接拷走离线玩，不依赖仓库里的其他目录，也不需要联网。

## 素材与许可

- 界面、牌面和规则都在 `index.html` 内；音效和背景音乐由 Web Audio 实时合成。
- 粤语报牌录音在 `voice.js`，由 edge-tts 生成，随游戏一起提供。
- 本仓库暂未附带统一的开源许可证；第三方素材保留其原有许可与署名。

## 联系作者

- GitHub：[rivalhw](https://github.com/rivalhw)
- 邮箱：[rivalhw@gmail.com](mailto:rivalhw@gmail.com)
