<div align="center">

# rivalhw · 游戏小站

**用 AI 一起做的浏览器小游戏：打开网页就能玩，不用安装，不用注册。**

[🎮 打开游戏主页](https://rivalhw.github.io/games/)　·　[♟️ 立即下一盘象棋](https://rivalhw.github.io/games/xiangqi/)

</div>

![中国象棋对局画面](assets/xiangqi-board.png)

## 现在可以玩：中国象棋 · 楚河汉界

一款单文件、离线可玩的中国象棋：您执红先行，对阵 α-β 搜索 AI，也可以两个人共用一块屏幕轮流走。

| 在线试玩 | 游戏说明 | 离线文件 |
|---|---|---|
| **[开始对弈 →](https://rivalhw.github.io/games/xiangqi/)** | [xiangqi/README.md](xiangqi/README.md) | 双击 [xiangqi/index.html](xiangqi/index.html) |

界面、规则、音效和 AI 全部在这一个 `index.html` 里，没有任何外部依赖。电脑上双击即可离线游玩；手机上可以直接打开文件，或按 [象棋说明](xiangqi/README.md) 用局域网服务访问。

### 亮点

- **会思考的对手**：α-β 搜索 AI，简单 / 中等 / 困难三档难度。
- **双人同屏**：红方先行，两人轮流落子。
- **每一步都清楚**：点选棋子会标出所有合法落点，支持走法提示、悔棋、认输。
- **打开就能玩**：单文件，中文界面，适配电脑与手机，不需要联网。

### 怎么玩

1. 在主页选难度，点「人机对战」或「双人同屏」。
2. 先点自己的棋子，再点亮起的落点：金点是空位，红框是可以吃的子。
3. 将死或困毙对方获胜；60 回合无吃子、或同一局面重复三次判和。

规则细节见 [xiangqi/README.md](xiangqi/README.md)，游戏内也有「规则」按钮。

## 这个仓库

- **纯静态**：每个游戏都是自己目录下的 `index.html`，HTML、CSS、JavaScript 全在里面；没有构建步骤，没有包管理器。
- **不联网也能玩**：电脑上直接双击打开；手机可通过游戏目录里的 `serve.ps1` / `启动手机服务.bat` 在同一 Wi-Fi 下访问。
- **中文界面**：规则说明、操作提示都是中文，手机和电脑都做了适配。

## 联系我

- GitHub：[rivalhw](https://github.com/rivalhw)
- 邮箱：[rivalhw@gmail.com](mailto:rivalhw@gmail.com)

---

<p align="center"><sub>本仓库暂未附带统一的开源许可证；第三方素材保留其原有许可与署名。</sub></p>
