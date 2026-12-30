# 数据来源与许可

本目录全部文件为加工后的衍生数据，仅供游戏娱乐，不可用于真实导航。

| 内容 | 来源 | 许可 / 署名（必须保留） |
|---|---|---|
| 高程 `d32/d64/d128`、楼高估计 `dens160` 第 2 面 | Copernicus DEM GLO-30 | produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. |
| （同上，免责） | | The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30. |
| 影像 `i160/i80/i40/i20/i10` | Sentinel-2 L2A 真彩（2025-03-19 / 03-24） | Contains modified Copernicus Sentinel data 2025 |
| 地表分类 `lc*`、`dens160` 第 1 面、影像缺角补色 | ESA WorldCover 2021 v200 | © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium — CC BY 4.0（https://creativecommons.org/licenses/by/4.0/） |
| 跑道、滑行道、机位、航站楼、道路、铁路、桥、建筑、地名、地标 | OpenStreetMap（Geofabrik 广东摘录） | © OpenStreetMap contributors — ODbL 1.0（https://www.openstreetmap.org/copyright）。`airports.js`、`geo_*` 里的 road / rail、`bld_*`、`far.js` 里的 names / places / bridges / landmarks 是衍生数据库，再分发须同样以 ODbL 提供 |
| 跑道入口标高、内移、通信频率 | OurAirports | 公有领域 |

修改内容：重投影到 UTM 49N、拼接调色、补角、压平水面与机场、去除城区楼高、简化折线、重新编码。

游戏内需要显示的署名（建议放在“关于”页）：
`Copernicus WorldDEM-30 © DLR e.V. / Airbus DS · Contains modified Copernicus Sentinel data 2025 · © ESA WorldCover 2021 (CC BY 4.0) · © OpenStreetMap contributors (ODbL) · OurAirports`，并附上表中 Copernicus DEM 的两句全文。
