# 《云上》测试

需要 Node 22 以上；页面测试用本机 Edge（无界面、独立临时配置）。不改游戏文件，不联网，截图写到系统临时目录。

| 命令 | 内容 |
|---|---|
| `node testlogic.js` | 逻辑测试（飞行、碰撞、竞速、降落评分） |
| `node testlogic.js --mutate` | 逐个注入错误，确认测试抓得到 |
| `node edgeinput.js A`（A～F） | 真实输入：触屏多指、鼠标键盘、显卡重置、输入切换、自动降档、指针锁定 |
| `node edgeinput.js I` / `M` | 集成测试 / 集成测试的反例 |
| `node edgeinput.js S` | 音效离线检查：有声、不削波、能静音 |
| `node edgeinput.js Q` | 画面稳定：匀速直飞时云和山脊不跳闪 |
| `node edgefile.js "?q=low"` | 以 `file://` 打开，等同双击 |

`devserver.js`（只绑 127.0.0.1:8795）配合 `t.js` 用于手动截图：页面加 `?noloop`，引入 `/t/t.js`。
反例可单独跑一个：`node edgeinput.js M - warm`（名字见 `mut.json`）。

没有显卡的机器上每段要一两分钟，最多同时跑两三段；那里的帧率不能当性能结论。

## 素材包

`python mkassets.py` 从 `fps/vendor/assets.js` 重新生成 `vendor/assets.js`（需要 numpy 和 Pillow）；加 `--check` 只比较、不写盘。
