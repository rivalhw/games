# 珠三角航线数据包（广州白云 → 深圳宝安 / 珠海金湾）

真实数据加工，全部是经典脚本，`file://` 双击可用。**仅供游戏，不可用于真实飞行。** 署名要求见 `LICENSES.md`。

## 载入

```html
<script src="data/route_manifest.js"></script>   <!-- 定义 window.FXR：元数据 + 解码函数 + 索引 -->
```
```js
FXR.load('far.js', err => {...});                 // 按需加载；基准目录自动取清单所在目录（FXR.base 可改）
const f = FXR.where['i20_7_12'];                  // 键 → 所在文件；没有就是该处没有这一层（稀疏层），用上一级
FXR.get('i20_7_12');                              // 取数据；用完可 delete FXR.data[键] 释放内存
```
开局先载 `far.js`、`img_far.js`、`airports.js`，其余按飞机位置载入（文件名见 `FXR.groups`，索引见 `FXR.files`）。

## 坐标

UTM 49N 平面：`x = E − 770000`（东 +）、`z = 2514000 − N`（南 +）、`y` = 海拔米（EGM2008，海面 0），1 单位 = 1 米。
- 全域西北角 `x=-63000, z=-102000`；所有瓦片格都从这里起算：层 L 的瓦片 (i,j) 覆盖 `x ∈ [-63000+i·tile, +tile)`、`z ∈ [-102000+j·tile, +tile)`，i 向东、j 向南。
- 坐标航向（-z 为 0°，顺时针）+ 收敛角 `conv`（约 0.9～1.1°）= 真航向；真航向 + 3° = 磁航向（磁差约 −3° 是**估计**）。
- UTM 有尺度系数：平面长度 ÷ `runways[].scale` = 实地长度（差 ≤0.06%，可忽略）。

## 图层（参数在 `FXR.layers`）

| 键 | 内容 | 瓦片边长 m | 每瓦片 | 备注 |
|---|---|---|---|---|
| `i160_0_0` | 影像 160 m/px | 整图 163840×204800 | 1024×1280 | |
| `i80_i_j` | 80 m/px | 40960 | 512² | 4×5 块 |
| `i40_i_j` | 40 m/px | 20480 | 512² | 8×10 块 |
| `i20_i_j` | 20 m/px | 10240 | 512² | 14×20 块（x ≤ 80360） |
| `i10_i_j` | 10 m/px | 5120 | 512² | 稀疏：三机场周围 + 航线低空段 |
| `d128 / d64 / d32` | 高程 | 40960 / 20480 / 10240 | 321×321 节点 | 含右、下共用边；`d32` 只有三机场周围 |
| `lc160` | 分类总图 | 整图 | 1024×1280 | |
| `lc40 / lc20` | 地表分类 | 20480 | 512² / 1024² | `lc20` 稀疏（机场周围） |
| `dens160` | 建成密度 + 楼高 | 整图 | 1024×1280×2 面 | 见下 |
| `road / rail` | 折线 | 20480 | | |
| `bld` | 建筑轮廓 | 20480 | | 稀疏：机场 12 km 内、航线两侧 8 km 内 |

影像是 `data:image/webp;base64,…` 字符串，第 0 行在北，sRGB。纹理建议 `ClampToEdge`、`flipY=false`；v=0 在 z 小的一侧。
影像与高程、分类的瓦片按 2 的幂嵌套：`i10(i,j)` 的上级是 `i20(i>>1,j>>1)`，依此类推；`d32(i,j)` → `d64(i>>1,j>>1)` → `d128(i>>1,j>>1)`（`d64` 的 1/2）。

