# 《云上》测试

需要 Node 22 以上；页面测试用本机 Edge（无界面、独立临时配置）。不改游戏文件，不联网，截图写到系统临时目录。

| 命令 | 内容 |
|---|---|
| `node testlogic.js` | 逻辑测试（三种飞机的飞行、碰撞、竞速、降落评分、告警、报读、每个仪表的每个读数；`prop_ref.js` 是改动前快照，用来证明小飞机逐步不变） |
| `node testlogic.js --mutate` | 逐个注入错误，确认测试抓得到 |
| `node testjet.js [index.html]` | 喷气机手感与失事的行为测试（横滚、桶滚、改平、过载、失速、极速、坠机报告等）；`jet_liner_ref.json` 是改版前快照，证明客机和小飞机逐步不变（三语页要用打补丁前的三语页 --gen 生成）；最后查喷气机告警、提示、出事原因的英文和繁体 |
| `node edgeinput.js A`（A～F） | 真实输入：触屏多指、鼠标键盘、显卡重置、输入切换、自动降档、指针锁定 |
| `node edgeinput.js N` | 客机：菜单、右键 / 两指转头、手柄键、触屏按钮（真实输入） |
| `node edgeinput.js L` | 各种屏幕尺寸下按钮、数字、提示不重叠，菜单不用滚动 |
| `node outline.js`（可加 `--mutate`、`--png 目录`） | 客机外形和官方三视图量得的轮廓点比对（`liner_outline.json` 只有测量数字） |
| `node edgeinput.js I` / `M` | 集成测试 / 集成测试的反例 |
| `node edgeinput.js S` | 音效离线检查：有声、不削波、能静音 |
| `node edgeinput.js Q` | 画面稳定：匀速直飞时云和山脊不跳闪 |
| `node edgefile.js "?q=low"` | 以 `file://` 打开，等同双击 |
| `node i18n.js`（段名 `fly` / `fuzz` / `text`；`FZN=趟数`） | 三语：英文里没有汉字、繁体里没有简体字，换语言不改变飞行结果，存档跨语言能接着飞（不出图；机器忙时要很久） |
| `node edgei18n.js [index.html] [TSJLBCRZ]` | 三语页面测试：T 界面与画布文字，S 语言切换，J 喷气机按钮与读数，B 加载画面各种状态，C 换语言后画布上的字都重画，R 手机英文版压字与「怎么飞」面板等，L 各屏幕版面（`SIZES=` / `LANGS=` 可只查一部分），Z 简体与改前逐字比较（`BASE=改前目录`）；`PT=端口` 可改（默认 9770，同时跑两份要错开）；软件渲染下很慢 |

`devserver.js`（只绑 127.0.0.1:8795）配合 `t.js` 用于手动截图：页面加 `?noloop`，引入 `/t/t.js`。
反例可单独跑一个：`node edgeinput.js M - warm`（名字见 `mut.json`）。
| `node edgeinput.js J` | 喷气机翻跟头、横滚、桶滚时两种视角的镜头不跳变；设 `SHOT=文件夹` 存几张姿态和版面截图 |

没有显卡的机器上每段要一两分钟，最多同时跑两三段；那里的帧率不能当性能结论。

## 素材包

`python mkassets.py` 从 `fps/vendor/assets.js` 重新生成 `vendor/assets.js`（需要 numpy 和 Pillow）；加 `--check` 只比较、不写盘。

## 真实航线

| 命令 | 内容 |
|---|---|
| `node route.js`（可加名字，如 `node route.js 存档`） | 逻辑测试：两条航线由自动飞行员从机位飞到机位（真实飞行模型 + 真实地形 + 管制模块），许可拦截、复飞、存档、倍速、高程、碰撞、仪表；不出图，约 2～4 分钟 |
| `node route.js --mutate` | 反例，确认测试抓得到（可加起止序号分段跑） |
| `RT_HTML=旧版index.html RT_ATC=旧版atc.js node route.js` | 拿同一套测试去跑旧版本，看哪些会失败 |
| `node rtsim.js SZ real -v -p` | 看一趟航班的通话和飞行数据（SZ / ZH，real / easy，可再加 gate / hold / descent） |
| `node edgeroute.js A` | `file://` 双击进航线、真实按键、存档继续、退回菜单后海岛无残留 |
| `node edgeroute.js B` | 四趟全程流式加载：不缺瓦片、内存有上限、来回不泄漏（约 10～20 分钟） |
| `node edgeroute.js C` / `D` / `E` | 触屏流程与版面 / 画面稳定 / 着色器数量不增与每帧绘制量 |
| `node edgeroute.js F` | 瓦片缺失或损坏：限次重试、有提示、控制台不刷屏、照样能飞 |
| `node edgeroute.js G` | 触屏五种屏幕（360×640、390×844、667×375、844×390、1024×768）× 地面 / 空中 / 手动设定：字幕、面板、提示、按钮互不重叠；触屏刹车。设 `SHOT=文件夹` 会存截图 |
| `node edgeroute.js H` | 重新开始仍是原航线与起点、通播与“无法执行”的入口、坏存档提示、小地图引导线、指示牌与廊桥真的按算好的位置画出来 |
| `node edgeroute.js I` / `J` | 载入途中切走、坏存档 / 主菜单：两条航线直接可点，各种窗口不用滚动，选哪条就飞哪条 |
| `node edgeroute.js K` | 用 Direct3D（WARP）编译全部着色器：Windows 上片元着色器最多 16 张贴图，软件渲染（SwiftShader）查不出超限 |
| `node edgeroute.js L` | 放大仪表：C 键 / 触屏“看表”、数字实时跟着变、不挡关键按钮 |

`node rtfuzz.js 0 200` 是通用守卫：随机乱操作后按提示照做，必须都能走到结局，没有死局（可分段并行跑）。死局的判据有两条：没有可做的事且提示 120 秒不变；或者地面上 240 秒没挪动、也没进到新阶段（管制反复喊话不算进展）。每 5 个种子有 1 个专门在“进跑道等待”时乱开。`route_fix2.js`、`route_fix3.js` 是第 2、3 轮复查的测试。`route_fix.js` 是按复查清单逐条写的行为测试和反例，由 `route.js` 载入。`rtsim.js` 是共用的试飞脚本；数据在 `../route/`，说明见那里的 README.md（数据包）和 ATC_README.md（管制模块）。