### 解码（函数都在清单里）
- `FXR.dem(FXR.get('d64_3_4'))` → `Float32Array(321*321)`，米，行优先。节点 (c,r) 在 `x0+c·step, z0+r·step`。量化 0.1 m。相邻瓦片共用边逐位相等，粗细两级在共同节点也相等（两级交界处中间节点仍会有 T 形缝，需要裙边或变形过渡）。
- `FXR.bytes(FXR.get('lc40_3_4'))` → `Uint8Array`，类别码见 `FXR.lcCodes`（10 树 20 灌 30 草 40 农 50 建成 / 铺装 60 裸地 80 水 90 湿地 95 红树林）。像素中心在半格处。
- `FXR.bytes(FXR.get('dens160'))`：前 1024×1280 字节 = 该 160 m 格建成占比（0～255）；后一半 = 楼高估计（米，由 DSM 减地面得出，2011～2015 年状况，密集区偏低）。没有轮廓的地方按它程序化摆楼。
- `FXR.lines(FXR.get('road_3_4'), o => …)`：`o = {cls, bridge, tunnel, oneway, lanes, layer, name, p}`；`p` 是相对瓦片西北角的 x,z 米；`lanes=0` 表示数据里没有；`name` 是 `FXR.get('names')` 的下标（0 = 无）。折线已在瓦片边界切断并补点。级别见 `FXR.roadCls` / `FXR.railCls`（隧道内铁路未收）。
- `FXR.buildings(FXR.get('bld_3_4'), o => …)`：`o = {h, hsrc, kind, p}`；`hsrc` 0 = OSM 高度，1 = 层数 ×3.2 m 估计，2 = **缺失**（h 为 0，自行取 `dens160` 或随机）；多边形不闭合，可能略超出瓦片。
- 压缩是 raw deflate；`FXR.inflate` 是同步 JS 实现，也可以用 `DecompressionStream('deflate-raw')`。高程为 MED 预测残差的 zigzag，低字节面 + 高字节面。

## `far.js` 里的清单
- `bridges`：`{name, center, span, waterLen, cls, structure, osmHeight, deckH:null, lines|outline}`。桥面高度源数据没有（`deckH` 一律 null），高程数据里桥已去掉，桥面高度由运行时自定。
- `landmarks`：`{name, xz, h, hSrc}`；`h` 为空表示缺失。`places`：地名点。

## 机场 `apt_ZGGG / apt_ZGSZ / apt_ZGSD`（`airports.js`；简表在 `FXR.airports`）
- `runways[]`：`ends[0/1] = {id, end, thr, displaced, y, hdgGrid, hdgTrue, hdgMag, tdz, papi, ils}`，`end` 跑道端，`thr` 着陆入口（已算内移）。跑道面高 = 两端 `y` 线性，**画跑道请直接用它**，不要用 32 m 地形插值。`ils` 是由坐标推出的 3° 下滑几何（下滑点、航向台、10 海里点），不是公布值，没有 ILS 频率。
- `nodes`：扁平 [x,z,…]；`ways[] = {n 名称, k 'T'滑行道 / 'P'机位引入线 / 'R'跑道, i 节点序号}`；`stands[] = {ref, refSrc, xz, hdg, node}`；`holds` 等待点；`gates`、`aprons`、`terminals`、`hangars`、`jetBridges`、`stopways`、`boundary`、`towers`、`approachLights`（仅金湾 23 端有实测灯位）、`windsocks`。
- 轮廓 `rings`：每环扁平 [x,z,…]，首尾闭合；`h` 高度、`lv` 层数，null 为缺失。
- `routes.departure`（白云）：`pushback`（机位 → 退出后停点，机尾朝前）、`taxi`（→ 等待点 `hold`）、`lineup`（进跑道对正）、`path`= taxi+lineup、`names` 依次经过的滑行道。`routes.arrival`（宝安、金湾）：`path` 从跑道上的脱离点到机位，`clear` 为脱离判定点。
- `FXR.lights`、`FXR.markings`：按民航通用标准给的灯光 / 标志参数，**不是各机场实测**。

## 航路 `FXR.routes.SZ / ZH`
**自拟，非真实航图。** `wp[] = {id, n, xz, alt(m), kt, role, legKm, legTrue, terrainMax, minMargin}`；`role`：dep / enr / app / if / fin / thr。`FXR.wind` 为自拟风。

## 缺失与估计
见 `FXR.missing`（按机场）、`FXR.noImagery`（没有实拍、按地表分类补色的范围）、`FXR.noDem`。**珠海金湾没有任何频率数据**，不要编。
